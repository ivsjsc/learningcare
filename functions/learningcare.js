/**
 * CenterCare by IVS – Copyright © 2026 IVS JSC
 * All rights reserved. Unauthorized copying, modification, or distribution prohibited.
 * File: learningcare.js
 * Module: Cloud Functions – LearningCare Account Provisioning
 * Version: v2.0.1
 *
 * All functions in this file are callable from CenterCare admin frontend.
 * They provision Firebase Auth users, manage parentStudentLinks,
 * sync custom claims, and backfill LearningCare materialized views.
 *
 * Security: Only OWNER / ADMIN / STAFF may invoke these functions.
 * parentStudentLinks and materialized views are server-owned (Admin SDK).
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const {
  generateLearningCareStudentEmail,
  generateLearningCareStudentLoginCode,
  parseLearningCareStudentEmail,
} = require('./learningCareAccount.cjs');

const REGION = 'asia-southeast1';
const ALLOWED_ROLES = ['admin', 'staff', 'owner'];
const LINK_PERMISSION_KEYS = [
  'canViewSchedule',
  'canViewTuition',
  'canViewRemainingSessions',
  'canViewAttendance',
  'canViewVouchers',
  'canViewTeacherNotes',
];

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function generateTemporaryPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digit = '23456789';
  const special = '!@#$%&*';
  const all = upper + lower + digit + special;
  let pw = '';
  pw += upper[Math.floor(Math.random() * upper.length)];
  pw += lower[Math.floor(Math.random() * lower.length)];
  pw += digit[Math.floor(Math.random() * digit.length)];
  pw += special[Math.floor(Math.random() * special.length)];
  for (let i = 4; i < 12; i++) {
    pw += all[Math.floor(Math.random() * all.length)];
  }
  return pw.split('').sort(() => Math.random() - 0.5).join('');
}

function normalizeClaimRole(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeClaimPermissions(value) {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(Boolean);
  }
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => String(key).trim())
      .filter(Boolean);
  }
  return [];
}

function hasPermissionClaim(token, permission) {
  const permissions = normalizeClaimPermissions(token?.permissions);
  return permissions.includes('*') || permissions.includes(permission);
}

async function getLearningCareAccountRecord(db, uid) {
  const accountSnap = await db.collection('learningCareAccounts').doc(uid).get().catch(() => null);
  return accountSnap && accountSnap.exists ? accountSnap.data() || {} : null;
}

function resolveEffectiveStaffRole(token = {}) {
  const role = normalizeClaimRole(token.role);
  const learningCareRole = normalizeClaimRole(token.learningCareRole);

  if (ALLOWED_ROLES.includes(role)) return role;
  if (ALLOWED_ROLES.includes(learningCareRole)) return learningCareRole;
  return learningCareRole || role || '';
}

function canSelfSyncLearningCareClaims(request, uid) {
  if (!request.auth || request.auth.uid !== uid) return false;
  return resolveSelfSyncLearningCareRole(request, uid)
    .then(role => Boolean(role))
    .catch(() => false);
}

async function resolveSelfSyncLearningCareRole(request, uid, db = getFirestore()) {
  if (!request.auth || request.auth.uid !== uid) return null;

  const token = request.auth.token || {};
  const effectiveRole = resolveEffectiveStaffRole(token);
  if (ALLOWED_ROLES.includes(effectiveRole)) return effectiveRole;

  if (['parent', 'student'].includes(normalizeClaimRole(token.learningCareRole))) return null;
  if (['parent', 'student'].includes(normalizeClaimRole(token.role))) return null;

  const account = await getLearningCareAccountRecord(db, uid);
  const accountRole = normalizeClaimRole(account?.role || account?.learningCareRole);
  const accountIsActive = account
    && account.status !== 'locked'
    && account.dashboardAccess !== false
    && account.claimsValid !== false;

  if (accountIsActive && ALLOWED_ROLES.includes(accountRole)) {
    return accountRole;
  }

  if (hasPermissionClaim(token, 'admin.manage')) {
    return accountIsActive && ALLOWED_ROLES.includes(accountRole) ? accountRole : 'staff';
  }

  return null;
}

function assertStaff(context) {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const role = resolveEffectiveStaffRole(context.auth.token || {});
  if (!ALLOWED_ROLES.includes(role)) {
    throw new HttpsError('permission-denied', 'Only OWNER/ADMIN/STAFF may perform this action.');
  }
}

async function writeAuditLog(db, { actorUid, actorName, action, targetUid, studentId, familyId, tenantId, details }) {
  await db.collection('learningCareAuditLogs').add({
    actorUid,
    actorName: actorName || null,
    action,
    targetUid: targetUid || null,
    studentId: studentId || null,
    familyId: familyId || null,
    tenantId: tenantId || null,
    details: details || null,
    timestamp: FieldValue.serverTimestamp(),
  });
}

/**
 * Find a Firebase Auth user by email. Returns null when not found.
 */
async function findUserByEmail(auth, email) {
  try {
    return await auth.getUserByEmail(email);
  } catch {
    return null;
  }
}

function resolveStudentLoginCode(studentId, studentData = {}) {
  return generateLearningCareStudentLoginCode(
    studentData.studentCode
      || studentData.student_code
      || studentData.StudentID
      || studentData.studentId
      || studentData.code
      || studentData.id
      || studentId,
  );
}

async function resolveTenantCode(db, tenantId, explicitTenantCode) {
  if (explicitTenantCode) {
    return explicitTenantCode;
  }

  const tenantDoc = await db.collection('tenants').doc(tenantId).get().catch(() => null);
  const tenantData = tenantDoc && tenantDoc.exists ? tenantDoc.data() : null;
  return tenantData?.code || tenantData?.tenantCode || tenantData?.slug || tenantId;
}

function toDateString(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (typeof value.seconds === 'number') return new Date(value.seconds * 1000).toISOString();
  return String(value);
}

function normalizeStoredLinkPermissions(rawPermissions) {
  if (!rawPermissions || typeof rawPermissions !== 'object' || Array.isArray(rawPermissions)) return undefined;
  return {
    canViewSchedule: Boolean(rawPermissions.canViewSchedule),
    canViewTuition: Boolean(rawPermissions.canViewTuition),
    canViewRemainingSessions: Boolean(rawPermissions.canViewRemainingSessions),
    canViewAttendance: Boolean(rawPermissions.canViewAttendance),
    canViewVouchers: Boolean(rawPermissions.canViewVouchers ?? rawPermissions.canViewVoucher),
    canViewTeacherNotes: Boolean(rawPermissions.canViewTeacherNotes),
  };
}

function validateLinkPermissions(rawPermissions) {
  if (!rawPermissions || typeof rawPermissions !== 'object' || Array.isArray(rawPermissions)) {
    throw new HttpsError('invalid-argument', 'permissions is required and must be an object.');
  }

  const keys = Object.keys(rawPermissions);
  const missingKeys = LINK_PERMISSION_KEYS.filter(key => !keys.includes(key));
  const extraKeys = keys.filter(key => !LINK_PERMISSION_KEYS.includes(key));

  if (missingKeys.length > 0) {
    throw new HttpsError('invalid-argument', `permissions is missing required keys: ${missingKeys.join(', ')}.`);
  }
  if (extraKeys.length > 0) {
    throw new HttpsError('invalid-argument', `permissions contains unsupported keys: ${extraKeys.join(', ')}.`);
  }

  const normalized = {};
  for (const key of LINK_PERMISSION_KEYS) {
    if (typeof rawPermissions[key] !== 'boolean') {
      throw new HttpsError('invalid-argument', `permissions.${key} must be a boolean.`);
    }
    normalized[key] = rawPermissions[key];
  }
  return normalized;
}

async function syncLearningCareMirrorDocs(db, authUser, payload) {
  await db.collection('learningCareAccounts').doc(authUser.uid).set({
    uid: authUser.uid,
    ...payload,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

/**
 * Build the full set of LearningCare custom claims for a PARENT user.
 */
function buildParentClaims(userDoc, linkedStudentIds, familyId) {
  const existing = userDoc.customClaims || {};
  return {
    ...existing,
    learningCareRole: 'PARENT',
    familyId: familyId || null,
    studentIds: linkedStudentIds || [],
  };
}

/**
 * Build the full set of LearningCare custom claims for a STUDENT user.
 */
function buildStudentClaims(userDoc, studentId, tenantId, tenantCode) {
  const existing = userDoc.customClaims || {};
  return {
    ...existing,
    learningCareRole: 'STUDENT',
    role: 'STUDENT',
    studentId,
    studentIds: [studentId],
    tenantId: tenantId || null,
    tenantCode: tenantCode || existing.tenantCode || null,
  };
}

/* ------------------------------------------------------------------ */
/*  1. createOrLinkLearningCareParent                                 */
/* ------------------------------------------------------------------ */

exports.createOrLinkLearningCareParent = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId, parentEmail, parentDisplayName, relationship } = request.data;
  if (!studentId || !parentEmail) {
    throw new HttpsError('invalid-argument', 'studentId and parentEmail are required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;

  // 1. Ensure student exists in the owner's sub-collection
  //    Students live under users/{ownerUid}/students/{studentId}
  //    We need to find the owner uid.  The caller's uid is the tenant/owner.
  const tenantId = actorUid;
  const studentRef = db.collection('users').doc(tenantId).collection('students').doc(studentId);
  const studentSnap = await studentRef.get();
  if (!studentSnap.exists) {
    throw new HttpsError('not-found', `Student ${studentId} not found.`);
  }
  const studentData = studentSnap.data();

  // 2. Find or create Firebase Auth user for the parent
  let parentUser = await findUserByEmail(auth, parentEmail);
  let created = false;

  if (!parentUser) {
    parentUser = await auth.createUser({
      email: parentEmail,
      displayName: parentDisplayName || parentEmail,
      emailVerified: false,
    });
    created = true;

    // Create a minimal user doc so the parent can log in to LearningCare
    await db.collection('users').doc(parentUser.uid).set({
      uid: parentUser.uid,
      email: parentEmail,
      displayName: parentDisplayName || parentEmail,
      role: 'parent',
      learningCareRole: 'PARENT',
      status: 'pending_activation',
      sourceTenantId: tenantId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  // 3. Create / update the family document (keyed by parent uid)
  const familyId = parentUser.uid;
  const familyRef = db.collection('families').doc(familyId);
  await familyRef.set({
    familyId,
    parentUserId: parentUser.uid,
    parentEmail,
    parentDisplayName: parentDisplayName || parentEmail,
    sourceTenantId: tenantId,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  // 4. Create / upsert parentStudentLink
  const linkId = `${parentUser.uid}_${studentId}`;
  const linkRef = db.collection('parentStudentLinks').doc(linkId);
  await linkRef.set({
    id: linkId,
    parentUserId: parentUser.uid,
    parentEmail,
    parentDisplayName: parentDisplayName || parentEmail,
    studentId,
    studentName: studentData.name || studentId,
    familyId,
    relationship: relationship || 'guardian',
    status: 'active',
    sourceTenantId: tenantId,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    activatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  // 5. Sync PARENT custom claims from all active links
  const existingUser = await auth.getUser(parentUser.uid);
  const activeLinksSnap = await db.collection('parentStudentLinks')
    .where('parentUserId', '==', parentUser.uid)
    .where('status', '==', 'active')
    .get();
  const linkedStudentIds = activeLinksSnap.docs
    .map(doc => doc.data().studentId)
    .filter(Boolean);
  const claims = buildParentClaims(existingUser, linkedStudentIds, familyId);
  await auth.setCustomUserClaims(parentUser.uid, claims);

  await db.collection('parentProfiles').doc(parentUser.uid).set({
    uid: parentUser.uid,
    email: parentEmail,
    displayName: parentDisplayName || parentEmail,
    familyId,
    sourceTenantId: tenantId,
    status: 'active',
    linkedStudentIds,
    claimsValid: true,
    dashboardAccess: true,
    updatedAt: FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await syncLearningCareMirrorDocs(db, parentUser, {
    role: 'PARENT',
    email: parentEmail,
    displayName: parentDisplayName || parentEmail,
    familyId,
    sourceTenantId: tenantId,
    status: 'active',
    linkedStudentIds,
    claimsValid: true,
    dashboardAccess: true,
    lastClaimsSyncAt: FieldValue.serverTimestamp(),
  });

  // 6. Backfill familyStudentViews for this parent+student
  await db.collection('familyStudentViews').doc(familyId)
    .collection('students').doc(studentId).set({
      studentId,
      studentCode: studentData.studentCode || studentData.student_code || studentId,
      studentName: studentData.name || studentId,
      familyId,
      sourceTenantId: tenantId,
      permissions: null,
      permissionsUpdatedAt: null,
      permissionsUpdatedBy: null,
      classId: studentData.class_id || null,
      className: studentData.class_name || null,
      status: studentData.status || 'active',
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

  // 7. Audit log
  await writeAuditLog(db, {
    actorUid,
    action: 'create_parent',
    targetUid: parentUser.uid,
    studentId,
    familyId,
    tenantId,
    details: { created, parentEmail },
  });

  return {
    success: true,
    message: created ? 'Parent account created and linked.' : 'Parent account linked.',
    data: { parentUid: parentUser.uid, linkId, familyId, created },
  };
});

/* ------------------------------------------------------------------ */
/*  2. createOrLinkLearningCareStudent                                */
/* ------------------------------------------------------------------ */

exports.createOrLinkLearningCareStudent = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId, tenantCode } = request.data;
  if (!studentId) {
    throw new HttpsError('invalid-argument', 'studentId is required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;
  const tenantId = actorUid;

  const resolvedTenantCode = await resolveTenantCode(db, tenantId, tenantCode);

  // 1. Load student
  const studentRef = db.collection('users').doc(tenantId).collection('students').doc(studentId);
  const studentSnap = await studentRef.get();
  if (!studentSnap.exists) {
    throw new HttpsError('not-found', `Student ${studentId} not found.`);
  }
  const studentData = studentSnap.data();

  // 2. Generate deterministic login email
  const loginCode = resolveStudentLoginCode(studentId, studentData);
  const loginEmail = generateLearningCareStudentEmail({
    tenantCode: resolvedTenantCode,
    tenantId,
    studentCode: loginCode,
  });

  // 3. Find or create Auth user
  let studentUser = await findUserByEmail(auth, loginEmail);
  let created = false;
  let tempPassword = null;

  if (!studentUser) {
    tempPassword = generateTemporaryPassword();
    studentUser = await auth.createUser({
      email: loginEmail,
      displayName: studentData.name || studentId,
      emailVerified: false,
      password: tempPassword,
    });
    created = true;
  }

  // 4. Set/update custom claims
  const existingUser = await auth.getUser(studentUser.uid);
  const claims = buildStudentClaims(existingUser, studentId, tenantId, resolvedTenantCode);
  await auth.setCustomUserClaims(studentUser.uid, claims);

  // 5. Save learningCareAccount subdocument to student record
  const now = FieldValue.serverTimestamp();
  const learningCareAccount = {
    enabled: true,
    authUid: studentUser.uid,
    loginCode,
    loginEmail,
    tenantId,
    tenantCode: resolvedTenantCode,
    role: 'STUDENT',
    status: 'active',
    forcePasswordChange: created,
    lastClaimsSyncAt: now,
    updatedAt: now,
  };
  if (created) {
    learningCareAccount.createdAt = now;
  }

  await studentRef.update({
    learningCareAccount,
    studentUserId: studentUser.uid,
    userUid: studentUser.uid,
    updatedAt: now,
  });

  // 6. Backfill studentSelfViews
  await db.collection('studentSelfViews').doc(studentUser.uid).set({
    studentId,
    studentName: studentData.name || studentId,
    sourceTenantId: tenantId,
    classId: studentData.class_id || null,
    className: studentData.class_name || null,
    status: studentData.status || 'active',
    studentCode: loginCode,
    loginEmail,
    updatedAt: now,
  }, { merge: true });

  // 7. Backfill studentAttendanceSummaries stub
  await db.collection('studentAttendanceSummaries').doc(studentId).set({
    studentId,
    sourceTenantId: tenantId,
    studentName: studentData.name || studentId,
    updatedAt: now,
  }, { merge: true });

  // 8. Backfill studentLearningPaths stub
  await db.collection('studentLearningPaths').doc(studentId).set({
    studentId,
    sourceTenantId: tenantId,
    studentName: studentData.name || studentId,
    updatedAt: now,
  }, { merge: true });

  // 9. Backfill studentScheduleViews stub
  await db.collection('studentScheduleViews').doc(studentId).set({
    studentId,
    sourceTenantId: tenantId,
    studentName: studentData.name || studentId,
    updatedAt: now,
  }, { merge: true });

  // 10. Update familyStudentViews through parentStudentLinks. This avoids a
  // collection-group composite index on familyStudentViews/{familyId}/students.
  const linkedFamiliesSnap = await db.collection('parentStudentLinks')
    .where('studentId', '==', studentId)
    .get();
  const batch = db.batch();
  let familyViewUpdates = 0;
  linkedFamiliesSnap.forEach(doc => {
    const link = doc.data() || {};
    if (link.sourceTenantId && link.sourceTenantId !== tenantId) return;
    const familyId = link.familyId || link.parentUserId;
    if (!familyId) return;
    const viewRef = db.collection('familyStudentViews').doc(familyId)
      .collection('students').doc(studentId);
    batch.set(viewRef, {
      studentId,
      studentCode: studentData.studentCode || studentData.student_code || studentId,
      studentName: studentData.name || studentId,
      familyId,
      sourceTenantId: tenantId,
      classId: studentData.class_id || null,
      className: studentData.class_name || null,
      status: studentData.status || 'active',
      updatedAt: now,
    }, { merge: true });
    familyViewUpdates++;
  });
  if (familyViewUpdates > 0) {
    await batch.commit();
  }

  await db.collection('studentProfiles').doc(studentUser.uid).set({
    uid: studentUser.uid,
    studentId,
    studentName: studentData.name || studentId,
    email: studentData.email || null,
    phone: studentData.phone || null,
    classId: studentData.class_id || null,
    className: studentData.class_name || null,
    tenantId,
    tenantCode: resolvedTenantCode,
    loginEmail,
    loginCode,
    status: 'active',
    claimsValid: true,
    dashboardAccess: true,
    authEnabled: true,
    updatedAt: FieldValue.serverTimestamp(),
    createdAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await syncLearningCareMirrorDocs(db, studentUser, {
    role: 'STUDENT',
    studentId,
    studentName: studentData.name || studentId,
    email: studentData.email || null,
    phone: studentData.phone || null,
    classId: studentData.class_id || null,
    className: studentData.class_name || null,
    tenantId,
    tenantCode: resolvedTenantCode,
    loginEmail,
    loginCode,
    status: 'active',
    claimsValid: true,
    dashboardAccess: true,
    authEnabled: true,
    lastClaimsSyncAt: now,
  });

  // 11. Audit log
  await writeAuditLog(db, {
    actorUid,
    action: 'create_student',
    targetUid: studentUser.uid,
    studentId,
    tenantId,
    details: { created, loginEmail, loginCode },
  });

  return {
    success: true,
    message: created ? 'Student account created and activated.' : 'Student account linked.',
    data: {
      studentUid: studentUser.uid,
      loginCode,
      loginEmail,
      created,
      tempPassword: created ? tempPassword : undefined,
    },
  };
});

/* ------------------------------------------------------------------ */
/*  3. activateParentStudentLink                                      */
/* ------------------------------------------------------------------ */

exports.activateParentStudentLink = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { parentUid, studentId } = request.data;
  if (!parentUid || !studentId) {
    throw new HttpsError('invalid-argument', 'parentUid and studentId are required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;

  const linkId = `${parentUid}_${studentId}`;
  const linkRef = db.collection('parentStudentLinks').doc(linkId);
  const linkSnap = await linkRef.get();
  if (!linkSnap.exists) {
    throw new HttpsError('not-found', `Link ${linkId} does not exist. Create it first.`);
  }

  await linkRef.update({
    status: 'active',
    updatedAt: FieldValue.serverTimestamp(),
    activatedAt: FieldValue.serverTimestamp(),
    deactivatedAt: FieldValue.delete(),
  });

  // Re-sync parent claims to include this studentId
  const parentUser = await auth.getUser(parentUid);
  const existingClaims = parentUser.customClaims || {};
  const currentStudentIds = Array.isArray(existingClaims.studentIds) ? existingClaims.studentIds : [];
  if (!currentStudentIds.includes(studentId)) {
    currentStudentIds.push(studentId);
  }
  const updatedClaims = { ...existingClaims, studentIds: currentStudentIds, learningCareRole: 'PARENT' };
  await auth.setCustomUserClaims(parentUid, updatedClaims);

  await db.collection('parentProfiles').doc(parentUid).set({
    uid: parentUid,
    linkedStudentIds: currentStudentIds,
    status: 'active',
    claimsValid: true,
    dashboardAccess: true,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await syncLearningCareMirrorDocs(db, parentUser, {
    role: 'PARENT',
    status: 'active',
    linkedStudentIds: currentStudentIds,
    claimsValid: true,
    dashboardAccess: true,
    lastClaimsSyncAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog(db, {
    actorUid,
    action: 'activate_link',
    targetUid: parentUid,
    studentId,
    details: { linkId },
  });

  return { success: true, message: 'Parent-student link activated.' };
});

/* ------------------------------------------------------------------ */
/*  4. deactivateParentStudentLink                                    */
/* ------------------------------------------------------------------ */

exports.deactivateParentStudentLink = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { parentUid, studentId } = request.data;
  if (!parentUid || !studentId) {
    throw new HttpsError('invalid-argument', 'parentUid and studentId are required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;

  const linkId = `${parentUid}_${studentId}`;
  const linkRef = db.collection('parentStudentLinks').doc(linkId);
  const linkSnap = await linkRef.get();
  if (!linkSnap.exists) {
    throw new HttpsError('not-found', `Link ${linkId} does not exist.`);
  }

  await linkRef.update({
    status: 'inactive',
    updatedAt: FieldValue.serverTimestamp(),
    deactivatedAt: FieldValue.serverTimestamp(),
  });

  // Remove studentId from parent claims
  const parentUser = await auth.getUser(parentUid);
  const existingClaims = parentUser.customClaims || {};
  const currentStudentIds = (Array.isArray(existingClaims.studentIds) ? existingClaims.studentIds : [])
    .filter(id => id !== studentId);
  const updatedClaims = { ...existingClaims, studentIds: currentStudentIds, learningCareRole: 'PARENT' };
  await auth.setCustomUserClaims(parentUid, updatedClaims);

  await db.collection('parentProfiles').doc(parentUid).set({
    uid: parentUid,
    linkedStudentIds: currentStudentIds,
    status: currentStudentIds.length > 0 ? 'active' : 'locked',
    claimsValid: true,
    dashboardAccess: currentStudentIds.length > 0,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await syncLearningCareMirrorDocs(db, parentUser, {
    role: 'PARENT',
    status: currentStudentIds.length > 0 ? 'active' : 'locked',
    linkedStudentIds: currentStudentIds,
    claimsValid: true,
    dashboardAccess: currentStudentIds.length > 0,
    lastClaimsSyncAt: FieldValue.serverTimestamp(),
  });

  // Remove familyStudentView for this parent+student
  const familyId = linkSnap.data().familyId || parentUid;
  await db.collection('familyStudentViews').doc(familyId)
    .collection('students').doc(studentId).delete().catch(() => {});

  await writeAuditLog(db, {
    actorUid,
    action: 'deactivate_link',
    targetUid: parentUid,
    studentId,
    familyId,
    details: { linkId },
  });

  return { success: true, message: 'Parent-student link deactivated. Parent will lose access after token refresh.' };
});

/* ------------------------------------------------------------------ */
/*  5. saveParentStudentLinkPermissions                               */
/* ------------------------------------------------------------------ */

exports.saveParentStudentLinkPermissions = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { linkId, permissions } = request.data || {};
  if (!linkId || typeof linkId !== 'string' || !linkId.trim()) {
    throw new HttpsError('invalid-argument', 'linkId is required.');
  }

  const db = getFirestore();
  const actorUid = request.auth.uid;
  const actorName = request.auth.token.name || request.auth.token.email || null;
  const normalizedPermissions = validateLinkPermissions(permissions);

  const cleanedLinkId = linkId.trim();
  const linkRef = db.collection('parentStudentLinks').doc(cleanedLinkId);
  const linkSnap = await linkRef.get();
  if (!linkSnap.exists) {
    throw new HttpsError('not-found', `Link ${cleanedLinkId} does not exist.`);
  }

  const linkData = linkSnap.data() || {};
  if (String(linkData.status || '').toLowerCase() !== 'active') {
    throw new HttpsError('failed-precondition', 'Link must be active before permissions can be saved.');
  }

  await linkRef.update({
    permissions: normalizedPermissions,
    permissionsUpdatedAt: FieldValue.serverTimestamp(),
    permissionsUpdatedBy: actorUid,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const familyId = linkData.familyId || linkData.parentUserId;
  await db.collection('familyStudentViews').doc(familyId)
    .collection('students').doc(linkData.studentId)
    .set({
      permissions: normalizedPermissions,
      permissionsUpdatedAt: FieldValue.serverTimestamp(),
      permissionsUpdatedBy: actorUid,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

  await db.collection('learningCareAccessLogs').add({
    actorUid,
    actorName,
    role: request.auth.token.role || null,
    action: 'update_link_permissions',
    targetUid: linkData.parentUserId || null,
    studentId: linkData.studentId || null,
    familyId: linkData.familyId || null,
    tenantId: linkData.sourceTenantId || null,
    result: 'success',
    details: {
      linkId: cleanedLinkId,
      permissions: normalizedPermissions,
      permissionsUpdatedBy: actorUid,
    },
    timestamp: FieldValue.serverTimestamp(),
  });

  await writeAuditLog(db, {
    actorUid,
    actorName,
    action: 'update_link_permissions',
    targetUid: linkData.parentUserId || null,
    studentId: linkData.studentId || null,
    familyId: linkData.familyId || null,
    tenantId: linkData.sourceTenantId || null,
    details: {
      linkId: cleanedLinkId,
      permissions: normalizedPermissions,
      permissionsUpdatedBy: actorUid,
    },
  });

  return {
    success: true,
    message: 'Link permissions saved successfully.',
    data: {
      linkId: cleanedLinkId,
      permissions: normalizedPermissions,
      permissionsUpdatedAt: new Date().toISOString(),
      permissionsUpdatedBy: actorUid,
    },
  };
});

/* ------------------------------------------------------------------ */
/*  5. resyncLearningCareClaims                                       */
/* ------------------------------------------------------------------ */

exports.resyncLearningCareClaims = onCall({ region: REGION }, async (request) => {
  const { uid } = request.data;
  if (!uid) {
    throw new HttpsError('invalid-argument', 'uid is required.');
  }

  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const actorUid = request.auth.uid;
  const isSelfSync = actorUid === uid;
  const db = getFirestore();
  const auth = getAuth();
  const accountRecord = isSelfSync ? await getLearningCareAccountRecord(db, uid) : null;
  const selfSyncRole = isSelfSync ? await resolveSelfSyncLearningCareRole(request, uid, db) : null;
  if (isSelfSync) {
    if (!selfSyncRole) {
      throw new HttpsError(
        'permission-denied',
        'Self-sync requires an OWNER/ADMIN/STAFF token or a token with admin.manage permission.',
      );
    }
  } else {
    assertStaff(request);
  }

  const userRecord = await auth.getUser(uid);
  const existingClaims = userRecord.customClaims || {};
  const role = normalizeClaimRole(existingClaims.learningCareRole);

  if (!role) {
    if (!isSelfSync) {
      throw new HttpsError('failed-precondition', 'User does not have a LearningCare role.');
    }

    const token = request.auth.token || {};
    const bootstrapRole = selfSyncRole || 'staff';
    const bootstrapPermissions = normalizeClaimPermissions(existingClaims.permissions).length > 0
      ? normalizeClaimPermissions(existingClaims.permissions)
      : normalizeClaimPermissions(token.permissions).length > 0
        ? normalizeClaimPermissions(token.permissions)
        : normalizeClaimPermissions(accountRecord?.permissions);
    const bootstrapClaims = {
      ...existingClaims,
      role: bootstrapRole,
      learningCareRole: bootstrapRole.toUpperCase(),
      permissions: bootstrapPermissions,
      campusId: existingClaims.campusId || token.campusId || accountRecord?.campusId || null,
      campusAccess: existingClaims.campusAccess || token.campusAccess || accountRecord?.campusAccess || null,
    };

    await auth.setCustomUserClaims(uid, bootstrapClaims);

    await syncLearningCareMirrorDocs(db, userRecord, {
      role: bootstrapRole.toUpperCase(),
      learningCareRole: bootstrapRole.toUpperCase(),
      permissions: bootstrapPermissions,
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      lastClaimsSyncAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog(db, {
      actorUid,
      action: 'sync_claims',
      targetUid: uid,
      details: { role: 'STAFF', selfSync: true, bootstrap: true },
    });

    return {
      success: true,
      message: 'Bootstrap staff claims resynced.',
      data: { role: 'STAFF', selfSync: true },
    };
  }

  if (role === 'parent') {
    // Rebuild studentIds from active parentStudentLinks
    const linksSnap = await db.collection('parentStudentLinks')
      .where('parentUserId', '==', uid)
      .where('status', '==', 'active')
      .get();
    const studentIds = linksSnap.docs.map(d => d.data().studentId);
    const familyId = existingClaims.familyId || uid;
    const claims = buildParentClaims(userRecord, studentIds, familyId);
    await auth.setCustomUserClaims(uid, claims);

    await db.collection('parentProfiles').doc(uid).set({
      uid,
      linkedStudentIds: studentIds,
      familyId,
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    await syncLearningCareMirrorDocs(db, userRecord, {
      role: 'PARENT',
      familyId,
      status: 'active',
      linkedStudentIds: studentIds,
      claimsValid: true,
      dashboardAccess: true,
      lastClaimsSyncAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog(db, {
      actorUid,
      action: 'sync_claims',
      targetUid: uid,
      details: { role, studentIds },
    });

    return { success: true, message: 'Parent claims resynced.', data: { studentIds } };
  }

  if (role === 'student') {
    const studentId = existingClaims.studentId;
    if (!studentId) {
      throw new HttpsError('failed-precondition', 'STUDENT user is missing studentId in claims.');
    }
    // Resolve tenantId from claims or student doc
    const tenantId = existingClaims.tenantId || null;
    const claims = buildStudentClaims(userRecord, studentId, tenantId, existingClaims.tenantCode || null);
    await auth.setCustomUserClaims(uid, claims);

    await db.collection('studentProfiles').doc(uid).set({
      uid,
      studentId,
      tenantId,
      tenantCode: existingClaims.tenantCode || null,
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    await syncLearningCareMirrorDocs(db, userRecord, {
      role: 'STUDENT',
      studentId,
      tenantId,
      tenantCode: existingClaims.tenantCode || null,
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      lastClaimsSyncAt: FieldValue.serverTimestamp(),
    });

    // Update lastClaimsSyncAt on the student record
    if (tenantId) {
      const studentRef = getFirestore().collection('users').doc(tenantId)
        .collection('students').doc(studentId);
      await studentRef.update({
        'learningCareAccount.lastClaimsSyncAt': FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }).catch(() => {});
    }

    await writeAuditLog(db, {
      actorUid,
      action: 'sync_claims',
      targetUid: uid,
      details: { role, studentId, tenantId },
    });

    return { success: true, message: 'Student claims resynced.', data: { studentId, tenantId } };
  }

  if (role === 'staff') {
    const userDoc = await db.collection('users').doc(uid).get().catch(() => null);
    const userData = userDoc && userDoc.exists ? userDoc.data() : {};
    const claims = {
      ...existingClaims,
      role: existingClaims.role || userData?.role || null,
      learningCareRole: 'STAFF',
      permissions: normalizeClaimPermissions(existingClaims.permissions).length > 0
        ? normalizeClaimPermissions(existingClaims.permissions)
        : normalizeClaimPermissions(userData?.permissions),
      campusId: existingClaims.campusId || userData?.campusId || null,
      campusAccess: existingClaims.campusAccess || userData?.campusAccess || null,
    };
    await auth.setCustomUserClaims(uid, claims);

    await syncLearningCareMirrorDocs(db, userRecord, {
      role: 'STAFF',
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      lastClaimsSyncAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog(db, {
      actorUid,
      action: 'sync_claims',
      targetUid: uid,
      details: { role: 'STAFF', selfSync: isSelfSync },
    });

    return { success: true, message: 'Staff claims resynced.', data: { selfSync: isSelfSync, role: 'STAFF' } };
  }

  if (role === 'admin') {
    const userDoc = await db.collection('users').doc(uid).get().catch(() => null);
    const userData = userDoc && userDoc.exists ? userDoc.data() : {};
    const claims = {
      ...existingClaims,
      role: 'admin',
      learningCareRole: 'ADMIN',
      permissions: normalizeClaimPermissions(existingClaims.permissions).length > 0
        ? normalizeClaimPermissions(existingClaims.permissions)
        : normalizeClaimPermissions(userData?.permissions),
      campusId: existingClaims.campusId || userData?.campusId || null,
      campusAccess: existingClaims.campusAccess || userData?.campusAccess || null,
    };
    await auth.setCustomUserClaims(uid, claims);

    await syncLearningCareMirrorDocs(db, userRecord, {
      role: 'ADMIN',
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      lastClaimsSyncAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog(db, {
      actorUid,
      action: 'sync_claims',
      targetUid: uid,
      details: { role: 'ADMIN', selfSync: isSelfSync },
    });

    return { success: true, message: 'Admin claims resynced.', data: { selfSync: isSelfSync, role: 'ADMIN' } };
  }

  if (role === 'owner') {
    const userDoc = await db.collection('users').doc(uid).get().catch(() => null);
    const userData = userDoc && userDoc.exists ? userDoc.data() : {};
    const claims = {
      ...existingClaims,
      role: 'owner',
      learningCareRole: 'OWNER',
      permissions: normalizeClaimPermissions(existingClaims.permissions).length > 0
        ? normalizeClaimPermissions(existingClaims.permissions)
        : normalizeClaimPermissions(userData?.permissions),
      campusId: existingClaims.campusId || userData?.campusId || null,
      campusAccess: existingClaims.campusAccess || userData?.campusAccess || null,
    };
    await auth.setCustomUserClaims(uid, claims);

    await syncLearningCareMirrorDocs(db, userRecord, {
      role: 'OWNER',
      status: 'active',
      claimsValid: true,
      dashboardAccess: true,
      lastClaimsSyncAt: FieldValue.serverTimestamp(),
    });

    await writeAuditLog(db, {
      actorUid,
      action: 'sync_claims',
      targetUid: uid,
      details: { role: 'OWNER', selfSync: isSelfSync },
    });

    return { success: true, message: 'Owner claims resynced.', data: { selfSync: isSelfSync, role: 'OWNER' } };
  }

  throw new HttpsError('failed-precondition', `Unknown LearningCare role: ${role || 'unknown'}`);
});

/* ------------------------------------------------------------------ */
/*  6. backfillLearningCareStudentView                                */
/* ------------------------------------------------------------------ */

exports.backfillLearningCareStudentView = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId } = request.data;
  if (!studentId) {
    throw new HttpsError('invalid-argument', 'studentId is required.');
  }

  const db = getFirestore();
  const actorUid = request.auth.uid;
  const tenantId = actorUid;

  // Load student from tenant sub-collection
  const studentRef = db.collection('users').doc(tenantId).collection('students').doc(studentId);
  const studentSnap = await studentRef.get();
  if (!studentSnap.exists) {
    throw new HttpsError('not-found', `Student ${studentId} not found.`);
  }
  const studentData = studentSnap.data();

  // Build the FULL projection so "Sync views" refreshes schedule, tuition,
  // remaining sessions, attendance… — not just the minimal identity fields.
  const projection = await buildLearningCareStudentProjection(db, tenantId, studentId);
  const projectionFields = projection ? {
    ...projection.student,
    schedule: projection.schedule,
    tuition: projection.tuition,
    remainingSessions: projection.remainingSessions,
    attendance: projection.attendance,
    vouchers: projection.vouchers,
    teacherNotes: projection.teacherNotes,
    classes: projection.classes,
    summary: projection.summary,
    multiClassWarning: projection.multiClassWarning || null,
    projectionSyncedAt: projection.syncedAt,
    tuitionSummary: projection.tuitionSummary,
    recentInvoices: projection.recentInvoices,
    recentPayments: projection.recentPayments,
  } : {};

  // Find all active parentStudentLinks for this student under this tenant
  const linksSnap = await db.collection('parentStudentLinks')
    .where('studentId', '==', studentId)
    .where('status', '==', 'active')
    .get();

  let updated = 0;
  for (const linkDoc of linksSnap.docs) {
    const link = linkDoc.data();
    if (link.sourceTenantId && link.sourceTenantId !== tenantId) continue;
    const familyId = link.familyId || link.parentUserId;
    await db.collection('familyStudentViews').doc(familyId)
      .collection('students').doc(studentId).set({
        studentId,
        studentCode: studentData.studentCode || studentData.student_code || studentId,
        studentName: studentData.name || studentId,
        familyId,
        sourceTenantId: tenantId,
        permissions: normalizeStoredLinkPermissions(link.permissions) || null,
        permissionsUpdatedAt: toDateString(link.permissionsUpdatedAt) || null,
        permissionsUpdatedBy: link.permissionsUpdatedBy || null,
        classId: studentData.class_id || null,
        className: studentData.class_name || null,
        status: studentData.status || 'active',
        phone: studentData.phone || null,
        email: studentData.email || null,
        ...projectionFields,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    updated++;
  }

  // Also backfill studentSelfViews if studentUserId exists
  if (studentData.studentUserId || studentData.userUid) {
    const sUid = studentData.studentUserId || studentData.userUid;
    await db.collection('studentSelfViews').doc(sUid).set({
      studentId,
      studentCode: studentData.studentCode || studentData.student_code || studentId,
      studentName: studentData.name || studentId,
      sourceTenantId: tenantId,
      classId: studentData.class_id || null,
      className: studentData.class_name || null,
      status: studentData.status || 'active',
      phone: studentData.phone || null,
      email: studentData.email || null,
      ...projectionFields,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }

  await writeAuditLog(db, {
    actorUid,
    action: 'backfill_views',
    studentId,
    tenantId,
    details: { updated },
  });

  return {
    success: true,
    message: `Backfilled ${updated} family views for student ${studentId}.`,
    data: { updated },
  };
});

/* ------------------------------------------------------------------ */
/*  7. lockLearningCareAccess                                         */
/* ------------------------------------------------------------------ */

exports.lockLearningCareAccess = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { uid } = request.data;
  if (!uid) {
    throw new HttpsError('invalid-argument', 'uid is required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;

  // Disable the Firebase Auth user
  await auth.updateUser(uid, { disabled: true });

  // Update user doc status
  await db.collection('users').doc(uid).update({
    status: 'locked',
    updatedAt: FieldValue.serverTimestamp(),
  }).catch(() => {});

  await db.collection('learningCareAccounts').doc(uid).set({
    uid,
    status: 'locked',
    dashboardAccess: false,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  // Deactivate all parentStudentLinks for this user (if PARENT)
  const linksSnap = await db.collection('parentStudentLinks')
    .where('parentUserId', '==', uid)
    .where('status', '==', 'active')
    .get();

  const batch = db.batch();
  linksSnap.docs.forEach(doc => {
    batch.update(doc.ref, {
      status: 'inactive',
      updatedAt: FieldValue.serverTimestamp(),
      deactivatedAt: FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();

  await writeAuditLog(db, {
    actorUid,
    action: 'lock_access',
    targetUid: uid,
    details: { deactivatedLinks: linksSnap.size },
  });

  return {
    success: true,
    message: `Access locked for ${uid}. ${linksSnap.size} link(s) deactivated.`,
    data: { deactivatedLinks: linksSnap.size },
  };
});

/* ------------------------------------------------------------------ */
/*  8. listLearningCareAccounts (admin query)                         */
/* ------------------------------------------------------------------ */

exports.listLearningCareAccounts = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const db = getFirestore();
  const { filter, search } = request.data || {};

  // Query parentStudentLinks grouped by parentUserId
  let query = db.collection('parentStudentLinks');
  if (filter === 'active') query = query.where('status', '==', 'active');
  if (filter === 'inactive') query = query.where('status', '==', 'inactive');

  const snap = await query.limit(200).get();

  // Group by parentUserId
  const parentMap = {};
  snap.docs.forEach(doc => {
    const d = doc.data();
    const puid = d.parentUserId;
    if (!parentMap[puid]) {
      parentMap[puid] = {
        uid: puid,
        email: d.parentEmail || '',
        displayName: d.parentDisplayName || '',
        role: 'PARENT',
        status: d.status === 'active' ? 'active' : 'inactive',
        linkedStudentIds: [],
      };
    }
    parentMap[puid].linkedStudentIds.push(d.studentId);
  });

  // If search provided, filter results
  let results = Object.values(parentMap);
  if (search) {
    const term = search.toLowerCase();
    results = results.filter(r =>
      (r.email || '').toLowerCase().includes(term) ||
      (r.displayName || '').toLowerCase().includes(term) ||
      (r.linkedStudentIds || []).some(id => id.toLowerCase().includes(term))
    );
  }

  return { success: true, data: results };
});

/* ------------------------------------------------------------------ */
/*  9. resetLearningCareStudentPassword                               */
/* ------------------------------------------------------------------ */

exports.resetLearningCareStudentPassword = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId } = request.data;
  if (!studentId) {
    throw new HttpsError('invalid-argument', 'studentId is required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;
  const tenantId = actorUid;

  // Load student to find learningCareAccount
  const studentRef = db.collection('users').doc(tenantId).collection('students').doc(studentId);
  const studentSnap = await studentRef.get();
  if (!studentSnap.exists) {
    throw new HttpsError('not-found', `Student ${studentId} not found.`);
  }
  const studentData = studentSnap.data();
  const lcAccount = studentData.learningCareAccount;

  if (!lcAccount || !lcAccount.authUid) {
    throw new HttpsError('failed-precondition', 'Student does not have a LearningCare account. Activate first.');
  }

  const authUid = lcAccount.authUid;
  const tempPassword = generateTemporaryPassword();

  // Reset password via Admin SDK
  await auth.updateUser(authUid, { password: tempPassword });

  // Update subdocument
  await studentRef.update({
    'learningCareAccount.forcePasswordChange': true,
    'learningCareAccount.updatedAt': FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await db.collection('learningCareAccounts').doc(authUid).set({
    uid: authUid,
    role: 'STUDENT',
    status: 'active',
    studentId,
    tenantId,
    claimsValid: true,
    dashboardAccess: true,
    lastClaimsSyncAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  // Verify claims are still intact (do not change studentId/studentIds)
  const userRecord = await auth.getUser(authUid);
  const existingClaims = userRecord.customClaims || {};
  // Ensure core claims are preserved
  const claims = {
    ...existingClaims,
    learningCareRole: 'STUDENT',
    role: 'STUDENT',
    studentId: existingClaims.studentId || studentId,
    studentIds: existingClaims.studentIds || [studentId],
    tenantId: existingClaims.tenantId || tenantId,
    tenantCode: existingClaims.tenantCode || null,
  };
  await auth.setCustomUserClaims(authUid, claims);

  await writeAuditLog(db, {
    actorUid,
    action: 'reset_password',
    targetUid: authUid,
    studentId,
    tenantId,
    details: { loginEmail: lcAccount.loginEmail },
  });

  return {
    success: true,
    message: 'Password reset successfully. Student must change password on next login.',
    data: { authUid, studentId, tempPassword },
  };
});

/* ------------------------------------------------------------------ */
/*  10. disableLearningCareStudentAccount                             */
/* ------------------------------------------------------------------ */

exports.disableLearningCareStudentAccount = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId } = request.data;
  if (!studentId) {
    throw new HttpsError('invalid-argument', 'studentId is required.');
  }

  const db = getFirestore();
  const auth = getAuth();
  const actorUid = request.auth.uid;
  const tenantId = actorUid;

  // Load student
  const studentRef = db.collection('users').doc(tenantId).collection('students').doc(studentId);
  const studentSnap = await studentRef.get();
  if (!studentSnap.exists) {
    throw new HttpsError('not-found', `Student ${studentId} not found.`);
  }
  const studentData = studentSnap.data();
  const lcAccount = studentData.learningCareAccount;

  if (!lcAccount || !lcAccount.authUid) {
    throw new HttpsError('failed-precondition', 'Student does not have a LearningCare account.');
  }

  const authUid = lcAccount.authUid;

  // Disable the Firebase Auth user
  await auth.updateUser(authUid, { disabled: true });

  // Update the subdocument
  await studentRef.update({
    'learningCareAccount.enabled': false,
    'learningCareAccount.status': 'locked',
    'learningCareAccount.updatedAt': FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await db.collection('learningCareAccounts').doc(authUid).set({
    uid: authUid,
    role: 'STUDENT',
    status: 'locked',
    studentId,
    tenantId,
    dashboardAccess: false,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await writeAuditLog(db, {
    actorUid,
    action: 'disable_student_account',
    targetUid: authUid,
    studentId,
    tenantId,
    details: { loginEmail: lcAccount.loginEmail },
  });

  return {
    success: true,
    message: `LearningCare access locked for student ${studentId}. Student cannot access after token refresh.`,
    data: { authUid, studentId },
  };
});

/* ------------------------------------------------------------------ */
/*  11. getLearningCarePortalSnapshot                                */
/* ------------------------------------------------------------------ */

exports.getLearningCarePortalSnapshot = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const db = getFirestore();
  const auth = getAuth();
  const tenantId = request.auth.uid;

  const [studentSnap, linkSnap, logSnap, selfViewSnap, accessLogSnap] = await Promise.all([
    db.collection('users').doc(tenantId).collection('students').get(),
    db.collection('parentStudentLinks').limit(500).get().catch(() => ({ docs: [] })),
    db.collection('learningCareAuditLogs').orderBy('timestamp', 'desc').limit(50).get().catch(() => ({ docs: [] })),
    db.collection('studentSelfViews').where('sourceTenantId', '==', tenantId).get().catch(() => ({ docs: [] })),
    db.collection('learningCareAccessLogs').orderBy('timestamp', 'desc').limit(200).get().catch(() => ({ docs: [] })),
  ]);

  const classMap = {};
  try {
    const classSnap = await db.collection('users').doc(tenantId).collection('classes').get();
    classSnap.docs.forEach(doc => {
      const data = doc.data() || {};
      classMap[doc.id] = data.name || data.class_name || doc.id;
    });
  } catch {
    // ignore class lookup errors
  }

  const parentGroups = new Map();
  const allLinks = linkSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  allLinks.forEach(link => {
    if (link.sourceTenantId && link.sourceTenantId !== tenantId) return;
    const parentUid = link.parentUserId;
    if (!parentGroups.has(parentUid)) {
      parentGroups.set(parentUid, {
        uid: parentUid,
        email: link.parentEmail || '',
        displayName: link.parentDisplayName || '',
        role: 'PARENT',
        status: 'pending',
        linkedStudentIds: [],
        familyId: link.familyId || parentUid,
        sourceTenantId: link.sourceTenantId || tenantId,
      });
    }
    const profile = parentGroups.get(parentUid);
    profile.linkedStudentIds.push(link.studentId);
    profile.status = link.status === 'active' ? 'active' : profile.status === 'active' ? 'active' : 'locked';
  });

  const parentUids = Array.from(parentGroups.keys());
  const parentRecords = new Map();
  await Promise.all(parentUids.map(async (uid) => {
    try {
      const record = await auth.getUser(uid);
      parentRecords.set(uid, record);
    } catch {
      parentRecords.set(uid, null);
    }
  }));

  const parents = parentUids.map((uid) => {
    const profile = parentGroups.get(uid);
    const record = parentRecords.get(uid);
    const claims = record?.customClaims || {};
    const lastSignInAt = toDateString(record?.metadata?.lastSignInTime);
    const claimsValid = claims.learningCareRole === 'PARENT'
      && Array.isArray(claims.studentIds)
      && claims.studentIds.length > 0
      && Boolean(claims.familyId || claims.familyIds || profile.familyId);
    return {
      ...profile,
      status: record?.disabled ? 'locked' : profile.status,
      claimsValid,
      dashboardAccess: claimsValid && !record?.disabled,
      authEnabled: !record?.disabled,
      lastSignInAt,
      lastClaimsSyncAt: toDateString(record?.customClaims?.lastClaimsSyncAt),
    };
  });

  const studentRows = studentSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  const studentRecords = new Map();
  await Promise.all(studentRows.map(async (student) => {
    const lc = student.learningCareAccount || {};
    const uid = lc.authUid || student.studentUserId || student.userUid || null;
    if (!uid) return;
    try {
      const record = await auth.getUser(uid);
      studentRecords.set(uid, record);
    } catch {
      studentRecords.set(uid, null);
    }
  }));

  const parentLinkCountByStudent = allLinks.reduce((acc, link) => {
    if (link.sourceTenantId && link.sourceTenantId !== tenantId) return acc;
    if (link.status !== 'active') return acc;
    acc[link.studentId] = (acc[link.studentId] || 0) + 1;
    return acc;
  }, {});

  const students = studentRows.map((student) => {
    const lc = student.learningCareAccount || {};
    const uid = lc.authUid || student.studentUserId || student.userUid || null;
    const record = uid ? studentRecords.get(uid) : null;
    const claims = record?.customClaims || {};
    const classId = student.class_id || student.classId || null;
    const className = student.class_name || student.className || (classId ? classMap[classId] : null);
    const lastSignInAt = toDateString(record?.metadata?.lastSignInTime);
    const status = record?.disabled
      ? 'locked'
      : (lc.status || student.status || 'pending');
    const claimsValid = uid
      ? claims.learningCareRole === 'STUDENT'
        && claims.studentId === (student.id || claims.studentId)
        && (!claims.tenantId || claims.tenantId === tenantId)
      : false;
    return {
      uid: uid || '',
      studentId: student.id,
      studentName: student.name || student.studentName || student.id,
      email: student.email || lc.loginEmail || '',
      phone: student.phone || '',
      classId,
      className,
      tenantId: lc.tenantId || tenantId,
      tenantCode: lc.tenantCode || null,
      username: lc.loginCode || student.id,
      loginEmail: lc.loginEmail || '',
      loginCode: lc.loginCode || student.id,
      status,
      claimsValid,
      dashboardAccess: claimsValid && !record?.disabled,
      authEnabled: uid ? !record?.disabled : false,
      parentCount: parentLinkCountByStudent[student.id] || 0,
      lastSignInAt,
      lastClaimsSyncAt: toDateString(lc.lastClaimsSyncAt),
      createdAt: toDateString(lc.createdAt || student.created_at || student.createdAt),
      updatedAt: toDateString(lc.updatedAt || student.updated_at || student.updatedAt),
    };
  });

  const parentMapByStudent = new Map();
  parents.forEach(parent => {
    parent.linkedStudentIds.forEach((studentId) => {
      if (!parentMapByStudent.has(studentId)) parentMapByStudent.set(studentId, []);
      parentMapByStudent.get(studentId).push(parent.uid);
    });
  });

  const totalActiveStudents = students.filter(student => student.status === 'active').length;
  const parentAccounts = parents.length;
  const studentAccounts = students.filter(student => Boolean(student.uid)).length;
  const missingParentLinks = students.filter(student => student.status === 'active' && (student.parentCount || 0) === 0).length;
  const missingClaims = [...parents, ...students].filter(item => !item.claimsValid).length;
  const recentLogins = [...parents, ...students].filter(item => {
    if (!item.lastSignInAt) return false;
    const d = new Date(item.lastSignInAt);
    return Number.isFinite(d.getTime()) && (Date.now() - d.getTime()) <= 30 * 24 * 60 * 60 * 1000;
  }).length;

  const logs = logSnap.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    timestamp: toDateString(doc.data().timestamp || doc.data().createdAt || doc.data().updatedAt),
  }));

  // Dashboards considered synced = studentSelfViews with a projectionSyncedAt for this tenant.
  const syncedDashboards = (selfViewSnap.docs || []).filter(doc => Boolean((doc.data() || {}).projectionSyncedAt)).length;

  // Diagnostic/access errors in the last 7 days (admin diagnostics + denied consumer access).
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();
  const recentDiagnosticErrors = (accessLogSnap.docs || []).filter(doc => {
    const d = doc.data() || {};
    if (String(d.result || '') !== 'error') return false;
    const ts = d.timestamp && typeof d.timestamp.toDate === 'function' ? d.timestamp.toDate().getTime() : null;
    if (ts == null) return true;
    return (nowMs - ts) <= SEVEN_DAYS_MS;
  }).length;

  return {
    success: true,
    message: 'LearningCare portal snapshot loaded.',
    data: {
      summary: {
        totalActiveStudents,
        parentAccounts,
        studentAccounts,
        missingParentLinks,
        missingClaims,
        recentLogins,
        syncedDashboards,
        recentDiagnosticErrors,
      },
      parents,
      students: students.map(student => ({
        ...student,
        linkedParentIds: parentMapByStudent.get(student.studentId) || [],
      })),
      links: allLinks
        .filter(link => !link.sourceTenantId || link.sourceTenantId === tenantId)
        .map(link => ({
          ...link,
          permissions: normalizeStoredLinkPermissions(link.permissions),
          permissionsUpdatedAt: toDateString(link.permissionsUpdatedAt),
          permissionsUpdatedBy: link.permissionsUpdatedBy || null,
          createdAt: toDateString(link.createdAt),
          updatedAt: toDateString(link.updatedAt),
          activatedAt: toDateString(link.activatedAt),
          deactivatedAt: toDateString(link.deactivatedAt),
        })),
      logs,
      generatedAt: new Date().toISOString(),
    },
  };
});

/* ------------------------------------------------------------------ */
/*  12. diagnoseLearningCareAccess                                   */
/* ------------------------------------------------------------------ */

exports.diagnoseLearningCareAccess = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const db = getFirestore();
  const auth = getAuth();
  const tenantId = request.auth.uid;

  // Accept either a legacy single `query` string or structured fields.
  const data = request.data || {};
  const email = String(data.email || '').trim();
  const studentCode = String(data.studentCode || '').trim();
  const inputStudentId = String(data.studentId || '').trim();
  const inputParentUid = String(data.parentUid || '').trim();
  const inputStudentUid = String(data.studentUid || '').trim();
  const legacyQuery = String(data.query || '').trim();

  // Echo value: prefer the most specific real identifier provided.
  const queryText = inputStudentId || studentCode || inputStudentUid || inputParentUid || email || legacyQuery;
  if (!queryText) {
    throw new HttpsError('invalid-argument', 'Provide at least one of: query, email, studentCode, studentId, parentUid, studentUid.');
  }

  const lowerQuery = (legacyQuery || queryText).toLowerCase();
  const studentSnap = await db.collection('users').doc(tenantId).collection('students').get();
  const allStudents = studentSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  const allLinksSnap = await db.collection('parentStudentLinks').limit(500).get().catch(() => ({ docs: [] }));
  const allLinks = allLinksSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }))
    .filter(link => !link.sourceTenantId || link.sourceTenantId === tenantId);

  let resolvedUid = '';
  let resolvedRole = '';
  let studentId = '';
  let parentUid = '';
  let tenantCode = '';
  let authRecord = null;
  let studentRecord = null;
  let parentProfileExists = false;
  let studentProfileExists = false;
  let familyViewExists = false;
  let studentSelfViewExists = false;
  const resolutionTrail = [];

  const tryAuthByEmail = async (em) => {
    try { return await auth.getUserByEmail(em); } catch { return null; }
  };
  const tryAuthByUid = async (uid) => {
    try { return await auth.getUser(uid); } catch { return null; }
  };
  const findStudentByCode = (code) => {
    const lc2 = code.toLowerCase();
    return allStudents.find((student) => {
      const lc = student.learningCareAccount || {};
      return [student.id, student.studentCode, student.student_code, lc.loginCode]
        .filter(Boolean).some(v => String(v).toLowerCase() === lc2);
    });
  };

  // --- Priority 1: explicit studentId (Firestore doc id) ---
  if (inputStudentId) {
    const m = allStudents.find(s => s.id === inputStudentId);
    if (m) { studentRecord = m; resolutionTrail.push('matched:studentId'); }
    else resolutionTrail.push('miss:studentId');
  }

  // --- Priority 2: explicit studentUid (Auth uid) ---
  if (inputStudentUid) {
    const rec = await tryAuthByUid(inputStudentUid);
    if (rec) { authRecord = rec; resolutionTrail.push('matched:studentUid'); }
    else resolutionTrail.push('miss:studentUid');
    if (!studentRecord) {
      const m = allStudents.find(s => {
        const lc = s.learningCareAccount || {};
        return [lc.authUid, s.studentUserId, s.userUid].filter(Boolean).includes(inputStudentUid);
      });
      if (m) studentRecord = m;
    }
  }

  // --- Priority 3: studentCode / loginCode ---
  if (!studentRecord && studentCode) {
    const m = findStudentByCode(studentCode);
    if (m) { studentRecord = m; resolutionTrail.push('matched:studentCode'); }
    else resolutionTrail.push('miss:studentCode');
  }

  // --- Priority 4: explicit parentUid ---
  if (!studentRecord && inputParentUid) {
    parentUid = inputParentUid;
    resolvedRole = 'PARENT';
    const rec = await tryAuthByUid(inputParentUid);
    if (rec) authRecord = rec;
    const pl = allLinks.find(l => l.parentUserId === inputParentUid);
    if (pl) { studentId = studentId || pl.studentId; resolutionTrail.push('matched:parentUid'); }
    else resolutionTrail.push('partial:parentUid');
  }

  // --- Priority 5: email (student login email, parent email, or Auth email) ---
  if (email) {
    if (!studentRecord) {
      const m = allStudents.find((student) => {
        const lc = student.learningCareAccount || {};
        return [lc.loginEmail, student.email].filter(Boolean)
          .some(v => String(v).toLowerCase() === email.toLowerCase());
      });
      if (m) { studentRecord = m; resolutionTrail.push('matched:email->student'); }
    }
    if (!studentRecord && !parentUid) {
      const pl = allLinks.find(l => String(l.parentEmail || '').toLowerCase() === email.toLowerCase());
      if (pl) {
        parentUid = pl.parentUserId;
        resolvedRole = 'PARENT';
        studentId = studentId || pl.studentId;
        resolutionTrail.push('matched:email->parent');
      }
    }
    if (!authRecord) {
      const rec = await tryAuthByEmail(email);
      if (rec) authRecord = rec;
    }
  }

  // --- Priority 6: legacy fuzzy query string ---
  if (!studentRecord && !parentUid && legacyQuery) {
    const studentMatch = allStudents.find((student) => {
      const lc = student.learningCareAccount || {};
      const candidates = [
        student.id,
        String(student.studentCode || '').trim(),
        String(lc.loginCode || '').trim(),
        String(lc.loginEmail || '').trim().toLowerCase(),
        String(student.email || '').trim().toLowerCase(),
      ].filter(Boolean);
      return candidates.includes(lowerQuery) || candidates.includes(legacyQuery);
    });
    if (studentMatch) {
      studentRecord = studentMatch;
      resolutionTrail.push('matched:query->student');
    } else {
      if (legacyQuery.includes('@') && !authRecord) {
        authRecord = await tryAuthByEmail(legacyQuery);
      }
      const parsed = parseLearningCareStudentEmail(legacyQuery);
      if (parsed) {
        tenantCode = parsed.tenantCode || tenantCode;
        const parsedMatch = findStudentByCode(parsed.studentCode);
        if (parsedMatch) { studentRecord = parsedMatch; resolutionTrail.push('matched:query->parsedEmail'); }
      }
      if (!studentRecord) {
        const parentMatch = allLinks.find((link) =>
          String(link.parentEmail || '').toLowerCase() === lowerQuery
          || String(link.parentDisplayName || '').toLowerCase() === lowerQuery
          || String(link.parentUserId || '').toLowerCase() === lowerQuery,
        );
        if (parentMatch) {
          parentUid = parentMatch.parentUserId;
          resolvedRole = 'PARENT';
          studentId = studentId || parentMatch.studentId;
          if (!authRecord) authRecord = await tryAuthByUid(parentUid);
          resolutionTrail.push('matched:query->parent');
        }
      }
    }
  }

  // --- Finalize student resolution ---
  if (studentRecord) {
    studentId = studentRecord.id;
    resolvedRole = 'STUDENT';
    resolvedUid = studentRecord.learningCareAccount?.authUid
      || studentRecord.studentUserId || studentRecord.userUid || resolvedUid || '';
    tenantCode = studentRecord.learningCareAccount?.tenantCode || tenantCode;
    if (!authRecord && resolvedUid) authRecord = await tryAuthByUid(resolvedUid);
  }

  // --- Derive from auth record when still unresolved ---
  if (!resolvedUid && authRecord) {
    resolvedUid = authRecord.uid;
    resolvedRole = authRecord.customClaims?.learningCareRole || resolvedRole || '';
    if (resolvedRole === 'PARENT') parentUid = parentUid || authRecord.uid;
    if (resolvedRole === 'STUDENT') studentId = studentId || authRecord.customClaims?.studentId || '';
  }

  if (resolvedRole === 'PARENT' && !parentUid) parentUid = resolvedUid;
  if (resolvedRole === 'PARENT' && parentUid && !resolvedUid) resolvedUid = parentUid;
  if (resolvedRole === 'STUDENT' && !studentId && authRecord?.customClaims?.studentId) {
    studentId = authRecord.customClaims.studentId;
  }

  if (parentUid) {
    parentProfileExists = Boolean((await db.collection('parentProfiles').doc(parentUid).get()).exists);
  }

  if (studentId) {
    const studentProfileRef = db.collection('studentProfiles').doc(resolvedUid || studentId);
    studentProfileExists = Boolean((await studentProfileRef.get()).exists);
    studentSelfViewExists = Boolean((await db.collection('studentSelfViews').doc(resolvedUid || studentId).get()).exists);
    const familyViewQuery = allLinks.find((link) => link.studentId === studentId && (!parentUid || link.parentUserId === parentUid));
    if (familyViewQuery?.familyId || parentUid) {
      const familyId = familyViewQuery?.familyId || parentUid;
      familyViewExists = Boolean((await db.collection('familyStudentViews').doc(familyId).collection('students').doc(studentId).get()).exists);
    }
  }

  const claims = authRecord?.customClaims || {};
  const claimsValid = resolvedRole === 'PARENT'
    ? claims.learningCareRole === 'PARENT'
      && Array.isArray(claims.studentIds)
      && claims.studentIds.length > 0
      && Boolean(claims.familyId || parentUid)
    : resolvedRole === 'STUDENT'
      ? claims.learningCareRole === 'STUDENT'
        && Boolean(claims.studentId)
        && claims.studentId === studentId
      : false;

  const activeLinks = allLinks.filter((link) => {
    if (resolvedRole === 'PARENT' && link.parentUserId === parentUid) return link.status === 'active';
    if (resolvedRole === 'STUDENT' && link.studentId === studentId) return link.status === 'active';
    return false;
  });

  const activeLinkPermissionSummary = activeLinks.map((link) => {
    const rawPermissions = link.permissions && typeof link.permissions === 'object' ? link.permissions : {};
    const normalizedPermissions = normalizeStoredLinkPermissions(rawPermissions);
    const missingKeys = LINK_PERMISSION_KEYS.filter((key) => !Object.prototype.hasOwnProperty.call(rawPermissions, key));
    const hasLegacyVoucherKey = Object.prototype.hasOwnProperty.call(rawPermissions, 'canViewVoucher');
    return {
      linkId: link.id || `${link.parentUserId}_${link.studentId}`,
      parentUserId: link.parentUserId,
      studentId: link.studentId,
      status: link.status,
      permissionsConfigured: Boolean(link.permissions),
      normalizedPermissions,
      missingKeys,
      hasLegacyVoucherKey,
    };
  });

  const permissionIssues = activeLinkPermissionSummary.filter(item =>
    !item.permissionsConfigured || item.missingKeys.length > 0 || item.hasLegacyVoucherKey,
  );

  const dashboardAccess = claimsValid && (
    resolvedRole === 'PARENT'
      ? parentProfileExists && (activeLinks.length > 0 || claims.studentIds?.length > 0)
      : resolvedRole === 'STUDENT'
        ? studentProfileExists && studentSelfViewExists
        : false
  );

  const checks = [
    {
      key: 'firebase_user_exists',
      label: 'Firebase User tồn tại',
      passed: Boolean(authRecord),
      details: authRecord ? `${authRecord.uid}${authRecord.email ? ` · ${authRecord.email}` : ''}` : 'Không tìm thấy trong Firebase Auth',
      severity: authRecord ? 'info' : 'error',
    },
    {
      key: 'custom_claims_valid',
      label: 'Custom Claim hợp lệ',
      passed: claimsValid,
      details: claimsValid
        ? `Role=${claims.learningCareRole || resolvedRole || 'unknown'}`
        : 'Thiếu hoặc sai learningCareRole / studentId / familyId',
      severity: claimsValid ? 'info' : 'error',
    },
    {
      key: 'parent_profile_exists',
      label: 'parentProfile/studentProfile tồn tại',
      passed: resolvedRole === 'PARENT' ? parentProfileExists : studentProfileExists,
      details: resolvedRole === 'PARENT'
        ? parentProfileExists ? 'parentProfiles doc tồn tại' : 'Thiếu parentProfiles/{uid}'
        : studentProfileExists ? 'studentProfiles doc tồn tại' : 'Thiếu studentProfiles/{uid}',
      severity: (resolvedRole === 'PARENT' ? parentProfileExists : studentProfileExists) ? 'info' : 'warning',
    },
    {
      key: 'student_link_exists',
      label: 'Có liên kết studentId',
      passed: resolvedRole === 'PARENT' ? activeLinks.length > 0 : Boolean(studentId),
      details: resolvedRole === 'PARENT'
        ? activeLinks.length > 0 ? `${activeLinks.length} liên kết hoạt động` : 'Không có parentStudentLinks active'
        : studentId ? `studentId=${studentId}` : 'Chưa xác định được studentId',
      severity: (resolvedRole === 'PARENT' ? activeLinks.length > 0 : Boolean(studentId)) ? 'info' : 'warning',
    },
    {
      key: 'link_permissions_configured',
      label: 'Link permissions đã cấu hình',
      passed: resolvedRole !== 'PARENT' ? true : permissionIssues.length === 0,
      details: resolvedRole !== 'PARENT'
        ? 'Không áp dụng cho STUDENT'
        : activeLinkPermissionSummary.length > 0
          ? activeLinkPermissionSummary.map(item => {
            if (!item.permissionsConfigured) return `${item.linkId}: thiếu permissions`;
            if (item.missingKeys.length > 0) return `${item.linkId}: thiếu ${item.missingKeys.join(', ')}`;
            if (item.hasLegacyVoucherKey) return `${item.linkId}: cần normalize canViewVoucher -> canViewVouchers`;
            return `${item.linkId}: OK`;
          }).join(' | ')
          : 'Không có active link để kiểm tra',
      severity: resolvedRole !== 'PARENT'
        ? 'info'
        : permissionIssues.length === 0
          ? 'info'
          : 'warning',
    },
    {
      key: 'legacy_permission_key',
      label: 'Legacy permission key',
      passed: permissionIssues.every(item => !item.hasLegacyVoucherKey),
      details: permissionIssues.length > 0
        ? permissionIssues.map(item => item.hasLegacyVoucherKey ? `${item.linkId}: canViewVoucher` : null).filter(Boolean).join(' | ') || 'Không phát hiện key cũ'
        : 'Không phát hiện key cũ',
      severity: permissionIssues.some(item => item.hasLegacyVoucherKey) ? 'warning' : 'info',
    },
    {
      key: 'materialized_views_exists',
      label: 'Có familyStudentViews / studentSelfViews',
      passed: resolvedRole === 'PARENT' ? familyViewExists : studentSelfViewExists,
      details: resolvedRole === 'PARENT'
        ? familyViewExists ? 'familyStudentViews tồn tại' : 'Thiếu familyStudentViews'
        : studentSelfViewExists ? 'studentSelfViews tồn tại' : 'Thiếu studentSelfViews',
      severity: (resolvedRole === 'PARENT' ? familyViewExists : studentSelfViewExists) ? 'info' : 'warning',
    },
    {
      key: 'dashboard_access',
      label: 'Có quyền truy cập dashboard',
      passed: dashboardAccess,
      details: dashboardAccess ? 'Có thể truy cập LearningCare dashboard' : 'Chưa đủ claim/profile/view',
      severity: dashboardAccess ? 'info' : 'error',
    },
  ];

  const failedErrorChecks = checks.filter(c => c.severity === 'error' && !c.passed);
  const failedWarnChecks = checks.filter(c => c.severity === 'warning' && !c.passed);

  // Record the diagnostic run so the portal snapshot can surface recent errors.
  await writeAccessLog(db, {
    callerUid: request.auth.uid,
    role: request.auth.token.role || null,
    action: 'admin_diagnostic',
    studentId: studentId || null,
    familyId: null,
    tenantId,
    result: failedErrorChecks.length > 0 ? 'error' : (failedWarnChecks.length > 0 ? 'warning' : 'success'),
    details: {
      query: queryText,
      resolvedRole: resolvedRole || null,
      resolvedUid: resolvedUid || null,
      parentUid: parentUid || null,
      failedChecks: failedErrorChecks.map(c => c.key),
      warnChecks: failedWarnChecks.map(c => c.key),
      resolutionTrail,
    },
  }).catch(() => {});

  return {
    success: true,
    message: 'LearningCare access diagnostic complete.',
    data: {
      query: queryText,
      resolvedUid: resolvedUid || null,
      resolvedRole: resolvedRole || null,
      studentId: studentId || null,
      parentUid: parentUid || null,
      tenantCode: tenantCode || null,
      accountExists: Boolean(authRecord),
      linkSummary: {
        activeLinkCount: activeLinks.length,
        permissionIssues: permissionIssues.length,
      },
      dashboardDocExists: resolvedRole === 'PARENT' ? familyViewExists : studentSelfViewExists,
      resolutionTrail,
      checks,
    },
  };
});

/* ------------------------------------------------------------------ */
/*  Student projection builder                                        */
/* ------------------------------------------------------------------ */

function _buildScheduleSection(classData) {
  if (!classData) return null;
  return {
    classId: classData.id || null,
    className: classData.name || classData.class_name || null,
    teacherName: classData.teacher || null,
    scheduleDetails: classData.schedule_details || classData.schedule_detail || classData.schedule_desc || null,
    room: classData.room || classData.room_name || null,
    status: classData.status || null,
    enrollmentStatus: classData.enrollment_status || null,
  };
}

function _buildTuitionSection(rec) {
  if (!rec) return null;
  const ratePerSession = Number(rec.rate_per_session || 0);
  const totalAmount = Number(rec.total_amount || 0);
  const paidAmount = Number(rec.paid_amount || 0);
  const section = {
    month: rec.month || null,
    year: rec.year || null,
    status: rec.status || null,
    sessionsCount: Number(rec.sessions_count || 0),
    ratePerSession,
    totalAmount,
    paidAmount,
    remainingAmount: Math.max(0, totalAmount - paidAmount),
    startDate: rec.start_date || null,
    registrationDate: rec.registration_date || null,
    estimatedRenewalDate: rec.estimated_renewal_date || null,
    paidAt: rec.paid_at || null,
    invoiceCode: rec.invoice_code || null,
  };
  if (!ratePerSession) section.missingPriceWarning = 'Chưa có đơn giá';
  return section;
}

/**
 * Derive a safe tuition status from actual amounts, ignoring potentially
 * incorrect source status fields (e.g. status='paid' but paid_amount=0).
 * @param {number} totalAmount
 * @param {number} paidAmount
 * @param {string|null} dueDate
 * @param {string} [fallback] - original source status, used when amounts are consistent
 * @returns {'paid'|'unpaid'|'partial'|'overdue'}
 */
function _deriveTuitionStatus(totalAmount, paidAmount, dueDate, fallback) {
  const total = Number(totalAmount || 0);
  const paid = Number(paidAmount || 0);
  if (total <= 0 && paid <= 0) return fallback || 'unpaid';
  if (paid >= total && total > 0) return 'paid';
  if (paid > 0 && paid < total) return 'partial';
  if (dueDate && new Date() > new Date(dueDate) && paid < total) return 'overdue';
  return 'unpaid';
}

/**
 * Build tuition summary from all tuition records for a student.
 * Returns aggregated stats across all tuition records.
 */
function _buildTuitionSummary(allTuition) {
  if (!allTuition || allTuition.length === 0) {
    return {
      totalRecords: 0,
      totalAmount: 0,
      totalPaid: 0,
      totalRemaining: 0,
      overdueAmount: 0,
      unpaidCount: 0,
      partialCount: 0,
      overdueCount: 0,
      paidCount: 0,
      oldestUnpaid: null,
      latestPayment: null,
      currency: 'VND',
      latestInvoiceId: null,
      latestInvoiceCode: null,
      latestDueDate: null,
      updatedAt: null,
    };
  }

  let totalAmount = 0;
  let totalPaid = 0;
  let overdueAmount = 0;
  let unpaidCount = 0;
  let partialCount = 0;
  let overdueCount = 0;
  let paidCount = 0;
  let oldestUnpaid = null;
  let latestPayment = null;
  let latestInvoiceId = null;
  let latestInvoiceCode = null;
  let latestDueDate = null;
  let latestUpdatedAt = null;

  for (const rec of allTuition) {
    const amount = Number(rec.total_amount || 0);
    const paid = Number(rec.paid_amount || 0);
    const remaining = Math.max(0, amount - paid);
    const rawStatus = String(rec.status || '').toLowerCase();
    const status = _deriveTuitionStatus(amount, paid, rec.due_date || null, rawStatus);

    totalAmount += amount;
    totalPaid += paid;

    if (status === 'unpaid') unpaidCount++;
    else if (status === 'partial') partialCount++;
    else if (status === 'overdue') {
      overdueCount++;
      overdueAmount += remaining;
    }
    else if (status === 'paid') paidCount++;

    // Track oldest unpaid/overdue
    if (status === 'unpaid' || status === 'overdue' || status === 'partial') {
      const created = rec.created_at || null;
      if (created && (!oldestUnpaid || created < oldestUnpaid)) {
        oldestUnpaid = created;
      }
    }

    // Track latest payment (only when paid_amount > 0)
    if (paid > 0 && rec.paid_at && (!latestPayment || rec.paid_at > latestPayment)) {
      latestPayment = rec.paid_at;
    }

    // Track latest invoice by created_at
    const createdAt = rec.created_at || null;
    if (createdAt && (!latestUpdatedAt || createdAt > latestUpdatedAt)) {
      latestUpdatedAt = createdAt;
      latestInvoiceId = rec.id || null;
      latestInvoiceCode = rec.invoice_code || null;
      latestDueDate = rec.due_date || null;
    }
  }

  return {
    totalRecords: allTuition.length,
    totalAmount,
    totalPaid,
    totalRemaining: Math.max(0, totalAmount - totalPaid),
    overdueAmount,
    unpaidCount,
    partialCount,
    overdueCount,
    paidCount,
    oldestUnpaid,
    latestPayment,
    currency: 'VND',
    latestInvoiceId,
    latestInvoiceCode,
    latestDueDate,
    updatedAt: latestUpdatedAt,
  };
}

/**
 * Build recent invoices list from tuition records.
 * Returns the most recent N invoices (default 10).
 */
function _buildRecentInvoices(allTuition, limit = 10) {
  if (!allTuition || allTuition.length === 0) return [];

  // Sort by created_at descending, take most recent
  const sorted = [...allTuition]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, limit);

  return sorted.map(rec => {
    const month = rec.month || null;
    const year = rec.year || null;
    const billingPeriod = (month && year) ? `${month}/${year}` : null;
    const title = `Học phí tháng ${billingPeriod || '—'}`;

    return {
      id: rec.id || null,
      invoiceCode: rec.invoice_code || null,
      title,
      billingPeriod,
      month,
      year,
      status: _deriveTuitionStatus(
        Number(rec.total_amount || 0),
        Number(rec.paid_amount || 0),
        rec.due_date || null,
        rec.status || null,
      ),
      totalAmount: Number(rec.total_amount || 0),
      paidAmount: Number(rec.paid_amount || 0),
      remainingAmount: Math.max(0, Number(rec.total_amount || 0) - Number(rec.paid_amount || 0)),
      dueDate: rec.due_date || null,
      issuedAt: rec.created_at || null,
      registrationDate: rec.registration_date || null,
      paidAt: rec.paid_at || null,
      className: rec.class_name || null,
      classId: rec.class_id || null,
      sessionsCount: Number(rec.sessions_count || 0),
      ratePerSession: Number(rec.rate_per_session || 0),
      createdAt: rec.created_at || null,
    };
  });
}

/**
 * Build payment history from tuition records that have paid_amount > 0.
 * NOTE: This extracts payment info from tuition records.
 * For full payment history, CenterCare would need a dedicated payments collection.
 * This is a minimal projection from existing data.
 */
function _buildRecentPayments(allTuition, limit = 10) {
  if (!allTuition || allTuition.length === 0) return [];

  // Filter to tuition records with payments
  const paidRecords = allTuition.filter(rec => Number(rec.paid_amount || 0) > 0);

  // Sort by paid_at descending
  const sorted = paidRecords
    .sort((a, b) => String(b.paid_at || '').localeCompare(String(a.paid_at || '')))
    .slice(0, limit);

  return sorted.map(rec => ({
    paymentId: rec.id || null,
    tuitionId: rec.id || null,
    invoiceId: rec.id || null,
    invoiceCode: rec.invoice_code || null,
    receiptCode: rec.invoice_code ? `RC-${String(rec.invoice_code).replace(/^INV-/, '')}` : null,
    paidAt: rec.paid_at || null,
    amount: Number(rec.paid_amount || 0),
    paidAmount: Number(rec.paid_amount || 0),
    totalAmount: Number(rec.total_amount || 0),
    method: rec.payment_method || null,
    paymentMethod: rec.payment_method || null,
    month: rec.month || null,
    year: rec.year || null,
    className: rec.class_name || null,
    classId: rec.class_id || null,
    status: rec.status || null,
  }));
}

function _buildRemainingSessionsSection(records, attendanceCounts) {
  // Accepts a single tuition record (legacy) or an array of tuition records.
  const list = (Array.isArray(records) ? records : (records ? [records] : []))
    .filter(Boolean);
  if (list.length === 0) return null;
  const primary = list[0];

  // Mirror CenterCare admin math: paid sessions = Σ sessions_count of PAID
  // invoices; consumed = present + late + absent (excused does not consume).
  const paidSessions = list
    .filter(r => String(r.status || '').toLowerCase() === 'paid')
    .reduce((sum, r) => sum + (Number(r.sessions_count) || 0), 0);
  const totalSessions = list.reduce((sum, r) => sum + (Number(r.sessions_count) || 0), 0);
  const sessionsCount = paidSessions > 0 ? paidSessions : totalSessions;

  const explicitRemaining = primary.remaining_sessions != null ? Number(primary.remaining_sessions) : null;
  const debtSessions = primary.debt_sessions != null ? Number(primary.debt_sessions) : null;

  const attended = attendanceCounts
    ? (attendanceCounts.present || 0) + (attendanceCounts.late || 0)
    : null;
  const consumed = attendanceCounts
    ? (attendanceCounts.present || 0) + (attendanceCounts.late || 0) + (attendanceCounts.absent || 0)
    : null;

  let remainingSessions;
  let usedSessions;
  if (explicitRemaining != null) {
    remainingSessions = explicitRemaining;
    usedSessions = Math.max(0, sessionsCount - explicitRemaining);
  } else {
    // Derive from paid invoices + attendance when remaining_sessions is not
    // tracked in tuition (same formula as the CenterCare student detail view).
    remainingSessions = sessionsCount > 0 && consumed != null
      ? Math.max(0, sessionsCount - consumed)
      : null;
    usedSessions = attended;
  }

  return {
    sessionsCount,
    remainingSessions,
    usedSessions,
    debtSessions,
    estimatedRenewalDate: primary.estimated_renewal_date || null,
    syncedAt: toDateString(primary.sessions_synced_at) || null,
  };
}

function _buildAttendanceSection(records) {
  const empty = { total: 0, present: 0, absent: 0, late: 0, excused: 0, recent: [] };
  if (!records || records.length === 0) return empty;
  const counts = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const r of records) {
    const s = String(r.status || '').toLowerCase();
    if (s === 'present') counts.present++;
    else if (s === 'absent') counts.absent++;
    else if (s === 'late') counts.late++;
    else if (s === 'excused') counts.excused++;
  }
  const sorted = [...records].sort((a, b) =>
    String(b.date || b.checked_at || '').localeCompare(String(a.date || a.checked_at || '')),
  );
  const recent = sorted.slice(0, 10).map(r => ({
    date: r.date || null,
    sessionId: r.session_id || null,
    classId: r.class_id || null,
    status: r.status || null,
    note: r.note || r.notes || null,
  }));
  return { total: counts.present + counts.absent + counts.late + counts.excused, ...counts, recent };
}

function _buildTeacherNotesSection(records) {
  if (!records || records.length === 0) return { items: [], available: false };
  const items = records.slice(0, 10).map(r => ({
    classId: r.class_id || null,
    teacherName: r.teacher_name || null,
    score: r.score != null ? r.score : null,
    comment: r.comment || null,
    updatedAt: toDateString(r.updated_at) || null,
  }));
  return { items, available: true };
}

/* ------------------------------------------------------------------ */
/*  Goals / Badges / Rewards helpers                                   */
/* ------------------------------------------------------------------ */

/**
 * Build learning goals from student_progress records.
 * Each progress entry with a score becomes a goal.
 */
function _buildGoalsFromProgress(progressRecords, studentId, tenantId) {
  if (!progressRecords || progressRecords.length === 0) return [];
  return progressRecords.map((r, idx) => {
    const score = r.score != null ? Number(r.score) : null;
    let status = 'in_progress';
    if (score != null) {
      if (score >= 80) status = 'achieved';
      else if (score >= 50) status = 'in_progress';
      else status = 'not_started';
    }
    return {
      goalId: `goal_${studentId}_${r.class_id || 'general'}_${idx}`,
      studentId,
      classId: r.class_id || null,
      title: r.comment || `Mục tiêu lớp ${r.class_id || 'chung'}`,
      description: r.comment || null,
      score,
      status,
      sourceTenantId: tenantId,
      createdAt: r.created_at || r.updated_at || null,
      updatedAt: r.updated_at || null,
    };
  });
}

/**
 * Build badges from attendance records.
 */
function _buildBadgesFromAttendance(attendanceRecords, studentId, tenantId) {
  if (!attendanceRecords || attendanceRecords.length === 0) return [];
  const badges = [];
  const totalSessions = attendanceRecords.length;
  const presentCount = attendanceRecords.filter(r => String(r.status || '').toLowerCase() === 'present').length;
  const lateCount = attendanceRecords.filter(r => String(r.status || '').toLowerCase() === 'late').length;
  const absentCount = attendanceRecords.filter(r => String(r.status || '').toLowerCase() === 'absent').length;

  if (totalSessions >= 5 && absentCount === 0) {
    badges.push({
      badgeId: `badge_perfect_attendance_${studentId}`,
      studentId,
      title: 'Điểm danh hoàn hảo',
      description: `Không vắng mặt trong ${totalSessions} buổi học`,
      category: 'attendance',
      earned: true,
      earnedAt: new Date().toISOString(),
      sourceTenantId: tenantId,
    });
  }
  if (totalSessions >= 5 && lateCount === 0) {
    badges.push({
      badgeId: `badge_punctuality_${studentId}`,
      studentId,
      title: 'Đúng giờ',
      description: `Không đi trễ trong ${totalSessions} buổi học`,
      category: 'attendance',
      earned: true,
      earnedAt: new Date().toISOString(),
      sourceTenantId: tenantId,
    });
  }
  if (presentCount >= 10) {
    badges.push({
      badgeId: `badge_active_learner_${studentId}`,
      studentId,
      title: 'Học viên tích cực',
      description: `Đi học ${presentCount} buổi`,
      category: 'milestone',
      earned: true,
      earnedAt: new Date().toISOString(),
      sourceTenantId: tenantId,
    });
  }
  if (presentCount >= 20) {
    badges.push({
      badgeId: `badge_dedication_${studentId}`,
      studentId,
      title: 'Siêu chăm chỉ',
      description: `Đi học ${presentCount} buổi`,
      category: 'milestone',
      earned: true,
      earnedAt: new Date().toISOString(),
      sourceTenantId: tenantId,
    });
  }
  return badges;
}

/**
 * Calculate reward points from attendance records.
 */
function _buildRewardPoints(attendanceRecords, studentId, tenantId) {
  const POINTS_PER_PRESENT = 10;
  const POINTS_PER_LATE = 5;
  const DEDUCTION_PER_ABSENT = -5;

  if (!attendanceRecords || attendanceRecords.length === 0) {
    return {
      studentId, totalPoints: 0, totalPresent: 0, totalLate: 0, totalAbsent: 0,
      sourceTenantId: tenantId, entries: [], updatedAt: new Date().toISOString(),
    };
  }

  let totalPoints = 0;
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  const entries = [];
  
  for (const r of attendanceRecords) {
    const s = String(r.status || '').toLowerCase().trim();
    let points = 0;
    
    if (s === 'present') {
      points = POINTS_PER_PRESENT;
      presentCount++;
    } else if (s === 'late') {
      points = POINTS_PER_LATE;
      lateCount++;
    } else if (s === 'absent') {
      points = DEDUCTION_PER_ABSENT;
      absentCount++;
    } else if (s) {
      // Log unknown status for debugging
      console.warn(`Unknown attendance status: "${s}" for student ${studentId}`);
    }
    
    totalPoints += points;
    entries.push({ date: r.date || null, classId: r.class_id || null, status: s, points });
  }
  
  return {
    studentId,
    totalPoints: Math.max(0, totalPoints),
    totalPresent: presentCount,
    totalLate: lateCount,
    totalAbsent: absentCount,
    entries: entries.slice(0, 50),
    sourceTenantId: tenantId,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Write goals, badges, reward points to their respective collections.
 * Called from syncLearningCareStudentDashboard after building the projection.
 */
async function _syncStudentAchievements(db, tenantId, studentId, allAttendance, allProgress) {
  const now = FieldValue.serverTimestamp();

  // --- Goals ---
  const goals = _buildGoalsFromProgress(allProgress, studentId, tenantId);
  const goalsRef = db.collection('studentGoals').doc(studentId).collection('items');
  // Clear existing goals and write new ones
  const existingGoals = await goalsRef.get();
  const goalsBatch = db.batch();
  for (const doc of existingGoals.docs) goalsBatch.delete(doc.ref);
  for (const goal of goals) {
    goalsBatch.set(goalsRef.doc(goal.goalId), { ...goal, syncedAt: now });
  }
  if (goals.length > 0 || existingGoals.size > 0) await goalsBatch.commit();

  // --- Badges ---
  const badges = _buildBadgesFromAttendance(allAttendance, studentId, tenantId);
  const badgesRef = db.collection('studentBadges').doc(studentId).collection('items');
  const existingBadges = await badgesRef.get();
  const badgesBatch = db.batch();
  for (const doc of existingBadges.docs) badgesBatch.delete(doc.ref);
  for (const badge of badges) {
    badgesBatch.set(badgesRef.doc(badge.badgeId), { ...badge, syncedAt: now });
  }
  if (badges.length > 0 || existingBadges.size > 0) await badgesBatch.commit();

  // --- Reward Points ---
  const rewardPoints = _buildRewardPoints(allAttendance, studentId, tenantId);
  await db.collection('studentRewardPoints').doc(studentId).set({
    ...rewardPoints,
    syncedAt: now,
    updatedAt: now,
  }, { merge: true });

  return { goalsCount: goals.length, badgesCount: badges.length, totalPoints: rewardPoints.totalPoints };
}

/**
 * Read student data from the tenant's sub-collections and build a full projection
 * ready to be written into familyStudentViews / studentSelfViews.
 * Supports multi-class students: builds a `classes[]` array per active enrollment
 * and keeps backward-compatible top-level fields from the first class.
 * Returns null when the student document is not found.
 */
async function buildLearningCareStudentProjection(db, tenantId, studentId) {
  // 1. Student base record
  const studentSnap = await db.collection('users').doc(tenantId)
    .collection('students').doc(studentId).get();
  if (!studentSnap.exists) return null;
  const sd = studentSnap.data();

  // 2. All active enrollments → unique class IDs; fallback chain mirrors
  //    CenterCare admin resolution: student.class_id → class_ids[] →
  //    class_name/class_names matched against the classes collection.
  const enrollSnap = await db.collection('users').doc(tenantId)
    .collection('enrollments')
    .where('student_id', '==', studentId)
    .where('status', '==', 'active')
    .get();
  const activeEnrollments = enrollSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const rawClassIds = activeEnrollments.map(e => e.class_id).filter(Boolean);
  if (rawClassIds.length === 0 && sd.class_id) {
    rawClassIds.push(String(sd.class_id).trim());
  }
  if (rawClassIds.length === 0 && Array.isArray(sd.class_ids)) {
    rawClassIds.push(...sd.class_ids.map(v => String(v).trim()).filter(Boolean));
  }
  if (rawClassIds.length === 0) {
    const classNames = [sd.class_name, ...(Array.isArray(sd.class_names) ? sd.class_names : [])]
      .map(v => String(v || '').trim()).filter(Boolean);
    if (classNames.length > 0) {
      const byNameSnap = await db.collection('users').doc(tenantId)
        .collection('classes')
        .where('name', 'in', [...new Set(classNames)].slice(0, 10))
        .get()
        .catch(() => ({ docs: [] }));
      byNameSnap.docs.forEach(d => rawClassIds.push(d.id));
    }
  }
  const uniqueClassIds = [...new Set(rawClassIds)];

  // 3. Load classes, tuition, attendance, progress in parallel
  const [classResults, tuitionSnap, attendanceSnap, progressSnap, voucherWalletSnap] = await Promise.all([
    Promise.all(uniqueClassIds.map(cid =>
      db.collection('users').doc(tenantId).collection('classes').doc(cid).get()
        .then(snap => ({ cid, snap })),
    )),
    db.collection('users').doc(tenantId)
      .collection('tuition').where('student_id', '==', studentId).get(),
    db.collection('users').doc(tenantId)
      .collection('attendance').where('student_id', '==', studentId).limit(500).get(),
    db.collection('users').doc(tenantId)
      .collection('student_progress').where('student_id', '==', studentId).limit(50).get(),
    db.collection('voucherWallets').where('studentId', '==', studentId).limit(20).get()
      .catch(() => ({ docs: [] })),
  ]);

  const classDataMap = {};
  classResults.forEach(({ cid, snap }) => {
    if (snap.exists) classDataMap[cid] = { id: snap.id, ...snap.data() };
  });

  const allTuition = tuitionSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const allAttendance = attendanceSnap.docs.map(d => d.data());
  const allProgress = progressSnap.docs.map(d => d.data())
    .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));

  // Sort tuition: unpaid first, then newest
  const STATUS_ORDER = { unpaid: 0, partial: 1, overdue: 2, paid: 3 };
  function sortTuition(arr) {
    return [...arr].sort((a, b) => {
      const ao = STATUS_ORDER[a.status] ?? 4;
      const bo = STATUS_ORDER[b.status] ?? 4;
      if (ao !== bo) return ao - bo;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
  }
  // Tuition with no class_id (student-scoped fallback)
  const studentScopedTuition = sortTuition(allTuition.filter(t => !t.class_id));

  // 4. Build per-class entries
  const classes = uniqueClassIds.map(cid => {
    const classData = classDataMap[cid] || null;
    const schedule = classData ? _buildScheduleSection(classData) : null;

    // Prefer class-scoped tuition; fall back to student-scoped (scope='student').
    // For single-class students, any tuition record of the student is safe to use.
    const classTuition = sortTuition(allTuition.filter(t => t.class_id === cid));
    const primaryTuition = classTuition[0] || null;
    const fallbackTuitionList = studentScopedTuition.length > 0
      ? studentScopedTuition
      : (uniqueClassIds.length === 1 ? sortTuition(allTuition) : []);
    const effectiveTuitionList = classTuition.length > 0 ? classTuition : fallbackTuitionList;
    const effectiveTuition = effectiveTuitionList[0] || null;
    const tuitionScope = primaryTuition ? 'class' : (effectiveTuition ? 'student' : null);

    const tuitionSection = effectiveTuition
      ? { ..._buildTuitionSection(effectiveTuition), scope: tuitionScope } : null;

    const classAttendance = allAttendance.filter(r => r.class_id === cid);
    const attendanceSection = _buildAttendanceSection(classAttendance);
    const remainingSessionsSection = effectiveTuition
      ? { ..._buildRemainingSessionsSection(effectiveTuitionList, attendanceSection), scope: tuitionScope } : null;
    const classNotes = allProgress.filter(r => r.class_id === cid);
    const teacherNotesSection = _buildTeacherNotesSection(classNotes);

    const warnings = [];
    if (!classData) warnings.push('class_not_found');
    if (!schedule?.scheduleDetails) warnings.push('missing_schedule');
    if (!effectiveTuition) warnings.push('missing_tuition');
    if (effectiveTuition && !Number(effectiveTuition.rate_per_session || 0)) warnings.push('missing_price');

    return {
      classId: cid,
      className: classData?.name || classData?.class_name || null,
      status: classData?.status || null,
      enrollmentStatus: classData?.enrollment_status || null,
      teacher: classData?.teacher || null,
      schedule,
      tuition: tuitionSection,
      remainingSessions: remainingSessionsSection,
      attendance: attendanceSection,
      teacherNotes: teacherNotesSection,
      warnings,
    };
  });

  // 5. Summary
  const totalRemainingSessions = classes.reduce(
    (sum, c) => sum + (c.remainingSessions?.remainingSessions ?? 0), 0,
  );
  const summary = {
    activeClassCount: classes.length,
    hasMultipleActiveClasses: classes.length > 1,
    totalRemainingSessions: classes.length > 0 ? totalRemainingSessions : null,
    unpaidTuitionCount: classes.filter(c =>
      c.tuition && ['unpaid', 'partial', 'overdue'].includes(c.tuition.status),
    ).length,
    hasMissingTuitionPrice: classes.some(c => c.warnings.includes('missing_price')),
    hasMissingSchedule: classes.some(c => c.warnings.includes('missing_schedule')),
  };

  // 6. Cross-class sections
  const teacherNotes = _buildTeacherNotesSection(allProgress);
  const walletDocs = (voucherWalletSnap.docs || [])
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(v => !v.sourceTenantId || v.sourceTenantId === tenantId);
  const voucherItems = walletDocs.map(v => ({
    id: v.id,
    code: v.code || null,
    title: v.title || null,
    status: v.status || 'available',
    source: v.source || null,
    validFrom: v.validFrom || null,
    validTo: v.validTo || null,
  }));
  const vouchers = { items: voucherItems, available: voucherItems.length > 0 };

  // 7. Backward-compatible top-level (mirrors first class; fallback when no classes)
  const first = classes[0] || null;
  let topSchedule = first?.schedule || null;
  let topTuition = first?.tuition || null;
  let topRemainingSessions = first?.remainingSessions || null;
  let topAttendance = first?.attendance || _buildAttendanceSection([]);

  if (!first) {
    // No enrollment – try any tuition record
    const anyTuitionList = sortTuition(allTuition);
    topAttendance = _buildAttendanceSection(allAttendance);
    if (anyTuitionList.length > 0) {
      topTuition = { ..._buildTuitionSection(anyTuitionList[0]), scope: 'student' };
      topRemainingSessions = { ..._buildRemainingSessionsSection(anyTuitionList, topAttendance), scope: 'student' };
    }
  }

  // Fallback: some centers track session counts directly on the student document
  if (!topRemainingSessions && (sd.total_sessions != null || sd.used_sessions != null)) {
    const totalSessions = Number(sd.total_sessions || 0);
    const usedSessions = Number(sd.used_sessions || 0);
    topRemainingSessions = {
      sessionsCount: totalSessions,
      remainingSessions: totalSessions > 0 ? Math.max(0, totalSessions - usedSessions) : null,
      usedSessions,
      debtSessions: null,
      estimatedRenewalDate: null,
      syncedAt: null,
      scope: 'student_record',
    };
  }

  const primaryClassName = classes.length === 1
    ? (first.className || null)
    : classes.length > 1
      ? classes.map(c => c.className || c.classId).filter(Boolean).slice(0, 3).join(', ')
      : (sd.class_name || null);

  const multiClassWarning = classes.length > 1
    ? 'Học viên có nhiều lớp active. Vui lòng dùng classes[] để hiển thị đầy đủ.'
    : null;

  // Build enhanced tuition data
  const tuitionSummary = _buildTuitionSummary(allTuition);
  const recentInvoices = _buildRecentInvoices(allTuition, 10);
  const recentPayments = _buildRecentPayments(allTuition, 10);

  return {
    // Backward-compatible top-level fields
    student: {
      studentId,
      // CenterCare uses the student doc ID (e.g. STU001) as the public code,
      // so fall back to it when no explicit code field exists.
      studentCode: sd.studentCode || sd.student_code || sd.learningCareAccount?.loginCode || studentId,
      studentName: sd.name || studentId,
      className: primaryClassName,
      classId: first?.classId || null,
      status: sd.status || 'active',
    },
    schedule: topSchedule,
    tuition: topTuition,
    remainingSessions: topRemainingSessions,
    attendance: topAttendance,
    vouchers,
    teacherNotes,
    // Multi-class fields
    classes,
    summary,
    multiClassWarning,
    syncedAt: new Date().toISOString(),
    // Enhanced tuition data
    tuitionSummary,
    recentInvoices,
    recentPayments,
    // Expose raw data for achievement projectors
    _rawAttendance: allAttendance,
    _rawProgress: allProgress,
  };
}

/* ------------------------------------------------------------------ */
/*  15. syncLearningCareStudentDashboard                              */
/* ------------------------------------------------------------------ */

exports.syncLearningCareStudentDashboard = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId } = request.data || {};
  if (!studentId) {
    throw new HttpsError('invalid-argument', 'studentId is required.');
  }

  const db = getFirestore();
  const actorUid = request.auth.uid;
  const now = FieldValue.serverTimestamp();

  // --- Resolve data-source tenant from parentStudentLinks ---------------
  // actorUid is used for authorization (assertStaff), but the actual source
  // data tenant should come from parentStudentLinks.sourceTenantId so that
  // the projection reads from the correct tenant regardless of who triggers sync.
  const allLinksSnap = await db.collection('parentStudentLinks')
    .where('studentId', '==', studentId)
    .where('status', '==', 'active')
    .get();

  let resolvedTenantId = actorUid; // fallback
  if (!allLinksSnap.empty) {
    const firstSourceTenant = allLinksSnap.docs[0].data().sourceTenantId;
    if (firstSourceTenant) {
      resolvedTenantId = firstSourceTenant;
    }
  }

  const tenantId = resolvedTenantId;

  const projection = await buildLearningCareStudentProjection(db, tenantId, studentId);
  if (!projection) {
    throw new HttpsError('not-found', `Student ${studentId} not found in tenant ${tenantId}.`);
  }

  let familyViewsUpdated = 0;
  let studentSelfViewUpdated = false;

  // --- Update all active family views ----------------------------------
  // Use links already fetched above; no tenant filter — write projection to
  // every active link so parents always see up-to-date data.

  for (const linkDoc of allLinksSnap.docs) {
    const link = linkDoc.data();
    const familyId = link.familyId || link.parentUserId;
    await db.collection('familyStudentViews').doc(familyId)
      .collection('students').doc(studentId).set({
        ...projection.student,
        familyId,
        sourceTenantId: tenantId,
        permissions: normalizePermissions(link.permissions) || null,
        permissionsUpdatedAt: link.permissionsUpdatedAt || null,
        permissionsUpdatedBy: link.permissionsUpdatedBy || null,
        schedule: projection.schedule,
        tuition: projection.tuition,
        remainingSessions: projection.remainingSessions,
        attendance: projection.attendance,
        vouchers: projection.vouchers,
        teacherNotes: projection.teacherNotes,
        classes: projection.classes,
        summary: projection.summary,
        multiClassWarning: projection.multiClassWarning || null,
        projectionSyncedAt: projection.syncedAt,
        // Enhanced tuition data
        tuitionSummary: projection.tuitionSummary,
        recentInvoices: projection.recentInvoices,
        recentPayments: projection.recentPayments,
        updatedAt: now,
      }, { merge: true });
    familyViewsUpdated++;
  }

  // --- Update student self view -----------------------------------------
  const profileQuery = await db.collection('studentProfiles')
    .where('studentId', '==', studentId)
    .limit(1)
    .get();

  if (!profileQuery.empty) {
    const studentUid = profileQuery.docs[0].id;
    await db.collection('studentSelfViews').doc(studentUid).set({
      ...projection.student,
      sourceTenantId: tenantId,
      schedule: projection.schedule,
      tuition: projection.tuition,
      remainingSessions: projection.remainingSessions,
      attendance: projection.attendance,
      vouchers: projection.vouchers,
      teacherNotes: projection.teacherNotes,
      classes: projection.classes,
      summary: projection.summary,
      multiClassWarning: projection.multiClassWarning || null,
      projectionSyncedAt: projection.syncedAt,
      // Enhanced tuition data
      tuitionSummary: projection.tuitionSummary,
      recentInvoices: projection.recentInvoices,
      recentPayments: projection.recentPayments,
      updatedAt: now,
    }, { merge: true });
    studentSelfViewUpdated = true;
  }

  // --- Sync achievements (goals, badges, reward points) ---------------
  let achievements = null;
  try {
    achievements = await _syncStudentAchievements(
      db, tenantId, studentId,
      projection._rawAttendance || [],
      projection._rawProgress || [],
    );
  } catch (achErr) {
    // Achievement sync failure should not block dashboard sync
    console.error('Achievement sync failed for', studentId, achErr.message);
  }

  const returnSections = {
    schedule: Boolean(projection.schedule),
    tuition: Boolean(projection.tuition),
    remainingSessions: Boolean(projection.remainingSessions),
    attendance: projection.attendance.total > 0,
    vouchers: false,
    teacherNotes: projection.teacherNotes.available,
  };

  await writeAuditLog(db, {
    actorUid,
    action: 'sync_student_dashboard_projection',
    studentId,
    tenantId,
    details: {
      familyViewsUpdated,
      studentSelfViewUpdated,
      projectionSyncedAt: projection.syncedAt,
      activeClassCount: projection.summary.activeClassCount,
      sections: returnSections,
    },
  });

  return {
    success: true,
    message: `Dashboard synced: ${projection.summary.activeClassCount} lớp, ${familyViewsUpdated} family view(s), student self view ${studentSelfViewUpdated ? 'updated' : 'not found'}.`,
    data: {
      studentId,
      familyViewsUpdated,
      studentSelfViewUpdated,
      projectionSyncedAt: projection.syncedAt,
      sections: returnSections,
      summary: projection.summary,
      multiClassWarning: projection.multiClassWarning || null,
      achievements: achievements || null,
    },
  };
});

/* ------------------------------------------------------------------ */
/*  Dashboard shared helpers                                           */
/* ------------------------------------------------------------------ */

/**
 * Assert caller has one of the given learningCareRole values.
 * Does NOT log – callers that need audit logging must do it manually.
 */
function assertRole(context, allowedRoles) {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const effective = context.auth.token.learningCareRole || context.auth.token.role;
  if (!allowedRoles.includes(effective)) {
    throw new HttpsError(
      'permission-denied',
      `Role '${effective || 'none'}' is not authorized for this action.`,
    );
  }
}

// Alias that also handles legacy canViewVoucher key (same impl as normalizeStoredLinkPermissions).
const normalizePermissions = normalizeStoredLinkPermissions;

/**
 * Return the active parentStudentLink for (parentUid, studentId), or null.
 */
async function getActiveParentStudentLink(db, parentUid, studentId) {
  const linkId = `${parentUid}_${studentId}`;
  const snap = await db.collection('parentStudentLinks').doc(linkId).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (String(data.status || '').toLowerCase() !== 'active') return null;
  return { id: linkId, ...data };
}

const _DENIED_SECTION = { allowed: false, reason: 'disabled_by_center' };

/**
 * Return a copy of rawDashboard with each permission-gated section replaced
 * by _DENIED_SECTION when the corresponding permission is false/missing.
 * Also filters each entry in classes[] and the summary object.
 * Default-deny when permissions is null/undefined.
 */
function filterDashboardByPermissions(rawDashboard, permissions) {
  const d = rawDashboard || {};
  const p = permissions || {};

  function filterClassEntry(cls) {
    if (!cls) return null;
    return {
      classId: cls.classId || null,
      className: cls.className || null,
      status: cls.status || null,
      enrollmentStatus: cls.enrollmentStatus || null,
      teacher: cls.teacher || null,
      warnings: cls.warnings || [],
      schedule: p.canViewSchedule ? (cls.schedule ?? null) : _DENIED_SECTION,
      tuition: p.canViewTuition ? (cls.tuition ?? null) : _DENIED_SECTION,
      remainingSessions: p.canViewRemainingSessions ? (cls.remainingSessions ?? null) : _DENIED_SECTION,
      attendance: p.canViewAttendance ? (cls.attendance ?? null) : _DENIED_SECTION,
      teacherNotes: p.canViewTeacherNotes ? (cls.teacherNotes ?? null) : _DENIED_SECTION,
    };
  }

  function filterSummary(summary) {
    if (!summary) return null;
    const out = {
      activeClassCount: summary.activeClassCount ?? 0,
      hasMultipleActiveClasses: Boolean(summary.hasMultipleActiveClasses),
    };
    if (p.canViewRemainingSessions) out.totalRemainingSessions = summary.totalRemainingSessions;
    if (p.canViewTuition) {
      out.unpaidTuitionCount = summary.unpaidTuitionCount;
      out.hasMissingTuitionPrice = summary.hasMissingTuitionPrice;
    }
    if (p.canViewSchedule) out.hasMissingSchedule = summary.hasMissingSchedule;
    return out;
  }

  return {
    studentId: d.studentId || null,
    studentName: d.studentName || null,
    studentCode: d.studentCode || null,
    className: d.className || null,
    classId: d.classId || null,
    status: d.status || null,
    // Top-level permission-gated sections (backward compat)
    schedule: p.canViewSchedule ? (d.schedule ?? null) : _DENIED_SECTION,
    tuition: p.canViewTuition ? (d.tuition ?? null) : _DENIED_SECTION,
    remainingSessions: p.canViewRemainingSessions ? (d.remainingSessions ?? null) : _DENIED_SECTION,
    attendance: p.canViewAttendance ? (d.attendance ?? null) : _DENIED_SECTION,
    vouchers: p.canViewVouchers ? (d.vouchers ?? null) : _DENIED_SECTION,
    teacherNotes: p.canViewTeacherNotes ? (d.teacherNotes ?? null) : _DENIED_SECTION,
    // Multi-class (each entry filtered by the same permissions)
    classes: Array.isArray(d.classes) ? d.classes.map(filterClassEntry) : [],
    summary: filterSummary(d.summary || null),
    multiClassWarning: d.multiClassWarning || null,
  };
}

/**
 * Write one entry to learningCareAccessLogs (separate from learningCareAuditLogs).
 * Never throws – callers use .catch(() => {}) so a log failure never blocks the response.
 */
async function writeAccessLog(db, { callerUid, role, action, studentId, familyId, tenantId, result, details }) {
  await db.collection('learningCareAccessLogs').add({
    actorUid: callerUid,
    role: role || null,
    action,
    studentId: studentId || null,
    familyId: familyId || null,
    tenantId: tenantId || null,
    result: result || 'success',
    details: details || null,
    timestamp: FieldValue.serverTimestamp(),
  });
}

/* ------------------------------------------------------------------ */
/*  13. getLearningCareParentDashboard                                */
/* ------------------------------------------------------------------ */

exports.getLearningCareParentDashboard = onCall({ region: REGION }, async (request) => {
  const db = getFirestore();

  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const lcRole = request.auth.token.learningCareRole;
  if (lcRole !== 'PARENT') {
    await writeAccessLog(db, {
      callerUid: request.auth.uid,
      role: lcRole || request.auth.token.role || null,
      action: 'access_denied_role',
      result: 'error',
      details: { reason: 'not_parent', callerRole: lcRole },
    }).catch(() => {});
    throw new HttpsError('permission-denied', 'Only PARENT accounts may access the parent dashboard.');
  }

  // Never trust parentUid from input – always derive from auth context.
  const parentUid = request.auth.uid;
  const { studentId } = request.data || {};

  // ---- List mode: no studentId ----------------------------------------
  if (!studentId) {
    const linksSnap = await db.collection('parentStudentLinks')
      .where('parentUserId', '==', parentUid)
      .where('status', '==', 'active')
      .get();

    await writeAccessLog(db, {
      callerUid: parentUid,
      role: 'PARENT',
      action: 'parent_dashboard_list_students',
      result: 'success',
      details: { count: linksSnap.size },
    }).catch(() => {});

    const students = linksSnap.docs.map(docSnap => {
      const d = docSnap.data();
      return {
        studentId: d.studentId || null,
        studentName: d.studentName || null,
        studentCode: d.studentCode || null,
        className: d.className || null,
        permissions: normalizePermissions(d.permissions) || null,
        linkId: docSnap.id,
      };
    });

    return {
      success: true,
      message: 'Student list loaded.',
      data: { students },
    };
  }

  // ---- Detail mode: with studentId ------------------------------------
  const link = await getActiveParentStudentLink(db, parentUid, studentId);

  if (!link) {
    await writeAccessLog(db, {
      callerUid: parentUid,
      role: 'PARENT',
      action: 'access_denied_missing_link',
      studentId,
      result: 'error',
      details: { reason: 'no_active_link' },
    }).catch(() => {});
    throw new HttpsError('permission-denied', 'No active link found for this student.');
  }

  const permissions = normalizePermissions(link.permissions);
  const familyId = link.familyId || parentUid;
  const tenantId = link.sourceTenantId || null;

  const viewSnap = await db
    .collection('familyStudentViews')
    .doc(familyId)
    .collection('students')
    .doc(studentId)
    .get();
  const rawDashboard = viewSnap.exists ? viewSnap.data() : {};

  // Filter sections; default-deny if permissions is null (missing from link).
  const dashboard = filterDashboardByPermissions(rawDashboard, permissions);

  await writeAccessLog(db, {
    callerUid: parentUid,
    role: 'PARENT',
    action: 'parent_dashboard_view_student',
    studentId,
    familyId,
    tenantId,
    result: 'success',
    details: { linkId: link.id, permissionsConfigured: Boolean(link.permissions) },
  }).catch(() => {});

  return {
    success: true,
    message: 'Parent dashboard loaded.',
    data: {
      studentId,
      familyId,
      linkId: link.id,
      permissions,
      dashboard,
    },
  };
});

/* ------------------------------------------------------------------ */
/*  14. getLearningCareStudentDashboard                               */
/* ------------------------------------------------------------------ */

exports.getLearningCareStudentDashboard = onCall({ region: REGION }, async (request) => {
  const db = getFirestore();

  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const lcRole = request.auth.token.learningCareRole;
  if (lcRole !== 'STUDENT') {
    await writeAccessLog(db, {
      callerUid: request.auth.uid,
      role: lcRole || request.auth.token.role || null,
      action: 'access_denied_role',
      result: 'error',
      details: { reason: 'not_student', callerRole: lcRole },
    }).catch(() => {});
    throw new HttpsError('permission-denied', 'Only STUDENT accounts may access the student dashboard.');
  }

  // Never trust studentUid from input – always derive from auth context.
  const studentUid = request.auth.uid;
  const { studentId: requestedStudentId } = request.data || {};

  // Load student profile to verify identity.
  const profileSnap = await db.collection('studentProfiles').doc(studentUid).get();
  if (!profileSnap.exists) {
    await writeAccessLog(db, {
      callerUid: studentUid,
      role: 'STUDENT',
      action: 'access_denied_missing_link',
      result: 'error',
      details: { reason: 'no_student_profile' },
    }).catch(() => {});
    throw new HttpsError('permission-denied', 'Student profile not found.');
  }

  const profile = profileSnap.data();
  const ownStudentId = String(profile.studentId || '').trim();

  // Reject if caller requests a different student's dashboard.
  if (requestedStudentId && requestedStudentId !== ownStudentId) {
    await writeAccessLog(db, {
      callerUid: studentUid,
      role: 'STUDENT',
      action: 'access_denied_missing_permission',
      studentId: requestedStudentId,
      result: 'error',
      details: { reason: 'student_id_mismatch', ownStudentId },
    }).catch(() => {});
    throw new HttpsError('permission-denied', 'You may only access your own student dashboard.');
  }

  const resolvedStudentId = ownStudentId;

  const viewSnap = await db.collection('studentSelfViews').doc(studentUid).get();
  const rawDashboard = viewSnap.exists ? viewSnap.data() : {};

  await writeAccessLog(db, {
    callerUid: studentUid,
    role: 'STUDENT',
    action: 'student_dashboard_view_self',
    studentId: resolvedStudentId,
    tenantId: profile.tenantId || null,
    result: 'success',
    details: { hasView: viewSnap.exists },
  }).catch(() => {});

  return {
    success: true,
    message: 'Student dashboard loaded.',
    data: {
      studentId: resolvedStudentId,
      studentUid,
      dashboard: rawDashboard,
    },
  };
});

/* ------------------------------------------------------------------ */
/*  16. syncStudentAchievements — standalone callable                   */
/* ------------------------------------------------------------------ */

exports.syncStudentAchievements = onCall({ region: REGION }, async (request) => {
  assertStaff(request);

  const { studentId } = request.data || {};
  if (!studentId) {
    throw new HttpsError('invalid-argument', 'studentId is required.');
  }

  const db = getFirestore();
  const tenantId = request.auth.uid;

  // Load raw attendance and progress for the student
  const [attendanceSnap, progressSnap] = await Promise.all([
    db.collection('users').doc(tenantId)
      .collection('attendance').where('student_id', '==', studentId).limit(500).get(),
    db.collection('users').doc(tenantId)
      .collection('student_progress').where('student_id', '==', studentId).limit(50).get(),
  ]);

  const allAttendance = attendanceSnap.docs.map(d => d.data());
  const allProgress = progressSnap.docs.map(d => d.data())
    .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));

  const result = await _syncStudentAchievements(db, tenantId, studentId, allAttendance, allProgress);

  await writeAuditLog(db, {
    actorUid: request.auth.uid,
    action: 'sync_student_achievements',
    studentId,
    tenantId,
    details: result,
  });

  return {
    success: true,
    message: `Achievements synced: ${result.goalsCount} goals, ${result.badgesCount} badges, ${result.totalPoints} points.`,
    data: result,
  };
});

/* ================================================================== */
/*  LEARNINGCARE CMS MODULE                                           */
/* ================================================================== */

/* ------------------------------------------------------------------ */
/*  CMS Helpers                                                        */
/* ------------------------------------------------------------------ */

function assertCmsPrivileged(request) {
  assertStaff(request);
}

async function writeCmsAuditLog(db, actorUid, action, targetId, targetType, details = {}) {
  const logData = {
    timestamp: FieldValue.serverTimestamp(),
    actorUid,
    action,
    targetId: targetId || null,
    targetType,
    details,
  };
  await db.collection('learningCareCmsAuditLogs').add(logData).catch(() => {});
}

/* ------------------------------------------------------------------ */
/*  17. getLearningCareCmsDashboard                                    */
/* ------------------------------------------------------------------ */

exports.getLearningCareCmsDashboard = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const db = getFirestore();
  const docSnap = await db.collection('learningCareCms').doc('dashboard').get();

  if (!docSnap.exists) {
    return {
      success: true,
      message: 'No dashboard content configured yet.',
      data: {},
    };
  }

  return {
    success: true,
    message: 'Dashboard content loaded.',
    data: { id: docSnap.id, ...docSnap.data() },
  };
});

/* ------------------------------------------------------------------ */
/*  18. saveLearningCareCmsDashboard                                   */
/* ------------------------------------------------------------------ */

exports.saveLearningCareCmsDashboard = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { data } = request.data || {};
  if (!data || typeof data !== 'object') {
    throw new HttpsError('invalid-argument', 'data is required.');
  }

  const db = getFirestore();
  const now = FieldValue.serverTimestamp();
  const actorUid = request.auth.uid;

  const updateData = {
    ...data,
    updatedAt: now,
    updatedBy: actorUid,
  };

  await db.collection('learningCareCms').doc('dashboard').set(updateData, { merge: true });

  await writeCmsAuditLog(db, actorUid, 'update_dashboard_content', 'dashboard', 'dashboard', { fields: Object.keys(data) });

  return {
    success: true,
    message: 'Dashboard content saved.',
    data: { id: 'dashboard', item: updateData },
  };
});

/* ------------------------------------------------------------------ */
/*  19. listLearningCareBanners                                        */
/* ------------------------------------------------------------------ */

exports.listLearningCareBanners = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const db = getFirestore();
  const snap = await db.collection('learningCareCmsBanners').orderBy('priority', 'desc').get();

  const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return {
    success: true,
    message: `Loaded ${items.length} banners.`,
    data: { items, count: items.length },
  };
});

/* ------------------------------------------------------------------ */
/*  20. saveLearningCareBanner                                         */
/* ------------------------------------------------------------------ */

exports.saveLearningCareBanner = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { data } = request.data || {};
  if (!data || typeof data !== 'object') {
    throw new HttpsError('invalid-argument', 'data is required.');
  }

  const db = getFirestore();
  const now = FieldValue.serverTimestamp();
  const actorUid = request.auth.uid;

  const isNew = !data.id;
  const bannerId = data.id || db.collection('learningCareCmsBanners').doc().id;

  const bannerData = {
    ...data,
    id: bannerId,
    updatedAt: now,
    updatedBy: actorUid,
  };
  if (isNew) {
    bannerData.createdAt = now;
    bannerData.createdBy = actorUid;
  }

  // Remove undefined fields
  Object.keys(bannerData).forEach(key => bannerData[key] === undefined && delete bannerData[key]);

  await db.collection('learningCareCmsBanners').doc(bannerId).set(bannerData, { merge: true });

  await writeCmsAuditLog(db, actorUid, isNew ? 'create_banner' : 'update_banner', bannerId, 'banner', { title: data.title });

  return {
    success: true,
    message: isNew ? 'Banner created.' : 'Banner updated.',
    data: { id: bannerId, item: bannerData },
  };
});

/* ------------------------------------------------------------------ */
/*  21. deleteLearningCareBanner                                       */
/* ------------------------------------------------------------------ */

exports.deleteLearningCareBanner = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { bannerId } = request.data || {};
  if (!bannerId) {
    throw new HttpsError('invalid-argument', 'bannerId is required.');
  }

  const db = getFirestore();
  await db.collection('learningCareCmsBanners').doc(bannerId).delete();

  await writeCmsAuditLog(db, request.auth.uid, 'delete_banner', bannerId, 'banner');

  return {
    success: true,
    message: 'Banner deleted.',
  };
});

/* ------------------------------------------------------------------ */
/*  22. listLearningCareAnnouncements                                  */
/* ------------------------------------------------------------------ */

exports.listLearningCareAnnouncements = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const db = getFirestore();
  const snap = await db.collection('learningCareCmsAnnouncements').orderBy('createdAt', 'desc').get();

  const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return {
    success: true,
    message: `Loaded ${items.length} announcements.`,
    data: { items, count: items.length },
  };
});

/* ------------------------------------------------------------------ */
/*  23. saveLearningCareAnnouncement                                   */
/* ------------------------------------------------------------------ */

exports.saveLearningCareAnnouncement = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { data } = request.data || {};
  if (!data || typeof data !== 'object') {
    throw new HttpsError('invalid-argument', 'data is required.');
  }

  const db = getFirestore();
  const now = FieldValue.serverTimestamp();
  const actorUid = request.auth.uid;

  const isNew = !data.id;
  const announcementId = data.id || db.collection('learningCareCmsAnnouncements').doc().id;

  const announcementData = {
    ...data,
    id: announcementId,
    updatedAt: now,
    updatedBy: actorUid,
  };
  if (isNew) {
    announcementData.createdAt = now;
    announcementData.createdBy = actorUid;
  }

  Object.keys(announcementData).forEach(key => announcementData[key] === undefined && delete announcementData[key]);

  await db.collection('learningCareCmsAnnouncements').doc(announcementId).set(announcementData, { merge: true });

  await writeCmsAuditLog(db, actorUid, isNew ? 'create_announcement' : 'update_announcement', announcementId, 'announcement', { title: data.title });

  return {
    success: true,
    message: isNew ? 'Announcement created.' : 'Announcement updated.',
    data: { id: announcementId, item: announcementData },
  };
});

/* ------------------------------------------------------------------ */
/*  24. deleteLearningCareAnnouncement                                 */
/* ------------------------------------------------------------------ */

exports.deleteLearningCareAnnouncement = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { announcementId } = request.data || {};
  if (!announcementId) {
    throw new HttpsError('invalid-argument', 'announcementId is required.');
  }

  const db = getFirestore();
  await db.collection('learningCareCmsAnnouncements').doc(announcementId).delete();

  await writeCmsAuditLog(db, request.auth.uid, 'delete_announcement', announcementId, 'announcement');

  return {
    success: true,
    message: 'Announcement deleted.',
  };
});

/* ------------------------------------------------------------------ */
/*  25. listLearningCareVouchers                                       */
/* ------------------------------------------------------------------ */

exports.listLearningCareVouchers = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const db = getFirestore();
  const snap = await db.collection('learningCareCmsVouchers').orderBy('createdAt', 'desc').get();

  const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return {
    success: true,
    message: `Loaded ${items.length} vouchers.`,
    data: { items, count: items.length },
  };
});

/* ------------------------------------------------------------------ */
/*  26. saveLearningCareVoucher                                        */
/* ------------------------------------------------------------------ */

exports.saveLearningCareVoucher = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { data } = request.data || {};
  if (!data || typeof data !== 'object') {
    throw new HttpsError('invalid-argument', 'data is required.');
  }

  const db = getFirestore();
  const now = FieldValue.serverTimestamp();
  const actorUid = request.auth.uid;

  const isNew = !data.id;
  const voucherId = data.id || db.collection('learningCareCmsVouchers').doc().id;

  const voucherData = {
    ...data,
    id: voucherId,
    updatedAt: now,
  };
  if (isNew) {
    voucherData.createdAt = now;
  }

  Object.keys(voucherData).forEach(key => voucherData[key] === undefined && delete voucherData[key]);

  await db.collection('learningCareCmsVouchers').doc(voucherId).set(voucherData, { merge: true });

  await writeCmsAuditLog(db, actorUid, isNew ? 'create_voucher' : 'update_voucher', voucherId, 'voucher', { code: data.code });

  return {
    success: true,
    message: isNew ? 'Voucher created.' : 'Voucher updated.',
    data: { id: voucherId, item: voucherData },
  };
});

/* ------------------------------------------------------------------ */
/*  27. deleteLearningCareVoucher                                      */
/* ------------------------------------------------------------------ */

exports.deleteLearningCareVoucher = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { voucherId } = request.data || {};
  if (!voucherId) {
    throw new HttpsError('invalid-argument', 'voucherId is required.');
  }

  const db = getFirestore();
  await db.collection('learningCareCmsVouchers').doc(voucherId).delete();

  await writeCmsAuditLog(db, request.auth.uid, 'delete_voucher', voucherId, 'voucher');

  return {
    success: true,
    message: 'Voucher deleted.',
  };
});

/* ------------------------------------------------------------------ */
/*  28. listLearningCareAchievements                                   */
/* ------------------------------------------------------------------ */

exports.listLearningCareAchievements = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const db = getFirestore();
  const snap = await db.collection('learningCareCmsAchievements').orderBy('createdAt', 'desc').get();

  const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return {
    success: true,
    message: `Loaded ${items.length} achievements.`,
    data: { items, count: items.length },
  };
});

/* ------------------------------------------------------------------ */
/*  29. saveLearningCareAchievement                                    */
/* ------------------------------------------------------------------ */

exports.saveLearningCareAchievement = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { data } = request.data || {};
  if (!data || typeof data !== 'object') {
    throw new HttpsError('invalid-argument', 'data is required.');
  }

  const db = getFirestore();
  const now = FieldValue.serverTimestamp();
  const actorUid = request.auth.uid;

  const isNew = !data.id;
  const achievementId = data.id || db.collection('learningCareCmsAchievements').doc().id;

  const achievementData = {
    ...data,
    id: achievementId,
    updatedAt: now,
  };
  if (isNew) {
    achievementData.createdAt = now;
  }

  Object.keys(achievementData).forEach(key => achievementData[key] === undefined && delete achievementData[key]);

  await db.collection('learningCareCmsAchievements').doc(achievementId).set(achievementData, { merge: true });

  await writeCmsAuditLog(db, actorUid, isNew ? 'create_achievement' : 'update_achievement', achievementId, 'achievement', { name: data.name });

  return {
    success: true,
    message: isNew ? 'Achievement created.' : 'Achievement updated.',
    data: { id: achievementId, item: achievementData },
  };
});

/* ------------------------------------------------------------------ */
/*  30. deleteLearningCareAchievement                                  */
/* ------------------------------------------------------------------ */

exports.deleteLearningCareAchievement = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { achievementId } = request.data || {};
  if (!achievementId) {
    throw new HttpsError('invalid-argument', 'achievementId is required.');
  }

  const db = getFirestore();
  await db.collection('learningCareCmsAchievements').doc(achievementId).delete();

  await writeCmsAuditLog(db, request.auth.uid, 'delete_achievement', achievementId, 'achievement');

  return {
    success: true,
    message: 'Achievement deleted.',
  };
});

/* ------------------------------------------------------------------ */
/*  31. getLearningCareChannelSettings                                 */
/* ------------------------------------------------------------------ */

exports.getLearningCareChannelSettings = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const db = getFirestore();
  const docSnap = await db.collection('learningCareCms').doc('settings').get();

  if (!docSnap.exists) {
    return {
      success: true,
      message: 'No channel settings configured yet.',
      data: {},
    };
  }

  return {
    success: true,
    message: 'Channel settings loaded.',
    data: { id: docSnap.id, ...docSnap.data() },
  };
});

/* ------------------------------------------------------------------ */
/*  32. saveLearningCareChannelSettings                                */
/* ------------------------------------------------------------------ */

exports.saveLearningCareChannelSettings = onCall({ region: REGION }, async (request) => {
  assertCmsPrivileged(request);

  const { data } = request.data || {};
  if (!data || typeof data !== 'object') {
    throw new HttpsError('invalid-argument', 'data is required.');
  }

  const db = getFirestore();
  const now = FieldValue.serverTimestamp();
  const actorUid = request.auth.uid;

  const updateData = {
    ...data,
    updatedAt: now,
    updatedBy: actorUid,
  };

  await db.collection('learningCareCms').doc('settings').set(updateData, { merge: true });

  await writeCmsAuditLog(db, actorUid, 'update_channel_settings', 'settings', 'channel_settings', { fields: Object.keys(data) });

  return {
    success: true,
    message: 'Channel settings saved.',
    data: { id: 'settings', item: updateData },
  };
});
