#!/bin/bash
# LearningCare staging/web deploy.
# Backend authority: IVSJSC-VN/centercare.

set -euo pipefail

echo "LearningCare deployment boundary: hosting-only"
npm run contract:validate
npm run typecheck:learningcare
npm run build:learningcare
firebase --project ivscentercare deploy --only hosting:learningcare

echo "LearningCare hosting deployment complete."
echo "Any Functions / Firestore rules / indexes change must be deployed from IVSJSC-VN/centercare."
