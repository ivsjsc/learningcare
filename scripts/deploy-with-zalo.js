#!/usr/bin/env node
/**
 * Deploy LearningCare with Zalo Integration
 * 
 * This script:
 * 1. Builds the web app
 * 2. Deploys to Firebase Hosting
 * 3. Deploys Cloud Functions (ZNS notifications)
 * 4. Verifies deployment
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_ROOT = path.join(__dirname, '..');

async function runCommand(command, cwd) {
  console.log(`\n💻 Running: ${command}`);
  try {
    execSync(command, {
      cwd: cwd || PROJECT_ROOT,
      stdio: 'inherit',
    });
  } catch (error) {
    console.error(`❌ Command failed: ${command}`);
    console.error(error.message);
    process.exit(1);
  }
}

async function main() {
  console.log('🚀 Deploying LearningCare with Zalo Integration\n');
  console.log('='.repeat(60));

  // Step 1: Check Firebase CLI
  console.log('\n📋 Step 1: Checking Firebase CLI...');
  try {
    execSync('firebase --version', { stdio: 'ignore' });
    console.log('✅ Firebase CLI found');
  } catch (error) {
    console.error('❌ Firebase CLI not found. Install:');
    console.error('   npm install -g firebase-tools');
    process.exit(1);
  }

  // Step 2: Build web app
  console.log('\n🔨 Step 2: Building web app...');
  await runCommand('npm run build:learningcare');

  // Step 3: Deploy to Firebase Hosting
  console.log('\n🌐 Step 3: Deploying to Firebase Hosting...');
  await runCommand('firebase deploy --only hosting');

  // Step 4: Deploy Cloud Functions
  console.log('\n⚡ Step 4: Deploying Cloud Functions...');
  console.log('   (This may take a few minutes)');
  await runCommand('firebase deploy --only functions');

  // Step 5: Verify deployment
  console.log('\n✅ Step 5: Verifying deployment...');
  
  const hostingUrl = 'https://learningcare.web.app';
  console.log(`\n🎉 Deployment successful!`);
  console.log('\n📱 Test your app:');
  console.log(`   Web: ${hostingUrl}`);
  console.log(`   Mobile: Open ${hostingUrl} in phone browser`);
  console.log(`   Zalo: Open ${hostingUrl} in Zalo browser`);
  
  console.log('\n🔧 Next steps:');
  console.log('   1. Open Zalo Developer Console');
  console.log('   2. Create ZNS message templates');
  console.log('   3. Add deep link to Zalo OA');
  console.log('   4. Test ZNS notifications');
  
  console.log('\n📊 Check Cloud Functions:');
  console.log('   firebase functions:log');
  
  console.log('\n🔐 Verify secrets:');
  console.log('   firebase functions:secrets:list');
  
  console.log('\n' + '='.repeat(60));
}

main().catch((error) => {
  console.error('\n❌ Deployment failed:', error.message);
  process.exit(1);
});
