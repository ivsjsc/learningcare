/**
 * LearningCare Cloud Functions
 * 
 * Firebase Cloud Functions for:
 * - Notification system (core dispatcher, providers)
 * - Zalo integration (account linking, preferences)
 * - Legacy Zalo notifications (backward compatibility)
 */

// Export notification core functions
export {
  dispatchNotificationEvent,
  processNotificationEvent,
} from './notificationDispatcher.js';

// Export notification retry scheduler
export {
  retryFailedNotificationDeliveries,
} from './notificationRetryScheduler.js';

// Export Zalo integration functions
export {
  linkZaloAccount,
  getZaloUserLink,
  getNotificationPreferences,
  updateNotificationPreferences,
} from './zaloIntegration.js';

// Export legacy Zalo notification functions (backward compatibility)
export {
  notifyAttendance,
  notifyTuition,
  notifyScheduleReminder,
  notifyAchievement,
} from './sendZaloNotifications.js';
