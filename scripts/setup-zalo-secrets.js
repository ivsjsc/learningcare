#!/usr/bin/env node
/**
 * Setup Zalo OA Secrets securely into Firebase Secrets Manager
 * 
 * Usage: node scripts/setup-zalo-secrets.js
 * 
 * This script will:
 * 1. Prompt you to enter credentials one by one
 * 2. Store them securely in Firebase Secrets Manager
 * 3. Never save credentials to any file
 */

import { execSync } from 'child_process';
import readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true
});

// Hide input for secrets
const question = (query) => {
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      resolve(answer.trim());
    });
  });
};

const questionHidden = (query) => {
  return new Promise((resolve) => {
    // Disable terminal echo for hidden input
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');

    let input = '';
    
    console.log(query);
    
    process.stdin.on('data', function handler(char) {
      if (char === '\n' || char === '\r') {
        process.stdin.removeListener('data', handler);
        process.stdin.setRawMode(false);
        process.stdin.pause();
        console.log('***');
        resolve(input.trim());
      } else if (char === '\u0003') { // Ctrl+C
        process.exit(1);
      } else {
        input += char;
        process.stdout.write('*');
      }
    });
  });
};

async function main() {
  console.log('\n Setup Zalo App Secrets for Firebase');
  console.log('='.repeat(50));
  console.log('\n Zalo only requires 2 credentials:');
  console.log('   - ZALO_APP_ID (App ID)');
  console.log('   - ZALO_APP_SECRET (Secret Key)');
  console.log('\n Get them from: https://developers.zalo.me\n');
  
  try {
    // Check if Firebase CLI is installed
    execSync('firebase --version', { stdio: 'ignore' });
  } catch (error) {
    console.error('❌ Firebase CLI not found. Install it first:');
    console.error('   npm install -g firebase-tools');
    console.error('   firebase login');
    process.exit(1);
  }
  
  // Check if logged in
  try {
    execSync('firebase projects:list', { stdio: 'ignore' });
  } catch (error) {
    console.error('❌ Not logged in to Firebase. Run:');
    console.error('   firebase login');
    process.exit(1);
  }
  
  try {
    console.log('\n📋 Enter Zalo App Credentials:\n');

  // Prompt for credentials
  const APP_ID = await question('Zalo App ID: ');
  const APP_SECRET = await questionHidden('Zalo App Secret (hidden): ');

  // Validate
  if (!APP_ID || !APP_SECRET) {
    console.error('\n❌ Both App ID and App Secret are required!');
    process.exit(1);
  }

  console.log('\n⚙️  Storing secrets in Firebase Secrets Manager...\n');

  const secrets = [
    { name: 'ZALO_APP_ID', value: APP_ID },
    { name: 'ZALO_APP_SECRET', value: APP_SECRET },
  ];

  for (const secret of secrets) {
    console.log(`   Storing ${secret.name}...`);
    try {
      execSync(`echo ${secret.value} | firebase functions:secrets:set ${secret.name}`, {
        stdio: 'inherit',
        shell: true
      });
      console.log(`   ✅ ${secret.name} stored successfully\n`);
    } catch (error) {
      console.error(`   ❌ Failed to store ${secret.name}`);
      console.error(error.message);
      process.exit(1);
    }
  }

    console.log('\n✅ All secrets stored successfully!');
    console.log('\n📋 Next steps:');
    console.log('   1. View secrets: firebase functions:secrets:access');
    console.log('   2. Deploy functions: firebase deploy --only functions');
    console.log('   3. Test notifications\n');
    console.log('🔒 Secrets are stored securely and never written to disk');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

main();
