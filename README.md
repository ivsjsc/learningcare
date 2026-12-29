# LearningCare by IVS

A web portal for families and students. The portal presents information maintained by CenterCare so a family can review learning activity without access to staff tools.

## Review a family account change

Start with the [feature specification](docs/FEATURE-SPEC.md). Compare the [access checks](scripts/test-learningcare-rules.cjs) with the [notification logic](scripts/test-notification-logic.cjs), then follow the [smoke test](SMOKE_TEST.md). Verify both what a user can open and which updates they receive.

## Responsibility and release checks

CenterCare owns operational records, tuition calculations, session entitlements and backend deployments. LearningCare reads scoped views and publishes only the web portal. Keep functions, database rules and indexes in the CenterCare release process.

Run `npm run test:contract` before release. Confirm the intended hosting target before using `npm run deploy:learningcare` in an approved release. The web portal can operate independently of optional Zalo integrations.
