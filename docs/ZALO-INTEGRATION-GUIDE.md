# Zalo Integration Guide - Production Ready

## 🎯 Best Approach: Progressive Web App in Zalo

Instead of building a native Zalo Mini App (which requires Zalo approval & proprietary SDK),
use the existing **React web app** opened inside Zalo's browser.

### ✅ Advantages:
1. **No Zalo SDK required** - Works in any browser
2. **Same codebase** - No duplicate code
3. **Instant updates** - No review process
4. **Full Firebase integration** - Works out of the box
5. **Cross-platform** - Works on iOS, Android, Desktop

### 📋 Setup Steps:

## Step 1: Configure Web App for Mobile

Your React app already works on mobile! Just ensure:
```bash
# Build for production
npm run build
npm run deploy:learningcare
```

## Step 2: Create Zalo OA Deep Link

Create a button in Zalo OA that opens your web app:

```html
<!-- In your Zalo OA posts/messages -->
<a href="https://learningcare.web.app">
  Open LearningCare
</a>
```

## Step 3: Add PWA Support (Optional)

Add to `index.html`:
```html
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#0071e3">
```

Create `public/manifest.json`:
```json
{
  "name": "LearningCare by IVS",
  "short_name": "LearningCare",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0071e3",
  "icons": [
    {
      "src": "/logo.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}
```

## Step 4: Detect Zalo Browser

Add to your React app to detect if opened in Zalo:

```typescript
// src/utils/detectZalo.ts
export function isRunningInZalo(): boolean {
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('zalo') || ua.includes('zaloapp');
}

// src/components/ZaloBanner.tsx
import { isRunningInZalo } from '../utils/detectZalo';

export function ZaloBanner() {
  if (!isRunningInZalo()) return null;
  
  return (
    <div className="zalo-banner">
      Running in Zalo - All features available!
    </div>
  );
}
```

## Step 5: Deploy

```bash
# Deploy web app
npm run deploy:learningcare

# Test on mobile
# Open: https://learningcare.web.app in Zalo browser
```

## 🔔 Send ZNS Notifications

Use Cloud Functions to send Zalo notifications:

```javascript
// functions/sendZaloNotification.js
const functions = require('firebase-functions');
const axios = require('axios');

const ZALO_APP_ID = process.env.ZALO_APP_ID;
const ZALO_APP_SECRET = process.env.ZALO_APP_SECRET;

async function getAccessToken() {
  const response = await axios.post(
    'https://oauth.zaloapp.com/v4/access_token',
    {
      app_id: ZALO_APP_ID,
      app_secret: ZALO_APP_SECRET,
    }
  );
  return response.data.access_token;
}

async function sendZNS(userId, templateId, templateData) {
  const accessToken = await getAccessToken();
  
  await axios.post(
    'https://openapi.zalo.me/v2.0/oa/message/zns',
    {
      user_id: userId,
      template_id: templateId,
      template_data: templateData,
    },
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
}

// Example: Send attendance notification
exports.notifyAttendance = functions.firestore
  .document('attendance/{docId}')
  .onCreate(async (snap) => {
    const data = snap.data();
    
    await sendZNS(data.parentZaloId, 'attendance_template', {
      student_name: data.studentName,
      date: data.date,
      status: data.status,
    });
  });
```

## 📱 User Flow

1. **Parent joins Zalo OA**
   - OA sends welcome message with link
   - Link: `https://learningcare.web.app`

2. **Parent clicks link**
   - Opens in Zalo's built-in browser
   - Full web app experience
   - Can login with Firebase Auth

3. **Parent uses all features**
   - Dashboard
   - Notifications
   - Attendance
   - Tuition
   - Learning Path

4. **Receive ZNS notifications**
   - Firebase triggers Cloud Function
   - Cloud Function calls Zalo API
   - Parent gets notification in Zalo

## 🎨 Optimize for Zalo Browser

Add to CSS:
```css
/* Hide elements that don't work in Zalo */
@media screen and (max-width: 768px) {
  .desktop-only { display: none; }
}

/* Optimize for mobile */
.page-container {
  padding: 16px;
  max-width: 100%;
}
```

## 🚀 Deploy Checklist

- [ ] Build production: `npm run build`
- [ ] Deploy to Firebase: `npm run deploy:learningcare`
- [ ] Test on mobile browser
- [ ] Test in Zalo browser
- [ ] Setup Cloud Functions for ZNS
- [ ] Create Zalo templates in developers.zalo.me
- [ ] Test ZNS notifications
- [ ] Add to Zalo OA menu

## 📊 Analytics

Track Zalo users in Firebase:

```typescript
// Log when user opens app from Zalo
import { logEvent } from 'firebase/analytics';

if (isRunningInZalo()) {
  logEvent(analytics, 'opened_from_zalo', {
    timestamp: Date.now(),
  });
}
```

## 💡 Pro Tips

1. **Deep linking**: Use Firebase Dynamic Links for better UX
2. **Offline**: Add service worker for offline support
3. **Performance**: Lazy load images, compress assets
4. **Security**: Validate Firebase Auth tokens
5. **Testing**: Use Zalo's built-in DevTools

## 🎯 Next Steps

1. Deploy web app (already done ✅)
2. Setup ZNS Cloud Functions
3. Create Zalo message templates
4. Add deep link to Zalo OA
5. Test end-to-end flow
