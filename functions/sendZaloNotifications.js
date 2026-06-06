/**
 * LearningCare Legacy Zalo Notifications
 * 
 * DEPRECATED: This file is kept for backward compatibility.
 * New implementations should use the notification core system:
 * - notificationDispatcher.js (event dispatch)
 * - notificationProviders.js (provider interface)
 * - zaloIntegration.js (Zalo account management)
 * 
 * These functions now delegate to the new notification core.
 */

import { defineSecret } from 'firebase-functions/params';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { InAppNotificationProvider } from './notificationProviders.js';

// Initialize Firebase Admin (lazy - only once)
let appInitialized = false;
function ensureInitialized() {
  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }
}

// Lazy initialization
const inAppProvider = new InAppNotificationProvider();

/**
 * Get Firestore instance (lazy initialization)
 * @returns {import('firebase-admin/firestore').Firestore}
 */
function getDb() {
  ensureInitialized();
  return getFirestore();
}

// ─── Legacy Function Wrappers ───
// These functions now create notification events via the new core system

/**
 * Cloud Function: Send attendance notification (LEGACY)
 * Triggered when new attendance record is created
 * NOW: Creates a notification event that gets dispatched via notification core
 */
export const notifyAttendance = onDocumentCreated(
  {
    document: 'attendance/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    // Determine event type based on status
    let eventType, templateKey, templateData;

    if (data.status === 'present') {
      eventType = 'ATTENDANCE_PRESENT';
      templateKey = 'ATTENDANCE_PRESENT';
      templateData = {
        student_name: data.studentName || 'Học viên',
        date: data.date || '',
        check_in_time: data.checkInTime || '',
      };
    } else if (data.status === 'absent') {
      eventType = 'ATTENDANCE_ABSENT';
      templateKey = 'ATTENDANCE_ABSENT';
      templateData = {
        student_name: data.studentName || 'Học viên',
        date: data.date || '',
      };
    } else if (data.status === 'late') {
      eventType = 'ATTENDANCE_LATE';
      templateKey = 'ATTENDANCE_LATE';
      templateData = {
        student_name: data.studentName || 'Học viên',
        date: data.date || '',
        check_in_time: data.checkInTime || '',
      };
    } else {
      console.log('⏭️  No matching template for status:', data.status);
      return;
    }

    // Create notification event via new core system
    // This will be processed by processNotificationEvent trigger
    const eventRef = getDb().collection('notification_events').doc();
    await eventRef.set({
      eventId: eventRef.id,
      userId: data.parentUserId || data.userId,
      studentId: data.studentId,
      eventType,
      idempotencyKey: `${eventType}_${data.studentId}_${data.date}`,
      priority: 'normal',
      templateKey,
      templateData,
      metadata: { source: 'legacy_attendance_trigger' },
      createdAt: new Date().toISOString(),
      sourceTenantId: data.sourceTenantId || 'learningcare',
    });

    console.log(`✅ Attendance notification event created: ${eventRef.id}`);
  }
);

/**
 * Cloud Function: Send tuition reminder (LEGACY)
 * Triggered when tuition status changes or approaching expiry
 * NOW: Creates a notification event that gets dispatched via notification core
 */
export const notifyTuition = onDocumentCreated(
  {
    document: 'tuitionRecords/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    // Determine event type based on status
    let eventType, templateKey;

    if (data.status === 'paid') {
      eventType = 'TUITION_PAID';
      templateKey = 'TUITION_PAID';
    } else if (data.status === 'overdue') {
      eventType = 'TUITION_OVERDUE';
      templateKey = 'TUITION_OVERDUE';
    } else {
      eventType = 'TUITION_DUE';
      templateKey = 'TUITION_DUE';
    }

    const templateData = {
      student_name: data.studentName || 'Học viên',
      remaining_sessions: data.remainingSessions || 0,
      expiry_date: data.expiryDate || '',
      amount: data.amount || 0,
      status: data.status,
      month: data.month || '',
      year: data.year || '',
    };

    // Create notification event via new core system
    const eventRef = getDb().collection('notification_events').doc();
    await eventRef.set({
      eventId: eventRef.id,
      userId: data.parentUserId || data.userId,
      studentId: data.studentId,
      eventType,
      idempotencyKey: `${eventType}_${data.studentId}_${data.month}_${data.year}`,
      priority: data.status === 'overdue' ? 'high' : 'normal',
      templateKey,
      templateData,
      metadata: { source: 'legacy_tuition_trigger' },
      createdAt: new Date().toISOString(),
      sourceTenantId: data.sourceTenantId || 'learningcare',
    });

    console.log(`✅ Tuition notification event created: ${eventRef.id}`);
  }
);

/**
 * Cloud Function: Send schedule reminder (LEGACY)
 * Triggered 1 hour before class starts
 * NOW: Creates a notification event that gets dispatched via notification core
 */
export const notifyScheduleReminder = onDocumentCreated(
  {
    document: 'schedules/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    const eventType = 'CLASS_REMINDER';
    const templateKey = 'CLASS_REMINDER';
    const templateData = {
      student_name: data.studentName || 'Học viên',
      class_name: data.className || '',
      date: data.date || '',
      time: data.startTime || '',
      teacher_name: data.teacherName || '',
    };

    // Create notification event via new core system
    const eventRef = getDb().collection('notification_events').doc();
    await eventRef.set({
      eventId: eventRef.id,
      userId: data.parentUserId || data.userId,
      studentId: data.studentId,
      eventType,
      idempotencyKey: `${eventType}_${data.studentId}_${data.classId}_${data.date}`,
      priority: 'normal',
      templateKey,
      templateData,
      metadata: { source: 'legacy_schedule_trigger' },
      createdAt: new Date().toISOString(),
      sourceTenantId: data.sourceTenantId || 'learningcare',
    });

    console.log(`✅ Schedule reminder event created: ${eventRef.id}`);
  }
);

/**
 * Cloud Function: Send achievement notification (LEGACY)
 * Triggered when student completes a level or gets rewards
 * NOW: Creates a notification event that gets dispatched via notification core
 */
export const notifyAchievement = onDocumentCreated(
  {
    document: 'achievements/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    const eventType = 'ACCOUNT_ACTIVATED'; // Placeholder - can be extended
    const templateKey = 'CMS_ANNOUNCEMENT';
    const templateData = {
      student_name: data.studentName || 'Học viên',
      achievement_name: data.achievementName || '',
      description: data.description || '',
      earned_date: data.earnedDate || '',
      title: '🎉 Chúc mừng thành tích!',
      message: `Chúc mừng ${data.studentName || 'học viên'} đã đạt thành tích mới!`,
    };

    // Create notification event via new core system
    const eventRef = getDb().collection('notification_events').doc();
    await eventRef.set({
      eventId: eventRef.id,
      userId: data.parentUserId || data.userId,
      studentId: data.studentId,
      eventType,
      idempotencyKey: `ACHIEVEMENT_${data.studentId}_${data.achievementId}`,
      priority: 'normal',
      templateKey,
      templateData,
      metadata: { source: 'legacy_achievement_trigger' },
      createdAt: new Date().toISOString(),
      sourceTenantId: data.sourceTenantId || 'learningcare',
    });

    console.log(`✅ Achievement notification event created: ${eventRef.id}`);
  }
);
