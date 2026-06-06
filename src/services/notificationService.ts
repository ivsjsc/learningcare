import { getFunctions, httpsCallable } from 'firebase/functions';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from '../firebase/client';
import type {
  NotificationEvent,
  NotificationDelivery,
  NotificationPreferences,
  ZaloUserLink,
} from '../types/learningcare';

const functions = getFunctions();

// ─── Notification Events ───

export async function dispatchNotificationEvent(params: {
  studentId: string;
  eventType: string;
  templateKey: string;
  templateData: Record<string, string | number | boolean>;
  idempotencyKey?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  metadata?: Record<string, unknown>;
  sourceTenantId?: string;
}) {
  const callable = httpsCallable(functions, 'dispatchNotificationEvent');
  const result = await callable(params);
  return result.data as any;
}

export async function getNotificationEvents(userId: string, studentId?: string, limitCount = 50): Promise<NotificationEvent[]> {
  const eventsRef = collection(db, 'notification_events');
  let q = query(
    eventsRef,
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );

  if (studentId) {
    q = query(
      eventsRef,
      where('userId', '==', userId),
      where('studentId', '==', studentId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );
  }

  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => d.data() as NotificationEvent);
}

// ─── Notification Deliveries ───

export async function getNotificationDeliveries(userId: string, eventId?: string, limitCount = 50): Promise<NotificationDelivery[]> {
  const deliveriesRef = collection(db, 'notification_deliveries');
  let q = query(
    deliveriesRef,
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );

  if (eventId) {
    q = query(
      deliveriesRef,
      where('userId', '==', userId),
      where('eventId', '==', eventId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );
  }

  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => d.data() as NotificationDelivery);
}

export async function getFailedDeliveries(userId: string, limitCount = 50): Promise<NotificationDelivery[]> {
  const deliveriesRef = collection(db, 'notification_deliveries');
  const q = query(
    deliveriesRef,
    where('userId', '==', userId),
    where('status', '==', 'failed'),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => d.data() as NotificationDelivery);
}

// ─── Notification Preferences ───

export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences | null> {
  const prefsRef = doc(db, 'notificationPreferences', userId);
  const prefsDoc = await getDoc(prefsRef);

  if (!prefsDoc.exists) {
    return null;
  }

  return prefsDoc.data() as NotificationPreferences;
}

export async function updateNotificationPreferences(userId: string, updates: {
  channels?: { inApp?: boolean; zalo?: boolean };
  eventTypes?: Record<string, boolean>;
}) {
  const callable = httpsCallable(functions, 'updateNotificationPreferences');
  const result = await callable(updates);
  return result.data as any;
}

// ─── Zalo User Links ───

export async function getZaloUserLink(userId: string): Promise<ZaloUserLink | null> {
  const linkRef = doc(db, 'zaloUserLinks', userId);
  const linkDoc = await getDoc(linkRef);

  if (!linkDoc.exists) {
    return null;
  }

  return linkDoc.data() as ZaloUserLink;
}

export async function linkZaloAccount(userId: string, params: {
  zaloUserId?: string;
  zaloPhone?: string;
}) {
  const callable = httpsCallable(functions, 'linkZaloAccount');
  const result = await callable(params);
  return result.data as any;
}

export async function getZaloUserLinkStatus(userId: string) {
  const callable = httpsCallable(functions, 'getZaloUserLink');
  const result = await callable();
  return result.data as any;
}
