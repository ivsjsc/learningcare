# AIDER PROJECT RULES — LearningCare by IVS

## Project role
This is LearningCare by IVS production repo for parent/student learning dashboard, tuition, schedule, notifications, and learning path views.

## Core architecture rules
- Treat this as a production parent/student portal.
- Do not edit `.env`, service account files, private keys, or deployment secrets.
- Do not deploy production unless explicitly requested.
- Do not bypass auth/RBAC.
- Do not change Firestore projection structure without explaining sync/backfill impact.
- Do not write directly to Firestore for final verification unless explicitly requested.
- Prefer official sync/function paths for verification.
- Preserve parent/student view separation.
- Preserve familyStudentViews projection logic.
- Preserve empty states for:
  - tuition
  - learning path
  - notifications
  - schedule
- Preserve schedule summary formatting unless the issue specifically requires changing it.
- Preserve dashboard metrics semantics:
  - remainingSessions
  - usedSessions
  - sessionsCount
  - syncedAt

## Working rules
- First analyze root cause.
- Identify affected frontend, Cloud Function, Firestore projection, and test files.
- Ask for missing context before broad edits.
- Do not edit code until user says IMPLEMENT.
- Prefer small, reviewable changes.
- After changes, run build/test if available.
- Summarize changed files, test results, and remaining risk after implementation.
