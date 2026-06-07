# Incident Report: Firestore Rules Permission Denied Regression

## Status
- **Diagnosis**: Documentation of root cause and recovery path completed in the learningcare repository.
- **Root Cause**: Accidental deployment of testing-only rules from the learningcare directory.
- **Mandatory Action**: DO NOT deploy Firestore rules, hosting, or functions from this repository. Production restoration must be performed via the authoritative CenterCare repository.

## Incident Details
- **Symptom**: Users receive `permission-denied` errors on both CenterCare core paths and LearningCare read paths at `https://ivscentercare.web.app/mobile`.
- **Root Cause**: The `firestore.rules` file in the learningcare repository, which is intended for **local emulator testing only**, was accidentally deployed to production. This ruleset only includes scoped read models for parents/students and denies access to all CenterCare core collections (e.g., `users`, `students`, `classes`, `tuition`, etc.).
- **Impact**: Full regression of Firestore security rules, blocking all administrative and core educational data access for the CenterCare application.

## Repository Guardrails & Decisions
- **Immediate Decision**: All deployments (Rules, Functions, Hosting) from the `learningcare` repository are frozen to prevent further regressions.
- **Authoritative Source**: The production source of truth for Firestore rules is the `centercare` repository.
- **Integrity Check**: No changes have been made to `firestore.rules`, `firebase.json`, or any runtime code in this repository as part of this incident response.

## Mandatory Recovery Procedure
Restoration must be performed only from the authoritative CenterCare repository:

1. **Navigate to CenterCare Repo**: `cd D:\IVS\Apps\PRODUCTION\centercare`
2. **Update Code**: `git pull --rebase origin main`
3. **Validate Rules**: `npm run validate:rules`
4. **Deploy Authority Rules**: `firebase --project ivscentercare deploy --only firestore:rules`

## Post-Deployment Verification Checklist
- [ ] **CenterCare Core Paths**: Verify `users/{uid}`, `students`, `classes`, `tuition`, `members`, and `roles` are readable by authorized users.
- [ ] **LearningCare Scoped Paths**: Verify `familyStudentViews`, `parentStudentLinks`, `studentScheduleViews`, and `studentLearningPaths` are accessible via the portal.
- [ ] **Notification Systems**: Verify `notification_events` and `notification_deliveries` load correctly on the dashboard.
- [ ] **No Write Regressions**: Confirm that restricted collections remain write-protected as per security requirements.

## Prevention Plan
1. **Rule Labelling**: The `firestore.rules` in learningcare is already marked with a WARNING block. Maintain this warning and ensure all developers are aware.
2. **Block Accidental Deploy**: Investigating CI/CD or CLI pre-deploy hooks to block rule deployments from this repository to the production project.
3. **Documentation**: This incident report is the authoritative guide for future recovery and serves as a guardrail.
