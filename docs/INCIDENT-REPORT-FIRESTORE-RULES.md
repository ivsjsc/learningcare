# Incident Report: Firestore Rules Regression

## Summary

CenterCare production experienced Firestore `permission-denied` symptoms after the active production ruleset was reduced to the LearningCare scoped read-model rules only.

The diagnosed root cause is an accidental Firestore Rules deployment from the `learningcare` repository. This repository contains a restricted `firestore.rules` file that is intended for local emulator/testing use only and does not contain the full CenterCare production ruleset.

## Impact

Affected area:

- CenterCare production web/mobile UI.
- Firestore reads for CenterCare core collections.
- Owner/admin workflows that depend on CenterCare data under `users/{uid}`.

Observed symptom:

- Firestore client requests returned `permission-denied` for CenterCare core modules.

## Root Cause

The `learningcare/firestore.rules` file is not the production source of truth. It is a testing-only ruleset for LearningCare scoped read models.

It does not include the full CenterCare rules for collections such as:

```text
users/{uid}
users/{uid}/students
users/{uid}/teachers
users/{uid}/classes
users/{uid}/sessions
users/{uid}/attendance
users/{uid}/tuition
users/{uid}/members
users/{uid}/roles
users/{uid}/campuses
users/{uid}/rooms
```

Deploying Firestore rules from this repository can overwrite the production ruleset with a restricted testing subset and break CenterCare access.

## Authoritative Source of Truth

Production Firestore Rules must be deployed from the CenterCare repository/environment only.

Local production path:

```text
D:\IVS\Apps\PRODUCTION\centercare\firestore.rules
```

Repository source of truth:

```text
IVSJSC-VN/centercare:firestore.rules
```

The authoritative CenterCare ruleset must include both:

1. CenterCare core rules for nested collections under `users/{uid}`.
2. LearningCare scoped read-model rules for parent/student projections.

## Correct Recovery Procedure

Run recovery from the CenterCare repository/environment only:

```powershell
cd D:\IVS\Apps\PRODUCTION\centercare

git status
git pull --rebase origin main
npm run validate:rules
firebase --project ivscentercare deploy --only firestore:rules
```

Do not run recovery from this `learningcare` repository.

## Repository Integrity Verification

This incident report is documentation-only guardrail work in the `learningcare` repository.

Verified unchanged in this repository:

- `firestore.rules`
- `firebase.json`
- Firebase deployment configuration
- Functions source/configuration
- Hosting source/configuration

No deployments were performed from this repository as part of this documentation update.

## Explicit Non-Actions in This Repository

Do not perform any of the following from `learningcare`:

```powershell
firebase deploy
firebase deploy --only firestore:rules
firebase --project ivscentercare deploy --only firestore:rules
firebase --project ivscentercare deploy --only functions
firebase --project ivscentercare deploy --only hosting
```

Do not replace `learningcare/firestore.rules` with the full CenterCare production ruleset. Doing so would blur the source-of-truth boundary and create another deployment risk.

## Verification Checklist After CenterCare Recovery

After restoring rules from CenterCare, verify the following.

### CenterCare UI

Open:

```text
https://ivscentercare.web.app/mobile
```

Confirm there are no Firestore `permission-denied` errors.

Check critical modules:

- Dashboard.
- Students.
- Classes.
- Tuition.
- Members / roles.
- Reports, where applicable.

### CenterCare Core Firestore Reads

Confirm authenticated owner/admin reads for representative paths:

```text
users/{uid}
users/{uid}/students
users/{uid}/teachers
users/{uid}/classes
users/{uid}/sessions
users/{uid}/attendance
users/{uid}/tuition
users/{uid}/members
users/{uid}/roles
users/{uid}/campuses
users/{uid}/rooms
```

### LearningCare Scoped Reads

Confirm LearningCare read models still work:

```text
familyStudentViews/{familyId}/students/{studentId}
parentStudentLinks
studentScheduleViews/{studentId}/sessions/{sessionId}
studentLearningPaths/{studentId}
studentAttendanceSummaries/{studentId}
familyNotifications/{userId}/items/{notificationId}
learningCareCms*
```

## Prevention

Recommended guardrails:

1. Keep `centercare/firestore.rules` as the only production Firestore Rules source of truth.
2. Do not deploy Firestore Rules from the `learningcare` repository.
3. Keep this incident report in `learningcare` as a visible guardrail for future agents/operators.
4. Prefer explicit deploy commands from CenterCare only:

   ```powershell
   firebase --project ivscentercare deploy --only firestore:rules
   ```

5. Avoid broad deploy commands unless intentionally releasing all Firebase resources.
6. Add CI/predeploy protection to block Firestore Rules deployment from this repository if possible.

## Final Status

Diagnosis and documentation are complete.

Production restoration is a separate operational action and must be performed from the authoritative CenterCare repository, followed by verification of CenterCare and LearningCare read paths.
