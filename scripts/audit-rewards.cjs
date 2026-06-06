/**
 * Audit script for LearningCare reward points system.
 * 
 * This script checks:
 * 1. studentRewardPoints/{studentId} document
 * 2. attendance records for the student
 * 3. Identifies root cause of zero points
 * 
 * Usage: 
 *   cd d:\IVS\Apps\PRODUCTION\centercare\functions
 *   node ../../learningcare/scripts/audit-rewards.cjs [studentId]
 * 
 * Prerequisites:
 *   - Must be run from centercare/functions directory (has firebase-admin)
 *   - Firebase Admin SDK must be authenticated
 *   - Set GOOGLE_APPLICATION_CREDENTIALS or run: firebase login
 */

const path = require('path');
const admin = require('firebase-admin');

// Initialize Firebase Admin
let db;
try {
  if (admin.apps.length === 0) {
    admin.initializeApp({
      projectId: 'ivscentercare',
    });
  }
  db = admin.firestore();
  console.log('✅ Firebase Admin initialized');
} catch (e) {
  console.error('❌ Failed to initialize Firebase Admin:', e.message);
  console.log('');
  console.log('Solutions:');
  console.log('1. Run: firebase login');
  console.log('2. Or set GOOGLE_APPLICATION_CREDENTIALS to service account key');
  console.log('3. Or run from centercare/functions directory');
  process.exit(1);
}

async function auditRewards(studentId) {
  console.log('='.repeat(80));
  console.log('LEARNINGCARE REWARD POINTS AUDIT');
  console.log('='.repeat(80));
  console.log('');

  if (!studentId) {
    console.error('❌ studentId is required.');
    console.log('Usage: node scripts/audit-rewards.cjs <studentId>');
    console.log('');
    console.log('To find studentId:');
    console.log('1. Check browser console on LearningCare Rewards page');
    console.log('2. Look at familyStudentViews/{userId}/students/{studentId}');
    console.log('3. Look at studentSelfViews/{studentUserId}');
    process.exit(1);
  }

  console.log(`📋 Student ID: ${studentId}`);
  console.log('');

  // 1. Check studentRewardPoints document
  console.log('1️⃣  Checking studentRewardPoints document...');
  const rewardRef = db.collection('studentRewardPoints').doc(studentId);
  const rewardSnap = await rewardRef.get();
  
  if (rewardSnap.exists) {
    const rewardData = rewardSnap.data();
    console.log('✅ studentRewardPoints document exists');
    console.log('   Document data:');
    console.log(`   - totalPoints: ${rewardData.totalPoints}`);
    console.log(`   - totalPresent: ${rewardData.totalPresent}`);
    console.log(`   - totalLate: ${rewardData.totalLate}`);
    console.log(`   - totalAbsent: ${rewardData.totalAbsent}`);
    console.log(`   - entries count: ${rewardData.entries?.length || 0}`);
    console.log(`   - sourceTenantId: ${rewardData.sourceTenantId || 'N/A'}`);
    console.log(`   - syncedAt: ${rewardData.syncedAt?.toDate?.() || rewardData.syncedAt || 'N/A'}`);
    console.log(`   - updatedAt: ${rewardData.updatedAt?.toDate?.() || rewardData.updatedAt || 'N/A'}`);
    console.log('');
    
    if (rewardData.totalPoints === 0 && rewardData.totalPresent === 0 && 
        rewardData.totalLate === 0 && rewardData.totalAbsent === 0) {
      console.log('⚠️  WARNING: All counters are zero!');
      console.log('   Possible causes:');
      console.log('   a) No attendance records found');
      console.log('   b) Attendance records have wrong student_id');
      console.log('   c) Attendance status not in [present, late, absent]');
      console.log('   d) Sync function not called after attendance');
      console.log('');
    }
  } else {
    console.log('❌ studentRewardPoints document does NOT exist');
    console.log('   This means syncLearningCareStudentDashboard was never called for this student');
    console.log('   OR the sync failed silently');
    console.log('');
  }

  // 2. Check attendance records
  console.log('2️⃣  Checking attendance records...');
  
  // We need to find which tenant(s) this student belongs to
  // Try to find from familyStudentViews or studentSelfViews
  let tenantId = null;
  
  // Try studentSelfViews first
  const selfViewRef = db.collection('studentSelfViews').doc(studentId);
  const selfViewSnap = await selfViewRef.get();
  if (selfViewSnap.exists) {
    const selfViewData = selfViewSnap.data();
    tenantId = selfViewData.sourceTenantId || null;
    console.log('✅ Found studentSelfViews');
    console.log(`   - sourceTenantId: ${tenantId || 'N/A'}`);
    console.log(`   - student name: ${selfViewData.studentName || 'N/A'}`);
    console.log('');
  }
  
  // Try familyStudentViews
  if (!tenantId) {
    console.log('   Searching familyStudentViews...');
    const familyViewsQuery = db.collectionGroup('students')
      .where('__name__', '==', studentId);
    const familyViewsSnap = await familyViewsQuery.get();
    
    if (!familyViewsSnap.empty) {
      console.log(`   Found ${familyViewsSnap.size} family view(s)`);
      // This doesn't directly give us tenantId, need to check differently
    }
  }

  // If we have tenantId, query attendance
  if (tenantId) {
    console.log(`   Querying attendance for tenant: ${tenantId}`);
    const attendanceRef = db.collection('users').doc(tenantId)
      .collection('attendance')
      .where('student_id', '==', studentId);
    
    const attendanceSnap = await attendanceRef.get();
    console.log(`   Found ${attendanceSnap.size} attendance record(s)`);
    console.log('');
    
    if (attendanceSnap.size === 0) {
      console.log('❌ NO ATTENDANCE RECORDS FOUND');
      console.log('   Root cause: Student has no attendance data');
      console.log('   Solution: CenterCare needs to record attendance for this student');
      console.log('');
    } else {
      console.log('   Attendance records breakdown:');
      const statusCounts = { present: 0, late: 0, absent: 0, other: 0 };
      
      attendanceSnap.docs.forEach(doc => {
        const data = doc.data();
        const status = String(data.status || '').toLowerCase();
        if (status === 'present') statusCounts.present++;
        else if (status === 'late') statusCounts.late++;
        else if (status === 'absent') statusCounts.absent++;
        else statusCounts.other++;
      });
      
      console.log(`   - present: ${statusCounts.present}`);
      console.log(`   - late: ${statusCounts.late}`);
      console.log(`   - absent: ${statusCounts.absent}`);
      console.log(`   - other: ${statusCounts.other}`);
      console.log('');
      
      if (statusCounts.present === 0 && statusCounts.late === 0 && statusCounts.absent === 0) {
        console.log('⚠️  All attendance records have UNKNOWN status');
        console.log('   Root cause: Attendance status values not matching expected values');
        console.log('   Expected: present, late, absent');
        console.log('   Check CenterCare attendance recording logic');
        console.log('');
      }
      
      // Sample some records
      console.log('   Sample attendance records (first 3):');
      attendanceSnap.docs.slice(0, 3).forEach((doc, idx) => {
        const data = doc.data();
        console.log(`   ${idx + 1}. date: ${data.date || 'N/A'}, status: ${data.status || 'N/A'}, student_id: ${data.student_id || 'N/A'}`);
      });
      console.log('');
      
      // Calculate expected points
      const expectedPoints = (statusCounts.present * 10) + (statusCounts.late * 5) + (statusCounts.absent * -5);
      console.log(`   Expected total points: ${Math.max(0, expectedPoints)}`);
      console.log('');
    }
  } else {
    console.log('⚠️  Could not determine tenantId');
    console.log('   Trying to find student in all tenants...');
    console.log('   This is inefficient but necessary for debugging');
    console.log('');
  }

  // 3. Check if sync was called
  console.log('3️⃣  Checking sync audit logs...');
  const auditQuery = db.collection('learningCareAuditLogs')
    .where('studentId', '==', studentId)
    .where('action', '==', 'sync_student_dashboard_projection')
    .orderBy('timestamp', 'desc')
    .limit(5);
  
  try {
    const auditSnap = await auditQuery.get();
    if (auditSnap.empty) {
      console.log('❌ No sync audit logs found for this student');
      console.log('   Root cause: syncLearningCareStudentDashboard was never called');
      console.log('   Solution: Call syncLearningCareStudentDashboard from CenterCare');
    } else {
      console.log(`✅ Found ${auditSnap.size} recent sync log(s)`);
      auditSnap.docs.forEach((doc, idx) => {
        const data = doc.data();
        console.log(`   ${idx + 1}. ${data.timestamp?.toDate?.() || 'N/A'} - ${data.details ? JSON.stringify(data.details).substring(0, 100) : ''}`);
      });
    }
  } catch (e) {
    console.log('⚠️  Could not query audit logs (may not exist or different structure)');
  }
  console.log('');

  // 4. Summary and recommendations
  console.log('='.repeat(80));
  console.log('AUDIT SUMMARY');
  console.log('='.repeat(80));
  console.log('');
  
  if (!rewardSnap.exists) {
    console.log('❌ studentRewardPoints document missing');
    console.log('➡️  Action: Run syncLearningCareStudentDashboard for this student');
  } else if (rewardData.totalPoints === 0 && rewardData.totalPresent === 0) {
    if (attendanceSnap.size === 0) {
      console.log('❌ No attendance records');
      console.log('➡️  Action: CenterCare must record attendance first');
      console.log('➡️  UI: Show empty state message');
    } else if (statusCounts.other > 0) {
      console.log('❌ Attendance status values incorrect');
      console.log('➡️  Action: Fix CenterCare attendance status values');
    } else {
      console.log('❌ Sync not called or failed');
      console.log('➡️  Action: Run syncLearningCareStudentDashboard');
    }
  } else {
    console.log('✅ Reward points data looks valid');
  }
  
  console.log('');
  console.log('='.repeat(80));
}

// Run audit
const studentId = process.argv[2];
auditRewards(studentId).catch(err => {
  console.error('Audit failed:', err);
  process.exit(1);
});
