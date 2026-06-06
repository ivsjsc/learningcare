/**
 * LearningCare Notification Providers
 * 
 * Provider interface for sending notifications through different channels.
 * Implements InApp (Firestore) and Zalo (ZNS/ZBS) delivery.
 */

import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import axios from 'axios';

// Define secrets
const ZALO_APP_ID = defineSecret('ZALO_APP_ID');
const ZALO_APP_SECRET = defineSecret('ZALO_APP_SECRET');
const ZALO_ACCESS_TOKEN = defineSecret('ZALO_ACCESS_TOKEN'); // Optional: pre-generated token
const ZALO_PROVIDER_MODE = defineSecret('ZALO_PROVIDER_MODE'); // 'mock' or 'real'

// Cache access token
let cachedToken = null;
let tokenExpiry = 0;

// ─── Mock Mode Check ───

/**
 * Check if Zalo provider is in mock mode
 * In mock mode, Zalo provider will not call real Zalo API
 * @returns {boolean}
 */
function isMockMode() {
  const mode = ZALO_PROVIDER_MODE.value() || process.env.ZALO_PROVIDER_MODE || 'real';
  return mode.toLowerCase() === 'mock';
}

// ─── Provider Interface (JSDoc for JS compatibility) ───

/**
 * @typedef {Object} NotificationDeliveryResult
 * @property {boolean} success
 * @property {string} [providerMessageId]
 * @property {string} [errorCode]
 * @property {string} [errorMessage]
 * @property {'inApp'|'zalo'} channel
 */

/**
 * @typedef {Object} NotificationProviderParams
 * @property {string} userId
 * @property {string} studentId
 * @property {string} eventType
 * @property {string} templateKey
 * @property {Object} templateData
 * @property {'low'|'normal'|'high'|'urgent'} priority
 */

/**
 * @interface NotificationProvider
 * @method send
 * @param {NotificationProviderParams} params
 * @returns {Promise<NotificationDeliveryResult>}
 */

// ─── Zalo Provider ───

/**
 * @returns {Promise<string>}
 */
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

/**
 * @implements {NotificationProvider}
 */
export class ZaloNotificationProvider {
  /**
   * @param {NotificationProviderParams} params
   * @returns {Promise<NotificationDeliveryResult>}
   */
  async send(params) {
    try {
      // Check if in mock mode - skip real Zalo API calls
      if (isMockMode()) {
        console.log('⏭️ Zalo provider in MOCK MODE - skipping real API call');
        return {
          success: false,
          errorCode: 'ZALO_MOCK_MODE',
          errorMessage: 'Zalo provider is in mock mode - real API calls disabled',
          channel: 'zalo',
        };
      }

      const db = getFirestore();
      
      // Look up Zalo user link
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
      
      // Check follow status
      if (linkData.followStatus === 'unfollowed') {
        return {
          success: false,
          errorCode: 'ZALO_UNFOLLOWED',
          errorMessage: 'User has unfollowed OA',
          channel: 'zalo',
        };
      }

      // Send via UID if user is following OA
      if (linkData.zaloUserId && linkData.followStatus === 'following') {
        return await this.sendViaUID(linkData.zaloUserId, params);
      }

      // Fallback: send via ZBS/ZNS using phone number if template allows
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

  /**
   * @param {string} zaloUserId
   * @param {NotificationProviderParams} params
   * @returns {Promise<NotificationDeliveryResult>}
   */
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

  /**
   * @param {string} phoneHash
   * @param {NotificationProviderParams} params
   * @returns {Promise<NotificationDeliveryResult>}
   */
  async sendViaPhone(phoneHash, params) {
    // ZBS (Zalo Broadcast Service) requires phone number and approved template
    // This is a placeholder - actual implementation depends on Zalo BSS API
    console.log('⚠️ ZBS via phone not yet implemented');
    return {
      success: false,
      errorCode: 'ZBS_NOT_IMPLEMENTED',
      errorMessage: 'ZBS via phone not yet implemented',
      channel: 'zalo',
    };
  }

  /**
   * @param {string} templateKey
   * @returns {string|null}
   */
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

// ─── InApp Provider ───

/**
 * @implements {NotificationProvider}
 */
export class InAppNotificationProvider {
  /**
   * @param {NotificationProviderParams} params
   * @returns {Promise<NotificationDeliveryResult>}
   */
  async send(params) {
    try {
      const db = getFirestore();
      
      // Map eventType to legacy notification type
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

      // Map templateKey to title/body (Vietnamese)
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

  /**
   * @param {string} templateKey
   * @param {Object} data
   * @returns {{title: string, body: string}}
   */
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
