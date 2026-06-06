/**
 * LearningCare Notification Providers (CommonJS wrapper)
 */

const { defineSecret } = require('firebase-functions/params');
const { getFirestore } = require('firebase-admin/firestore');
const axios = require('axios');

const ZALO_APP_ID = defineSecret('ZALO_APP_ID');
const ZALO_APP_SECRET = defineSecret('ZALO_APP_SECRET');
const ZALO_ACCESS_TOKEN = defineSecret('ZALO_ACCESS_TOKEN');
const ZALO_PROVIDER_MODE = defineSecret('ZALO_PROVIDER_MODE');
const ZALO_REAL_SEND_ENABLED = defineSecret('ZALO_REAL_SEND_ENABLED');
const ZALO_ALLOWED_TEST_USER_IDS = defineSecret('ZALO_ALLOWED_TEST_USER_IDS');

let cachedToken = null;
let tokenExpiry = 0;

function isMockMode() {
  const mode = ZALO_PROVIDER_MODE.value() || process.env.ZALO_PROVIDER_MODE || 'real';
  if (mode.toLowerCase() === 'mock') return true;

  const realSend = ZALO_REAL_SEND_ENABLED.value() || process.env.ZALO_REAL_SEND_ENABLED || 'false';
  return realSend.toLowerCase() !== 'true';
}

function isUserAllowed(zaloUserId) {
  const allowlistStr = ZALO_ALLOWED_TEST_USER_IDS.value() || process.env.ZALO_ALLOWED_TEST_USER_IDS || '';
  if (!allowlistStr) return false; // Restrictive: empty allowlist means NO ONE is allowed

  const allowedIds = allowlistStr.split(',').map(id => id.trim()).filter(id => id.length > 0);
  return allowedIds.includes(zaloUserId);
}

async function getZaloAccessToken() {
  const now = Date.now();
  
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
    tokenExpiry = now + (response.data.expires_in * 1000) - 60000;

    console.log('✅ Zalo access token refreshed');
    return cachedToken;
  } catch (error) {
    console.error('❌ Failed to get Zalo access token:', error.message);
    throw error;
  }
}

class ZaloNotificationProvider {
  async send(params) {
    try {
      if (isMockMode()) {
        console.log('⏭️ Zalo provider in SIMULATION MODE - skipping real API call');
        return {
          success: false,
          errorCode: 'ZALO_SIMULATION_MODE',
          errorMessage: 'Zalo provider is in simulation mode - real API calls disabled',
          channel: 'zalo',
        };
      }

      const db = getFirestore();
      
      const linkDoc = await db.collection('zaloUserLinks').doc(params.userId).get();
      
      if (!linkDoc.exists) {
        return {
          success: false,
          errorCode: 'ZALO_NOT_LINKED',
          errorMessage: 'User has not linked Zalo account',
          channel: 'zalo',
        };
      }

      const linkData = linkDoc.data();
      
      if (linkData.followStatus === 'unfollowed') {
        return {
          success: false,
          errorCode: 'ZALO_UNFOLLOWED',
          errorMessage: 'User has unfollowed OA',
          channel: 'zalo',
        };
      }

      if (linkData.zaloUserId && linkData.followStatus === 'following') {
        if (!isUserAllowed(linkData.zaloUserId)) {
          console.log(`⏭️ User ${linkData.zaloUserId} not in allowlist - skipping real API call`);
          return {
            success: false,
            errorCode: 'ZALO_NOT_IN_ALLOWLIST',
            errorMessage: 'User not in Zalo allowlist',
            channel: 'zalo',
          };
        }
        return await this.sendViaUID(linkData.zaloUserId, params);
      }

      if (linkData.zaloPhoneHash) {
        return await this.sendViaPhone(linkData.zaloPhoneHash, params);
      }

      return {
        success: false,
        errorCode: 'NO_ZALO_CHANNEL',
        errorMessage: 'No valid Zalo channel available',
        channel: 'zalo',
      };
    } catch (error) {
      console.error('Zalo provider error:', error);
      return {
        success: false,
        errorCode: 'ZALO_PROVIDER_ERROR',
        errorMessage: error.message,
        channel: 'zalo',
      };
    }
  }

  async sendViaUID(zaloUserId, params) {
    try {
      const accessToken = await getZaloAccessToken();
      const templateId = this.getTemplateId(params.templateKey);

      if (!templateId) {
        return {
          success: false,
          errorCode: 'TEMPLATE_NOT_CONFIGURED',
          errorMessage: `No template configured for key: ${params.templateKey}`,
          channel: 'zalo',
        };
      }

      const response = await axios.post(
        'https://openapi.zalo.me/v2.0/oa/message/zns',
        {
          user_id: zaloUserId,
          template_id: templateId,
          template_data: params.templateData,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      console.log(`✅ ZNS sent to ${zaloUserId}, template: ${templateId}`);
      return {
        success: true,
        providerMessageId: response.data.message_id || response.data.request_id,
        channel: 'zalo',
      };
    } catch (error) {
      console.error(`❌ Failed to send ZNS to ${zaloUserId}:`, error.response?.data || error.message);
      return {
        success: false,
        errorCode: error.response?.data?.error || 'ZNS_SEND_FAILED',
        errorMessage: error.response?.data?.message || error.message,
        channel: 'zalo',
      };
    }
  }

  async sendViaPhone(phoneHash, params) {
    console.log('⚠️ ZBS via phone not yet implemented');
    return {
      success: false,
      errorCode: 'ZBS_NOT_IMPLEMENTED',
      errorMessage: 'ZBS via phone not yet implemented',
      channel: 'zalo',
    };
  }

  getTemplateId(templateKey) {
    const templateMap = {
      'TUITION_DUE': process.env.ZALO_TEMPLATE_TUITION_DUE || 'THONG_BAO_HOC_PHI',
      'TUITION_PAID': process.env.ZALO_TEMPLATE_TUITION_PAID || 'THONG_BAO_THANH_TOAN',
      'TUITION_OVERDUE': process.env.ZALO_TEMPLATE_TUITION_OVERDUE || 'THONG_BAO_QUA_HAN',
      'ATTENDANCE_ABSENT': process.env.ZALO_TEMPLATE_ATTENDANCE_ABSENT || 'THONG_BAO_TAM_NGHI',
      'ATTENDANCE_PRESENT': process.env.ZALO_TEMPLATE_ATTENDANCE_PRESENT || 'THONG_TIN_LOP_HOC',
      'ATTENDANCE_LATE': process.env.ZALO_TEMPLATE_ATTENDANCE_LATE || 'THONG_TIN_LOP_HOC',
      'SCHEDULE_CHANGED': process.env.ZALO_TEMPLATE_SCHEDULE_CHANGED || 'THONG_BAO_LICH_HOC',
      'CLASS_REMINDER': process.env.ZALO_TEMPLATE_CLASS_REMINDER || 'THONG_TIN_LOP_HOC',
      'CMS_ANNOUNCEMENT': process.env.ZALO_TEMPLATE_CMS_ANNOUNCEMENT || 'THONG_BAO_CHUNG',
      'ACCOUNT_ACTIVATED': process.env.ZALO_TEMPLATE_ACCOUNT_ACTIVATED || 'KICH_HOAT_TAI_KHOAN',
    };

    return templateMap[templateKey] || null;
  }
}

class InAppNotificationProvider {
  async send(params) {
    try {
      const db = getFirestore();
      
      const typeMap = {
        'TUITION_DUE': 'tuition',
        'TUITION_PAID': 'tuition',
        'TUITION_OVERDUE': 'tuition',
        'ATTENDANCE_ABSENT': 'attendance',
        'ATTENDANCE_PRESENT': 'attendance',
        'ATTENDANCE_LATE': 'attendance',
        'SCHEDULE_CHANGED': 'learning',
        'CLASS_REMINDER': 'learning',
        'CMS_ANNOUNCEMENT': 'system',
        'ACCOUNT_ACTIVATED': 'system',
      };

      const { title, body } = this.formatMessage(params.templateKey, params.templateData);

      const notificationRef = db.collection('familyNotifications').doc(params.userId).collection('items').doc();
      
      await notificationRef.set({
        id: notificationRef.id,
        title,
        body,
        type: typeMap[params.templateKey] || 'system',
        eventType: params.eventType,
        studentId: params.studentId,
        read: false,
        createdAt: new Date().toISOString(),
      });

      console.log(`✅ InApp notification created for ${params.userId}`);
      return {
        success: true,
        providerMessageId: notificationRef.id,
        channel: 'inApp',
      };
    } catch (error) {
      console.error('InApp provider error:', error);
      return {
        success: false,
        errorCode: 'INAPP_WRITE_FAILED',
        errorMessage: error.message,
        channel: 'inApp',
      };
    }
  }

  formatMessage(templateKey, data) {
    const studentName = data.student_name || 'Học viên';

    switch (templateKey) {
      case 'TUITION_DUE':
        return {
          title: 'Học phí sắp đến hạn',
          body: `Học phí của ${studentName} sắp đến hạn thanh toán.`,
        };
      case 'TUITION_PAID':
        return {
          title: 'Học phí đã được xác nhận',
          body: `✅ Học phí của ${studentName} đã được xác nhận.`,
        };
      case 'TUITION_OVERDUE':
        return {
          title: 'Học phí quá hạn',
          body: `⚠️ Học phí của ${studentName} đã quá hạn thanh toán.`,
        };
      case 'ATTENDANCE_ABSENT':
        return {
          title: 'Vắng học',
          body: `${studentName} vắng học ngày ${data.date || 'N/A'}.`,
        };
      case 'ATTENDANCE_PRESENT':
        return {
          title: 'Điểm danh thành công',
          body: `✅ ${studentName} đã điểm danh thành công!`,
        };
      case 'ATTENDANCE_LATE':
        return {
          title: 'Đi học muộn',
          body: `⏰ ${studentName} đi học muộn, check-in lúc ${data.check_in_time || 'N/A'}.`,
        };
      case 'SCHEDULE_CHANGED':
        return {
          title: 'Lịch học thay đổi',
          body: `Lịch học của ${studentName} có thay đổi. Vui lòng kiểm tra.`,
        };
      case 'CLASS_REMINDER':
        return {
          title: 'Nhắc nhở lịch học',
          body: `📚 ${studentName} có lớp học ${data.class_name || ''} vào ${data.date || ''} lúc ${data.time || ''}.`,
        };
      case 'CMS_ANNOUNCEMENT':
        return {
          title: data.title || 'Thông báo từ IVS Academy',
          body: data.body || data.message || '',
        };
      case 'ACCOUNT_ACTIVATED':
        return {
          title: 'Tài khoản đã được kích hoạt',
          body: `🎉 Tài khoản LearningCare của ${studentName} đã được kích hoạt thành công!`,
        };
      default:
        return {
          title: 'Thông báo từ IVS Academy',
          body: data.message || 'Bạn có thông báo mới.',
        };
    }
  }
}

module.exports = { ZaloNotificationProvider, InAppNotificationProvider };
