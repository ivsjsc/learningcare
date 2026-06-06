/**
 * LearningCare Notification Event Dispatcher (CommonJS wrapper)
 * 
 * Wraps the ESM module for use in unified CommonJS functions.
 */

const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { createHash } = require('crypto');
const { ZaloNotificationProvider, InAppNotificationProvider } = require('./notificationProviders.cjs');

// Initialize Firebase Admin (lazy - only once)
let appInitialized = false;
function ensureInitialized() {
  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }
}

// Lazy initialization
const zaloProvider = new ZaloNotificationProvider();
const inAppProvider = new InAppNotificationProvider();

function getDb() {
  ensureInitialized();
  return getFirestore();
}

const MAX_RETRY_ATTEMPTS = 5;

// Role-Based Event Type Enforcement
const SYSTEM_ONLY_EVENTS = new Set([
  'TUITION_REMINDER',
  'TUITION_OVERDUE',
  'ATTENDANCE_ALERT',
  'SCHEDULE_CHANGE',
  'SYSTEM_ANNOUNCEMENT',
]);

const STAFF_ONLY_EVENTS = new Set([
  'ACHIEVEMENT_EARNED',
  'REDEEM_REWARD',
  'MANUAL_NOTICE',
]);

function validateEventPermissions(eventType, context) {
  const role = context.auth?.token?.role;
  
  if (SYSTEM_ONLY_EVENTS.has(eventType)) {
    if (role !== 'admin' && role !== 'manager' && role !== 'teacher') {
      throw new HttpsError(
        'permission-denied',
        `Event type ${eventType} is system-only`
      );
    }
  }
  
  if (STAFF_ONLY_EVENTS.has(eventType)) {
    if (role !== 'admin' && role !== 'manager' && role !== 'teacher') {
      throw new HttpsError(
        'permission-denied',
        `Event type ${eventType} requires staff role`
      );
    }
  }
  
  return true;
}

function generateDeliveryId(eventId, channel, userId, templateKey) {
  const raw = `${eventId}:${channel}:${userId}:${templateKey}`;
  return createHash('sha256').update(raw).digest('hex').substring(0, 32);
}

async function createDeliveryAtomically(deliveryId, deliveryDoc) {
  const db = getDb();
  
  return await db.runTransaction(async (tx) => {
    const ref = db.collection('notification_deliveries').doc(deliveryId);
    const snapshot = await tx.get(ref);
    
    if (snapshot.exists) {
      return { exists: true, data: snapshot.data() };
    }
    
    tx.set(ref, deliveryDoc);
    return { exists: false, data: deliveryDoc };
  });
}

async function processSingleDelivery(delivery) {
  const { deliveryId, channel, userId, templateKey, payload, eventId } = delivery;
  
  try {
    let result;
    
    if (channel === 'zalo') {
      result = await zaloProvider.send({
        userId,
        templateKey,
        payload,
      });
    } else if (channel === 'in_app') {
      result = await inAppProvider.send({
        userId,
        templateKey,
        payload,
      });
    } else {
      throw new Error(`Unsupported channel: ${channel}`);
    }
    
    return { success: true, result };
  } catch (error) {
    console.error(`Delivery ${deliveryId} failed:`, error.message);
    return { success: false, error: error.message };
  }
}

async function updateDeliveryStatus(deliveryId, updates) {
  const db = getDb();
  const ref = db.collection('notification_deliveries').doc(deliveryId);
  
  await ref.update({
    ...updates,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * Main dispatcher: triggered when event is created in notification_events collection
 */
exports.processNotificationEvent = onDocumentCreated(
  {
    document: 'notification_events/{eventId}',
    secrets: [
      'ZALO_APP_ID',
      'ZALO_APP_SECRET',
      'ZALO_PROVIDER_MODE',
      'ZALO_REAL_SEND_ENABLED',
      'ZALO_ALLOWED_TEST_USER_IDS'
    ],
  },
  async (event) => {
    try {
      const eventData = event.data.data();
      const eventId = event.params.eventId;
      
      if (!eventData || eventData.processed) {
        return { skipped: true, reason: 'already processed or empty' };
      }
      
      const { eventType, targetUsers, channels, templateKey, payload, metadata } = eventData;
      
      console.log(`Processing event ${eventId}: ${eventType}`);
      
      const deliveryPromises = [];
      
      for (const userId of targetUsers) {
        for (const channel of channels) {
          const deliveryId = generateDeliveryId(eventId, channel, userId, templateKey);
          
          const deliveryDoc = {
            deliveryId,
            eventId,
            eventType,
            userId,
            channel,
            templateKey,
            payload,
            status: 'processing',
            attemptCount: 0,
            maxAttempts: MAX_RETRY_ATTEMPTS,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          };
          
          const result = await createDeliveryAtomically(deliveryId, deliveryDoc);
          
          if (!result.exists) {
            deliveryPromises.push(
              processSingleDelivery(deliveryDoc)
                .then(async (processResult) => {
                  if (processResult.success) {
                    await updateDeliveryStatus(deliveryId, {
                      status: 'sent',
                      deliveredAt: FieldValue.serverTimestamp(),
                    });
                  } else {
                    await updateDeliveryStatus(deliveryId, {
                      status: 'failed',
                      lastError: processResult.error,
                      attemptCount: 1,
                      nextRetryAt: FieldValue.serverTimestamp(),
                    });
                  }
                })
            );
          }
        }
      }
      
      await Promise.allSettled(deliveryPromises);
      
      await event.data.ref.update({
        processed: true,
        processedAt: FieldValue.serverTimestamp(),
      });
      
      return { success: true, eventId };
    } catch (error) {
      console.error('processNotificationEvent error:', error);
      return { success: false, error: error.message };
    }
  }
);

/**
 * Callable: manually dispatch notification event
 */
exports.dispatchNotificationEvent = onCall(
  { region: 'asia-southeast1' },
  async (request) => {
    try {
      const { eventType, targetUsers, channels, templateKey, payload, metadata } = request.data;
      
      if (!eventType || !targetUsers || !channels || !templateKey) {
        throw new HttpsError('invalid-argument', 'Missing required fields');
      }
      
      validateEventPermissions(eventType, request);
      
      const db = getDb();
      const eventRef = db.collection('notification_events').doc();
      
      const eventData = {
        eventType,
        targetUsers,
        channels,
        templateKey,
        payload: payload || {},
        metadata: metadata || {},
        createdAt: FieldValue.serverTimestamp(),
        processed: false,
      };
      
      await eventRef.set(eventData);
      
      return {
        success: true,
        eventId: eventRef.id,
        message: 'Event created successfully',
      };
    } catch (error) {
      console.error('dispatchNotificationEvent error:', error);
      
      if (error instanceof HttpsError) {
        throw error;
      }
      
      throw new HttpsError('internal', 'Failed to dispatch event', error.message);
    }
  }
);
