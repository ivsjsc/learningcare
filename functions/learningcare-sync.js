const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { createLearningCareProjector } = require('./learningcare-projector');

const REGION = 'asia-southeast1';

function projector() {
  return createLearningCareProjector({
    db: getFirestore(),
    auth: getAuth(),
    logger: console,
  });
}

function snapshotData(snapshot) {
  if (!snapshot || !snapshot.exists) return null;
  return { id: snapshot.id, ...snapshot.data() };
}

function cleanString(value) {
  return String(value ?? '').trim();
}

function getStudentId(data) {
  return cleanString(data?.studentId || data?.student_id || data?.id);
}

function getClassId(data) {
  return cleanString(data?.classId || data?.class_id || data?.id);
}

function unique(values) {
  return Array.from(new Set(values.map(cleanString).filter(Boolean)));
}

function impactedStudentIds(...docs) {
  return unique(docs.map(getStudentId));
}

function impactedClassIds(...docs) {
  return unique(docs.map(getClassId));
}

async function syncStudents(tenantId, studentIds) {
  const current = projector();
  const results = [];
  for (const studentId of studentIds) {
    results.push(await current.projectStudent(tenantId, studentId));
  }
  return results;
}

async function syncClasses(tenantId, classIds) {
  const current = projector();
  const results = [];
  for (const classId of classIds) {
    results.push(await current.syncStudentsForClass(tenantId, classId));
  }
  return results;
}

exports.onLearningCareParentStudentLinkWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'parentStudentLinks/{linkId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    const current = projector();

    if (!after || after.status !== 'active') {
      return current.cleanupLink(event.params.linkId, after || before);
    }

    return current.syncLink(event.params.linkId, after);
  },
);

exports.onLearningCareStudentWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/students/{studentId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    return syncStudents(event.params.tenantId, [event.params.studentId]);
  },
);

exports.onLearningCareEnrollmentWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/enrollments/{enrollmentId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareAttendanceWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/attendance/{attendanceId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareTuitionWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/tuition/{tuitionId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareStudentProgressWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/student_progress/{progressId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareMilestoneWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/learningMilestones/{milestoneId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareClassWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/classes/{classId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncClasses(event.params.tenantId, impactedClassIds(before, after, { id: event.params.classId }));
  },
);

exports.onLearningCareSessionWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/sessions/{sessionId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncClasses(event.params.tenantId, impactedClassIds(before, after));
  },
);

exports.onLearningCareSourceVoucherWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/voucherWallets/{walletItemId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareRewardLedgerWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/rewardPointLedger/{ledgerItemId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);

exports.onLearningCareStudentRewardWritten = onDocumentWritten(
  {
    region: REGION,
    document: 'users/{tenantId}/studentRewards/{rewardId}',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    const before = snapshotData(event.data?.before);
    const after = snapshotData(event.data?.after);
    return syncStudents(event.params.tenantId, impactedStudentIds(before, after));
  },
);
