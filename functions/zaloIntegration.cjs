/**
 * LearningCare Zalo Integration (CommonJS wrapper)
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { defineSecret } = require('firebase-functions/params');
const crypto = require('crypto');
const axios = require('axios');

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

const ZALO_APP_ID = defineSecret('ZALO_APP_ID');
const ZALO_APP_SECRET = defineSecret('ZALO_APP_SECRET');

exports.linkZaloAccount = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
    secrets: [ZALO_APP_ID, ZALO_APP_SECRET],
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const { zaloUserId, zaloAccessToken, tenantId, parentId, studentId } = request.data;

    if (!tenantId) {
      throw new HttpsError('invalid-argument', 'tenantId is required for tenant isolation');
    }

    if (!zaloUserId && !zaloAccessToken) {
      throw new HttpsError('invalid-argument', 'Either zaloUserId or zaloAccessToken must be provided');
    }

    if (request.data.zaloPhone) {
      throw new HttpsError('invalid-argument', 'Raw phone numbers are not accepted');
    }

    let verifiedZaloUserId = zaloUserId;
    let verifiedPhoneHash = null;

    if (zaloAccessToken && !zaloUserId) {
      try {
        const verifiedData = await verifyZaloAccessToken(zaloAccessToken);
        verifiedZaloUserId = verifiedData.idByOA;
        console.log(`✅ Zalo token verified for user ${verifiedZaloUserId}`);
      } catch (error) {
        throw new HttpsError('invalid-argument', 'Invalid Zalo access token');
      }
    }

    const userTenantId = tenantId || await getUserTenantId(userId);

    const linkRef = getDb().collection('zaloUserLinks').doc(userId);

    await linkRef.set({
      linkId: userId,
      firebaseUid: userId,
      zaloUserId: verifiedZaloUserId,
      zaloPhoneHash: verifiedPhoneHash,
      followStatus: verifiedZaloUserId ? 'following' : 'unknown',
      tenantId: userTenantId,
      parentId: parentId || null,
      studentId: studentId || null,
      linkedAt: FieldValue.serverTimestamp(),
      lastVerifiedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    console.log(`✅ Zalo account linked for user ${userId} (tenant: ${userTenantId})`);

    return {
      success: true,
      firebaseUid: userId,
      zaloUserId: verifiedZaloUserId,
      tenantId: userTenantId,
      followStatus: verifiedZaloUserId ? 'following' : 'unknown',
    };
  }
);

async function verifyZaloAccessToken(accessToken) {
  try {
    const response = await axios.get('https://graph.zalo.me/v2.0/me', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.data.idByOA) {
      throw new Error('No idByOA in response');
    }

    return {
      idByOA: response.data.idByOA,
    };
  } catch (error) {
    console.error('❌ Zalo token verification failed:', error.response?.data || error.message);
    throw error;
  }
}

async function getUserTenantId(userId) {
  const viewsRef = getDb().collection('familyStudentViews').doc(userId);
  const viewsDoc = await viewsRef.get();
  
  if (viewsDoc.exists) {
    const studentsSnapshot = await viewsDoc.ref.collection('students').limit(1).get();
    if (!studentsSnapshot.empty) {
      return studentsSnapshot.docs[0].data().sourceTenantId || 'learningcare';
    }
  }

  const selfViewRef = getDb().collection('studentSelfViews').doc(userId);
  const selfViewDoc = await selfViewRef.get();
  
  if (selfViewDoc.exists) {
    return selfViewDoc.data().sourceTenantId || 'learningcare';
  }

  return 'learningcare';
}

exports.getZaloUserLink = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const linkRef = getDb().collection('zaloUserLinks').doc(userId);
    const linkDoc = await linkRef.get();

    if (!linkDoc.exists) {
      return {
        linked: false,
        zaloUserId: null,
        followStatus: null,
      };
    }

    const data = linkDoc.data();
    return {
      linked: true,
      zaloUserId: data.zaloUserId,
      followStatus: data.followStatus,
      linkedAt: data.linkedAt,
      lastVerifiedAt: data.lastVerifiedAt,
    };
  }
);

exports.getNotificationPreferences = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const prefsRef = getDb().collection('notificationPreferences').doc(userId);
    const prefsDoc = await prefsRef.get();

    if (!prefsDoc.exists) {
      return getDefaultPreferences(userId);
    }

    return prefsDoc.data();
  }
);

exports.updateNotificationPreferences = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const updates = request.data;

    const allowedKeys = ['channels', 'eventTypes'];
    const invalidKeys = Object.keys(updates).filter(
      key => !allowedKeys.includes(key)
    );

    if (invalidKeys.length > 0) {
      throw new HttpsError('invalid-argument', `Invalid keys: ${invalidKeys.join(', ')}`);
    }

    if (updates.channels) {
      const allowedChannels = ['inApp', 'zalo'];
      const invalidChannels = Object.keys(updates.channels).filter(
        key => !allowedChannels.includes(key)
      );

      if (invalidChannels.length > 0) {
        throw new HttpsError('invalid-argument', `Invalid channel keys: ${invalidChannels.join(', ')}`);
      }

      Object.keys(updates.channels).forEach(key => {
        if (typeof updates.channels[key] !== 'boolean') {
          throw new HttpsError('invalid-argument', `Channel ${key} must be a boolean`);
        }
      });
    }

    if (updates.eventTypes) {
      const allowedEventTypes = [
        'TUITION_DUE', 'TUITION_PAID', 'TUITION_OVERDUE',
        'ATTENDANCE_ABSENT', 'ATTENDANCE_PRESENT', 'ATTENDANCE_LATE',
        'SCHEDULE_CHANGED', 'CLASS_REMINDER',
        'CMS_ANNOUNCEMENT', 'ACCOUNT_ACTIVATED',
      ];

      const invalidEventTypes = Object.keys(updates.eventTypes).filter(
        key => !allowedEventTypes.includes(key)
      );

      if (invalidEventTypes.length > 0) {
        throw new HttpsError('invalid-argument', `Invalid event type keys: ${invalidEventTypes.join(', ')}`);
      }

      Object.keys(updates.eventTypes).forEach(key => {
        if (typeof updates.eventTypes[key] !== 'boolean') {
          throw new HttpsError('invalid-argument', `Event type ${key} must be a boolean`);
        }
      });
    }

    const prefsRef = getDb().collection('notificationPreferences').doc(userId);
    const prefsDoc = await prefsRef.get();

    const existingPrefs = prefsDoc.exists ? prefsDoc.data() : getDefaultPreferences(userId);

    const updatedPrefs = {
      ...existingPrefs,
      ...updates,
      userId,
      updatedAt: new Date().toISOString(),
    };

    if (updates.channels) {
      updatedPrefs.channels = {
        ...existingPrefs.channels,
        ...updates.channels,
      };
    }

    if (updates.eventTypes) {
      updatedPrefs.eventTypes = {
        ...existingPrefs.eventTypes,
        ...updates.eventTypes,
      };
    }

    await prefsRef.set(updatedPrefs);

    console.log(`✅ Notification preferences updated for user ${userId}`);

    return {
      success: true,
      preferences: updatedPrefs,
    };
  }
);

function getDefaultPreferences(userId) {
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
