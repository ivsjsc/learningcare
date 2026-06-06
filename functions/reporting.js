/**
 * CenterCare by IVS – Copyright © 2026 IVS JSC
 * Server-side reporting access boundary.
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const crypto = require('crypto');

const REGION = 'asia-southeast1';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REPORT_COLLECTIONS = [
  'finance',
  'tuition',
  'students',
  'classes',
  'sessions',
  'attendance',
  'campuses',
];

function requireAuth(request) {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  return request.auth.uid;
}

function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin || '')).digest('hex');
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
  return [];
}

function hasPermission(memberPermissions, rolePermissions, permission) {
  const merged = new Set([
    ...normalizePermissions(memberPermissions),
    ...normalizePermissions(rolePermissions),
  ]);
  return merged.has('admin.all') || merged.has('*') || merged.has(permission);
}

function serializeValue(value) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value.toDate === 'function') {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (Array.isArray(value)) return value.map(serializeValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serializeValue(item)]));
  }
  return value;
}

function serializeDoc(doc) {
  return {
    id: doc.id,
    ...serializeValue(doc.data() || {}),
  };
}

async function assertReportSession(db, uid, sessionId) {
  const normalizedSessionId = String(sessionId || '').trim();
  if (!normalizedSessionId) {
    throw new HttpsError('permission-denied', 'Internal member session is required.');
  }

  const sessionRef = db.collection('users').doc(uid).collection('member_sessions').doc(normalizedSessionId);
  const sessionSnap = await sessionRef.get();
  if (!sessionSnap.exists) {
    throw new HttpsError('permission-denied', 'Internal member session is invalid.');
  }

  const session = sessionSnap.data() || {};
  const expiresAt = session.expires_at?.toDate?.();
  if (session.status !== 'active' || !expiresAt || expiresAt.getTime() <= Date.now()) {
    throw new HttpsError('permission-denied', 'Internal member session has expired.');
  }

  const memberId = String(session.member_id || '').trim();
  if (!memberId) {
    throw new HttpsError('permission-denied', 'Internal member session is incomplete.');
  }

  const memberSnap = await db.collection('users').doc(uid).collection('members').doc(memberId).get();
  if (!memberSnap.exists) {
    throw new HttpsError('permission-denied', 'Internal member no longer exists.');
  }

  const member = memberSnap.data() || {};
  if (member.status === 'disabled') {
    throw new HttpsError('permission-denied', 'Internal member is disabled.');
  }

  const roleId = String(member.role_id || '').trim();
  const roleSnap = roleId
    ? await db.collection('users').doc(uid).collection('roles').doc(roleId).get()
    : null;
  const role = roleSnap?.exists ? roleSnap.data() || {} : {};

  if (!hasPermission(member.permissions, role.permissions, 'reports.view')) {
    throw new HttpsError('permission-denied', 'reports.view permission is required.');
  }

  await sessionRef.update({
    last_used_at: FieldValue.serverTimestamp(),
  }).catch(() => null);

  return { memberId, roleId };
}

exports.createMemberSession = onCall({ region: REGION }, async (request) => {
  const uid = requireAuth(request);
  const db = getFirestore();
  const memberId = String(request.data?.memberId || '').trim();
  const pin = String(request.data?.pin || '');

  if (!memberId || !pin) {
    throw new HttpsError('invalid-argument', 'memberId and pin are required.');
  }

  const memberRef = db.collection('users').doc(uid).collection('members').doc(memberId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) {
    throw new HttpsError('permission-denied', 'Invalid internal member or PIN.');
  }

  const member = memberSnap.data() || {};
  if (member.status === 'disabled' || hashPin(pin) !== String(member.pin_hash || '')) {
    throw new HttpsError('permission-denied', 'Invalid internal member or PIN.');
  }

  const sessionRef = db.collection('users').doc(uid).collection('member_sessions').doc();
  const now = Date.now();
  await sessionRef.set({
    id: sessionRef.id,
    member_id: memberId,
    role_id: member.role_id || '',
    status: 'active',
    created_at: FieldValue.serverTimestamp(),
    expires_at: Timestamp.fromDate(new Date(now + SESSION_TTL_MS)),
    last_used_at: FieldValue.serverTimestamp(),
  });

  await memberRef.set({
    last_login_at: new Date(now).toISOString(),
  }, { merge: true });

  return {
    success: true,
    sessionId: sessionRef.id,
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
});

exports.getReportSourceData = onCall({ region: REGION }, async (request) => {
  const uid = requireAuth(request);
  const db = getFirestore();
  await assertReportSession(db, uid, request.data?.memberSessionId);

  const root = db.collection('users').doc(uid);
  const snapshots = await Promise.all(
    REPORT_COLLECTIONS.map(collectionName => root.collection(collectionName).get()),
  );

  const data = {};
  REPORT_COLLECTIONS.forEach((collectionName, index) => {
    data[collectionName] = snapshots[index].docs.map(serializeDoc);
  });

  return {
    success: true,
    data,
    generatedAt: new Date().toISOString(),
  };
});
