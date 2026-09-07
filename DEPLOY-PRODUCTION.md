# LearningCare Production Deployment

## Deployment authority

LearningCare is a **hosting-only consumer** of CenterCare.

Do not deploy any of the following from this repository:

```text
Firebase Functions
Firestore rules
Firestore indexes
CenterCare operational data migrations
```

Those resources are owned by:

```text
IVSJSC-VN/centercare
Firebase project: ivscentercare
```

## Web portal release

```bash
npm ci
npm run typecheck:learningcare
npm run contract:validate
npm run build:learningcare
npm run deploy:learningcare
```

`npm run deploy:learningcare` deploys only `hosting:learningcare`.

## Backend changes

When a LearningCare feature requires a new projection field, calculation, rule, index,
Cloud Function, or tenant-scoped query:

1. Implement the canonical change in `IVSJSC-VN/centercare`.
2. Run CenterCare production quality gates.
3. Deploy the CenterCare backend from the CenterCare repository.
4. Update LearningCare types/UI only after the canonical contract exists.

## Zalo Mini App

Zalo-specific UI assets may still be released through Zalo Developer Console.
Any Firebase backend used by Zalo follows the same CenterCare ownership boundary.
