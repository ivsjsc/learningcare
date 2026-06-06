/**
 * Unified Firebase Functions for IVS CenterCare + LearningCare
 * 
 * This is the single source-of-truth for all Firebase Functions.
 * DO NOT deploy from separate CenterCare or LearningCare codebases.
 * 
 * Contains:
 * - 46 CenterCare core functions (auth, CMS, attendance, LearningCare portal)
 * - 11 LearningCare notification/Zalo functions
 * 
 * Total: 57 functions
 */
const { onCall } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const admin = require('firebase-admin');

setGlobalOptions({
  region: 'asia-southeast1',
  minInstances: 0,
  maxInstances: 1,
  cpu: 'gcf_gen1',
});

admin.initializeApp();
const db = getFirestore();
const auth = getAuth();

// ═══════════════════════════════════════════════════════════
// SECTION 1: CenterCare Core Functions
// ═══════════════════════════════════════════════════════════

// Scheduled + callable auto-attendance jobs
const scheduledAttendance = require('./scheduled-attendance');
exports.autoAttendanceScheduled = scheduledAttendance.autoAttendanceScheduled;
exports.runAutoAttendanceNow = scheduledAttendance.runAutoAttendanceNow;

// LearningCare account provisioning
const learningCare = require('./learningcare');
exports.createOrLinkLearningCareParent = learningCare.createOrLinkLearningCareParent;
exports.createOrLinkLearningCareStudent = learningCare.createOrLinkLearningCareStudent;
exports.activateParentStudentLink = learningCare.activateParentStudentLink;
exports.deactivateParentStudentLink = learningCare.deactivateParentStudentLink;
exports.saveParentStudentLinkPermissions = learningCare.saveParentStudentLinkPermissions;
exports.resyncLearningCareClaims = learningCare.resyncLearningCareClaims;
exports.backfillLearningCareStudentView = learningCare.backfillLearningCareStudentView;
exports.lockLearningCareAccess = learningCare.lockLearningCareAccess;
exports.listLearningCareAccounts = learningCare.listLearningCareAccounts;
exports.resetLearningCareStudentPassword = learningCare.resetLearningCareStudentPassword;
exports.disableLearningCareStudentAccount = learningCare.disableLearningCareStudentAccount;
exports.getLearningCarePortalSnapshot = learningCare.getLearningCarePortalSnapshot;
exports.diagnoseLearningCareAccess = learningCare.diagnoseLearningCareAccess;
exports.getLearningCareParentDashboard = learningCare.getLearningCareParentDashboard;
exports.getLearningCareStudentDashboard = learningCare.getLearningCareStudentDashboard;
exports.syncLearningCareStudentDashboard = learningCare.syncLearningCareStudentDashboard;
exports.syncStudentAchievements = learningCare.syncStudentAchievements;

// LearningCare CMS
exports.getLearningCareCmsDashboard = learningCare.getLearningCareCmsDashboard;
exports.saveLearningCareCmsDashboard = learningCare.saveLearningCareCmsDashboard;
exports.listLearningCareBanners = learningCare.listLearningCareBanners;
exports.saveLearningCareBanner = learningCare.saveLearningCareBanner;
exports.deleteLearningCareBanner = learningCare.deleteLearningCareBanner;
exports.listLearningCareAnnouncements = learningCare.listLearningCareAnnouncements;
exports.saveLearningCareAnnouncement = learningCare.saveLearningCareAnnouncement;
exports.deleteLearningCareAnnouncement = learningCare.deleteLearningCareAnnouncement;
exports.listLearningCareVouchers = learningCare.listLearningCareVouchers;
exports.saveLearningCareVoucher = learningCare.saveLearningCareVoucher;
exports.deleteLearningCareVoucher = learningCare.deleteLearningCareVoucher;
exports.listLearningCareAchievements = learningCare.listLearningCareAchievements;
exports.saveLearningCareAchievement = learningCare.saveLearningCareAchievement;
exports.deleteLearningCareAchievement = learningCare.deleteLearningCareAchievement;
exports.getLearningCareChannelSettings = learningCare.getLearningCareChannelSettings;
exports.saveLearningCareChannelSettings = learningCare.saveLearningCareChannelSettings;

// Auth & custom claims management
const authModule = require('./auth');
exports.setCustomClaims = authModule.setCustomClaims;
exports.getUserInfo = authModule.getUserInfo;
exports.refreshCustomClaims = authModule.refreshCustomClaims;
exports.initializeUser = authModule.initializeUser;
exports.updateUserRole = authModule.updateUserRole;

// Server-side reporting boundary
const reportingModule = require('./reporting');
exports.createMemberSession = reportingModule.createMemberSession;
exports.getReportSourceData = reportingModule.getReportSourceData;

// Setup admin user with custom claims
exports.setupAdminUser = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth || context.auth.token.role === 'admin') {
    const { email, uid, displayName } = data;
    
    if (!email || !uid) {
      throw new Error('invalid-argument', 'Email and UID are required');
    }

    try {
      const customClaims = {
        role: 'admin',
        campusId: 'HN01',
        permissions: ['*'],
        campusAccess: {
          'HN01': true,
          'HCM02': true,
          'DN03': true
        }
      };
      
      await auth.setCustomUserClaims(uid, customClaims);
      
      await db.collection('users').doc(uid).set({
        uid: uid,
        email: email,
        displayName: displayName || email,
        role: 'admin',
        campusId: 'HN01',
        permissions: ['*'],
        status: 'active',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      
      return { 
        success: true, 
        message: 'Admin user setup complete',
        claims: customClaims
      };
      
    } catch (error) {
      console.error('Setup admin error:', error);
      throw new Error('internal', 'Failed to setup admin', error.message);
    }
  } else {
    throw new Error('permission-denied', 'Only admin can setup users');
  }
});

// Create default data
exports.createDefaultData = onCall({
  region: 'asia-southeast1',
}, async (data, context) => {
  if (!context.auth || context.auth.token.role !== 'admin') {
    throw new Error('permission-denied', 'Admin access required');
  }

  try {
    const batch = db.batch();
    
    const roles = [
      {
        id: 'admin',
        name: 'admin',
        group: 'quan_tri',
        permissions: { '*': true }
      },
      {
        id: 'manager',
        name: 'manager',
        group: 'quan_tri', 
        permissions: {
          'classes.*': true,
          'students.*': true,
          'attendance.*': true,
          'finance.*': true,
          'visitors.*': true
        }
      },
      {
        id: 'teacher',
        name: 'teacher',
        group: 'lop_hoc',
        permissions: {
          'classes.read': true,
          'attendance.*': true,
          'students.read': true
        }
      },
      {
        id: 'recruitment',
        name: 'recruitment',
        group: 'tuyen_sinh',
        permissions: {
          'visitors.*': true,
          'students.create': true,
          'students.read': true
        }
      }
    ];
    
    roles.forEach(role => {
      const ref = db.collection('roles').doc(role.id);
      batch.set(ref, {
        ...role,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
    });
    
    const campusRef = db.collection('campuses').doc('HN01');
    batch.set(campusRef, {
      id: 'HN01',
      name: 'Hà Nội',
      address: 'Địa chỉ CenterCare Hà Nội',
      phone: '[REDACTED]',
      status: 'active',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    const teacherRef = db.collection('teachers').doc('LT01');
    batch.set(teacherRef, {
      id: 'LT01',
      name: 'Giáo viên Mác định',
      email: 'teacher@centercare.vn',
      phone: '[REDACTED]',
      campusId: 'HN01',
      status: 'active',
      specialization: 'General',
      hireDate: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    const memberRef = db.collection('members').doc('admin-HN01');
    batch.set(memberRef, {
      id: 'admin-HN01',
      userId: context.auth.uid,
      roleId: 'admin',
      campusId: 'HN01',
      status: 'active',
      permissions: ['*'],
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    await batch.commit();
    
    return { 
      success: true, 
      message: 'Default data created successfully' 
    };
    
  } catch (error) {
    console.error('Create default data error:', error);
    throw new Error('internal', 'Failed to create default data', error.message);
  }
});

// ═══════════════════════════════════════════════════════════
// SECTION 2: LearningCare Notification & Zalo Functions
// ═══════════════════════════════════════════════════════════

// Notification core dispatcher
const notificationDispatcher = require('./notificationDispatcher.cjs');
exports.dispatchNotificationEvent = notificationDispatcher.dispatchNotificationEvent;
exports.processNotificationEvent = notificationDispatcher.processNotificationEvent;

// Notification retry scheduler
const notificationRetryScheduler = require('./notificationRetryScheduler.cjs');
exports.retryFailedNotificationDeliveries = notificationRetryScheduler.retryFailedNotificationDeliveries;

// Zalo integration functions
const zaloIntegration = require('./zaloIntegration.cjs');
exports.linkZaloAccount = zaloIntegration.linkZaloAccount;
exports.getZaloUserLink = zaloIntegration.getZaloUserLink;
exports.getNotificationPreferences = zaloIntegration.getNotificationPreferences;
exports.updateNotificationPreferences = zaloIntegration.updateNotificationPreferences;

// Legacy Zalo notification functions (backward compatibility)
const sendZaloNotifications = require('./sendZaloNotifications.cjs');
exports.notifyAttendance = sendZaloNotifications.notifyAttendance;
exports.notifyTuition = sendZaloNotifications.notifyTuition;
exports.notifyScheduleReminder = sendZaloNotifications.notifyScheduleReminder;
exports.notifyAchievement = sendZaloNotifications.notifyAchievement;
