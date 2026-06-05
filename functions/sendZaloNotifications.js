import { defineSecret } from 'firebase-functions/params';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import axios from 'axios';

// Define secrets
const ZALO_APP_ID = defineSecret('ZALO_APP_ID');
const ZALO_APP_SECRET = defineSecret('ZALO_APP_SECRET');

// Cache access token
let cachedToken = null;
let tokenExpiry = 0;

/**
 * Get Zalo OAuth access token
 * Token is cached and refreshed before expiry
 */
async function getZaloAccessToken() {
  const now = Date.now();
  
  // Return cached token if still valid
  if (cachedToken && now < tokenExpiry) {
    return cachedToken;
  }

  try {
    const response = await axios.post(
      'https://oauth.zaloapp.com/v4/access_token',
      {
        app_id: ZALO_APP_ID.value(),
        app_secret: ZALO_APP_SECRET.value(),
      }
    );

    cachedToken = response.data.access_token;
    tokenExpiry = now + (response.data.expires_in * 1000) - 60000; // Refresh 1min early

    console.log('✅ Zalo access token refreshed');
    return cachedToken;
  } catch (error) {
    console.error('❌ Failed to get Zalo access token:', error.message);
    throw error;
  }
}

/**
 * Send Zalo Notification Service (ZNS) message
 */
async function sendZNS(zaloUserId, templateId, templateData) {
  const accessToken = await getZaloAccessToken();

  try {
    const response = await axios.post(
      'https://openapi.zalo.me/v2.0/oa/message/zns',
      {
        user_id: zaloUserId,
        template_id: templateId,
        template_data: templateData,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    console.log(`✅ ZNS sent to ${zaloUserId}, template: ${templateId}`);
    return response.data;
  } catch (error) {
    console.error(`❌ Failed to send ZNS to ${zaloUserId}:`, error.response?.data || error.message);
    throw error;
  }
}

/**
 * Cloud Function: Send attendance notification
 * Triggered when new attendance record is created
 */
export const notifyAttendance = onDocumentCreated(
  {
    document: 'attendance/{docId}',
    secrets: [ZALO_APP_ID, ZALO_APP_SECRET],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    // Check if parent has Zalo ID
    if (!data.parentZaloId) {
      console.log('⏭️  No Zalo ID for this attendance, skipping');
      return;
    }

    // Determine notification template based on status
    let templateId, templateData;

    if (data.status === 'present') {
      templateId = 'ATTENDANCE_PRESENT'; // Replace with actual template ID from Zalo
      templateData = {
        student_name: data.studentName,
        date: data.date,
        check_in_time: data.checkInTime || 'N/A',
        center_name: data.centerName,
      };
    } else if (data.status === 'absent') {
      templateId = 'ATTENDANCE_ABSENT';
      templateData = {
        student_name: data.studentName,
        date: data.date,
        reason: data.reason || 'Không có lý do',
      };
    } else if (data.status === 'late') {
      templateId = 'ATTENDANCE_LATE';
      templateData = {
        student_name: data.studentName,
        date: data.date,
        check_in_time: data.checkInTime,
      };
    }

    if (!templateId) {
      console.log('⏭️  No matching template for status:', data.status);
      return;
    }

    try {
      await sendZNS(data.parentZaloId, templateId, templateData);
    } catch (error) {
      console.error('Failed to send attendance notification:', error);
    }
  }
);

/**
 * Cloud Function: Send tuition reminder
 * Triggered when tuition status changes or approaching expiry
 */
export const notifyTuition = onDocumentCreated(
  {
    document: 'tuitionRecords/{docId}',
    secrets: [ZALO_APP_ID, ZALO_APP_SECRET],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    if (!data.parentZaloId) return;

    const templateId = 'TUITION_REMINDER';
    const templateData = {
      student_name: data.studentName,
      remaining_sessions: data.remainingSessions || 0,
      expiry_date: data.expiryDate || 'N/A',
      amount: data.amount || 0,
      status: data.status,
    };

    try {
      await sendZNS(data.parentZaloId, templateId, templateData);
    } catch (error) {
      console.error('Failed to send tuition notification:', error);
    }
  }
);

/**
 * Cloud Function: Send schedule reminder
 * Triggered 1 hour before class starts
 */
export const notifyScheduleReminder = onDocumentCreated(
  {
    document: 'schedules/{docId}',
    secrets: [ZALO_APP_ID, ZALO_APP_SECRET],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    if (!data.parentZaloId) return;

    const templateId = 'SCHEDULE_REMINDER';
    const templateData = {
      student_name: data.studentName,
      class_name: data.className,
      date: data.date,
      time: data.startTime,
      teacher_name: data.teacherName,
    };

    try {
      await sendZNS(data.parentZaloId, templateId, templateData);
    } catch (error) {
      console.error('Failed to send schedule reminder:', error);
    }
  }
);

/**
 * Cloud Function: Send achievement notification
 * Triggered when student completes a level or gets rewards
 */
export const notifyAchievement = onDocumentCreated(
  {
    document: 'achievements/{docId}',
    secrets: [ZALO_APP_ID, ZALO_APP_SECRET],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const data = snapshot.data();

    if (!data.parentZaloId) return;

    const templateId = 'ACHIEVEMENT_UNLOCKED';
    const templateData = {
      student_name: data.studentName,
      achievement_name: data.achievementName,
      description: data.description,
      earned_date: data.earnedDate,
    };

    try {
      await sendZNS(data.parentZaloId, templateId, templateData);
    } catch (error) {
      console.error('Failed to send achievement notification:', error);
    }
  }
);
