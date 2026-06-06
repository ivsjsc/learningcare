/**
 * LearningCare Notification Retry Scheduler (CommonJS wrapper)
 */

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { ZaloNotificationProvider, InAppNotificationProvider } = require('./notificationProviders.cjs');

let appInitialized = false;
function ensureInitialized() {
  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }
}

function getDb() {
  ensureInitialized();
  return getFirestore();
}

const zaloProvider = new ZaloNotificationProvider();
const inAppProvider = new InAppNotificationProvider();
const MAX_RETRY_ATTEMPTS = 5;

exports.retryFailedNotificationDeliveries = onSchedule(
  {
    schedule: 'every 5 minutes',
    region: 'asia-southeast1',
    memory: '512MiB',
    timeoutSeconds: 300,
    secrets: [
      'ZALO_APP_ID',
      'ZALO_APP_SECRET',
      'ZALO_PROVIDER_MODE',
      'ZALO_REAL_SEND_ENABLED',
      'ZALO_ALLOWED_TEST_USER_IDS'
    ],
  },
  async (event) => {
    console.log('🔄 Starting retry scheduler for failed deliveries');

    const now = new Date().toISOString();

    try {
      const failedDeliveries = await getDb().collection('notification_deliveries')
        .where('status', '==', 'failed')
        .where('attemptCount', '<', MAX_RETRY_ATTEMPTS)
        .where('nextRetryAt', '<=', now)
        .where('lockedAt', '==', null)
        .limit(100)
        .get();

      if (failedDeliveries.empty) {
        console.log('✅ No failed deliveries to retry');
        return { processed: 0 };
      }

      console.log(`📦 Found ${failedDeliveries.size} deliveries to retry`);

      let processed = 0;
      let succeeded = 0;
      let failed = 0;

      for (const doc of failedDeliveries.docs) {
        const delivery = doc.data();
        const deliveryId = doc.id;

        try {
          await getDb().runTransaction(async (transaction) => {
            const currentDoc = await transaction.get(doc.ref);
            const currentData = currentDoc.data();

            if (currentData.status !== 'failed' || currentData.lockedAt !== null) {
              throw { skipped: true, reason: 'already_processed' };
            }

            transaction.update(doc.ref, {
              status: 'processing',
              lockedAt: FieldValue.serverTimestamp(),
              lockedBy: 'scheduler:retryFailedNotificationDeliveries',
              lastRetryAt: FieldValue.serverTimestamp(),
              attemptCount: (currentData.attemptCount || 0) + 1,
            });
          });

          const provider = delivery.channel === 'zalo' ? zaloProvider : inAppProvider;

          const eventRef = getDb().collection('notification_events').doc(delivery.eventId);
          const eventDoc = await eventRef.get();

          if (!eventDoc.exists) {
            throw new Error('Event not found');
          }

          const eventData = eventDoc.data();

          const result = await provider.send({
            userId: delivery.userId,
            studentId: eventData.studentId,
            eventType: eventData.eventType,
            templateKey: eventData.templateKey,
            templateData: eventData.templateData,
            priority: eventData.priority,
          });

          await getDb().runTransaction(async (transaction) => {
            const updateData = {
              status: result.success ? 'sent' : 'failed',
              providerMessageId: result.providerMessageId || null,
              errorCode: result.errorCode || null,
              errorMessage: result.errorMessage || null,
              lockedAt: FieldValue.delete(),
              lockedBy: FieldValue.delete(),
            };

            if (result.success) {
              updateData.sentAt = FieldValue.serverTimestamp();
            } else {
              const newAttemptCount = (delivery.attemptCount || 0) + 1;
              if (newAttemptCount < MAX_RETRY_ATTEMPTS) {
                updateData.nextRetryAt = getRetryTimestamp(newAttemptCount);
              } else {
                updateData.nextRetryAt = null;
              }
            }

            transaction.update(doc.ref, updateData);
          });

          processed++;
          if (result.success) {
            succeeded++;
            console.log(`✅ Retry succeeded: ${deliveryId}`);
          } else {
            failed++;
            console.log(`❌ Retry failed: ${deliveryId} (${result.errorCode})`);
          }
        } catch (error) {
          if (error.skipped) {
            console.log(`⏭️  Skipped: ${deliveryId} (${error.reason})`);
            continue;
          }

          failed++;
          console.error(`❌ Retry error: ${deliveryId}: ${error.message}`);

          try {
            await doc.ref.update({
              lockedAt: FieldValue.delete(),
              lockedBy: FieldValue.delete(),
            });
          } catch (unlockError) {
            console.error(`❌ Failed to unlock: ${deliveryId}`);
          }
        }
      }

      console.log(`📊 Retry batch complete: ${processed} processed, ${succeeded} succeeded, ${failed} failed`);

      return {
        processed,
        succeeded,
        failed,
        total: failedDeliveries.size,
      };
    } catch (error) {
      console.error('❌ Retry scheduler failed:', error.message);
      throw error;
    }
  }
);

function getRetryTimestamp(attemptCount) {
  const delays = [5, 15, 60, 240, 720];
  const delayMinutes = delays[Math.min(attemptCount - 1, delays.length - 1)];
  const retryAt = new Date(Date.now() + delayMinutes * 60 * 1000);
  return retryAt.toISOString();
}
