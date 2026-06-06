# Incident Report: Firestore Rules Permission Denied

## Status
- **Diagnosis**: Diagnosis and documentation are complete.
- **Current State**: Production restoration requires deploying the authoritative rules from the CenterCare repository and verifying CenterCare/LearningCare read paths.
- **Root Cause**: Regression in Firestore Rules. The production ruleset was overwritten by a restricted, testing-only ruleset from the `learningcare` repository.

## Findings
1. **Testing-Only Rules**: The `firestore.rules` file in the `learningcare` repository contains an explicit warning:
   > WARNING: This file is for LOCAL EMULATOR TESTING only.
   > DO NOT deploy from learningcare/.
   > The authoritative rules live in centercare/firestore.rules
2. **Restricted Scope**: The `learningcare/firestore.rules` only contains "LearningCare Scoped Read Models" (e.g., `familyStudentViews`, `parentStudentLinks`). It is missing all core CenterCare collections required for the main application (e.g., `users/{uid}`, `students`, `classes`, `tuition`, `members`, `roles`).
3. **Accidental Deployment**: A `firebase deploy --only firestore:rules` command was likely executed from the `learningcare` directory, causing the regression.

## Mandatory Recovery Procedure
**DO NOT deploy rules from the learningcare repository.** Restoration must be performed from the authoritative CenterCare environment:

1. **Switch to CenterCare Repo**: `cd D:\IVS\Apps\PRODUCTION\centercare`
2. **Update Code**: `git pull --rebase origin main`
3. **Validate Rules**: `npm run validate:rules`
4. **Deploy Correct Rules**: `firebase --project ivscentercare deploy --only firestore:rules`

## Verification Checklist (Post-Deployment)
- [ ] **UI Check**: Load `https://ivscentercare.web.app/mobile` and verify it loads without `permission-denied`.
- [ ] **Core Data Check**: Confirm access to Dashboard, Students, Classes, Tuition, and Members.
- [ ] **LearningCare Check**: Confirm scoped views like `familyStudentViews` and `parentStudentLinks` are still accessible.
