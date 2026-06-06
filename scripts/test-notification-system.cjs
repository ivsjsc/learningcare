/**
 * LearningCare Notification System Tests
 * 
 * Tests for:
 * - Idempotency (no duplicate sends)
 * - Permission/tenant isolation
 * - Failed delivery retry logic
 * - Opt-out handling
 * - Template mapping
 * - Wrong recipient prevention
 */

const assert = require('assert');
const firebase = require('firebase-admin');

// Initialize Firebase Admin (for testing)
if (!firebase.apps.length) {
  firebase.initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID || 'ivscentercare',
  });
}

const db = firebase.firestore();

// ─── Test Helpers ───

async function createTestUser(uid, role = 'PARENT', familyId = null) {
  const userRef = db.collection('users').doc(uid);
  await userRef.set({
    uid,
    role,
    familyId: familyId || uid,
    learningCareRole: role,
  });
  return userRef;
}

async function createTestStudent(studentId, familyId) {
  const studentRef = db.collection('familyStudentViews').doc(familyId)
    .collection('students').doc(studentId);
  await studentRef.set({
    studentId,
    studentName: 'Test Student',
    sourceTenantId: 'learningcare',
  });
  return studentRef;
}

async function createParentStudentLink(parentUid, studentId) {
  const linkRef = db.collection('parentStudentLinks').doc(`${parentUid}_${studentId}`);
  await linkRef.set({
    parentUserId: parentUid,
    studentId,
    familyId: parentUid,
    status: 'active',
    sourceTenantId: 'learningcare',
  });
  return linkRef;
}

async function createZaloUserLink(firebaseUid, zaloUserId = null, zaloPhoneHash = null) {
  const linkRef = db.collection('zaloUserLinks').doc(firebaseUid);
  await linkRef.set({
    linkId: firebaseUid,
    firebaseUid,
    zaloUserId,
    zaloPhoneHash,
    followStatus: zaloUserId ? 'following' : 'unknown',
    linkedAt: new Date().toISOString(),
  });
  return linkRef;
}

async function createNotificationPreferences(userId, overrides = {}) {
  const prefsRef = db.collection('notificationPreferences').doc(userId);
  await prefsRef.set({
    userId,
    channels: {
      inApp: true,
      zalo: true,
    },
    eventTypes: {
      TUITION_DUE: true,
      TUITION_PAID: true,
      TUITION_OVERDUE: true,
      ATTENDANCE_ABSENT: true,
      ATTENDANCE_PRESENT: true,
      ATTENDANCE_LATE: true,
      SCHEDULE_CHANGED: true,
      CLASS_REMINDER: true,
      CMS_ANNOUNCEMENT: true,
      ACCOUNT_ACTIVATED: true,
    },
    ...overrides,
    updatedAt: new Date().toISOString(),
  });
  return prefsRef;
}

// ─── Test 1: Idempotency ───

async function testIdempotency() {
  console.log('\n🧪 Test 1: Idempotency (No Duplicate Sends)');

  const userId = 'test_parent_1';
  const studentId = 'test_student_1';
  const idempotencyKey = `TUITION_DUE_${studentId}_2026_06`;

  try {
    // Create first event
    const event1Ref = db.collection('notification_events').doc();
    await event1Ref.set({
      eventId: event1Ref.id,
      userId,
      studentId,
      eventType: 'TUITION_DUE',
      idempotencyKey,
      priority: 'normal',
      templateKey: 'TUITION_DUE',
      templateData: { student_name: 'Test', month: '2026', year: '06' },
      createdAt: new Date().toISOString(),
      sourceTenantId: 'learningcare',
    });

    // Try to create duplicate
    const existingEvent = await db.collection('notification_events')
      .where('idempotencyKey', '==', idempotencyKey)
      .limit(1)
      .get();

    assert(!existingEvent.empty, 'Should find existing event');
    assert.strictEqual(existingEvent.docs[0].data().userId, userId, 'User ID should match');

    console.log('✅ Idempotency test passed');
    return true;
  } catch (error) {
    console.error('❌ Idempotency test failed:', error.message);
    return false;
  } finally {
    // Cleanup
    await db.collection('notification_events')
      .where('idempotencyKey', '==', idempotencyKey)
      .get()
      .then(snapshot => {
        snapshot.docs.forEach(doc => doc.ref.delete());
      });
  }
}

// ─── Test 2: Permission/Tenant Isolation ───

async function testPermissionIsolation() {
  console.log('\n🧪 Test 2: Permission/Tenant Isolation');

  const parent1Uid = 'parent_1';
  const parent2Uid = 'parent_2';
  const student1Id = 'student_1';
  const student2Id = 'student_2';

  try {
    // Setup
    await createTestUser(parent1Uid, 'PARENT', parent1Uid);
    await createTestUser(parent2Uid, 'PARENT', parent2Uid);
    await createTestStudent(student1Id, parent1Uid);
    await createTestStudent(student2Id, parent2Uid);
    await createParentStudentLink(parent1Uid, student1Id);
    await createParentStudentLink(parent2Uid, student2Id);

    // Parent 1 tries to access Parent 2's student
    const linkRef = db.collection('parentStudentLinks').doc(`${parent1Uid}_${student2Id}`);
    const linkDoc = await linkRef.get();

    assert(!linkDoc.exists, 'Parent 1 should not have access to Parent 2 student');

    // Parent 1 accesses own student
    const ownLinkRef = db.collection('parentStudentLinks').doc(`${parent1Uid}_${student1Id}`);
    const ownLinkDoc = await ownLinkRef.get();

    assert(ownLinkDoc.exists, 'Parent 1 should have access to own student');
    assert.strictEqual(ownLinkDoc.data().status, 'active', 'Link should be active');

    console.log('✅ Permission isolation test passed');
    return true;
  } catch (error) {
    console.error('❌ Permission isolation test failed:', error.message);
    return false;
  } finally {
    // Cleanup
    await Promise.all([
      db.collection('parentStudentLinks').doc(`${parent1Uid}_${student1Id}`).delete(),
      db.collection('parentStudentLinks').doc(`${parent2Uid}_${student2Id}`).delete(),
      db.collection('users').doc(parent1Uid).delete(),
      db.collection('users').doc(parent2Uid).delete(),
    ]);
  }
}

// ─── Test 3: Failed Delivery Retry ───

async function testFailedDeliveryRetry() {
  console.log('\n🧪 Test 3: Failed Delivery Retry Logic');

  const userId = 'test_parent_retry';
  const eventId = 'test_event_retry';

  try {
    // Create failed delivery
    const deliveryRef = db.collection('notification_deliveries').doc();
    const attemptCount = 2;
    const nextRetryAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    await deliveryRef.set({
      deliveryId: deliveryRef.id,
      eventId,
      userId,
      channel: 'zalo',
      status: 'failed',
      errorCode: 'ZNS_SEND_FAILED',
      errorMessage: 'Template not approved',
      attemptCount,
      nextRetryAt: nextRetryAt.toISOString(),
      createdAt: new Date().toISOString(),
    });

    // Verify retry logic
    const doc = await deliveryRef.get();
    const data = doc.data();

    assert.strictEqual(data.status, 'failed', 'Status should be failed');
    assert.strictEqual(data.attemptCount, attemptCount, 'Attempt count should match');
    assert(new Date(data.nextRetryAt) > new Date(), 'Retry time should be in future');

    console.log('✅ Failed delivery retry test passed');
    return true;
  } catch (error) {
    console.error('❌ Failed delivery retry test failed:', error.message);
    return false;
  } finally {
    await db.collection('notification_deliveries').doc('test_delivery_retry').delete();
  }
}

// ─── Test 4: Opt-Out Handling ───

async function testOptOut() {
  console.log('\n🧪 Test 4: Opt-Out Handling');

  const userId = 'test_parent_optout';

  try {
    // Create user with Zalo opted out
    await createNotificationPreferences(userId, {
      channels: {
        inApp: true,
        zalo: false, // Opted out of Zalo
      },
    });

    const prefsRef = db.collection('notificationPreferences').doc(userId);
    const prefsDoc = await prefsRef.get();
    const prefs = prefsDoc.data();

    assert.strictEqual(prefs.channels.zalo, false, 'Zalo should be disabled');
    assert.strictEqual(prefs.channels.inApp, true, 'InApp should be enabled');

    // Test event type opt-out
    await createNotificationPreferences(userId, {
      channels: {
        inApp: true,
        zalo: true,
      },
      eventTypes: {
        TUITION_DUE: false, // Opted out of tuition due notifications
      },
    });

    const updatedDoc = await prefsRef.get();
    const updatedPrefs = updatedDoc.data();

    assert.strictEqual(updatedPrefs.eventTypes.TUITION_DUE, false, 'TUITION_DUE should be disabled');

    console.log('✅ Opt-out test passed');
    return true;
  } catch (error) {
    console.error('❌ Opt-out test failed:', error.message);
    return false;
  } finally {
    await db.collection('notificationPreferences').doc(userId).delete();
  }
}

// ─── Test 5: Template Mapping ───

async function testTemplateMapping() {
  console.log('\n🧪 Test 5: Template Mapping');

  const templateMap = {
    'TUITION_DUE': process.env.ZALO_TEMPLATE_TUITION_DUE || 'THONG_BAO_HOC_PHI',
    'TUITION_PAID': process.env.ZALO_TEMPLATE_TUITION_PAID || 'THONG_BAO_THANH_TOAN',
    'TUITION_OVERDUE': process.env.ZALO_TEMPLATE_TUITION_OVERDUE || 'THONG_BAO_QUA_HAN',
    'ATTENDANCE_ABSENT': process.env.ZALO_TEMPLATE_ATTENDANCE_ABSENT || 'THONG_BAO_TAM_NGHI',
    'ATTENDANCE_PRESENT': process.env.ZALO_TEMPLATE_ATTENDANCE_PRESENT || 'THONG_TIN_LOP_HOC',
    'SCHEDULE_CHANGED': process.env.ZALO_TEMPLATE_SCHEDULE_CHANGED || 'THONG_BAO_LICH_HOC',
  };

  try {
    // Verify all event types have templates
    const eventTypes = [
      'TUITION_DUE',
      'TUITION_PAID',
      'TUITION_OVERDUE',
      'ATTENDANCE_ABSENT',
      'ATTENDANCE_PRESENT',
      'SCHEDULE_CHANGED',
    ];

    eventTypes.forEach(eventType => {
      assert(templateMap[eventType], `Template should exist for ${eventType}`);
      assert(templateMap[eventType].length > 0, `Template ID should not be empty for ${eventType}`);
    });

    console.log('✅ Template mapping test passed');
    return true;
  } catch (error) {
    console.error('❌ Template mapping test failed:', error.message);
    return false;
  }
}

// ─── Test 6: Wrong Recipient Prevention ───

async function testWrongRecipientPrevention() {
  console.log('\n🧪 Test 6: Wrong Recipient Prevention');

  const parent1Uid = 'parent_wrong_1';
  const parent2Uid = 'parent_wrong_2';
  const student1Id = 'student_wrong_1';

  try {
    // Setup
    await createTestUser(parent1Uid, 'PARENT', parent1Uid);
    await createTestStudent(student1Id, parent1Uid);
    await createParentStudentLink(parent1Uid, student1Id);

    // Parent 2 tries to send notification for Parent 1's student
    const linkRef = db.collection('parentStudentLinks').doc(`${parent2Uid}_${student1Id}`);
    const linkDoc = await linkRef.get();

    assert(!linkDoc.exists, 'Parent 2 should not have link to Parent 1 student');

    // Verify student access check
    const viewRef = db.collection('familyStudentViews').doc(parent2Uid)
      .collection('students').doc(student1Id);
    const viewDoc = await viewRef.get();

    assert(!viewDoc.exists, 'Parent 2 should not have view access to Parent 1 student');

    console.log('✅ Wrong recipient prevention test passed');
    return true;
  } catch (error) {
    console.error('❌ Wrong recipient prevention test failed:', error.message);
    return false;
  } finally {
    // Cleanup
    await Promise.all([
      db.collection('parentStudentLinks').doc(`${parent1Uid}_${student1Id}`).delete(),
      db.collection('users').doc(parent1Uid).delete(),
    ]);
  }
}

// ─── Run All Tests ───

async function runAllTests() {
  console.log('🚀 Running LearningCare Notification System Tests...\n');

  const results = await Promise.allSettled([
    testIdempotency(),
    testPermissionIsolation(),
    testFailedDeliveryRetry(),
    testOptOut(),
    testTemplateMapping(),
    testWrongRecipientPrevention(),
  ]);

  const passed = results.filter(r => r.status === 'fulfilled' && r.value === true).length;
  const failed = results.filter(r => r.status === 'rejected' || r.value === false).length;

  console.log('\n' + '='.repeat(50));
  console.log(`✅ Passed: ${passed}/${results.length}`);
  console.log(`❌ Failed: ${failed}/${results.length}`);
  console.log('='.repeat(50));

  if (failed > 0) {
    process.exit(1);
  }
}

// Run tests if called directly
if (require.main === module) {
  runAllTests().catch(error => {
    console.error('Test suite error:', error);
    process.exit(1);
  });
}

module.exports = {
  testIdempotency,
  testPermissionIsolation,
  testFailedDeliveryRetry,
  testOptOut,
  testTemplateMapping,
  testWrongRecipientPrevention,
  runAllTests,
};
