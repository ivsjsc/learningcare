# 🚀 LearningCare - Zalo Integration DEPLOYMENT GUIDE

## ✅ Completed Setup

### A. ZNS Cloud Functions ✅
- `functions/sendZaloNotifications.js` - 4 notification types
- `functions/index.js` - Exports all functions
- `functions/package.json` - Dependencies configured

### B. Web App Optimizations ✅
- `src/utils/detectZalo.ts` - Zalo browser detection
- `src/components/ZaloBanner.tsx` - Zalo banner component
- `public/manifest.json` - PWA support
- `index.html` - Mobile meta tags added
- `src/styles.css` - Zalo-specific CSS

### C. Deployment Scripts ✅
- `scripts/deploy-with-zalo.js` - One-click deployment
- `functions/package.json` - Functions dependencies

---

## 🎯 Deploy Now!

### Quick Deploy (Recommended)

```bash
node scripts/deploy-with-zalo.js
```

This will:
1. ✅ Build web app
2. ✅ Deploy to Firebase Hosting
3. ✅ Deploy Cloud Functions
4. ✅ Show test URLs

### Manual Deploy

```bash
# 1. Install functions dependencies
cd functions
npm install
cd ..

# 2. Build web app
npm run build:learningcare

# 3. Deploy hosting
firebase deploy --only hosting

# 4. Deploy functions
firebase deploy --only functions
```

---

## 🔐 Verify Setup

### Check Secrets

```bash
firebase functions:secrets:list

# Should show:
# ZALO_APP_ID
# ZALO_APP_SECRET
```

### Check Functions

```bash
firebase functions:list

# Should show:
# notifyAttendance
# notifyTuition
# notifyScheduleReminder
# notifyAchievement
```

### Check Hosting

```bash
firebase hosting:channel:list
```

---

## 🧪 Testing

### 1. Test Web App

Open in browser:
```
https://learningcare.web.app
```

### 2. Test on Mobile

Open on phone browser:
```
https://learningcare.web.app
```

### 3. Test in Zalo Browser

1. Open Zalo app
2. Paste URL: `https://learningcare.web.app`
3. Should see Zalo banner at top

### 4. Test ZNS Notifications

Create test data in Firestore:

```javascript
// Create attendance record
db.collection('attendance').add({
  studentName: 'Test Student',
  parentZaloId: 'YOUR_ZALO_USER_ID',
  status: 'present',
  date: '2026-06-05',
  checkInTime: '08:00',
  centerName: 'IVS Academy',
});
```

Check function logs:
```bash
firebase functions:log --only notifyAttendance
```

---

## 📋 Zalo Developer Setup

### Step 1: Create ZNS Templates

1. Go to https://developers.zalo.me
2. Select your OA
3. Go to "ZNS Templates" section
4. Create templates:

#### ATTENDANCE_PRESENT
```
{{student_name}} đã điểm danh thành công!
📅 Ngày: {{date}}
⏰ Giờ: {{check_in_time}}
🏫 Trung tâm: {{center_name}}
```

#### ATTENDANCE_ABSENT
```
⚠️ {{student_name}} vắng học ngày {{date}}
📝 Lý do: {{reason}}
```

#### TUITION_REMINDER
```
💰 Nhắc nhở học phí
👤 Học viên: {{student_name}}
📚 Buổi còn lại: {{remaining_sessions}}
📅 Hết hạn: {{expiry_date}}
💵 Số tiền: {{amount}}đ
```

#### SCHEDULE_REMINDER
```
⏰ Nhắc lịch học
👤 {{student_name}}
📖 Lớp: {{class_name}}
📅 {{date}} lúc {{time}}
👨‍🏫 Giáo viên: {{teacher_name}}
```

#### ACHIEVEMENT_UNLOCKED
```
🎉 Chúc mừng!
{{student_name}} đã đạt: {{achievement_name}}
📝 {{description}}
📅 Ngày: {{earned_date}}
```

### Step 2: Get Template IDs

After Zalo approves templates, note the IDs:
- `ATTENDANCE_PRESENT`: Replace in code
- `ATTENDANCE_ABSENT`: Replace in code
- etc.

### Step 3: Update Function Code

Update template IDs in `functions/sendZaloNotifications.js`:

```javascript
// Line ~80
templateId = 'YOUR_ACTUAL_TEMPLATE_ID'; // Replace this
```

### Step 4: Add Deep Link to Zalo OA

In your Zalo OA menu, add:
```
Label: LearningCare
URL: https://learningcare.web.app
```

---

## 🔧 Configuration

### Update Firebase Config

If needed, update `.env`:
```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_PROJECT_ID=learningcare-ivs
...
```

### Update Functions Config

Set config values (legacy method):
```bash
firebase functions:config:set \
  zalo.app_id="YOUR_APP_ID" \
  zalo.app_secret="YOUR_APP_SECRET"
```

Or use Secrets Manager (recommended):
```bash
# Already done via setup-zalo-secrets.js
firebase functions:secrets:list
```

---

## 📊 Monitoring

### View Function Logs

```bash
# All functions
firebase functions:log

# Specific function
firebase functions:log --only notifyAttendance

# Follow logs
firebase functions:log --follow
```

### View Hosting Stats

```bash
firebase hosting:channel:list
```

### View Firestore Data

Go to Firebase Console → Firestore Database

---

## 🐛 Troubleshooting

### Functions Not Deploying

```bash
# Check for errors
firebase deploy --only functions --debug

# Retry deployment
firebase deploy --only functions
```

### ZNS Not Sending

```bash
# Check logs
firebase functions:log --only notifyAttendance

# Check secrets
firebase functions:secrets:access ZALO_APP_ID

# Test manually
curl -X POST https://oauth.zaloapp.com/v4/access_token \
  -d "app_id=YOUR_ID" \
  -d "app_secret=YOUR_SECRET"
```

### Web App Not Loading

```bash
# Check hosting
firebase hosting:channel:list

# Redeploy
firebase deploy --only hosting
```

---

## 📱 User Flow

### Parent Experience

1. **Parent joins Zalo OA**
   - Receives welcome message
   - Sees "LearningCare" menu button

2. **Parent clicks LearningCare**
   - Opens `https://learningcare.web.app`
   - Sees Zalo banner briefly
   - Logs in with Firebase Auth

3. **Parent uses all features**
   - Dashboard
   - Attendance
   - Tuition
   - Notifications
   - Learning Path

4. **Parent receives ZNS**
   - Gets notification in Zalo
   - Click notification
   - Opens web app with deep link

---

## 🎯 Next Steps

### Immediate
- [ ] Deploy to production
- [ ] Test on mobile
- [ ] Test in Zalo browser
- [ ] Create ZNS templates

### Short Term
- [ ] Get ZNS templates approved
- [ ] Update template IDs in code
- [ ] Test end-to-end ZNS flow
- [ ] Add deep link to Zalo OA

### Long Term
- [ ] Add Firebase Analytics
- [ ] Implement offline support
- [ ] Add push notifications
- [ ] Optimize performance

---

## 📚 Documentation

- [Zalo Developers](https://developers.zalo.me)
- [ZNS Documentation](https://developers.zalo.me/docs/api/zns)
- [Firebase Functions](https://firebase.google.com/docs/functions)
- [Firebase Hosting](https://firebase.google.com/docs/hosting)

---

## 🆘 Support

Contact: IVS Team
Email: support@ivs.edu.vn

---

**🎉 You're ready to deploy!**

Run: `node scripts/deploy-with-zalo.js`
