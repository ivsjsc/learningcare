# LearningCare by IVS

Standalone Parent/Student presentation portal for the existing `ivscentercare` Firebase project.

## Architecture boundary

**CenterCare is the System of Record and the only backend deployment authority.**

- Canonical operational data: `IVSJSC-VN/centercare`
- Firebase Functions / Firestore rules / indexes: deployed from CenterCare only
- LearningCare: reads CenterCare-owned scoped projections such as
  `familyStudentViews/{familyId}/students/{studentId}` and `studentSelfViews/{studentUid}`
- LearningCare does not calculate tuition/session entitlement independently.
- LearningCare does not deploy Functions or Firestore rules.

Run the guard before release:

```bash
npm run test:contract
```

## Firebase Hosting

```bash
npm run deploy:learningcare
```

The deploy command is intentionally hosting-only and targets the shared `ivscentercare` project.

Expected public URL: <https://learningcare.web.app>.

LearningCare remains available on the web portal even when Zalo OA, ZNS, or a Zalo Mini App have not been linked yet.
