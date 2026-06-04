/**
 * LearningCare by IVS – Copyright © 2026 IVS JSC
 * Cloud Functions entry point for materialized read-model sync.
 */
const admin = require('firebase-admin');

admin.initializeApp();

// LearningCare materialized read-model sync triggers.
const learningCareSync = require('./learningcare-sync');
Object.assign(exports, learningCareSync);
