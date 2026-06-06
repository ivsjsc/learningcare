# Incident Report: Firestore Rules Regression

## Status

- **Diagnosis**: Complete.
- **Documentation**: Complete.
- **Production restoration**: Not performed from this repository. Restoration must occur from the authoritative CenterCare repository and must be verified against CenterCare and LearningCare read paths.

## Summary

The `permission-denied` issue was diagnosed as a Firestore Rules regression caused by deployment from the testing-only `firestore.rules` file in the `learningcare` repository.

The `learningcare` repository is not the production source of truth for Firestore Rules. Its local `firestore.rules` exists for LearningCare scoped read-model testing and does not contain the full CenterCare ruleset required by the main CenterCare app.

## Root Cause

The production Firestore ruleset was likely overwritten by a restricted, testing-only ruleset from the `learningcare` repository.

That testing-only ruleset is missing CenterCare core rules for paths such as:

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

As a result, CenterCare core UI modules and owner/admin workflows that depend on these paths can fail with Firestore `permission-denied` errors.

## Findings

1. `learningcare/firestore.rules` is for testing/emulator use only.
2. The LearningCare ruleset only covers scoped parent/student read models such as `familyStudentViews` and `parentStudentLinks`.
3. The LearningCare ruleset does not include the full CenterCare production access model.
4. Deploying Firestore Rules from the `learningcare` repository can overwrite the production ruleset with an incomplete subset.
5. Production restoration must be performed from the CenterCare repository only.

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

## Mandatory Recovery Procedure

Run recovery from the CenterCare repository/environment only:

```powershell
cd D:\IVS\Apps\PRODUCTION\centercare

git status
git pull --rebase origin main
npm run validate:rules
firebase --project ivscentercare deploy --only firestore:rules
```

Do not run recovery from the `learningcare` repository.

## Explicit Non-Actions in This Repository

No runtime or deployment changes should be made from the `learningcare` repository for this incident.

Do not modify or deploy:

- Runtime application code.
- `firestore.rules`.
- `firebase.json`.
- Firebase deployment configuration.
- Hosting configuration.
- Functions source/configuration.

Do not run any of the following from `learningcare`:

```powershell
firebase deploy
firebase deploy --only firestore:rules
firebase --project ivscentercare deploy --only firestore:rules
firebase --project ivscentercare deploy --only functions
firebase --project ivscentercare deploy --only hosting
```

Do not replace `learningcare/firestore.rules` with the full CenterCare production ruleset. Doing so would blur the source-of-truth boundary and create another deployment risk.

## Verification Checklist After CenterCare Recovery

After deploying the full CenterCare Firestore ruleset from the CenterCare repository, verify the following.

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

Production restoration is a separate operational action and must be performed from the authoritative CenterCare repository by deploying the full CenterCare Firestore ruleset and verifying CenterCare/LearningCare read paths.
