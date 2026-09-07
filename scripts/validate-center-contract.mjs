import fs from 'node:fs';

function fail(message) {
  console.error(`[center-contract] ERROR: ${message}`);
  process.exitCode = 1;
}

function read(path) {
  return fs.readFileSync(path, 'utf8');
}

const firebase = JSON.parse(read('firebase.json'));
const pkg = JSON.parse(read('package.json'));
const familyData = read('src/services/familyDataService.ts');
const scheduleUtils = read('src/utils/scheduleUtils.ts');
const learningTypes = read('src/types/learningcare.ts');
const executableDeployScripts = [
  'scripts/deploy-staging.sh',
  'scripts/deploy-with-zalo.js',
];

if (Object.prototype.hasOwnProperty.call(firebase, 'functions')) {
  fail('LearningCare firebase.json must not declare Functions. CenterCare owns the backend.');
}
if (Object.prototype.hasOwnProperty.call(firebase, 'firestore')) {
  fail('LearningCare firebase.json must not declare Firestore rules/indexes. CenterCare owns them.');
}
if (!firebase.hosting) {
  fail('LearningCare firebase.json must remain a hosting configuration.');
}

for (const [name, command] of Object.entries(pkg.scripts || {})) {
  if (!name.startsWith('deploy')) continue;
  const value = String(command || '').toLowerCase();
  if (value.includes('functions') || value.includes('firestore')) {
    fail(`Deploy script "${name}" crosses the CenterCare backend boundary.`);
  }
}

for (const path of executableDeployScripts) {
  const script = read(path).toLowerCase();
  if (/\bfirebase\b[^\n]*\bdeploy\b[^\n]*(?:functions|firestore)/.test(script)) {
    fail(`Executable deploy script "${path}" attempts a backend deployment.`);
  }
}

if (!familyData.includes("'familyStudentViews'") || !familyData.includes("'studentSelfViews'")) {
  fail('LearningCare dashboard must consume CenterCare-owned materialized projections.');
}
if (!familyData.includes("'parentStudentLinks'") || !familyData.includes("where('parentUserId', '==', parentUserId)")) {
  fail('Parent dashboards must resolve active tenant-scoped links before reading family projections.');
}
if (/collection\(db,\s*['"]familyStudentViews['"]/.test(familyData)) {
  fail('Parent dashboards must not broad-list familyStudentViews; read only link-authorized documents.');
}
if (/collection\(db,\s*['"]users['"]/.test(familyData)) {
  fail('LearningCare consumer service must not read raw CenterCare tenant collections.');
}

if (!scheduleUtils.includes("1: 'CN'") || !scheduleUtils.includes("2: 'Thứ 2'")) {
  fail('Schedule consumer must use vi-day-number-v1 (1=CN, 2=T2 ... 7=T7).');
}
if (!learningTypes.includes("contractVersion?: 'centercare.learning.v1'")) {
  fail('LearningCare types must expose the versioned CenterCare projection contract.');
}

if (!process.exitCode) {
  console.log('[center-contract] PASS: LearningCare is a hosting-only CenterCare projection consumer.');
}
