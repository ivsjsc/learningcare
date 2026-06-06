#!/bin/bash
# LearningCare Staging Deploy Script
# 
# Usage: ./scripts/deploy-staging.sh
# 
# Deploy order:
# 1. Firestore Rules
# 2. Cloud Functions
# 3. Frontend Build
# 4. Firebase Hosting

set -e  # Exit on error

echo "🚀 Starting LearningCare Staging Deployment..."
echo "================================================"

# Step 1: Deploy Firestore Rules
echo ""
echo "📋 Step 1: Deploying Firestore Rules..."
firebase deploy --only firestore:rules
echo "✅ Firestore Rules deployed"

# Step 2: Deploy Cloud Functions
echo ""
echo "⚙️  Step 2: Deploying Cloud Functions..."
firebase deploy --only functions
echo "✅ Cloud Functions deployed"

# Step 3: Build Frontend
echo ""
echo "🔨 Step 3: Building Frontend..."
npm run build:learningcare
echo "✅ Frontend built"

# Step 4: Deploy Hosting
echo ""
echo "🌐 Step 4: Deploying Firebase Hosting..."
firebase deploy --only hosting
echo "✅ Firebase Hosting deployed"

echo ""
echo "================================================"
echo "✅ Staging deployment complete!"
echo ""
echo "📝 Next Steps:"
echo "1. Run smoke tests (see SMOKE_TEST.md)"
echo "2. Check Cloud Functions logs"
echo "3. Verify notification delivery in Firestore"
echo "4. Test NotificationCenter UI at /internal/notification-center"
echo ""
echo "🔗 Staging URL: https://learningcare.web.app"
echo "================================================"
