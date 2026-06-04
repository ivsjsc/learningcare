# LearningCare by IVS

Standalone Parent/Student portal for the existing `ivscentercare` Firebase project.

## Firebase Hosting

```bash
firebase hosting:sites:create learningcare
firebase target:apply hosting learningcare learningcare
npm run build:learningcare
firebase deploy --only hosting:learningcare
```

Expected public URL: <https://learningcare.web.app>.

LearningCare remains available on the web portal even when Zalo OA, ZNS, or a Zalo Mini App have not been linked yet.
