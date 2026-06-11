const fs = require('fs');
const path = require('path');
const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} = require('@firebase/rules-unit-testing');
const {
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} = require('firebase/firestore');

const projectId = `learningcare-rules-${Date.now()}`;
const centerCareRulesPath = path.resolve(__dirname, '..', '..', 'centercare', 'firestore.rules');
const localRulesPath = path.resolve(__dirname, '..', 'firestore.rules');
const rulesPath = fs.existsSync(centerCareRulesPath) ? centerCareRulesPath : localRulesPath;

async function seed(db) {
  await Promise.all([
    setDoc(doc(db, 'parentStudentLinks', 'parentA_studentA'), {
      parentUserId: 'parentA',
      familyId: 'parentA',
      studentId: 'studentA',
      studentCode: 'IVS-A',
      status: 'active',
    }),
    setDoc(doc(db, 'parentStudentLinks', 'parentB_studentB'), {
      parentUserId: 'parentB',
      familyId: 'parentB',
      studentId: 'studentB',
      studentCode: 'IVS-B',
      status: 'active',
    }),
    setDoc(doc(db, 'parentStudentLinks', 'parentLinked_studentLinked'), {
      parentUserId: 'parentLinked',
      familyId: 'familyLinked',
      studentId: 'studentLinked',
      studentCode: 'IVS-LINK',
      status: 'active',
    }),
    setDoc(doc(db, 'parentStudentLinks', 'parentSpoof_studentSpoof'), {
      parentUserId: 'otherParent',
      familyId: 'familySpoof',
      studentId: 'studentSpoof',
      studentCode: 'IVS-SPOOF',
      status: 'active',
    }),
    setDoc(doc(db, 'parentStudentLinks', 'parentMismatch_studentMismatch'), {
      parentUserId: 'parentMismatch',
      familyId: 'familyMismatch',
      studentId: 'otherStudent',
      studentCode: 'IVS-MISMATCH',
      status: 'active',
    }),
    setDoc(doc(db, 'parentStudentLinks', 'parentTenant_studentTenant'), {
      parentUserId: 'parentTenant',
      familyId: 'familyTenant',
      studentId: 'studentTenant',
      studentCode: 'IVS-TENANT',
      status: 'active',
      sourceTenantId: 'tenantA',
    }),
    setDoc(doc(db, 'families', 'parentA'), {
      familyId: 'parentA',
      parentUserIds: ['parentA'],
      studentIds: ['studentA'],
      status: 'active',
    }),
    setDoc(doc(db, 'families', 'parentB'), {
      familyId: 'parentB',
      parentUserIds: ['parentB'],
      studentIds: ['studentB'],
      status: 'active',
    }),
    setDoc(doc(db, 'familyStudentViews', 'parentA', 'students', 'studentA'), {
      studentId: 'studentA',
      studentCode: 'IVS-A',
      studentName: 'Student A',
      tuition: { status: 'partial', amountDue: 1000000 },
      remainingSessions: 4,
    }),
    setDoc(doc(db, 'familyStudentViews', 'parentB', 'students', 'studentB'), {
      studentId: 'studentB',
      studentCode: 'IVS-B',
      studentName: 'Student B',
      tuition: { status: 'paid', amountDue: 0 },
      remainingSessions: 12,
    }),
    setDoc(doc(db, 'familyStudentViews', 'familyLinked', 'students', 'studentLinked'), {
      studentId: 'studentLinked',
      studentCode: 'IVS-LINK',
      studentName: 'Student Linked',
      tuition: { status: 'paid', amountDue: 0 },
      remainingSessions: 8,
    }),
    setDoc(doc(db, 'familyStudentViews', 'familySpoof', 'students', 'studentSpoof'), {
      studentId: 'studentSpoof',
      studentCode: 'IVS-SPOOF',
      studentName: 'Student Spoof',
      tuition: { status: 'paid', amountDue: 0 },
      remainingSessions: 8,
    }),
    setDoc(doc(db, 'familyStudentViews', 'familyMismatch', 'students', 'studentMismatch'), {
      studentId: 'studentMismatch',
      studentCode: 'IVS-MISMATCH',
      studentName: 'Student Mismatch',
      tuition: { status: 'paid', amountDue: 0 },
      remainingSessions: 8,
    }),
    setDoc(doc(db, 'familyStudentViews', 'familyTenant', 'students', 'studentTenant'), {
      studentId: 'studentTenant',
      studentCode: 'IVS-TENANT',
      studentName: 'Student Tenant',
      tuition: { status: 'paid', amountDue: 0 },
      remainingSessions: 8,
      sourceTenantId: 'tenantB',
    }),
    setDoc(doc(db, 'studentSelfViews', 'studentUidA'), {
      studentId: 'studentA',
      studentCode: 'IVS-A',
      studentName: 'Student A',
      remainingSessions: 4,
    }),
    setDoc(doc(db, 'studentSelfViews', 'studentUidB'), {
      studentId: 'studentB',
      studentCode: 'IVS-B',
      studentName: 'Student B',
      remainingSessions: 12,
    }),
    setDoc(doc(db, 'studentAttendanceSummaries', 'studentA'), {
      studentId: 'studentA',
      present: 8,
      late: 1,
      absent: 1,
      excused: 2,
      remainingSessions: 4,
    }),
    setDoc(doc(db, 'studentAttendanceSummaries', 'studentB'), {
      studentId: 'studentB',
      present: 3,
      late: 0,
      absent: 0,
      excused: 0,
      remainingSessions: 12,
    }),
    setDoc(doc(db, 'studentAttendanceSummaries', 'studentSpoof'), {
      studentId: 'studentSpoof',
      present: 1,
      late: 0,
      absent: 0,
      excused: 0,
      remainingSessions: 8,
    }),
    setDoc(doc(db, 'studentAttendanceSummaries', 'studentMismatch'), {
      studentId: 'studentMismatch',
      present: 1,
      late: 0,
      absent: 0,
      excused: 0,
      remainingSessions: 8,
    }),
    setDoc(doc(db, 'studentAttendanceSummaries', 'studentTenant'), {
      studentId: 'studentTenant',
      present: 1,
      late: 0,
      absent: 0,
      excused: 0,
      remainingSessions: 8,
      sourceTenantId: 'tenantB',
    }),
    setDoc(doc(db, 'studentLearningPaths', 'studentA'), {
      studentId: 'studentA',
      currentLevel: 'A1',
      progressPercent: 70,
    }),
    setDoc(doc(db, 'studentLearningPaths', 'studentB'), {
      studentId: 'studentB',
      currentLevel: 'A2',
      progressPercent: 20,
    }),
    setDoc(doc(db, 'voucherWallets', 'walletA'), {
      ownerUserId: 'parentA',
      studentId: 'studentA',
      status: 'available',
      campaignId: 'campaignA',
      voucherCode: 'LC-A',
    }),
    setDoc(doc(db, 'voucherWallets', 'walletB'), {
      ownerUserId: 'parentB',
      studentId: 'studentB',
      status: 'available',
      campaignId: 'campaignB',
      voucherCode: 'LC-B',
    }),
    setDoc(doc(db, 'voucherWallets', 'walletStudentA'), {
      ownerUserId: 'studentUidA',
      studentId: 'studentA',
      status: 'available',
      campaignId: 'studentCampaignA',
      voucherCode: 'LC-SA',
    }),
    setDoc(doc(db, 'familyNotifications', 'parentA', 'items', 'n1'), {
      title: 'Tuition',
      body: 'Due soon',
      type: 'tuition',
      read: false,
    }),
    setDoc(doc(db, 'users', 'centerA', 'tuition', 'tuitionA'), {
      student_id: 'studentA',
      amountDue: 1000000,
      status: 'partial',
    }),
    setDoc(doc(db, 'users', 'centerA', 'attendance', 'attendanceA'), {
      student_id: 'studentA',
      status: 'present',
    }),
  ]);
}

async function run() {
  const testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: fs.readFileSync(rulesPath, 'utf8'),
    },
  });

  try {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seed(context.firestore());
    });

    const parentA = testEnv.authenticatedContext('parentA', {
      learningCareRole: 'PARENT',
      role: 'PARENT',
      familyIds: ['parentA'],
      studentIds: ['studentA'],
    }).firestore();
    const parentB = testEnv.authenticatedContext('parentB', {
      learningCareRole: 'PARENT',
      role: 'PARENT',
      familyIds: ['parentB'],
      studentIds: ['studentB'],
    }).firestore();
    const studentA = testEnv.authenticatedContext('studentUidA', {
      learningCareRole: 'STUDENT',
      role: 'STUDENT',
      studentId: 'studentA',
      studentIds: ['studentA'],
    }).firestore();
    const noClaim = testEnv.authenticatedContext('parentA', {}).firestore();
    const parentLinked = testEnv.authenticatedContext('parentLinked', {
      learningCareRole: 'PARENT',
      role: 'PARENT',
    }).firestore();
    const parentSpoof = testEnv.authenticatedContext('parentSpoof', {
      learningCareRole: 'PARENT',
      role: 'PARENT',
    }).firestore();
    const parentMismatch = testEnv.authenticatedContext('parentMismatch', {
      learningCareRole: 'PARENT',
      role: 'PARENT',
    }).firestore();
    const parentTenant = testEnv.authenticatedContext('parentTenant', {
      learningCareRole: 'PARENT',
      role: 'PARENT',
    }).firestore();
    const unauth = testEnv.unauthenticatedContext().firestore();

    const staffAdmin = testEnv.authenticatedContext('centerA', {
      role: 'admin',
    }).firestore();

    await assertSucceeds(getDoc(doc(parentA, 'parentStudentLinks', 'parentA_studentA')));
    await assertSucceeds(getDoc(doc(studentA, 'parentStudentLinks', 'parentA_studentA')));
    // OWNER/ADMIN/STAFF read links so CenterCare can render "Phụ huynh đã liên kết"
    await assertSucceeds(getDoc(doc(staffAdmin, 'parentStudentLinks', 'parentA_studentA')));
    await assertFails(setDoc(doc(staffAdmin, 'parentStudentLinks', 'parentA_studentA'), { hacked: true }, { merge: true }));
    await assertFails(getDoc(doc(parentA, 'parentStudentLinks', 'parentB_studentB')));
    await assertFails(getDoc(doc(noClaim, 'parentStudentLinks', 'parentA_studentA')));
    await assertFails(setDoc(doc(parentA, 'parentStudentLinks', 'parentA_studentC'), {
      parentUserId: 'parentA',
      familyId: 'parentA',
      studentId: 'studentC',
      status: 'active',
    }));
    await assertFails(updateDoc(doc(parentA, 'parentStudentLinks', 'parentA_studentA'), { status: 'revoked' }));
    await assertFails(deleteDoc(doc(parentA, 'parentStudentLinks', 'parentA_studentA')));

    await assertSucceeds(getDoc(doc(parentA, 'familyStudentViews', 'parentA', 'students', 'studentA')));
    await assertSucceeds(getDoc(doc(parentA, 'families', 'parentA')));
    await assertSucceeds(getDoc(doc(parentA, 'studentAttendanceSummaries', 'studentA')));
    await assertSucceeds(getDoc(doc(parentA, 'studentLearningPaths', 'studentA')));
    await assertSucceeds(getDoc(doc(parentA, 'voucherWallets', 'walletA')));
    await assertSucceeds(getDoc(doc(parentA, 'familyNotifications', 'parentA', 'items', 'n1')));

    await assertFails(getDoc(doc(parentA, 'familyStudentViews', 'parentB', 'students', 'studentB')));
    await assertFails(getDoc(doc(parentA, 'families', 'parentB')));
    await assertFails(getDoc(doc(parentA, 'studentAttendanceSummaries', 'studentB')));
    await assertFails(getDoc(doc(parentA, 'studentLearningPaths', 'studentB')));
    await assertFails(getDoc(doc(parentA, 'voucherWallets', 'walletB')));
    await assertFails(getDoc(doc(parentA, 'users', 'centerA', 'tuition', 'tuitionA')));
    await assertFails(getDoc(doc(parentA, 'users', 'centerA', 'attendance', 'attendanceA')));

    await assertSucceeds(getDoc(doc(parentB, 'familyStudentViews', 'parentB', 'students', 'studentB')));
    await assertFails(getDoc(doc(parentB, 'familyStudentViews', 'parentA', 'students', 'studentA')));
    await assertSucceeds(getDoc(doc(parentLinked, 'familyStudentViews', 'familyLinked', 'students', 'studentLinked')));
    await assertFails(getDoc(doc(parentLinked, 'familyStudentViews', 'parentA', 'students', 'studentA')));
    await assertFails(getDoc(doc(parentSpoof, 'familyStudentViews', 'familySpoof', 'students', 'studentSpoof')));
    await assertFails(getDoc(doc(parentSpoof, 'studentAttendanceSummaries', 'studentSpoof')));
    await assertFails(getDoc(doc(parentMismatch, 'familyStudentViews', 'familyMismatch', 'students', 'studentMismatch')));
    await assertFails(getDoc(doc(parentMismatch, 'studentAttendanceSummaries', 'studentMismatch')));
    await assertFails(getDoc(doc(parentTenant, 'familyStudentViews', 'familyTenant', 'students', 'studentTenant')));
    await assertFails(getDoc(doc(parentTenant, 'studentAttendanceSummaries', 'studentTenant')));

    await assertSucceeds(getDoc(doc(studentA, 'studentSelfViews', 'studentUidA')));
    await assertSucceeds(getDoc(doc(studentA, 'studentAttendanceSummaries', 'studentA')));
    await assertSucceeds(getDoc(doc(studentA, 'studentLearningPaths', 'studentA')));
    await assertSucceeds(getDoc(doc(studentA, 'voucherWallets', 'walletStudentA')));
    await assertFails(getDoc(doc(studentA, 'studentSelfViews', 'studentUidB')));
    await assertFails(getDoc(doc(studentA, 'studentAttendanceSummaries', 'studentB')));
    await assertFails(getDoc(doc(studentA, 'familyStudentViews', 'parentA', 'students', 'studentA')));

    await assertFails(getDoc(doc(noClaim, 'familyStudentViews', 'parentA', 'students', 'studentA')));
    await assertFails(getDoc(doc(unauth, 'familyStudentViews', 'parentA', 'students', 'studentA')));

    await assertFails(setDoc(doc(parentA, 'familyStudentViews', 'parentA', 'students', 'studentA'), { hacked: true }, { merge: true }));
    await assertFails(setDoc(doc(parentA, 'studentSelfViews', 'studentUidA'), { hacked: true }, { merge: true }));
    await assertFails(setDoc(doc(parentA, 'studentAttendanceSummaries', 'studentA'), { hacked: true }, { merge: true }));
    await assertFails(setDoc(doc(parentA, 'studentLearningPaths', 'studentA'), { hacked: true }, { merge: true }));
    await assertFails(setDoc(doc(parentA, 'studentScheduleViews', 'studentA', 'sessions', 'sessionA'), { hacked: true }));
    await assertFails(setDoc(doc(parentA, 'voucherWallets', 'walletA'), { hacked: true }, { merge: true }));
    await assertFails(setDoc(doc(parentA, 'familyNotifications', 'parentA', 'items', 'n1'), { hacked: true }, { merge: true }));

    console.log('learningcare rules ok');
  } finally {
    await testEnv.cleanup();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
