/**
 * LearningCare by IVS – Copyright © 2026 IVS JSC
 * Backfill script to provision student accounts for all active parentStudentLinks.
 * 
 * Usage:
 *   node scripts/backfill-student-accounts.cjs
 *   node scripts/backfill-student-accounts.cjs --tenant-id <tenantId>
 *   node scripts/backfill-student-accounts.cjs --dry-run
 */

const admin = require('firebase-admin');
const { createLearningCareProjector } = require('../functions/learningcare-projector');

async function main() {
  const args = process.argv.slice(2);
  const tenantId = args.includes('--tenant-id') ? args[args.indexOf('--tenant-id') + 1] : null;
  const dryRun = args.includes('--dry-run');

  if (!process.env.FIREBASE_CONFIG && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.error('Error: Firebase credentials not configured.');
    console.error('Set FIREBASE_CONFIG or GOOGLE_APPLICATION_CREDENTIALS environment variable.');
    process.exit(1);
  }

  admin.initializeApp();

  const db = admin.firestore();
  const auth = admin.auth();

  const projector = createLearningCareProjector({
    db,
    auth,
    logger: console,
  });

  console.log('🔍 Querying active parentStudentLinks...', tenantId ? `for tenant: ${tenantId}` : '');

  let linksQuery = db.collection('parentStudentLinks').where('status', '==', 'active');
  
  const linksSnapshot = await linksQuery.get();
  console.log(`📊 Found ${linksSnapshot.size} active links`);

  const results = {
    total: linksSnapshot.size,
    provisioned: 0,
    alreadyExists: 0,
    skipped: 0,
    failed: 0,
    details: [],
  };

  for (const linkDoc of linksSnapshot.docs) {
    const link = { id: linkDoc.id, ...linkDoc.data() };
    const studentCode = link.studentCode || link.student_id || link.studentId;
    const studentId = link.studentId || link.student_id;

    if (!studentCode || !studentId) {
      results.skipped += 1;
      results.details.push({
        linkId: link.id,
        status: 'skipped',
        reason: 'missing studentCode or studentId',
      });
      continue;
    }

    console.log(`\n👤 Processing: ${studentCode} (studentId: ${studentId})`);

    if (dryRun) {
      console.log(`  [DRY RUN] Would provision account for ${studentCode}`);
      results.details.push({
        linkId: link.id,
        studentCode,
        studentId,
        status: 'dry-run',
      });
      continue;
    }

    const bundle = await loadStudentBundle(db, link);
    
    const provisionResult = await projector.provisionStudentAccount(
      studentCode,
      studentId,
      bundle?.student ? { ...bundle.student, id: studentId, sourceTenantId: bundle.tenantId } : {},
    );

    if (provisionResult.provisioned) {
      results.provisioned += 1;
      console.log(`  ✅ Provisioned: ${provisionResult.studentEmail} (UID: ${provisionResult.studentUserId})`);
      results.details.push({
        linkId: link.id,
        studentCode,
        studentId,
        studentUserId: provisionResult.studentUserId,
        studentEmail: provisionResult.studentEmail,
        status: 'provisioned',
      });
    } else if (provisionResult.skipped) {
      results.alreadyExists += 1;
      console.log(`  ℹ️  Skipped: ${provisionResult.reason || 'already exists'}`);
      results.details.push({
        linkId: link.id,
        studentCode,
        studentId,
        status: 'skipped',
        reason: provisionResult.reason || 'already exists',
      });
    } else {
      results.failed += 1;
      console.error(`  ❌ Failed: ${provisionResult.error}`);
      results.details.push({
        linkId: link.id,
        studentCode,
        studentId,
        status: 'failed',
        error: provisionResult.error,
      });
    }

    await sleep(100);
  }

  console.log('\n\n📋 Backfill Summary:');
  console.log(`  Total links: ${results.total}`);
  console.log(`  Provisioned: ${results.provisioned}`);
  console.log(`  Already exists: ${results.alreadyExists}`);
  console.log(`  Skipped: ${results.skipped}`);
  console.log(`  Failed: ${results.failed}`);

  if (results.failed > 0) {
    console.log('\n❌ Failed items:');
    results.details
      .filter((d) => d.status === 'failed')
      .forEach((d) => console.log(`  - ${d.studentCode}: ${d.error}`));
  }

  process.exit(results.failed > 0 ? 1 : 0);
}

async function loadStudentBundle(db, link) {
  const tenantId = link.sourceTenantId || link.centerOwnerUid || link.ownerUid || link.tenantId || link.adminUid;
  const studentId = link.studentId || link.student_id;

  if (!tenantId || !studentId) {
    return null;
  }

  try {
    const studentDoc = await db
      .collection('users')
      .doc(tenantId)
      .collection('students')
      .doc(studentId)
      .get();

    if (!studentDoc.exists) {
      return { tenantId, studentId, student: null };
    }

    return {
      tenantId,
      studentId,
      student: { id: studentDoc.id, ...studentDoc.data() },
    };
  } catch (error) {
    console.warn(`Failed to load student bundle for ${studentId}:`, error.message);
    return { tenantId, studentId, student: null };
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
