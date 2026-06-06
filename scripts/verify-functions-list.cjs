/**
 * Verify Firebase Functions List
 * 
 * Compares deployed functions against EXPECTED_FUNCTIONS.md
 * Exit codes:
 * - 0: All expected functions present
 * - 1: Missing functions detected
 * - 2: Unexpected functions detected
 * - 3: Both missing and unexpected
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Expected functions list (from EXPECTED_FUNCTIONS.md)
const EXPECTED_FUNCTIONS = [
  // CenterCare Core (46)
  'autoAttendanceScheduled',
  'runAutoAttendanceNow',
  'createOrLinkLearningCareParent',
  'createOrLinkLearningCareStudent',
  'activateParentStudentLink',
  'deactivateParentStudentLink',
  'saveParentStudentLinkPermissions',
  'resyncLearningCareClaims',
  'backfillLearningCareStudentView',
  'lockLearningCareAccess',
  'listLearningCareAccounts',
  'resetLearningCareStudentPassword',
  'disableLearningCareStudentAccount',
  'getLearningCarePortalSnapshot',
  'diagnoseLearningCareAccess',
  'getLearningCareParentDashboard',
  'getLearningCareStudentDashboard',
  'syncLearningCareStudentDashboard',
  'syncStudentAchievements',
  'getLearningCareCmsDashboard',
  'saveLearningCareCmsDashboard',
  'listLearningCareBanners',
  'saveLearningCareBanner',
  'deleteLearningCareBanner',
  'listLearningCareAnnouncements',
  'saveLearningCareAnnouncement',
  'deleteLearningCareAnnouncement',
  'listLearningCareVouchers',
  'saveLearningCareVoucher',
  'deleteLearningCareVoucher',
  'listLearningCareAchievements',
  'saveLearningCareAchievement',
  'deleteLearningCareAchievement',
  'getLearningCareChannelSettings',
  'saveLearningCareChannelSettings',
  'setCustomClaims',
  'getUserInfo',
  'refreshCustomClaims',
  'initializeUser',
  'updateUserRole',
  'createMemberSession',
  'getReportSourceData',
  'setupAdminUser',
  'createDefaultData',
  
  // LearningCare Notification & Zalo (11)
  'dispatchNotificationEvent',
  'processNotificationEvent',
  'retryFailedNotificationDeliveries',
  'linkZaloAccount',
  'getZaloUserLink',
  'getNotificationPreferences',
  'updateNotificationPreferences',
  'notifyAttendance',
  'notifyTuition',
  'notifyScheduleReminder',
  'notifyAchievement',
];

function getDeployedFunctions() {
  console.log('📡 Fetching deployed functions list...');
  
  try {
    const output = execSync('firebase functions:list', {
      encoding: 'utf8',
    });
    
    // Strip ANSI color codes
    const stripped = output.replace(/\u001b\[\d+m/g, '');
    
    const lines = stripped.split('\n');
    const functions = [];
    
    for (const line of lines) {
      // Skip header row
      if (line.includes('Function') && line.includes('Version') && line.includes('Trigger')) {
        continue;
      }
      
      // Parse table format with Unicode box-drawing characters
      // Match: │ functionName │ (where │ can be various Unicode chars)
      const match = line.match(/[^a-zA-Z]([a-zA-Z][a-zA-Z0-9_-]{5,50})\s+[│|]/);
      if (match && match[1]) {
        functions.push(match[1]);
      }
    }
    
    if (functions.length === 0) {
      console.error('❌ No functions found in output');
      console.log('Raw output sample:', stripped.substring(0, 500));
      process.exit(1);
    }
    
    return functions.sort();
  } catch (error) {
    console.error('❌ Failed to fetch functions list:', error.message);
    process.exit(1);
  }
}

function verifyFunctions() {
  const deployed = getDeployedFunctions();
  const expected = EXPECTED_FUNCTIONS.sort();
  
  console.log(`\n📊 Verification Results:`);
  console.log(`   Expected: ${expected.length} functions`);
  console.log(`   Deployed: ${deployed.length} functions\n`);
  
  // Find missing functions
  const missing = expected.filter(fn => !deployed.includes(fn));
  
  // Find unexpected functions
  const unexpected = deployed.filter(fn => !expected.includes(fn));
  
  let exitCode = 0;
  
  if (missing.length > 0) {
    console.error(`❌ MISSING FUNCTIONS (${missing.length}):`);
    missing.forEach(fn => console.error(`   - ${fn}`));
    console.error('');
    exitCode |= 1;
  } else {
    console.log('✅ All expected functions are deployed');
  }
  
  if (unexpected.length > 0) {
    console.warn(`⚠️  UNEXPECTED FUNCTIONS (${unexpected.length}):`);
    unexpected.forEach(fn => console.warn(`   + ${fn}`));
    console.warn('');
    exitCode |= 2;
  } else {
    console.log('✅ No unexpected functions');
  }
  
  console.log('');
  
  if (exitCode === 0) {
    console.log('🎉 Verification PASSED - All functions match expected list');
  } else {
    console.error('🚨 Verification FAILED');
    if (exitCode & 1) {
      console.error('   - Missing functions must be deployed');
    }
    if (exitCode & 2) {
      console.error('   - Unexpected functions should be investigated');
    }
  }
  
  process.exit(exitCode);
}

// Run verification
verifyFunctions();
