const { FieldValue } = require('firebase-admin/firestore');

const ACTIVE_LINK_STATUS = 'active';
const ACTIVE_ENROLLMENT_STATUSES = new Set(['active', 'suspended']);
const COUNTED_ATTENDANCE_STATUSES = new Set(['present', 'late', 'absent']);
const NOT_COUNTED_ATTENDANCE_STATUSES = new Set(['excused', 'cancelled', 'frozen']);

const SOURCE_COLLECTIONS = {
  students: 'students',
  enrollments: 'enrollments',
  classes: 'classes',
  teachers: 'teachers',
  sessions: 'sessions',
  attendance: 'attendance',
  tuition: 'tuition',
  progress: 'student_progress',
  milestones: 'learningMilestones',
  voucherWallets: 'voucherWallets',
  rewardLedger: 'rewardPointLedger',
  studentRewards: 'studentRewards',
};

function createLearningCareProjector({ db, auth = null, logger = console } = {}) {
  if (!db) {
    throw new Error('createLearningCareProjector requires a Firestore db instance.');
  }

  const col = (tenantId, name) => db.collection('users').doc(tenantId).collection(name);
  const doc = (tenantId, name, id) => col(tenantId, name).doc(id);

  const projectStudent = async (tenantId, studentId, options = {}) => {
    if (!tenantId || !studentId) {
      return { skipped: true, reason: 'missing tenantId or studentId' };
    }

    const bundle = await loadStudentBundle(tenantId, studentId);
    if (!bundle.student) {
      await cleanupStudentViews(studentId);
      return { tenantId, studentId, deleted: true };
    }

    const attendanceSummary = buildAttendanceSummary(bundle);
    const learningPath = buildLearningPath(bundle);

    await safeSet(db.collection('studentAttendanceSummaries').doc(studentId), {
      ...attendanceSummary,
      sourceTenantId: tenantId,
    });
    await safeSet(db.collection('studentLearningPaths').doc(studentId), {
      ...learningPath,
      sourceTenantId: tenantId,
    });
    await syncSourceVoucherWallets(bundle);
    await syncStudentScheduleView(bundle);

    const links = await getActiveLinksForStudent(studentId);
    const familyWrites = [];
    for (const link of links) {
      const familyId = normalizeFamilyId(link);
      const parentUserId = cleanString(link.parentUserId);
      if (!familyId || !parentUserId) continue;

      const wallet = await summarizeVoucherWallet(parentUserId, studentId);
      const rewards = await summarizeRewards(bundle);
      const view = buildStudentView({
        bundle,
        attendanceSummary,
        learningPath,
        wallet,
        rewards,
        link,
        familyId,
      });

      familyWrites.push(
        safeSet(
          db.collection('familyStudentViews').doc(familyId).collection('students').doc(studentId),
          view,
        ),
      );
      familyWrites.push(syncFamilyNotifications(parentUserId, view));

      if (options.syncClaims !== false && auth) {
        familyWrites.push(syncParentClaims(parentUserId));
      }
    }

    const studentUserId = resolveStudentUserId(bundle.student, links);
    let provisionedStudentUserId = studentUserId;

    if (!provisionedStudentUserId && auth) {
      const studentCode = cleanString(bundle.student.studentCode || bundle.student.student_code || bundle.studentId);
      if (studentCode) {
        const provisionResult = await provisionStudentAccount(studentCode, studentId, {
          ...bundle.student,
          id: studentId,
          sourceTenantId: tenantId,
        });
        if (provisionResult.provisioned) {
          provisionedStudentUserId = provisionResult.studentUserId;
        }
      }
    }

    if (provisionedStudentUserId) {
      const selfView = buildStudentView({
        bundle,
        attendanceSummary,
        learningPath,
        wallet: await summarizeVoucherWallet(provisionedStudentUserId, studentId),
        rewards: await summarizeRewards(bundle),
        link: null,
        familyId: null,
      });
      familyWrites.push(safeSet(db.collection('studentSelfViews').doc(provisionedStudentUserId), selfView));
      if (options.syncClaims !== false && auth) {
        familyWrites.push(syncStudentClaims(provisionedStudentUserId, studentId));
      }
    }

    await Promise.all(familyWrites);
    await syncFamiliesForLinks(links);

    return {
      tenantId,
      studentId,
      familyViews: links.length,
      studentSelfView: Boolean(provisionedStudentUserId),
      provisioned: !studentUserId && Boolean(provisionedStudentUserId),
    };
  };

  const syncLink = async (linkId, linkData = null) => {
    const link = linkData || await getDocData(db.collection('parentStudentLinks').doc(linkId));
    if (!link || link.status !== ACTIVE_LINK_STATUS) {
      await cleanupLink(linkId, link);
      return { linkId, skipped: true, reason: 'inactive link' };
    }

    const resolved = await resolveLinkSource(link);
    if (!resolved.tenantId || !resolved.studentId) {
      logger.warn('[LearningCare projector] cannot resolve link source', { linkId });
      return { linkId, skipped: true, reason: 'cannot resolve source tenant/student' };
    }

    const normalizedLink = {
      ...link,
      parentUserId: cleanString(link.parentUserId),
      familyId: cleanString(link.familyId) || cleanString(link.parentUserId),
      studentId: resolved.studentId,
      studentCode: cleanString(link.studentCode) || resolved.studentCode || resolved.studentId,
      sourceTenantId: resolved.tenantId,
      status: ACTIVE_LINK_STATUS,
    };

    await normalizeLinkDocument(linkId, link, normalizedLink);
    await syncParentClaims(normalizedLink.parentUserId);
    await syncFamiliesForLinks([normalizedLink]);

    const projectResult = await projectStudent(resolved.tenantId, resolved.studentId);

    const bundle = await loadStudentBundle(resolved.tenantId, resolved.studentId);
    if (bundle.student && normalizedLink.studentCode && auth) {
      await provisionStudentAccount(
        normalizedLink.studentCode,
        resolved.studentId,
        { ...bundle.student, id: resolved.studentId, sourceTenantId: resolved.tenantId },
      );
    }

    return projectResult;
  };

  const cleanupLink = async (linkId, linkData = null) => {
    const link = linkData || await getDocData(db.collection('parentStudentLinks').doc(linkId));
    if (!link) return { linkId, deleted: true };

    const studentId = cleanString(link.studentId);
    const parentUserId = cleanString(link.parentUserId);
    const familyId = normalizeFamilyId(link);

    if (studentId && familyId) {
      const sameFamilyLinks = await findActiveLinksByFamilyStudent(familyId, studentId);

      if (sameFamilyLinks.length === 0) {
        await db.collection('familyStudentViews').doc(familyId).collection('students').doc(studentId).delete();
      }
    }

    if (parentUserId && auth) {
      await syncParentClaims(parentUserId);
    }
    if (familyId) {
      await syncFamilyDoc(familyId);
    }

    return { linkId, cleaned: true };
  };

  const syncStudentsForClass = async (tenantId, classId) => {
    if (!tenantId || !classId) return { skipped: true };
    const studentIds = new Set();

    const [studentsPrimary, studentsArray, enrollSnake, enrollCamel] = await Promise.all([
      col(tenantId, SOURCE_COLLECTIONS.students).where('class_id', '==', classId).get(),
      col(tenantId, SOURCE_COLLECTIONS.students).where('class_ids', 'array-contains', classId).get(),
      col(tenantId, SOURCE_COLLECTIONS.enrollments).where('class_id', '==', classId).get(),
      col(tenantId, SOURCE_COLLECTIONS.enrollments).where('classId', '==', classId).get(),
    ]);

    for (const snap of [studentsPrimary, studentsArray]) {
      snap.forEach((item) => studentIds.add(item.id));
    }
    for (const snap of [enrollSnake, enrollCamel]) {
      snap.forEach((item) => {
        const data = item.data() || {};
        const studentId = getStudentId(data);
        if (studentId) studentIds.add(studentId);
      });
    }

    const results = [];
    for (const studentId of studentIds) {
      results.push(await projectStudent(tenantId, studentId));
    }
    return { tenantId, classId, students: results.length };
  };

  const backfillAll = async ({ tenantId = null, syncClaims = true } = {}) => {
    const tenantIds = tenantId ? [tenantId] : await listTenantIds();
    const results = [];

    for (const currentTenantId of tenantIds) {
      const students = await col(currentTenantId, SOURCE_COLLECTIONS.students).get();
      for (const studentDoc of students.docs) {
        results.push(await projectStudent(currentTenantId, studentDoc.id, { syncClaims }));
      }
    }

    const links = await db.collection('parentStudentLinks').where('status', '==', ACTIVE_LINK_STATUS).get();
    for (const linkDoc of links.docs) {
      results.push(await syncLink(linkDoc.id, { id: linkDoc.id, ...linkDoc.data() }));
    }

    return {
      tenants: tenantIds.length,
      projected: results.filter((item) => !item.skipped).length,
      skipped: results.filter((item) => item.skipped).length,
      results,
    };
  };

  async function loadStudentBundle(tenantId, studentId) {
    const studentDoc = await doc(tenantId, SOURCE_COLLECTIONS.students, studentId).get();
    const student = studentDoc.exists ? { id: studentDoc.id, ...studentDoc.data() } : null;

    if (!student) {
      return { tenantId, studentId, student: null };
    }

    const [
      enrollments,
      attendanceRecords,
      tuitionRecords,
      progressRecords,
      milestoneRecords,
      sourceVoucherRecords,
      rewardLedgerRecords,
      rewardRecords,
    ] = await Promise.all([
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.enrollments), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.attendance), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.tuition), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.progress), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.milestones), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.voucherWallets), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.rewardLedger), studentId),
      getByStudentFields(col(tenantId, SOURCE_COLLECTIONS.studentRewards), studentId),
    ]);

    const activeEnrollment = selectCurrentEnrollment(enrollments, student);
    const classId = getClassId(activeEnrollment) || cleanString(student.class_id || student.classId);
    const classDoc = classId ? await doc(tenantId, SOURCE_COLLECTIONS.classes, classId).get() : null;
    const currentClass = classDoc?.exists ? { id: classDoc.id, ...classDoc.data() } : null;

    const teacherId = cleanString(currentClass?.teacher_id || currentClass?.teacherId);
    const teacherDoc = teacherId ? await doc(tenantId, SOURCE_COLLECTIONS.teachers, teacherId).get() : null;
    const teacher = teacherDoc?.exists ? { id: teacherDoc.id, ...teacherDoc.data() } : null;

    const sessions = await loadRelevantSessions(tenantId, student, enrollments, currentClass);

    return {
      tenantId,
      studentId,
      student,
      enrollments,
      activeEnrollment,
      currentClass,
      teacher,
      sessions,
      attendanceRecords,
      tuitionRecords,
      progressRecords,
      milestoneRecords,
      sourceVoucherRecords,
      rewardLedgerRecords,
      rewardRecords,
    };
  }

  async function loadRelevantSessions(tenantId, student, enrollments, currentClass) {
    const classIds = new Set();
    const primaryClassId = cleanString(student.class_id || student.classId);
    if (primaryClassId) classIds.add(primaryClassId);
    if (Array.isArray(student.class_ids)) student.class_ids.forEach((id) => classIds.add(cleanString(id)));
    if (Array.isArray(student.classIds)) student.classIds.forEach((id) => classIds.add(cleanString(id)));
    enrollments.forEach((enrollment) => {
      const classId = getClassId(enrollment);
      if (classId) classIds.add(classId);
    });
    const currentClassId = cleanString(currentClass?.id || currentClass?.classId);
    if (currentClassId) classIds.add(currentClassId);

    const byId = new Map();
    for (const classId of Array.from(classIds).filter(Boolean)) {
      const [snake, camel] = await Promise.all([
        col(tenantId, SOURCE_COLLECTIONS.sessions).where('class_id', '==', classId).get(),
        col(tenantId, SOURCE_COLLECTIONS.sessions).where('classId', '==', classId).get(),
      ]);
      snake.forEach((item) => byId.set(item.id, { id: item.id, ...item.data() }));
      camel.forEach((item) => byId.set(item.id, { id: item.id, ...item.data() }));
    }
    return Array.from(byId.values());
  }

  async function syncSourceVoucherWallets(bundle) {
    const writes = [];
    const links = await getActiveLinksForStudent(bundle.studentId);
    for (const sourceVoucher of bundle.sourceVoucherRecords) {
      for (const link of links) {
        const ownerUserId = cleanString(sourceVoucher.ownerUserId || sourceVoucher.parentUserId || link.parentUserId);
        if (!ownerUserId) continue;
        const campaignId = cleanString(sourceVoucher.campaignId || sourceVoucher.campaign_id || sourceVoucher.id || 'manual');
        const walletId = cleanId(`${ownerUserId}_${bundle.studentId}_${campaignId}`);
        writes.push(safeSet(db.collection('voucherWallets').doc(walletId), {
          id: walletId,
          ownerUserId,
          studentId: bundle.studentId,
          campaignId,
          voucherCode: cleanString(sourceVoucher.voucherCode || sourceVoucher.voucher_code || sourceVoucher.code || walletId),
          title: cleanString(sourceVoucher.title || sourceVoucher.name || 'Voucher LearningCare'),
          status: normalizeVoucherStatus(sourceVoucher),
          validFrom: sourceVoucher.validFrom || sourceVoucher.valid_from || null,
          validTo: sourceVoucher.validTo || sourceVoucher.valid_to || null,
          applicableCourseIds: sourceVoucher.applicableCourseIds || sourceVoucher.applicable_course_ids || [],
          source: normalizeVoucherSource(sourceVoucher.source),
          sourceTenantId: bundle.tenantId,
          sourceVoucherId: sourceVoucher.id,
          updatedAt: FieldValue.serverTimestamp(),
          createdAt: sourceVoucher.createdAt || sourceVoucher.created_at || FieldValue.serverTimestamp(),
        }));
      }
    }
    await Promise.all(writes);
  }

  async function syncStudentScheduleView(bundle) {
    const now = new Date();
    const maxDate = new Date(now.getTime() + 120 * 24 * 60 * 60 * 1000);
    const targetRef = db.collection('studentScheduleViews').doc(bundle.studentId).collection('sessions');
    const upcoming = bundle.sessions
      .map((session) => normalizeSessionForView(session, bundle))
      .filter((session) => {
        const start = toDate(session.startTime);
        return start && start >= new Date(now.getTime() - 24 * 60 * 60 * 1000)
          && start <= maxDate
          && session.status !== 'cancelled';
      })
      .sort((a, b) => compareDates(a.startTime, b.startTime))
      .slice(0, 80);

    const nextIds = new Set(upcoming.map((session) => session.sessionId));
    const existing = await targetRef.get();
    const batch = db.batch();

    existing.forEach((item) => {
      if (!nextIds.has(item.id)) {
        batch.delete(item.ref);
      }
    });

    upcoming.forEach((session) => {
      batch.set(targetRef.doc(session.sessionId), stripUndefined({
        ...session,
        updatedAt: FieldValue.serverTimestamp(),
      }));
    });

    if (!existing.empty || upcoming.length > 0) {
      await batch.commit();
    }
  }

  async function syncFamilyNotifications(parentUserId, view) {
    const targetRef = db.collection('familyNotifications').doc(parentUserId).collection('items');
    const notificationSpecs = [
      {
        id: `${view.studentId}_renewal_remaining_sessions`,
        active: Boolean(view.renewal?.shouldRemind && view.remainingSessions <= 4 && view.totalSessions > 0),
        type: 'renewal',
        title: 'Gợi ý tái đăng ký',
        body: `${view.studentName} còn ${view.remainingSessions} buổi. IVS gợi ý xem lộ trình tiếp theo để không gián đoạn học tập.`,
      },
      {
        id: `${view.studentId}_tuition_status`,
        active: view.tuition?.status && view.tuition.status !== 'paid',
        type: 'tuition',
        title: view.tuition?.status === 'overdue' ? 'Học phí quá hạn' : 'Học phí cần theo dõi',
        body: `${view.studentName} còn phải đóng ${Number(view.tuition?.amountDue || 0).toLocaleString('vi-VN')}đ.`,
      },
      {
        id: `${view.studentId}_voucher_available`,
        active: Number(view.vouchers?.availableCount || 0) > 0,
        type: 'voucher',
        title: 'Voucher khả dụng',
        body: `${view.studentName} có ${view.vouchers?.availableCount || 0} voucher có thể dùng tại IVS.`,
      },
    ];

    const writes = notificationSpecs.map(async (spec) => {
      const ref = targetRef.doc(cleanId(spec.id));
      if (!spec.active) {
        return ref.delete();
      }
      const existing = await ref.get();
      return safeSet(ref, {
        title: spec.title,
        body: spec.body,
        type: spec.type,
        studentId: view.studentId,
        enrollmentId: view.currentEnrollmentId || null,
        read: false,
        channels: {
          inApp: { status: 'queued' },
          zalo: { status: 'not_configured' },
        },
        sourceEventId: spec.id,
        createdAt: existing.exists ? existing.data()?.createdAt || FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    await Promise.all(writes);
  }

  async function summarizeVoucherWallet(ownerUserId, studentId) {
    const snap = await db
      .collection('voucherWallets')
      .where('ownerUserId', '==', ownerUserId)
      .get();

    const now = new Date();
    let availableCount = 0;
    let bestVoucherTitle = '';
    const expirationWrites = [];

    snap.forEach((item) => {
      const data = { id: item.id, ...item.data() };
      if (cleanString(data.studentId || data.student_id) !== studentId) return;
      const validTo = toDate(data.validTo || data.valid_to);
      const expired = validTo && validTo < now;
      if (expired && data.status !== 'expired') {
        expirationWrites.push(item.ref.set({
          status: 'expired',
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true }));
        return;
      }
      if (data.status === 'available') {
        availableCount += 1;
        if (!bestVoucherTitle) bestVoucherTitle = cleanString(data.title || data.name);
      }
    });

    await Promise.all(expirationWrites);
    return { availableCount, bestVoucherTitle };
  }

  async function summarizeRewards(bundle) {
    const points = bundle.rewardLedgerRecords.reduce((total, record) => total + Number(record.points || record.point || record.amount || 0), 0);
    const badges = bundle.rewardRecords
      .filter((record) => cleanString(record.status || 'earned') !== 'revoked')
      .map((record) => cleanString(record.badgeId || record.badge_id || record.id))
      .filter(Boolean);
    return {
      points,
      badgeCount: badges.length,
      badges: badges.slice(0, 12),
    };
  }

  async function getActiveLinksForStudent(studentId) {
    const byId = new Map();
    const [camel, snake] = await Promise.all([
      db.collection('parentStudentLinks').where('studentId', '==', studentId).get(),
      db.collection('parentStudentLinks').where('student_id', '==', studentId).get(),
    ]);
    camel.forEach((item) => {
      const data = { id: item.id, ...item.data() };
      if (data.status === ACTIVE_LINK_STATUS) byId.set(item.id, data);
    });
    snake.forEach((item) => {
      const data = { id: item.id, ...item.data(), studentId };
      if (data.status === ACTIVE_LINK_STATUS) byId.set(item.id, data);
    });
    return Array.from(byId.values());
  }

  async function findActiveLinksByFamilyStudent(familyId, studentId) {
    const byId = new Map();
    const [byFamily, byParent] = await Promise.all([
      db.collection('parentStudentLinks').where('familyId', '==', familyId).get(),
      db.collection('parentStudentLinks').where('parentUserId', '==', familyId).get(),
    ]);
    [byFamily, byParent].forEach((snap) => {
      snap.forEach((item) => {
        const data = { id: item.id, ...item.data() };
        if (data.status === ACTIVE_LINK_STATUS && getStudentId(data) === studentId) {
          byId.set(item.id, data);
        }
      });
    });
    return Array.from(byId.values());
  }

  async function normalizeLinkDocument(linkId, existing, normalized) {
    const patch = {};
    ['parentUserId', 'familyId', 'studentId', 'studentCode', 'sourceTenantId', 'status'].forEach((key) => {
      if (cleanString(existing[key]) !== cleanString(normalized[key])) {
        patch[key] = normalized[key];
      }
    });
    if (Object.keys(patch).length > 0) {
      patch.normalizedAt = FieldValue.serverTimestamp();
      await safeSet(db.collection('parentStudentLinks').doc(linkId), patch);
    }
  }

  async function resolveLinkSource(link) {
    const explicitTenantId = cleanString(
      link.sourceTenantId || link.centerOwnerUid || link.ownerUid || link.tenantId || link.adminUid,
    );
    const explicitStudentId = cleanString(link.studentId || link.student_id);
    const studentCode = cleanString(link.studentCode || link.student_code || explicitStudentId).toUpperCase();

    if (explicitTenantId && explicitStudentId) {
      return { tenantId: explicitTenantId, studentId: explicitStudentId, studentCode };
    }

    if (explicitTenantId && studentCode) {
      const resolved = await findStudentInTenant(explicitTenantId, studentCode);
      if (resolved) return resolved;
    }

    if (studentCode) {
      return await findStudentAcrossTenants(studentCode) || {};
    }

    return {};
  }

  async function findStudentInTenant(tenantId, studentCodeOrId) {
    const direct = await doc(tenantId, SOURCE_COLLECTIONS.students, studentCodeOrId).get();
    if (direct.exists) {
      const data = direct.data() || {};
      return {
        tenantId,
        studentId: direct.id,
        studentCode: cleanString(data.studentCode || data.student_code || data.id || direct.id),
      };
    }

    const snap = await col(tenantId, SOURCE_COLLECTIONS.students).get();
    const normalized = studentCodeOrId.toUpperCase();
    for (const item of snap.docs) {
      const data = item.data() || {};
      const values = [
        item.id,
        data.id,
        data.studentId,
        data.student_id,
        data.studentCode,
        data.student_code,
      ].map((value) => cleanString(value).toUpperCase());
      if (values.includes(normalized)) {
        return {
          tenantId,
          studentId: item.id,
          studentCode: cleanString(data.studentCode || data.student_code || data.id || item.id),
        };
      }
    }
    return null;
  }

  async function findStudentAcrossTenants(studentCodeOrId) {
    const tenantIds = await listTenantIds();
    for (const tenantId of tenantIds) {
      const result = await findStudentInTenant(tenantId, studentCodeOrId);
      if (result) return result;
    }
    return null;
  }

  async function listTenantIds() {
    const users = await db.collection('users').get();
    const tenantIds = [];
    for (const item of users.docs) {
      const students = await db.collection('users').doc(item.id).collection('students').limit(1).get();
      if (!students.empty) tenantIds.push(item.id);
    }
    return tenantIds;
  }

  async function syncFamiliesForLinks(links) {
    const familyIds = new Set(links.map(normalizeFamilyId).filter(Boolean));
    for (const familyId of familyIds) {
      await syncFamilyDoc(familyId);
    }
  }

  async function syncFamilyDoc(familyId) {
    const [byFamily, byParent] = await Promise.all([
      db.collection('parentStudentLinks').where('familyId', '==', familyId).get(),
      db.collection('parentStudentLinks').where('parentUserId', '==', familyId).get(),
    ]);

    const parentUserIds = new Set();
    const studentIds = new Set();
    let primaryParentUserId = '';

    [byFamily, byParent].forEach((snap) => {
      snap.forEach((item) => {
        const link = item.data() || {};
        if (link.status !== ACTIVE_LINK_STATUS) return;
        const parentUserId = cleanString(link.parentUserId);
        const studentId = getStudentId(link);
        if (parentUserId) {
          parentUserIds.add(parentUserId);
          if (!primaryParentUserId) primaryParentUserId = parentUserId;
        }
        if (studentId) studentIds.add(studentId);
      });
    });

    await safeSet(db.collection('families').doc(familyId), {
      familyId,
      primaryParentUserId,
      parentUserIds: Array.from(parentUserIds),
      studentIds: Array.from(studentIds),
      status: parentUserIds.size > 0 && studentIds.size > 0 ? 'active' : 'inactive',
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  async function syncParentClaims(parentUserId) {
    if (!auth || !parentUserId) return;

    const links = await db
      .collection('parentStudentLinks')
      .where('parentUserId', '==', parentUserId)
      .get();

    const familyIds = new Set();
    const studentIds = new Set();
    links.forEach((item) => {
      const link = item.data() || {};
      if (link.status !== ACTIVE_LINK_STATUS) return;
      const familyId = normalizeFamilyId(link);
      const studentId = getStudentId(link);
      if (familyId) familyIds.add(familyId);
      if (studentId) studentIds.add(studentId);
    });

    try {
      const user = await auth.getUser(parentUserId);
      const claims = { ...(user.customClaims || {}) };

      if (studentIds.size > 0) {
        claims.learningCareRole = 'PARENT';
        if (!claims.role) claims.role = 'PARENT';
        claims.familyId = Array.from(familyIds)[0] || parentUserId;
        claims.familyIds = Array.from(familyIds);
        claims.studentIds = Array.from(studentIds);
      } else {
        delete claims.learningCareRole;
        delete claims.familyId;
        delete claims.familyIds;
        delete claims.studentIds;
      }

      await auth.setCustomUserClaims(parentUserId, claims);
    } catch (error) {
      logger.warn('[LearningCare projector] parent claim sync skipped', {
        parentUserId,
        reason: error?.message || String(error),
      });
    }
  }

  async function syncStudentClaims(studentUserId, studentId) {
    if (!auth || !studentUserId || !studentId) return;
    try {
      const user = await auth.getUser(studentUserId);
      const claims = { ...(user.customClaims || {}) };
      claims.learningCareRole = 'STUDENT';
      if (!claims.role) claims.role = 'STUDENT';
      claims.studentId = studentId;
      claims.studentIds = unique([...(Array.isArray(claims.studentIds) ? claims.studentIds : []), studentId]);
      await auth.setCustomUserClaims(studentUserId, claims);
    } catch (error) {
      logger.warn('[LearningCare projector] student claim sync skipped', {
        studentUserId,
        studentId,
        reason: error?.message || String(error),
      });
    }
  }

  async function provisionStudentAccount(studentCode, studentId, studentData = {}) {
    if (!auth || !studentCode) {
      return { skipped: true, reason: 'missing auth or studentCode' };
    }

    const normalizedStudentCode = cleanString(studentCode).toUpperCase();
    if (!normalizedStudentCode) {
      return { skipped: true, reason: 'invalid studentCode' };
    }

    const studentEmail = `${normalizedStudentCode}@learningcare.ivs`;

    try {
      let studentUserId;

      try {
        const existingUser = await auth.getUserByEmail(studentEmail);
        studentUserId = existingUser.uid;
        logger.info('[LearningCare projector] student account already exists', {
          studentEmail,
          studentUserId,
          studentId,
        });
      } catch (error) {
        if (error?.code !== 'auth/user-not-found') {
          throw error;
        }

        const randomPassword = generateSecurePassword();
        const studentName = cleanString(
          studentData.fullName || studentData.full_name || studentData.name || normalizedStudentCode,
        );

        const userRecord = await auth.createUser({
          email: studentEmail,
          emailVerified: false,
          password: randomPassword,
          displayName: studentName,
          disabled: false,
        });

        studentUserId = userRecord.uid;
        logger.info('[LearningCare projector] student account created', {
          studentEmail,
          studentUserId,
          studentId,
          studentCode: normalizedStudentCode,
        });
      }

      await syncStudentClaims(studentUserId, studentId);

      const studentUpdate = {
        studentUserId,
        studentEmail,
        authUid: studentUserId,
      };

      if (studentData.id && studentData.sourceTenantId) {
        await safeSet(
          doc(studentData.sourceTenantId, SOURCE_COLLECTIONS.students, studentData.id),
          studentUpdate,
        );
      }

      return {
        provisioned: true,
        studentUserId,
        studentEmail,
        studentId,
        studentCode: normalizedStudentCode,
      };
    } catch (error) {
      logger.error('[LearningCare projector] student account provisioning failed', {
        studentCode: normalizedStudentCode,
        studentId,
        reason: error?.message || String(error),
        code: error?.code,
      });
      return {
        provisioned: false,
        error: error?.message || String(error),
        studentCode: normalizedStudentCode,
        studentId,
      };
    }
  }

  function generateSecurePassword() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let password = '';
    for (let i = 0; i < 32; i += 1) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  async function cleanupStudentViews(studentId) {
    await Promise.all([
      db.collection('studentAttendanceSummaries').doc(studentId).delete(),
      db.collection('studentLearningPaths').doc(studentId).delete(),
      deleteSubcollection(db.collection('studentScheduleViews').doc(studentId).collection('sessions')),
    ]);

    const links = await getActiveLinksForStudent(studentId);
    const deletes = links.map((link) => {
      const familyId = normalizeFamilyId(link);
      if (!familyId) return Promise.resolve();
      return db.collection('familyStudentViews').doc(familyId).collection('students').doc(studentId).delete();
    });
    await Promise.all(deletes);
  }

  async function getByStudentFields(collectionRef, studentId) {
    const byId = new Map();
    const queries = await Promise.allSettled([
      collectionRef.where('student_id', '==', studentId).get(),
      collectionRef.where('studentId', '==', studentId).get(),
    ]);

    queries.forEach((result) => {
      if (result.status !== 'fulfilled') return;
      result.value.forEach((item) => byId.set(item.id, { id: item.id, ...item.data() }));
    });
    return Array.from(byId.values());
  }

  async function safeSet(ref, data) {
    await ref.set(stripUndefined(data), { merge: true });
  }

  return {
    projectStudent,
    syncLink,
    cleanupLink,
    syncStudentsForClass,
    backfillAll,
    provisionStudentAccount,
    _private: {
      buildAttendanceSummary,
      buildLearningPath,
      buildStudentView,
      normalizeSessionForView,
    },
  };
}

function buildStudentView({ bundle, attendanceSummary, learningPath, wallet, rewards, link, familyId }) {
  const student = bundle.student || {};
  const enrollment = bundle.activeEnrollment || {};
  const currentClass = bundle.currentClass || {};
  const teacher = bundle.teacher || {};
  const nextSession = selectNextSession(bundle.sessions, bundle);
  const tuition = buildTuitionSummary(bundle.tuitionRecords);

  return {
    studentId: bundle.studentId,
    studentCode: cleanString(student.studentCode || student.student_code || student.id || bundle.studentId),
    studentName: cleanString(student.fullName || student.full_name || student.name || enrollment.student_name || enrollment.studentName || bundle.studentId),
    familyId: familyId || null,
    parentUserId: cleanString(link?.parentUserId) || null,
    currentEnrollmentId: cleanString(enrollment.id || enrollment.enrollmentId || enrollment.enrollment_id) || null,
    currentClassName: cleanString(enrollment.class_name || enrollment.className || currentClass.name || student.class_name),
    teacherName: cleanString(currentClass.teacher_name || currentClass.teacherName || teacher.name),
    courseName: cleanString(enrollment.courseName || enrollment.course_name || currentClass.course_name || currentClass.name),
    progressPercent: learningPath.progressPercent,
    totalSessions: attendanceSummary.totalSessions,
    countedSessions: attendanceSummary.countedSessions,
    remainingSessions: attendanceSummary.remainingSessions,
    makeupSessions: attendanceSummary.makeupSessions,
    nextSession,
    tuition,
    renewal: buildRenewalSummary(attendanceSummary, tuition, enrollment),
    vouchers: wallet,
    rewards,
    sourceTenantId: bundle.tenantId,
    updatedAt: FieldValue.serverTimestamp(),
  };
}

function buildAttendanceSummary(bundle) {
  const records = bundle.attendanceRecords || [];
  let present = 0;
  let late = 0;
  let absent = 0;
  let excused = 0;
  let cancelled = 0;
  let countedSessions = 0;
  let notCountedSessions = 0;
  let makeupRequired = 0;

  for (const record of records) {
    const status = cleanString(record.status).toLowerCase();
    const billingImpact = cleanString(record.billingImpact || record.billing_impact).toLowerCase();

    if (status === 'present') present += 1;
    if (status === 'late') late += 1;
    if (status === 'absent') absent += 1;
    if (status === 'excused') excused += 1;
    if (status === 'cancelled') cancelled += 1;

    if (billingImpact === 'counted' || (!billingImpact && COUNTED_ATTENDANCE_STATUSES.has(status))) {
      countedSessions += 1;
    } else if (billingImpact === 'makeup_required') {
      makeupRequired += 1;
      notCountedSessions += 1;
    } else if (billingImpact === 'not_counted' || NOT_COUNTED_ATTENDANCE_STATUSES.has(status)) {
      notCountedSessions += 1;
    }
  }

  const enrollment = bundle.activeEnrollment || {};
  const student = bundle.student || {};
  const explicitMakeup = toNumber(
    enrollment.makeupSessions ?? enrollment.makeup_sessions ?? student.makeupSessions ?? student.makeup_sessions,
  );
  const deductedSessions = toNumber(enrollment.deductedSessions ?? enrollment.deducted_sessions ?? student.deductedSessions ?? student.deducted_sessions);
  const totalSessions = resolveTotalSessions(bundle);
  const makeupSessions = explicitMakeup + makeupRequired;
  const remainingSessions = Math.max(0, totalSessions - countedSessions + explicitMakeup - deductedSessions);

  return {
    studentId: bundle.studentId,
    present,
    late,
    absent,
    excused,
    cancelled,
    totalSessions,
    countedSessions,
    notCountedSessions,
    makeupSessions,
    remainingSessions,
    sourceTenantId: bundle.tenantId,
    updatedAt: FieldValue.serverTimestamp(),
  };
}

function buildLearningPath(bundle) {
  const enrollment = bundle.activeEnrollment || {};
  const student = bundle.student || {};
  const latestProgress = selectLatestRecord(bundle.progressRecords || []);
  const milestones = bundle.milestoneRecords || [];
  const completedMilestones = milestones.filter((item) => cleanString(item.status) === 'completed' || item.completedAt || item.completed_at).length;
  const totalMilestones = milestones.length || toNumber(latestProgress?.totalMilestones ?? latestProgress?.total_milestones);
  const progressPercent = clampPercent(
    latestProgress?.progressPercent
      ?? latestProgress?.progress_percent
      ?? student.progressPercent
      ?? student.progress_percent
      ?? (totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0),
  );

  return {
    studentId: bundle.studentId,
    currentLevel: cleanString(latestProgress?.currentLevel || latestProgress?.current_level || enrollment.currentLevel || enrollment.current_level || student.currentLevel || student.level || 'Đang cập nhật'),
    currentCourseId: cleanString(enrollment.courseId || enrollment.course_id || latestProgress?.currentCourseId || latestProgress?.current_course_id) || null,
    currentEnrollmentId: cleanString(enrollment.id || enrollment.enrollmentId || enrollment.enrollment_id) || null,
    progressPercent,
    completedMilestones: completedMilestones || toNumber(latestProgress?.completedMilestones ?? latestProgress?.completed_milestones),
    totalMilestones,
    nextSuggestedCourseId: cleanString(latestProgress?.nextSuggestedCourseId || latestProgress?.next_suggested_course_id || enrollment.nextSuggestedCourseId || enrollment.next_suggested_course_id) || null,
    lastTeacherComment: cleanString(latestProgress?.lastTeacherComment || latestProgress?.teacher_comment || latestProgress?.comment || student.lastTeacherComment) || null,
    sourceTenantId: bundle.tenantId,
    updatedAt: FieldValue.serverTimestamp(),
  };
}

function buildTuitionSummary(records) {
  let amountDue = 0;
  let paidAmount = 0;
  let hasOverdue = false;
  let hasPartial = false;
  let hasUnpaid = false;
  let latestPaymentAt = null;
  let dueDate = null;
  const now = new Date();

  for (const record of records || []) {
    const status = cleanString(record.status).toLowerCase();
    const remaining = firstNumber([
      record.amountDue,
      record.amount_due,
      record.remainingAmount,
      record.remaining_amount,
      record.debt_amount,
      record.balance,
    ]);
    const paid = firstNumber([record.paidAmount, record.paid_amount, record.amount_paid]);
    const total = firstNumber([record.totalAmount, record.total_amount, record.amount, record.fee]);
    const recordDue = remaining !== null ? remaining : Math.max(0, (total || 0) - (paid || 0));
    const recordDueDate = toDate(record.dueDate || record.due_date || record.payment_due_date);
    const paymentAt = toDate(record.lastPaymentAt || record.last_payment_at || record.paid_at || record.payment_date);

    amountDue += Math.max(0, recordDue || 0);
    paidAmount += Math.max(0, paid || 0);
    if (paymentAt && (!latestPaymentAt || paymentAt > latestPaymentAt)) latestPaymentAt = paymentAt;
    if (recordDueDate && (!dueDate || recordDueDate < dueDate)) dueDate = recordDueDate;

    if (status === 'overdue' || (recordDue > 0 && recordDueDate && recordDueDate < now)) hasOverdue = true;
    else if (status === 'partial' || (recordDue > 0 && paid > 0)) hasPartial = true;
    else if (status === 'unpaid' || recordDue > 0) hasUnpaid = true;
  }

  const status = hasOverdue ? 'overdue' : hasPartial ? 'partial' : hasUnpaid ? 'unpaid' : 'paid';
  return {
    status,
    amountDue,
    dueDate: dueDate ? dueDate.toISOString() : null,
    lastPaymentAt: latestPaymentAt ? latestPaymentAt.toISOString() : null,
    nextAction: status === 'paid' ? 'none' : status === 'overdue' ? 'contact_staff' : 'pay_tuition',
  };
}

function buildRenewalSummary(attendanceSummary, tuition, enrollment) {
  let reason = '';
  let shouldRemind = false;

  if (attendanceSummary.remainingSessions <= 4 && attendanceSummary.totalSessions > 0) {
    reason = 'remaining_sessions_low';
    shouldRemind = true;
  }
  if (tuition.status === 'overdue') {
    reason = 'tuition_overdue';
    shouldRemind = true;
  }

  return {
    shouldRemind,
    reason,
    suggestedCourseName: cleanString(enrollment.nextSuggestedCourseName || enrollment.next_suggested_course_name || enrollment.nextCourseName || enrollment.next_course_name) || null,
  };
}

function normalizeSessionForView(session, bundle) {
  const attendance = (bundle.attendanceRecords || []).find((record) => {
    const sessionId = cleanString(record.session_id || record.sessionId);
    return sessionId && sessionId === cleanString(session.id || session.sessionId || session.session_id);
  });

  return {
    sessionId: cleanString(session.id || session.sessionId || session.session_id),
    studentId: bundle.studentId,
    enrollmentId: cleanString(bundle.activeEnrollment?.id || bundle.activeEnrollment?.enrollmentId || bundle.activeEnrollment?.enrollment_id) || null,
    classId: cleanString(session.class_id || session.classId || bundle.currentClass?.id),
    className: cleanString(session.class_name || session.className || bundle.currentClass?.name),
    teacherName: cleanString(session.teacher_name || session.teacherName || bundle.currentClass?.teacher_name || bundle.teacher?.name),
    roomName: cleanString(session.room_name || session.roomName || session.room || bundle.currentClass?.room_name),
    startTime: toIso(session.startTime || session.start_time || session.date),
    endTime: toIso(session.endTime || session.end_time || session.date),
    status: normalizeSessionStatus(session),
    attendanceStatus: cleanString(attendance?.status) || null,
    noteForFamily: cleanString(session.noteForFamily || session.note_for_family || session.note) || null,
    sourceTenantId: bundle.tenantId,
  };
}

function selectNextSession(sessions, bundle) {
  const now = new Date();
  const next = (sessions || [])
    .map((session) => normalizeSessionForView(session, bundle))
    .filter((session) => {
      const start = toDate(session.startTime);
      return start && start >= now && session.status !== 'cancelled';
    })
    .sort((a, b) => compareDates(a.startTime, b.startTime))[0];

  if (!next) return null;
  return {
    startTime: next.startTime,
    roomName: next.roomName,
    teacherName: next.teacherName,
  };
}

function selectCurrentEnrollment(enrollments, student) {
  const active = (enrollments || [])
    .filter((item) => ACTIVE_ENROLLMENT_STATUSES.has(cleanString(item.status).toLowerCase()))
    .sort((a, b) => compareDates(b.start_date || b.startDate || b.created_at || b.createdAt, a.start_date || a.startDate || a.created_at || a.createdAt));

  if (active[0]) return active[0];

  const classId = cleanString(student.class_id || student.classId);
  if (classId) {
    return (enrollments || []).find((item) => getClassId(item) === classId) || {};
  }

  return (enrollments || [])[0] || {};
}

function selectLatestRecord(records) {
  return [...(records || [])].sort((a, b) => compareDates(
    b.updated_at || b.updatedAt || b.created_at || b.createdAt || b.completedAt,
    a.updated_at || a.updatedAt || a.created_at || a.createdAt || a.completedAt,
  ))[0] || null;
}

function resolveTotalSessions(bundle) {
  const enrollment = bundle.activeEnrollment || {};
  const student = bundle.student || {};
  const currentClass = bundle.currentClass || {};
  return firstNumber([
    enrollment.totalSessions,
    enrollment.total_sessions,
    enrollment.sessions,
    student.totalSessions,
    student.total_sessions,
    currentClass.totalSessions,
    currentClass.total_sessions,
    currentClass.session_count,
  ]) || 0;
}

function resolveStudentUserId(student, links) {
  return cleanString(
    student.studentUserId
      || student.student_user_id
      || student.authUid
      || student.auth_uid
      || student.userId
      || student.user_id
      || (links || []).find((link) => link.studentUserId || link.student_user_id)?.studentUserId
      || (links || []).find((link) => link.student_user_id)?.student_user_id,
  );
}

function normalizeVoucherStatus(voucher) {
  const status = cleanString(voucher.status || 'available').toLowerCase();
  const validTo = toDate(voucher.validTo || voucher.valid_to);
  if (validTo && validTo < new Date()) return 'expired';
  if (['available', 'reserved', 'used', 'expired'].includes(status)) return status;
  return 'available';
}

function normalizeVoucherSource(source) {
  const value = cleanString(source).toLowerCase();
  if (['campaign', 'referral', 're_enrollment', 'gift'].includes(value)) return value;
  return 'campaign';
}

function normalizeSessionStatus(session) {
  const status = cleanString(session.status).toLowerCase();
  if (status === 'cancelled' || status === 'completed') return status;
  const start = toDate(session.startTime || session.start_time || session.date);
  if (start && start < new Date()) return 'completed';
  return 'upcoming';
}

function normalizeFamilyId(link) {
  return cleanString(link?.familyId || link?.family_id || link?.parentUserId);
}

function getStudentId(data) {
  return cleanString(data?.studentId || data?.student_id || data?.id);
}

function getClassId(data) {
  return cleanString(data?.classId || data?.class_id);
}

function cleanString(value) {
  return String(value ?? '').trim();
}

function cleanId(value) {
  return cleanString(value).replace(/[^\w.-]+/g, '_').slice(0, 140);
}

function unique(values) {
  return Array.from(new Set(values.map(cleanString).filter(Boolean)));
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function firstNumber(values) {
  for (const value of values) {
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function compareDates(a, b) {
  const da = toDate(a);
  const db = toDate(b);
  return (da ? da.getTime() : 0) - (db ? db.getTime() : 0);
}

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === 'function') {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toIso(value) {
  const date = toDate(value);
  return date ? date.toISOString() : cleanString(value);
}

function stripUndefined(value) {
  if (value === undefined) return null;
  if (value === null) return null;
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (typeof value === 'object' && value.constructor === Object) {
    const result = {};
    Object.entries(value).forEach(([key, entry]) => {
      if (entry !== undefined) result[key] = stripUndefined(entry);
    });
    return result;
  }
  return value;
}

async function getDocData(ref) {
  const snap = await ref.get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

async function deleteSubcollection(collectionRef, batchSize = 400) {
  while (true) {
    const snap = await collectionRef.limit(batchSize).get();
    if (snap.empty) return;
    const batch = collectionRef.firestore.batch();
    snap.docs.forEach((item) => batch.delete(item.ref));
    await batch.commit();
  }
}

module.exports = {
  createLearningCareProjector,
  buildAttendanceSummary,
  buildLearningPath,
  buildStudentView,
};
