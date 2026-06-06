# Incident Report: Firestore Rules Permission Denied

## Status
- **Issue**: Users receiving `permission-denied` errors on `https://ivscentercare.web.app/mobile`.
- **Root Cause**: Regression in Firestore Rules. The production ruleset was likely overwritten by a restricted, testing-only ruleset from the `learningcare` repository.

## Findings
1. **Testing-Only Rules**: The `firestore.rules` file in the `learningcare` repository contains a explicit warning:
   > WARNING: This file is for LOCAL EMULATOR TESTING only.
   > DO NOT deploy from learningcare/.
   > The authoritative rules live in centercare/firestore.rules
2. **Missing Collections**: The current `learningcare/firestore.rules` only contains "LearningCare Scoped Read Models" (e.g., `familyStudentViews`, `parentStudentLinks`). it is missing all core CenterCare collections required for the main application, including:
   - `users/{uid}`
   - `students`
   - `classes`
   - `tuition`
   - `members`
   - `roles`
3. **Accidental Deployment**: It is highly probable that a `firebase deploy --only firestore:rules` command was executed from the `learningcare` directory, causing the regression.

## Resolution Plan (To be executed in CenterCare environment)
1. **Switch to CenterCare Repo**: `cd D:\IVS\Apps\PRODUCTION\centercare`
2. **Update Code**: `git pull --rebase origin main`
3. **Validate Rules**: `npm run validate:rules`
4. **Deploy Correct Rules**: `firebase --project ivscentercare deploy --only firestore:rules`

## Verification Steps (Post-Deployment)
1. **UI Check**: Load `https://ivscentercare.web.app/mobile` and verify data loads without permission errors.
2. **Core Data Check**: Confirm access to Dashboard, Students, Classes, Tuition, and Members.
3. **LearningCare Check**: Confirm scoped views like `familyStudentViews` and `parentStudentLinks` are still accessible.
