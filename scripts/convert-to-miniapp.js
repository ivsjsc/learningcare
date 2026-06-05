#!/usr/bin/env node
/**
 * Convert LearningCare Web App to Zalo Mini App
 * 
 * This script:
 * 1. Reads React components from src/pages/
 * 2. Converts JSX to ZML templates
 * 3. Converts CSS to ZSS styles
 * 4. Converts JavaScript logic to Mini App page scripts
 * 5. Outputs to learningcare-mini-app/pages/
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SRC_DIR = path.join(__dirname, '..', 'src');
const OUTPUT_DIR = path.join(__dirname, '..');

// Page mapping: React page -> Mini App page
const PAGE_MAP = {
  'ParentDashboard': 'index',
  'Notifications': 'notifications',
  'StudentDashboard': 'dashboard',
  'TuitionSummary': 'tuition',
  'Attendance': 'attendance',
  'LearningPath': 'learning-path',
  'Schedule': 'schedule',
};

function convertReactToMiniApp() {
  console.log('🔄 Converting React components to Zalo Mini App...\n');

  const pagesDir = path.join(SRC_DIR, 'pages');
  const outputPagesDir = path.join(OUTPUT_DIR, 'learningcare-mini-app', 'pages');

  // Read all page files
  const files = fs.readdirSync(pagesDir).filter(f => f.endsWith('.tsx'));

  files.forEach(file => {
    const pageName = file.replace('.tsx', '');
    const miniAppName = PAGE_MAP[pageName];

    if (!miniAppName) {
      console.log(`⏭️  Skipping ${pageName} (not mapped)`);
      return;
    }

    const outputPageDir = path.join(outputPagesDir, miniAppName);
    const reactCode = fs.readFileSync(path.join(pagesDir, file), 'utf-8');

    console.log(`📝 Converting ${pageName} -> ${miniAppName}`);

    // Convert JSX to ZML
    const zmlCode = jsxToZml(reactCode);
    fs.writeFileSync(path.join(outputPageDir, `${miniAppName}.zml`), zmlCode);

    // Extract styles to ZSS
    const zssCode = extractStyles(reactCode);
    if (zssCode) {
      fs.writeFileSync(path.join(outputPageDir, `${miniAppName}.zss`), zssCode);
    }

    // Generate page script
    const pageScript = generatePageScript(pageName, reactCode);
    fs.writeFileSync(path.join(outputPageDir, `${miniAppName}.js`), pageScript);

    console.log(`✅ Created ${miniAppName} page\n`);
  });

  console.log('✨ Conversion complete!');
  console.log('📁 Output: learningcare-mini-app/pages/');
}

function jsxToZml(jsxCode) {
  // Remove TypeScript/JSX syntax and convert to ZML
  return jsxCode
    // Remove TypeScript types
    .replace(/: React\.\w+/g, '')
    .replace(/: \w+/g, '')
    // Remove imports
    .replace(/import .*/g, '')
    // Remove component definitions
    .replace(/const \w+ = \(\) =>/g, 'function render()')
    // Convert className to class
    .replace(/className=/g, 'class=')
    // Convert onClick to bindtap
    .replace(/onClick=\{(\w+)\}/g, 'bindtap="$1"')
    // Convert conditional rendering
    .replace(/\{(\w+) &&/g, 'wx:if="{{$1}}"')
    // Convert map to wx:for
    .replace(/\.map\(\((\w+)\)/g, 'wx:for="{{list}}" wx:for-item="$1"')
    // Remove curly braces for data binding
    .replace(/\{(\w+)\}/g, '{{$1}}')
    // Clean up
    .replace(/export .*/g, '')
    .replace(/return \(/g, '<template>')
    .replace(/\);/g, '</template>')
    .trim();
}

function extractStyles(jsxCode) {
  // Extract inline styles or return empty
  // Real implementation would parse CSS modules/styled-components
  return '';
}

function generatePageScript(pageName, reactCode) {
  return `const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    // Data will be populated from Firebase
  },

  async onLoad() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) return;

    try {
      const response = await api.getData(firebaseUid);
      if (response.success) {
        this.setData(response.data);
      }
    } catch (error) {
      console.error('Failed to load ${pageName} data:', error);
    }
  },
});
`;
}

convertReactToMiniApp();
