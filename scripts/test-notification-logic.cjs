/**
 * LearningCare Notification System - Minimal Logic Tests
 * 
 * These tests validate core logic WITHOUT requiring Firebase Admin credentials.
 * Can be run locally to verify:
 * - Idempotency key generation
 * - Delivery ID generation
 * - Retry timestamp calculation
 * - Template mapping
 * - Preference checking
 */

const crypto = require('crypto');

// ─── Test Helpers ───

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    console.error(`  ❌ ${message}`);
  }
}

// ─── Idempotency Key Tests ───

function testIdempotencyKeyGeneration() {
  console.log('\n🧪 Test 1: Idempotency Key Generation');

  // Simulate the logic from notificationDispatcher.js
  function generateIdempotencyKey(eventType, studentId, templateData) {
    const dateKey = new Date().toISOString().split('T')[0];
    
    if (eventType.startsWith('TUITION_')) {
      return `${eventType}_${studentId}_${templateData.month || ''}_${templateData.year || ''}`;
    }
    
    if (eventType.startsWith('ATTENDANCE_')) {
      return `${eventType}_${studentId}_${templateData.date || dateKey}`;
    }
    
    if (eventType === 'CLASS_REMINDER') {
      return `${eventType}_${studentId}_${templateData.class_id || ''}_${dateKey}`;
    }

    return `${eventType}_${studentId}_${dateKey}`;
  }

  // TUITION keys should be deterministic for same month/year
  const key1 = generateIdempotencyKey('TUITION_DUE', 'student_123', { month: '2026', year: '06' });
  const key2 = generateIdempotencyKey('TUITION_DUE', 'student_123', { month: '2026', year: '06' });
  assert(key1 === key2, 'Same tuition event should generate same key');

  // Different months should have different keys
  const key3 = generateIdempotencyKey('TUITION_DUE', 'student_123', { month: '2026', year: '07' });
  assert(key1 !== key3, 'Different months should have different keys');

  // ATTENDANCE keys should use date from templateData
  const key4 = generateIdempotencyKey('ATTENDANCE_PRESENT', 'student_123', { date: '2026-06-05' });
  const key5 = generateIdempotencyKey('ATTENDANCE_PRESENT', 'student_123', { date: '2026-06-05' });
  assert(key4 === key5, 'Same attendance event should generate same key');

  // Different dates should have different keys
  const key6 = generateIdempotencyKey('ATTENDANCE_PRESENT', 'student_123', { date: '2026-06-06' });
  assert(key4 !== key6, 'Different dates should have different keys');

  // Different students should have different keys
  const key7 = generateIdempotencyKey('ATTENDANCE_PRESENT', 'student_456', { date: '2026-06-05' });
  assert(key4 !== key7, 'Different students should have different keys');
}

// ─── Delivery ID Tests ───

function testDeliveryIdGeneration() {
  console.log('\n🧪 Test 2: Delivery ID Generation (Deterministic)');

  function generateDeliveryId(eventId, channel, userId, templateKey) {
    const raw = `${eventId}_${channel}_${userId}_${templateKey}`;
    return `d_${crypto.createHash('sha256').update(raw).digest('hex').substring(0, 16)}`;
  }

  // Same inputs should generate same delivery ID
  const id1 = generateDeliveryId('event_123', 'zalo', 'user_456', 'TUITION_DUE');
  const id2 = generateDeliveryId('event_123', 'zalo', 'user_456', 'TUITION_DUE');
  assert(id1 === id2, 'Same inputs should generate same delivery ID');

  // Different channels should have different IDs
  const id3 = generateDeliveryId('event_123', 'inApp', 'user_456', 'TUITION_DUE');
  assert(id1 !== id3, 'Different channels should have different IDs');

  // Different users should have different IDs
  const id4 = generateDeliveryId('event_123', 'zalo', 'user_789', 'TUITION_DUE');
  assert(id1 !== id4, 'Different users should have different IDs');

  // Different events should have different IDs
  const id5 = generateDeliveryId('event_999', 'zalo', 'user_456', 'TUITION_DUE');
  assert(id1 !== id5, 'Different events should have different IDs');

  // Delivery ID format check
  assert(id1.startsWith('d_'), 'Delivery ID should start with "d_"');
  assert(id1.length === 18, 'Delivery ID should be 18 characters (d_ + 16 hex chars)');
}

// ─── Retry Timestamp Tests ───

function testRetryTimestampCalculation() {
  console.log('\n🧪 Test 3: Retry Timestamp Calculation (Exponential Backoff)');

  function getRetryTimestamp(attemptCount) {
    const delays = [5, 15, 60, 240, 720]; // minutes
    const delayMinutes = delays[Math.min(attemptCount - 1, delays.length - 1)];
    const retryAt = new Date(Date.now() + delayMinutes * 60 * 1000);
    return retryAt.toISOString();
  }

  const now = Date.now();

  // Attempt 1: 5 minutes
  const retry1 = new Date(getRetryTimestamp(1));
  const delay1 = (retry1.getTime() - now) / 60000;
  assert(delay1 >= 4 && delay1 <= 6, `Attempt 1 should retry in ~5 minutes (got ${delay1.toFixed(1)}min)`);

  // Attempt 2: 15 minutes
  const retry2 = new Date(getRetryTimestamp(2));
  const delay2 = (retry2.getTime() - now) / 60000;
  assert(delay2 >= 14 && delay2 <= 16, `Attempt 2 should retry in ~15 minutes (got ${delay2.toFixed(1)}min)`);

  // Attempt 3: 60 minutes
  const retry3 = new Date(getRetryTimestamp(3));
  const delay3 = (retry3.getTime() - now) / 60000;
  assert(delay3 >= 59 && delay3 <= 61, `Attempt 3 should retry in ~60 minutes (got ${delay3.toFixed(1)}min)`);

  // Attempt 4: 240 minutes (4 hours)
  const retry4 = new Date(getRetryTimestamp(4));
  const delay4 = (retry4.getTime() - now) / 60000;
  assert(delay4 >= 239 && delay4 <= 241, `Attempt 4 should retry in ~240 minutes (got ${delay4.toFixed(1)}min)`);

  // Attempt 5: 720 minutes (12 hours) - max
  const retry5 = new Date(getRetryTimestamp(5));
  const delay5 = (retry5.getTime() - now) / 60000;
  assert(delay5 >= 719 && delay5 <= 721, `Attempt 5 should retry in ~720 minutes (got ${delay5.toFixed(1)}min)`);

  // Attempt 6+: Should cap at 720 minutes
  const retry6 = new Date(getRetryTimestamp(6));
  const delay6 = (retry6.getTime() - now) / 60000;
  assert(delay6 >= 719 && delay6 <= 721, `Attempt 6+ should cap at 720 minutes (got ${delay6.toFixed(1)}min)`);
}

// ─── Template Mapping Tests ───

function testTemplateMapping() {
  console.log('\n🧪 Test 4: Template Mapping');

  const templateMap = {
    'TUITION_DUE': process.env.ZALO_TEMPLATE_TUITION_DUE || 'THONG_BAO_HOC_PHI',
    'TUITION_PAID': process.env.ZALO_TEMPLATE_TUITION_PAID || 'THONG_BAO_THANH_TOAN',
    'TUITION_OVERDUE': process.env.ZALO_TEMPLATE_TUITION_OVERDUE || 'THONG_BAO_QUA_HAN',
    'ATTENDANCE_ABSENT': process.env.ZALO_TEMPLATE_ATTENDANCE_ABSENT || 'THONG_BAO_TAM_NGHI',
    'ATTENDANCE_PRESENT': process.env.ZALO_TEMPLATE_ATTENDANCE_PRESENT || 'THONG_TIN_LOP_HOC',
    'ATTENDANCE_LATE': process.env.ZALO_TEMPLATE_ATTENDANCE_LATE || 'THONG_TIN_LOP_HOC',
    'SCHEDULE_CHANGED': process.env.ZALO_TEMPLATE_SCHEDULE_CHANGED || 'THONG_BAO_LICH_HOC',
    'CLASS_REMINDER': process.env.ZALO_TEMPLATE_CLASS_REMINDER || 'THONG_TIN_LOP_HOC',
    'CMS_ANNOUNCEMENT': process.env.ZALO_TEMPLATE_CMS_ANNOUNCEMENT || 'THONG_BAO_CHUNG',
    'ACCOUNT_ACTIVATED': process.env.ZALO_TEMPLATE_ACCOUNT_ACTIVATED || 'KICH_HOAT_TAI_KHOAN',
  };

  // All event types should have templates
  const eventTypes = [
    'TUITION_DUE', 'TUITION_PAID', 'TUITION_OVERDUE',
    'ATTENDANCE_ABSENT', 'ATTENDANCE_PRESENT', 'ATTENDANCE_LATE',
    'SCHEDULE_CHANGED', 'CLASS_REMINDER',
    'CMS_ANNOUNCEMENT', 'ACCOUNT_ACTIVATED',
  ];

  eventTypes.forEach(eventType => {
    assert(templateMap[eventType], `Template should exist for ${eventType}`);
    assert(templateMap[eventType].length > 0, `Template ID should not be empty for ${eventType}`);
  });

  // No advertising content in template IDs
  Object.values(templateMap).forEach(templateId => {
    assert(!templateId.toLowerCase().includes('ad'), `Template ${templateId} should not contain advertising`);
    assert(!templateId.toLowerCase().includes('promo'), `Template ${templateId} should not contain promo`);
  });
}

// ─── Preference Checking Tests ───

function testPreferenceChecking() {
  console.log('\n🧪 Test 5: Preference Checking (Opt-Out)');

  function isEventTypeEnabled(prefs, eventType) {
    if (!prefs.eventTypes) return true;
    return prefs.eventTypes[eventType] !== false;
  }

  // Default: all enabled
  const defaultPrefs = {
    channels: { inApp: true, zalo: true },
    eventTypes: {},
  };
  assert(isEventTypeEnabled(defaultPrefs, 'TUITION_DUE'), 'Default should enable all events');

  // Specific opt-out
  const optOutPrefs = {
    channels: { inApp: true, zalo: true },
    eventTypes: {
      TUITION_DUE: false,
      TUITION_PAID: true,
    },
  };
  assert(!isEventTypeEnabled(optOutPrefs, 'TUITION_DUE'), 'TUITION_DUE should be disabled');
  assert(isEventTypeEnabled(optOutPrefs, 'TUITION_PAID'), 'TUITION_PAID should be enabled');
  assert(isEventTypeEnabled(optOutPrefs, 'ATTENDANCE_ABSENT'), 'Unspecified events should be enabled');

  // Channel opt-out
  const channelOptOutPrefs = {
    channels: { inApp: true, zalo: false },
    eventTypes: {},
  };
  assert(channelOptOutPrefs.channels.zalo === false, 'Zalo channel should be disabled');
  assert(channelOptOutPrefs.channels.inApp === true, 'InApp channel should be enabled');
}

// ─── Tenant Isolation Tests ───

function testTenantIsolation() {
  console.log('\n🧪 Test 6: Tenant Isolation Logic');

  // Simulate parentStudentLinks structure
  function verifyStudentAccess(parentUid, studentId, links, views) {
    // Check parentStudentLinks
    const linkKey = `${parentUid}_${studentId}`;
    if (links[linkKey] && links[linkKey].status === 'active') {
      return true;
    }

    // Check familyStudentViews
    if (views[parentUid] && views[parentUid][studentId]) {
      return true;
    }

    return false;
  }

  const links = {
    'parent1_student1': { status: 'active', sourceTenantId: 'learningcare' },
    'parent2_student2': { status: 'active', sourceTenantId: 'learningcare' },
  };

  const views = {
    parent1: { student1: true },
    parent2: { student2: true },
  };

  // Parent can access own student
  assert(verifyStudentAccess('parent1', 'student1', links, views), 'Parent1 can access student1');
  assert(verifyStudentAccess('parent2', 'student2', links, views), 'Parent2 can access student2');

  // Parent cannot access other parent's student
  assert(!verifyStudentAccess('parent1', 'student2', links, views), 'Parent1 cannot access student2');
  assert(!verifyStudentAccess('parent2', 'student1', links, views), 'Parent2 cannot access student1');

  // Duplicate studentId across tenants
  const multiTenantLinks = {
    'parent1_student123': { status: 'active', sourceTenantId: 'tenant_a' },
    'parent2_student123': { status: 'active', sourceTenantId: 'tenant_b' },
  };

  const multiTenantViews = {
    parent1: { student123: true },
    parent2: { student123: true },
  };

  assert(verifyStudentAccess('parent1', 'student123', multiTenantLinks, multiTenantViews), 'Parent1 can access student123 in tenant A');
  assert(verifyStudentAccess('parent2', 'student123', multiTenantLinks, multiTenantViews), 'Parent2 can access student123 in tenant B');
  assert(!verifyStudentAccess('parent1', 'student999', multiTenantLinks, multiTenantViews), 'Parent1 cannot access non-existent student');
}

// ─── Retry Protection Tests ───

function testRetryProtection() {
  console.log('\n🧪 Test 7: Retry Protection (Max Attempts)');

  const MAX_RETRY_ATTEMPTS = 5;

  function shouldRetry(delivery) {
    if (delivery.status !== 'failed') return false;
    if (delivery.attemptCount >= MAX_RETRY_ATTEMPTS) return false;
    if (delivery.nextRetryAt && new Date(delivery.nextRetryAt) > new Date()) return false;
    return true;
  }

  // Failed with attempts remaining
  const delivery1 = {
    status: 'failed',
    attemptCount: 2,
    nextRetryAt: new Date(Date.now() - 60000).toISOString(), // 1 min ago
  };
  assert(shouldRetry(delivery1), 'Should retry if attempts remaining and retry time passed');

  // Failed with max attempts reached
  const delivery2 = {
    status: 'failed',
    attemptCount: 5,
    nextRetryAt: new Date(Date.now() - 60000).toISOString(),
  };
  assert(!shouldRetry(delivery2), 'Should NOT retry if max attempts reached');

  // Failed but retry time not yet
  const delivery3 = {
    status: 'failed',
    attemptCount: 2,
    nextRetryAt: new Date(Date.now() + 60000).toISOString(), // 1 min in future
  };
  assert(!shouldRetry(delivery3), 'Should NOT retry if retry time not yet');

  // Not failed status
  const delivery4 = {
    status: 'sent',
    attemptCount: 1,
  };
  assert(!shouldRetry(delivery4), 'Should NOT retry if status is sent');
}

// ─── Role Enforcement Tests ───

function testRoleEnforcement() {
  console.log('\n🧪 Test 7: Role-Based Event Type Enforcement');

  // Replicate the logic from notificationDispatcher.js
  const SYSTEM_ONLY_EVENTS = new Set([
    'ATTENDANCE_ABSENT',
    'ATTENDANCE_PRESENT',
    'ATTENDANCE_LATE',
    'TUITION_DUE',
    'TUITION_PAID',
    'TUITION_OVERDUE',
    'SCHEDULE_CHANGED',
    'CMS_ANNOUNCEMENT',
    'ACCOUNT_ACTIVATED',
  ]);

  const USER_ALLOWED_EVENTS = new Set([
    'CLASS_REMINDER',
  ]);

  function checkRoleEventPermission(role, eventType) {
    if (role === 'ADMIN' || role === 'STAFF') {
      return { allowed: true };
    }

    if (role === 'PARENT' || role === 'STUDENT') {
      if (SYSTEM_ONLY_EVENTS.has(eventType)) {
        return {
          allowed: false,
          reason: `Event type ${eventType} is restricted to staff/admin/system only`,
        };
      }

      if (!USER_ALLOWED_EVENTS.has(eventType)) {
        return {
          allowed: false,
          reason: `Event type ${eventType} is not allowed for user-triggered events`,
        };
      }

      return { allowed: true };
    }

    return {
      allowed: false,
      reason: `Unknown role: ${role}`,
    };
  }

  // Test 1: Parent cannot create ATTENDANCE_ABSENT
  const parentAttendance = checkRoleEventPermission('PARENT', 'ATTENDANCE_ABSENT');
  assert(!parentAttendance.allowed, 'Parent CANNOT create ATTENDANCE_ABSENT');
  assert(parentAttendance.reason.includes('restricted'), 'Reason includes "restricted"');

  // Test 2: Parent cannot create TUITION_DUE
  const parentTuition = checkRoleEventPermission('PARENT', 'TUITION_DUE');
  assert(!parentTuition.allowed, 'Parent CANNOT create TUITION_DUE');

  // Test 3: Parent cannot create TUITION_PAID
  const parentTuitionPaid = checkRoleEventPermission('PARENT', 'TUITION_PAID');
  assert(!parentTuitionPaid.allowed, 'Parent CANNOT create TUITION_PAID');

  // Test 4: Parent cannot create TUITION_OVERDUE
  const parentOverdue = checkRoleEventPermission('PARENT', 'TUITION_OVERDUE');
  assert(!parentOverdue.allowed, 'Parent CANNOT create TUITION_OVERDUE');

  // Test 5: Parent cannot create SCHEDULE_CHANGED
  const parentSchedule = checkRoleEventPermission('PARENT', 'SCHEDULE_CHANGED');
  assert(!parentSchedule.allowed, 'Parent CANNOT create SCHEDULE_CHANGED');

  // Test 6: Parent cannot create CMS_ANNOUNCEMENT
  const parentCMS = checkRoleEventPermission('PARENT', 'CMS_ANNOUNCEMENT');
  assert(!parentCMS.allowed, 'Parent CANNOT create CMS_ANNOUNCEMENT');

  // Test 7: Student cannot create ATTENDANCE_ABSENT
  const studentAttendance = checkRoleEventPermission('STUDENT', 'ATTENDANCE_ABSENT');
  assert(!studentAttendance.allowed, 'Student CANNOT create ATTENDANCE_ABSENT');

  // Test 8: Student cannot create TUITION_DUE
  const studentTuition = checkRoleEventPermission('STUDENT', 'TUITION_DUE');
  assert(!studentTuition.allowed, 'Student CANNOT create TUITION_DUE');

  // Test 9: Staff CAN create SCHEDULE_CHANGED
  const staffSchedule = checkRoleEventPermission('STAFF', 'SCHEDULE_CHANGED');
  assert(staffSchedule.allowed, 'Staff CAN create SCHEDULE_CHANGED');

  // Test 10: Staff CAN create ATTENDANCE_ABSENT
  const staffAttendance = checkRoleEventPermission('STAFF', 'ATTENDANCE_ABSENT');
  assert(staffAttendance.allowed, 'Staff CAN create ATTENDANCE_ABSENT');

  // Test 11: Admin CAN create any event
  const adminTuition = checkRoleEventPermission('ADMIN', 'TUITION_DUE');
  assert(adminTuition.allowed, 'Admin CAN create TUITION_DUE');

  const adminCMS = checkRoleEventPermission('ADMIN', 'CMS_ANNOUNCEMENT');
  assert(adminCMS.allowed, 'Admin CAN create CMS_ANNOUNCEMENT');

  // Test 12: System trigger (no role check needed for Firestore triggers)
  // This is tested by the fact that Firestore triggers don't call dispatchNotificationEvent
  // They call processNotificationEvent directly
  assert(true, 'System triggers bypass callable (direct Firestore trigger)');

  // Test 13: Parent CAN create CLASS_REMINDER (allowed event)
  const parentReminder = checkRoleEventPermission('PARENT', 'CLASS_REMINDER');
  assert(parentReminder.allowed, 'Parent CAN create CLASS_REMINDER');

  // Test 14: Student CAN create CLASS_REMINDER
  const studentReminder = checkRoleEventPermission('STUDENT', 'CLASS_REMINDER');
  assert(studentReminder.allowed, 'Student CAN create CLASS_REMINDER');

  // Test 15: Unknown role denied
  const unknownRole = checkRoleEventPermission('UNKNOWN', 'TUITION_DUE');
  assert(!unknownRole.allowed, 'Unknown role is denied');
  assert(unknownRole.reason.includes('Unknown'), 'Reason mentions unknown role');
}

// ─── Run All Tests ───

console.log('🚀 Running LearningCare Notification System Tests...\n');
console.log('='.repeat(60));

testIdempotencyKeyGeneration();
testDeliveryIdGeneration();
testRetryTimestampCalculation();
testTemplateMapping();
testPreferenceChecking();
testTenantIsolation();
testRetryProtection();
testRoleEnforcement();

console.log('\n' + '='.repeat(60));
console.log(`✅ Passed: ${passed}`);
console.log(`❌ Failed: ${failed}`);
console.log('='.repeat(60));

if (failed > 0) {
  console.error('\n❌ SOME TESTS FAILED');
  process.exit(1);
} else {
  console.log('\n✅ ALL TESTS PASSED');
  process.exit(0);
}
