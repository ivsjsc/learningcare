#!/usr/bin/env node

const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { createLearningCareProjector } = require('../functions/learningcare-projector');

function parseArgs(argv) {
  const args = {
    tenantId: null,
    syncClaims: true,
  };

  argv.forEach((arg) => {
    if (arg.startsWith('--tenant=')) {
      args.tenantId = arg.slice('--tenant='.length).trim();
      return;
    }
    if (arg === '--no-claims') {
      args.syncClaims = false;
    }
  });

  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!admin.apps.length) {
    admin.initializeApp({
      projectId: process.env.GCLOUD_PROJECT || process.env.FIREBASE_CONFIG_PROJECT_ID || 'ivscentercare',
    });
  }

  const db = getFirestore();
  const auth = args.syncClaims ? getAuth() : null;
  const projector = createLearningCareProjector({ db, auth, logger: console });

  const startedAt = Date.now();
  const result = await projector.backfillAll({
    tenantId: args.tenantId,
    syncClaims: args.syncClaims,
  });

  console.log(JSON.stringify({
    ok: true,
    tenantId: args.tenantId || 'all',
    syncClaims: args.syncClaims,
    tenants: result.tenants,
    processed: result.results.length,
    written: result.projected,
    projected: result.projected,
    skipped: result.skipped,
    elapsedMs: Date.now() - startedAt,
  }, null, 2));
}

main().catch((error) => {
  console.error('[LearningCare backfill] failed:', error);
  process.exitCode = 1;
});
