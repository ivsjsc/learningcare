/**
 * LearningCare Legacy Zalo Notifications (CommonJS wrapper)
 */

const { defineSecret } = require('firebase-functions/params');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { InAppNotificationProvider } = require('./notificationProviders.cjs');

let appInitialized = false;
function ensureInitialized() {
  if (!appInitialized) {
    initializeApp();
    appInitialized = true;
  }
}

const inAppProvider = new InAppNotificationProvider();

function getDb() {
  ensureInitialized();
  return getFirestore();
}

exports.notifyAttendance = onDocumentCreated(
  {
    document: 'attendance/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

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

exports.notifyTuition = onDocumentCreated(
  {
    document: 'tuitionRecords/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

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

exports.notifyScheduleReminder = onDocumentCreated(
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

exports.notifyAchievement = onDocumentCreated(
  {
    document: 'achievements/{docId}',
    secrets: ['ZALO_APP_ID', 'ZALO_APP_SECRET'],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    const eventType = 'ACCOUNT_ACTIVATED';
    const templateKey = 'CMS_ANNOUNCEMENT';
    const templateData = {
      student_name: data.studentName || 'Học viên',
      achievement_name: data.achievementName || '',
      description: data.description || '',
      earned_date: data.earnedDate || '',
      title: '🎉 Chúc mừng thành tích!',
      message: `Chúc mừng ${data.studentName || 'học viên'} đã đạt thành tích mới!`,
    };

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
