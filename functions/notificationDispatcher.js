/**
 * LearningCare Notification Event Dispatcher
 * 
 * ATOMIC IDEMPOTENCY IMPLEMENTATION:
 * 1. Uses transaction to check+create delivery doc atomically
 * 2. Deterministic deliveryId = hash(eventId + channel + userId + templateKey)
 * 3. Delivery status flow: processing → sent/failed
 * 4. Retry protection: maxAttempts, lockedAt, lockedBy
 * 5. Provider errors isolated - never crash dispatcher
 */

import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall } from 'firebase-functions/v2/https';
import { HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'crypto';
import { ZaloNotificationProvider, InAppNotificationProvider } from './notificationProviders.js';

// Initialize Firebase Admin (lazy - only once)
let appInitialized = false;
function ensureInitialized() {
  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }
}

// Lazy initialization - getFirestore() called inside functions
const zaloProvider = new ZaloNotificationProvider();
const inAppProvider = new InAppNotificationProvider();

/**
 * Get Firestore instance (lazy initialization)
 * @returns {import('firebase-admin/firestore').Firestore}
 */
function getDb() {
  ensureInitialized();
  return getFirestore();
}

const MAX_RETRY_ATTEMPTS = 5;

// ─── Role-Based Event Type Enforcement ───

/**
 * System-only event types (cannot be triggered by parent/student)
 * These are business-critical events that must only be created by staff/admin/system
 */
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

/**
 * Events that parent/student can trigger (limited set)
 */
const USER_ALLOWED_EVENTS = new Set([
  'CLASS_REMINDER',
  // Future: user feedback, report issue, etc.
]);

/**
 * Check if user role is allowed to create this event type
 * @param {string} role - User's learningCareRole (PARENT, STUDENT, STAFF, ADMIN)
 * @param {string} eventType - Event type to check
 * @returns {{allowed: boolean, reason?: string}}
 */
function checkRoleEventPermission(role, eventType) {
  // System/Staff/Admin can create any event
  if (role === 'ADMIN' || role === 'STAFF') {
    return { allowed: true };
  }

  // Parent/Student: check event type restrictions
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

  // Unknown role - deny
  return {
    allowed: false,
    reason: `Unknown role: ${role}`,
  };
}

// ─── Rate Limiting ───

/**
 * Simple in-memory rate limiter (per function instance)
 * For production, use Redis or Firestore-based rate limiting
 */
const rateLimitStore = new Map();

/**
 * Rate limit configuration
 */
const RATE_LIMITS = {
  // Per-user: max 10 events per minute
  perUser: { maxRequests: 10, windowMs: 60 * 1000 },
  // Per-tenant: max 100 events per minute
  perTenant: { maxRequests: 100, windowMs: 60 * 1000 },
};

/**
 * Check rate limit for user and tenant
 * @param {string} userId
 * @param {string} tenantId
 * @returns {{allowed: boolean, retryAfter?: number}}
 */
function checkRateLimit(userId, tenantId) {
  const now = Date.now();

  // Check per-user limit
  const userKey = `user:${userId}`;
  const userLimit = checkRateLimitForKey(userKey, RATE_LIMITS.perUser, now);
  if (!userLimit.allowed) {
    return userLimit;
  }

  // Check per-tenant limit
  const tenantKey = `tenant:${tenantId}`;
  const tenantLimit = checkRateLimitForKey(tenantKey, RATE_LIMITS.perTenant, now);
  if (!tenantLimit.allowed) {
    return tenantLimit;
  }

  return { allowed: true };
}

/**
 * Check rate limit for a specific key
 */
function checkRateLimitForKey(key, config, now) {
  let record = rateLimitStore.get(key);

  if (!record || now > record.windowEnd) {
    // New window
    record = {
      count: 1,
      windowEnd: now + config.windowMs,
    };
    rateLimitStore.set(key, record);
    return { allowed: true };
  }

  if (record.count >= config.maxRequests) {
    const retryAfter = Math.ceil((record.windowEnd - now) / 1000);
    return {
      allowed: false,
      retryAfter,
      message: `Rate limit exceeded. Try again in ${retryAfter}s`,
    };
  }

  record.count++;
  return { allowed: true };
}

/**
 * Clean up old rate limit entries (run periodically)
 */
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.windowEnd) {
      rateLimitStore.delete(key);
    }
  }
}, 5 * 60 * 1000); // Clean every 5 minutes

// ─── HTTP Callable: Create Notification Event ───

/**
 * @typedef {Object} NotificationEventData
 * @property {string} studentId
 * @property {string} eventType
 * @property {string} templateKey
 * @property {Object} templateData
 * @property {string} [idempotencyKey]
 * @property {string} [priority]
 * @property {Object} [metadata]
 * @property {string} [sourceTenantId]
 */

export const dispatchNotificationEvent = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 60,
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  /**
   * @param {import('firebase-functions/v2/https').CallableRequest} request
   */
  async (request) => {
    // Authenticate user
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const data = request.data;

    // VALIDATION: Check user role from custom claims
    const userRole = request.auth.token?.learningCareRole;
    if (!userRole) {
      throw new HttpsError(
        'permission-denied',
        'User does not have a learningCareRole. Contact administrator.'
      );
    }

    // ROLE ENFORCEMENT: Verify user can create this event type
    const roleCheck = checkRoleEventPermission(userRole, data.eventType);
    if (!roleCheck.allowed) {
      throw new HttpsError(
        'permission-denied',
        roleCheck.reason || 'Insufficient permissions for this event type'
      );
    }

    // Validate required fields
    if (!data.studentId || !data.eventType || !data.templateKey || !data.templateData) {
      throw new HttpsError(
        'invalid-argument',
        'Missing required fields: studentId, eventType, templateKey, templateData'
      );
    }

    // Verify user has access to this student
    const hasAccess = await verifyStudentAccess(userId, data.studentId);
    if (!hasAccess) {
      throw new https.HttpsError('permission-denied', 'User does not have access to this student');
    }

    // Check rate limit
    const tenantId = data.sourceTenantId || 'learningcare';
    const rateLimit = checkRateLimit(userId, tenantId);
    if (!rateLimit.allowed) {
      throw new HttpsError(
        'resource-exhausted',
        rateLimit.message || 'Rate limit exceeded',
        { retryAfter: rateLimit.retryAfter }
      );
    }

    // Generate idempotency key if not provided
    const idempotencyKey = data.idempotencyKey || generateIdempotencyKey(
      data.eventType,
      data.studentId,
      data.templateData
    );

    // ATOMIC: Use deterministic event ID for idempotency
    // eventDocId = hash(idempotencyKey) - ensures same event always maps to same doc
    const eventDocId = `evt_${createHash('sha256').update(idempotencyKey).digest('hex').substring(0, 16)}`;
    const eventRef = getDb().collection('notification_events').doc(eventDocId);

    try {
      await getDb().runTransaction(async (transaction) => {
        // Check if event already exists (atomic read within transaction)
        const existingEvent = await transaction.get(eventRef);

        if (existingEvent.exists) {
          // Duplicate detected - throw to rollback transaction
          throw {
            isDuplicate: true,
            existingEventId: existingEvent.id,
            message: `Duplicate event: ${idempotencyKey}`,
          };
        }

        // Create new event atomically
        transaction.set(eventRef, {
          eventId: eventDocId,
          userId,
          studentId: data.studentId,
          eventType: data.eventType,
          idempotencyKey,
          priority: data.priority || 'normal',
          templateKey: data.templateKey,
          templateData: data.templateData,
          metadata: data.metadata || {},
          createdAt: FieldValue.serverTimestamp(),
          sourceTenantId: data.sourceTenantId || 'learningcare',
        });
      });

      console.log(`✅ Notification event created: ${eventDocId} (${data.eventType})`);

      // Dispatch to providers asynchronously (outside transaction)
      await dispatchToProviders(eventDocId, userId, {
        studentId: data.studentId,
        eventType: data.eventType,
        templateKey: data.templateKey,
        templateData: data.templateData,
        priority: data.priority || 'normal',
        sourceTenantId: data.sourceTenantId || 'learningcare',
      });

      return {
        success: true,
        eventId: eventDocId,
        idempotencyKey,
      };
    } catch (error) {
      if (error.isDuplicate) {
        console.log(`⏭️  Duplicate event skipped: ${idempotencyKey}`);
        return {
          success: true,
          skipped: true,
          reason: 'duplicate',
          existingEventId: error.existingEventId,
        };
      }
      throw error;
    }
  }
);

// ─── Firestore Trigger: Process New Notification Events ───

export const processNotificationEvent = onDocumentCreated(
  {
    document: 'notification_events/{eventId}',
    region: 'asia-southeast1',
    memory: '512MiB',
    timeoutSeconds: 120,
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET', 'ZALO_PROVIDER_MODE'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const eventData = snapshot.data();
    const eventId = snapshot.id;

    console.log(`🔄 Processing notification event: ${eventId} (${eventData.eventType})`);

    await dispatchToProviders(eventId, eventData.userId, {
      studentId: eventData.studentId,
      eventType: eventData.eventType,
      templateKey: eventData.templateKey,
      templateData: eventData.templateData,
      priority: eventData.priority,
      sourceTenantId: eventData.sourceTenantId,
    });
  }
);

// ─── Core Dispatch Logic ───

/**
 * @param {string} eventId
 * @param {string} userId
 * @param {Object} params
 * @param {string} params.studentId
 * @param {string} params.eventType
 * @param {string} params.templateKey
 * @param {Object} params.templateData
 * @param {string} params.priority
 * @param {string} params.sourceTenantId
 */
async function dispatchToProviders(eventId, userId, params) {
  // Get user preferences
  const prefs = await getUserPreferences(userId);

  // Dispatch to InApp (always enabled unless explicitly opted out)
  if (prefs.channels.inApp !== false && isEventTypeEnabled(prefs, params.eventType)) {
    await dispatchToProvider(eventId, userId, 'inApp', params);
  } else {
    console.log(`⏭️  InApp skipped: opted out or event type disabled for ${userId}`);
    await createSkippedDelivery(eventId, userId, 'inApp');
  }

  // Dispatch to Zalo (only if user has linked Zalo and opted in)
  if (prefs.channels.zalo !== false && isEventTypeEnabled(prefs, params.eventType)) {
    await dispatchToProvider(eventId, userId, 'zalo', params);
  } else {
    console.log(`⏭️  Zalo skipped: opted out or event type disabled for ${userId}`);
    await createSkippedDelivery(eventId, userId, 'zalo');
  }
}

/**
 * ATOMIC dispatch to single provider with transaction-based idempotency
 * @param {string} eventId
 * @param {string} userId
 * @param {'inApp'|'zalo'} channel
 * @param {Object} params
 */
async function dispatchToProvider(eventId, userId, channel, params) {
  // Generate deterministic delivery ID
  const deliveryId = generateDeliveryId(eventId, channel, userId, params.templateKey);
  const deliveryRef = getDb().collection('notification_deliveries').doc(deliveryId);

  try {
    // ATOMIC: Check if delivery already exists using transaction
    const existingDelivery = await getDb().runTransaction(async (transaction) => {
      const deliveryDoc = await transaction.get(deliveryRef);

      if (deliveryDoc.exists) {
        const deliveryData = deliveryDoc.data();

        // If already sent or currently processing, skip
        if (deliveryData.status === 'sent' || deliveryData.status === 'processing') {
          return {
            shouldSkip: true,
            status: deliveryData.status,
            attemptCount: deliveryData.attemptCount || 0,
          };
        }

        // If failed but max attempts reached, skip
        if (deliveryData.status === 'failed' && deliveryData.attemptCount >= MAX_RETRY_ATTEMPTS) {
          return {
            shouldSkip: true,
            status: 'max_retries_reached',
            attemptCount: deliveryData.attemptCount,
          };
        }

        // Retry failed delivery - update lockedAt
        const newAttemptCount = (deliveryData.attemptCount || 0) + 1;
        transaction.update(deliveryRef, {
          status: 'processing',
          attemptCount: newAttemptCount,
          lockedAt: FieldValue.serverTimestamp(),
          lockedBy: `function:${process.env.FUNCTION_NAME || 'unknown'}`,
          lastRetryAt: FieldValue.serverTimestamp(),
        });

        return {
          shouldSkip: false,
          attemptCount: newAttemptCount,
          deliveryId,
        };
      }

      // Create new delivery with status=processing
      transaction.set(deliveryRef, {
        deliveryId,
        eventId,
        userId,
        channel,
        status: 'processing',
        providerMessageId: null,
        errorCode: null,
        errorMessage: null,
        attemptCount: 1,
        maxAttempts: MAX_RETRY_ATTEMPTS,
        lockedAt: FieldValue.serverTimestamp(),
        lockedBy: `function:${process.env.FUNCTION_NAME || 'unknown'}`,
        nextRetryAt: null,
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        shouldSkip: false,
        attemptCount: 1,
        deliveryId,
      };
    });

    // If skipped, log and return
    if (existingDelivery.shouldSkip) {
      console.log(`⏭️  Delivery skipped: ${deliveryId} (status: ${existingDelivery.status})`);
      return;
    }

    // Execute provider send
    const provider = channel === 'zalo' ? zaloProvider : inAppProvider;
    const result = await provider.send({
      userId,
      studentId: params.studentId,
      eventType: params.eventType,
      templateKey: params.templateKey,
      templateData: params.templateData,
      priority: params.priority,
    });

    // Update delivery status atomically
    await getDb().runTransaction(async (transaction) => {
      const updateData = {
        status: result.success ? 'sent' : 'failed',
        providerMessageId: result.providerMessageId || null,
        errorCode: result.errorCode || null,
        errorMessage: result.errorMessage || null,
        attemptCount: existingDelivery.attemptCount,
        lockedAt: FieldValue.delete(),
        lockedBy: FieldValue.delete(),
      };

      if (result.success) {
        updateData.sentAt = FieldValue.serverTimestamp();
      } else {
        // Set next retry time if attempts remaining
        if (existingDelivery.attemptCount < MAX_RETRY_ATTEMPTS) {
          updateData.nextRetryAt = getRetryTimestamp(existingDelivery.attemptCount);
        }
      }

      transaction.update(deliveryRef, updateData);
    });

    console.log(`📦 Delivery completed: ${deliveryId} (${channel}: ${result.success ? 'sent' : 'failed'})`);
  } catch (error) {
    // Provider crashed - update delivery to failed
    console.error(`❌ Provider crashed: ${deliveryId} (${channel}): ${error.message}`);

    try {
      await getDb().runTransaction(async (transaction) => {
        const deliveryDoc = await transaction.get(deliveryRef);

        if (!deliveryDoc.exists) {
          // Create failed delivery doc
          transaction.set(deliveryRef, {
            deliveryId,
            eventId,
            userId,
            channel,
            status: 'failed',
            providerMessageId: null,
            errorCode: 'PROVIDER_CRASH',
            errorMessage: error.message,
            attemptCount: 1,
            maxAttempts: MAX_RETRY_ATTEMPTS,
            lockedAt: FieldValue.delete(),
            lockedBy: FieldValue.delete(),
            nextRetryAt: getRetryTimestamp(1),
            createdAt: FieldValue.serverTimestamp(),
          });
        } else {
          // Update existing to failed
          transaction.update(deliveryRef, {
            status: 'failed',
            errorCode: 'PROVIDER_CRASH',
            errorMessage: error.message,
            lockedAt: FieldValue.delete(),
            lockedBy: FieldValue.delete(),
            nextRetryAt: getRetryTimestamp(deliveryDoc.data().attemptCount || 1),
          });
        }
      });
    } catch (updateError) {
      console.error(`❌ Failed to update delivery status: ${updateError.message}`);
    }
  }
}

/**
 * Create skipped delivery record (opt-out)
 */
async function createSkippedDelivery(eventId, userId, channel) {
  const deliveryId = generateDeliveryId(eventId, channel, userId, 'skipped');
  const deliveryRef = getDb().collection('notification_deliveries').doc(deliveryId);

  const deliveryDoc = await deliveryRef.get();
  if (deliveryDoc.exists) {
    return; // Already exists
  }

  await deliveryRef.set({
    deliveryId,
    eventId,
    userId,
    channel,
    status: 'opted_out',
    providerMessageId: null,
    errorCode: null,
    errorMessage: null,
    attemptCount: 0,
    maxAttempts: MAX_RETRY_ATTEMPTS,
    lockedAt: null,
    lockedBy: null,
    nextRetryAt: null,
    createdAt: FieldValue.serverTimestamp(),
  });
}

// ─── Helper Functions ───

/**
 * Generate deterministic delivery ID
 * hash(eventId + channel + userId + templateKey)
 */
function generateDeliveryId(eventId, channel, userId, templateKey) {
  const raw = `${eventId}_${channel}_${userId}_${templateKey}`;
  return `d_${createHash('sha256').update(raw).digest('hex').substring(0, 16)}`;
}

/**
 * @param {string} userId
 * @param {string} studentId
 * @returns {Promise<boolean>}
 */
async function verifyStudentAccess(userId, studentId) {
  // Check parentStudentLinks
  const linkRef = getDb().collection('parentStudentLinks').doc(`${userId}_${studentId}`);
  const linkDoc = await linkRef.get();

  if (linkDoc.exists && linkDoc.data().status === 'active') {
    return true;
  }

  // Check familyStudentViews
  const viewRef = getDb().collection('familyStudentViews').doc(userId).collection('students').doc(studentId);
  const viewDoc = await viewRef.get();

  if (viewDoc.exists) {
    return true;
  }

  // Check studentSelfViews
  const selfViewRef = getDb().collection('studentSelfViews').doc(userId);
  const selfViewDoc = await selfViewRef.get();

  if (selfViewDoc.exists && selfViewDoc.data().studentId === studentId) {
    return true;
  }

  return false;
}

/**
 * @param {string} eventType
 * @param {string} studentId
 * @param {Object} templateData
 * @returns {string}
 */
function generateIdempotencyKey(eventType, studentId, templateData) {
  const dateKey = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  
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

/**
 * @param {string} userId
 * @returns {Promise<Object>}
 */
async function getUserPreferences(userId) {
  const prefsRef = getDb().collection('notificationPreferences').doc(userId);
  const prefsDoc = await prefsRef.get();

  if (prefsDoc.exists) {
    return prefsDoc.data();
  }

  // Default preferences (all enabled)
  return {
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
    updatedAt: new Date().toISOString(),
  };
}

/**
 * @param {Object} prefs
 * @param {string} eventType
 * @returns {boolean}
 */
function isEventTypeEnabled(prefs, eventType) {
  if (!prefs.eventTypes) return true;
  return prefs.eventTypes[eventType] !== false;
}

/**
 * @param {number} attemptCount
 * @returns {string}
 */
function getRetryTimestamp(attemptCount) {
  // Exponential backoff: 5min, 15min, 1hr, 4hr, 12hr
  const delays = [5, 15, 60, 240, 720];
  const delayMinutes = delays[Math.min(attemptCount - 1, delays.length - 1)];
  const retryAt = new Date(Date.now() + delayMinutes * 60 * 1000);
  return retryAt.toISOString();
}
