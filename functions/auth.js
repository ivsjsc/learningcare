/**
 * CenterCare by IVS – Copyright © 2026 IVS JSC
 * All rights reserved. Unauthorized copying, modification, or distribution prohibited.
 * File: auth.js
 * Module: Core
 * Version: v2.0.1
 */
const { onCall } = require('firebase-functions/v2/https');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp();
}
const db = getFirestore();
const auth = getAuth();

function normalizeRole(value) {
  return String(value || '').trim().toLowerCase();
}

function resolvePrivilegedRole(tokenRole, firestoreRole) {
  const normalizedTokenRole = normalizeRole(tokenRole);
  if (['owner', 'admin', 'staff'].includes(normalizedTokenRole)) return normalizedTokenRole;
  const normalizedFirestoreRole = normalizeRole(firestoreRole);
  if (['owner', 'admin', 'staff'].includes(normalizedFirestoreRole)) return normalizedFirestoreRole;
  return normalizedFirestoreRole || normalizedTokenRole || '';
}

function normalizePermissions(value) {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(Boolean);
  }

  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => String(key).trim())
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }

  return [];
}

// Set Custom Claims for user - CRITICAL for RBAC
exports.setCustomClaims = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth) {
    throw new Error('unauthenticated', 'User not authenticated');
  }

  // Only admin can set custom claims
  if (!['admin', 'owner'].includes(normalizeRole(context.auth.token.role))) {
    throw new Error('permission-denied', 'Only admin/owner can set custom claims');
  }

  const { uid, role, campusId, permissions } = data;

  if (!uid || !role || !campusId) {
    throw new Error('invalid-argument', 'Missing required fields: uid, role, campusId');
  }

  try {
    // Get user info from Firestore
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists()) {
      throw new Error('not-found', 'User not found in Firestore');
    }

    const userData = userDoc.data();

    // Set custom claims
    const customClaims = {
      role: role,
      campusId: campusId,
      permissions: permissions || [],
      campusAccess: campusId === 'all' ? {} : { [campusId]: true }
    };

    await auth.setCustomUserClaims(uid, customClaims);

    // Update user document in Firestore
    await db.collection('users').doc(uid).update({
      role: role,
      campusId: campusId,
      permissions: permissions || [],
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return { 
      success: true, 
      message: 'Custom claims set successfully',
      claims: customClaims
    };

  } catch (error) {
    console.error('Error setting custom claims:', error);
    throw new Error('internal', 'Failed to set custom claims', error.message);
  }
});

// Get user info with custom claims
exports.getUserInfo = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth) {
    throw new Error('unauthenticated', 'User not authenticated');
  }

  const { uid } = data || {};

  try {
    const targetUid = uid || context.auth.uid;
    const userRecord = await auth.getUser(targetUid);
    const userDoc = await db.collection('users').doc(targetUid).get();

    const userInfo = {
      uid: userRecord.uid,
      email: userRecord.email,
      displayName: userRecord.displayName,
      customClaims: userRecord.customClaims || {},
      firestoreData: userDoc.exists ? userDoc.data() : null
    };

    return { success: true, user: userInfo };

  } catch (error) {
    console.error('Error getting user info:', error);
    throw new Error('internal', 'Failed to get user info', error.message);
  }
});

// Refresh custom claims (useful when permissions change)
exports.refreshCustomClaims = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth) {
    throw new Error('unauthenticated', 'User not authenticated');
  }

  try {
    const uid = context.auth.uid;
    const userRecord = await auth.getUser(uid);
    const existingClaims = userRecord.customClaims || {};

    // Refresh custom claims based on current Firestore data
    const accountSnap = await db.collection('learningCareAccounts').doc(uid).get();
    const accountData = accountSnap.exists ? (accountSnap.data() || {}) : {};
    const accountRole = accountData.status === 'locked' || accountData.dashboardAccess === false || accountData.claimsValid === false
      ? ''
      : accountData.role || accountData.learningCareRole || '';
    const resolvedRole = resolvePrivilegedRole(context.auth.token?.role || existingClaims.role, accountRole);
    const accountPermissions = normalizePermissions(accountData.permissions);
    const existingPermissions = normalizePermissions(existingClaims.permissions);
    const resolvedCampusId = accountData.campusId || existingClaims.campusId || context.auth.token?.campusId || null;
    const resolvedCampusAccess = accountData.campusAccess
      || existingClaims.campusAccess
      || (resolvedCampusId === 'all' ? {} : (resolvedCampusId ? { [resolvedCampusId]: true } : null));
    const resolvedLearningCareRole = accountData.learningCareRole
      || existingClaims.learningCareRole
      || (['owner', 'admin', 'staff'].includes(resolvedRole) ? resolvedRole.toUpperCase() : null);
    const customClaims = {
      role: resolvedRole,
      learningCareRole: resolvedLearningCareRole,
      campusId: resolvedCampusId,
      permissions: accountPermissions.length > 0 ? accountPermissions : existingPermissions,
      campusAccess: resolvedCampusAccess
    };

    await auth.setCustomUserClaims(uid, customClaims);

    return { 
      success: true, 
      message: 'Custom claims refreshed',
      claims: customClaims
    };

  } catch (error) {
    console.error('Error refreshing custom claims:', error);
    throw new Error('internal', 'Failed to refresh custom claims', error.message);
  }
});

// Initialize user with role (called when new user is created)
exports.initializeUser = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth) {
    throw new Error('unauthenticated', 'User not authenticated');
  }

  // Only admin can initialize users
  if (!['admin', 'owner'].includes(normalizeRole(context.auth.token.role))) {
    throw new Error('permission-denied', 'Only admin/owner can initialize users');
  }

  const { uid, email, role, campusId, displayName } = data;

  if (!uid || !role || !campusId) {
    throw new Error('invalid-argument', 'Missing required fields: uid, role, campusId');
  }

  try {
    // Create user document in Firestore
    const userData = {
      uid: uid,
      email: email,
      displayName: displayName || email,
      role: role,
      campusId: campusId,
      permissions: [],
      status: 'active',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };

    await db.collection('users').doc(uid).set(userData);

    // Set custom claims
    const customClaims = {
      role: role,
      campusId: campusId,
      permissions: [],
      campusAccess: campusId === 'all' ? {} : { [campusId]: true }
    };

    await auth.setCustomUserClaims(uid, customClaims);

    return { 
      success: true, 
      message: 'User initialized successfully',
      user: userData
    };

  } catch (error) {
    console.error('Error initializing user:', error);
    throw new Error('internal', 'Failed to initialize user', error.message);
  }
});

// Update user role and permissions
exports.updateUserRole = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth) {
    throw new Error('unauthenticated', 'User not authenticated');
  }

  // Only admin can update roles
  if (!['admin', 'owner'].includes(normalizeRole(context.auth.token.role))) {
    throw new Error('permission-denied', 'Only admin/owner can update roles');
  }

  const { uid, role, campusId, permissions } = data;

  if (!uid || !role) {
    throw new Error('invalid-argument', 'Missing required fields: uid, role');
  }

  try {
    // Update user document
    const updateData = {
      role: role,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };

    if (campusId) updateData.campusId = campusId;
    if (permissions) updateData.permissions = permissions;

    await db.collection('users').doc(uid).update(updateData);

    // Update custom claims
    const customClaims = {
      role: role,
      campusId: campusId || context.auth.token.campusId,
      permissions: permissions || [],
      campusAccess: (campusId || context.auth.token.campusId) === 'all' ? {} : { [campusId || context.auth.token.campusId]: true }
    };

    await auth.setCustomUserClaims(uid, customClaims);

    return { 
      success: true, 
      message: 'User role updated successfully',
      claims: customClaims
    };

  } catch (error) {
    console.error('Error updating user role:', error);
    throw new Error('internal', 'Failed to update user role', error.message);
  }
});
