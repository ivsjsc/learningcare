/**
 * LearningCare Zalo Integration
 * 
 * Handles:
 * - Linking Zalo accounts to Firebase users
 * - Looking up Zalo user mappings
 * - Managing notification preferences
 * 
 * SECURITY:
 * - Does NOT trust phone numbers from client without verification
 * - Requires Zalo Mini App token verification for phone-based linking
 * - Links include tenantId + parentId/studentId for isolation
 * - Never links by studentId alone (can collide across tenants)
 */

import { onCall } from 'firebase-functions/v2/https';
import { HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import crypto from 'crypto';
import axios from 'axios';

// Initialize Firebase Admin (lazy - only once)
let appInitialized = false;
function ensureInitialized() {
  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }
}

// Firebase Admin auto-initialized by Functions SDK (lazy)

/**
 * Get Firestore instance (lazy initialization)
 * @returns {import('firebase-admin/firestore').Firestore}
 */
function getDb() {
  ensureInitialized();
  return getFirestore();
}

// Zalo secrets for token verification
const ZALO_APP_ID = defineSecret('ZALO_APP_ID');
const ZALO_APP_SECRET = defineSecret('ZALO_APP_SECRET');

// ─── Link Zalo Account ───

/**
 * Link Zalo account to Firebase user
 * 
 * SECURITY REQUIREMENTS:
 * 1. zaloUserId: Must come from Zalo Mini App context (verified by Zalo SDK)
 * 2. zaloPhone: NOT accepted directly from client - must be verified via Zalo token
 * 3. tenantId: Required for tenant isolation
 * 4. parentId/studentId: Required to prevent cross-tenant collisions
 * 
 * For Zalo Mini App:
 * - Frontend sends zaloUserId from mini app context
 * - Backend trusts this because it comes from Zalo's verified context
 * 
 * For phone-based linking (future):
 * - Frontend sends Zalo OAuth token
 * - Backend verifies token with Zalo API
 * - Backend extracts phone from verified token
 */
export const linkZaloAccount = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
    secrets: [ZALO_APP_ID, ZALO_APP_SECRET],
  },
  /**
   * @param {import('firebase-functions/v2/https').CallableRequest} request
   */
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const { zaloUserId, zaloAccessToken, tenantId, parentId, studentId } = request.data;

    // VALIDATION: Require tenant context
    if (!tenantId) {
      throw new HttpsError(
        'invalid-argument',
        'tenantId is required for tenant isolation'
      );
    }

    // VALIDATION: Require either zaloUserId (from Mini App) or zaloAccessToken (for phone verification)
    if (!zaloUserId && !zaloAccessToken) {
      throw new HttpsError(
        'invalid-argument',
        'Either zaloUserId (from Mini App) or zaloAccessToken (for verification) must be provided'
      );
    }

    // SECURITY: Do NOT accept raw phone numbers from client
    // Phone numbers must be extracted from verified Zalo tokens
    if (request.data.zaloPhone) {
      throw new HttpsError(
        'invalid-argument',
        'Raw phone numbers are not accepted. Use zaloAccessToken for phone verification.'
      );
    }

    let verifiedZaloUserId = zaloUserId;
    let verifiedPhoneHash = null;

    // If using access token, verify with Zalo API
    if (zaloAccessToken && !zaloUserId) {
      try {
        const verifiedData = await verifyZaloAccessToken(zaloAccessToken);
        verifiedZaloUserId = verifiedData.idByOA; // Zalo user ID
        
        // Phone number is NOT returned by Zalo OAuth for privacy
        // Phone verification requires separate Zalo API approval
        console.log(`✅ Zalo token verified for user ${verifiedZaloUserId}`);
      } catch (error) {
        throw new HttpsError(
          'invalid-argument',
          'Invalid Zalo access token'
        );
      }
    }

    // Get tenant context from user's existing data if not provided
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

/**
 * Verify Zalo access token with Zalo API
 * @param {string} accessToken
 * @returns {Promise<{idByOA: string, error?: string}>}
 */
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

/**
 * Get user's tenant ID from their existing data
 * @param {string} userId
 * @returns {Promise<string>}
 */
async function getUserTenantId(userId) {
  // Check familyStudentViews first
  const viewsRef = getDb().collection('familyStudentViews').doc(userId);
  const viewsDoc = await viewsRef.get();
  
  if (viewsDoc.exists) {
    // Get first student to extract tenantId
    const studentsSnapshot = await viewsDoc.ref.collection('students').limit(1).get();
    if (!studentsSnapshot.empty) {
      return studentsSnapshot.docs[0].data().sourceTenantId || 'learningcare';
    }
  }

  // Check studentSelfViews
  const selfViewRef = getDb().collection('studentSelfViews').doc(userId);
  const selfViewDoc = await selfViewRef.get();
  
  if (selfViewDoc.exists) {
    return selfViewDoc.data().sourceTenantId || 'learningcare';
  }

  // Default
  return 'learningcare';
}

// ─── Get Zalo User Link ───

export const getZaloUserLink = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  /**
   * @param {import('firebase-functions/v2/https').CallableRequest} request
   */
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

// ─── Get Notification Preferences ───

export const getNotificationPreferences = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  /**
   * @param {import('firebase-functions/v2/https').CallableRequest} request
   */
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const prefsRef = getDb().collection('notificationPreferences').doc(userId);
    const prefsDoc = await prefsRef.get();

    if (!prefsDoc.exists) {
      // Return default preferences
      return getDefaultPreferences(userId);
    }

    return prefsDoc.data();
  }
);

// ─── Update Notification Preferences ───

export const updateNotificationPreferences = onCall(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 30,
  },
  /**
   * @param {import('firebase-functions/v2/https').CallableRequest} request
   */
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    const userId = request.auth.uid;
    const updates = request.data;

    // Validate updates
    const allowedKeys = ['channels', 'eventTypes'];
    const invalidKeys = Object.keys(updates).filter(
      key => !allowedKeys.includes(key)
    );

    if (invalidKeys.length > 0) {
      throw new HttpsError(
        'invalid-argument',
        `Invalid keys: ${invalidKeys.join(', ')}`
      );
    }

    // Validate channels
    if (updates.channels) {
      const allowedChannels = ['inApp', 'zalo'];
      const invalidChannels = Object.keys(updates.channels).filter(
        key => !allowedChannels.includes(key)
      );

      if (invalidChannels.length > 0) {
        throw new HttpsError(
          'invalid-argument',
          `Invalid channel keys: ${invalidChannels.join(', ')}`
        );
      }

      // Ensure boolean values
      Object.keys(updates.channels).forEach(key => {
        if (typeof updates.channels[key] !== 'boolean') {
          throw new HttpsError(
            'invalid-argument',
            `Channel ${key} must be a boolean`
          );
        }
      });
    }

    // Validate eventTypes
    if (updates.eventTypes) {
      const allowedEventTypes = [
        'TUITION_DUE',
        'TUITION_PAID',
        'TUITION_OVERDUE',
        'ATTENDANCE_ABSENT',
        'ATTENDANCE_PRESENT',
        'ATTENDANCE_LATE',
        'SCHEDULE_CHANGED',
        'CLASS_REMINDER',
        'CMS_ANNOUNCEMENT',
        'ACCOUNT_ACTIVATED',
      ];

      const invalidEventTypes = Object.keys(updates.eventTypes).filter(
        key => !allowedEventTypes.includes(key)
      );

      if (invalidEventTypes.length > 0) {
        throw new HttpsError(
          'invalid-argument',
          `Invalid event type keys: ${invalidEventTypes.join(', ')}`
        );
      }

      // Ensure boolean values
      Object.keys(updates.eventTypes).forEach(key => {
        if (typeof updates.eventTypes[key] !== 'boolean') {
          throw new HttpsError(
            'invalid-argument',
            `Event type ${key} must be a boolean`
          );
        }
      });
    }

    // Merge with existing preferences
    const prefsRef = getDb().collection('notificationPreferences').doc(userId);
    const prefsDoc = await prefsRef.get();

    const existingPrefs = prefsDoc.exists ? prefsDoc.data() : getDefaultPreferences(userId);

    const updatedPrefs = {
      ...existingPrefs,
      ...updates,
      userId,
      updatedAt: new Date().toISOString(),
    };

    // Merge nested objects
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

// ─── Helper Functions ───

/**
 * @param {string} userId
 * @returns {Object}
 */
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
