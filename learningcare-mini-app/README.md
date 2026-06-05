# LearningCare Zalo Mini App

Parent portal mini app for student management on Zalo platform.

##  Features

- Student Dashboard - Overview of sessions, attendance, progress
- Notifications - Real-time alerts for parents
- Attendance Tracking - Daily check-in status
- Tuition Management - Payment status & history
- Learning Path - Curriculum progress tracking
- Schedule - Upcoming classes calendar

##  Tech Stack

- Zalo Mini App Framework
- ZML (Zalo Markup Language) for templates
- JavaScript for business logic
- ZSS (Zalo Style Sheets) for styling
- Cloud Functions backend (Firebase)

##  Project Structure

```
learningcare-mini-app/
├── app.js                 # App entry & global state
├── app.json              # App configuration
├── app.zml               # Root template
├── app.zss               # Global styles
├── project.config.json   # Zalo dev config
├── package.json          # Dependencies
├── utils/
│   └── api.js            # API client for Cloud Functions
├── pages/
│   ├── index/            # Home page
│   │   ├── index.zml
│   │   ├── index.js
│   │   └── index.json
│   ├── notifications/    # Notifications page
│   ├── dashboard/        # Student dashboard
│   ├── tuition/          # Tuition info
│   ├── attendance/       # Attendance tracking
│   └── learning-path/    # Learning curriculum
├── components/           # Reusable components
│   ├── StudentCard/
│   ├── NotificationItem/
│   └── StatCard/
└── images/               # App icons & assets
```

##  Getting Started

### Prerequisites

- Zalo Developer Account
- Zalo Mini App CLI installed
- Node.js >= 14

### Installation

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Preview
npm run preview
```

### Configuration

Update `project.config.json` with your Zalo App ID:

```json
{
  "appid": "YOUR_ZALO_APP_ID"
}
```

##  API Integration

The mini app communicates with Firebase Cloud Functions:

```javascript
// Example: Get student data
const response = await api.getStudentSummary(firebaseUid);

// Response format
{
  success: true,
  data: {
    student: { ... },
    notifications: [ ... ],
    unreadCount: 5
  }
}
```

### Cloud Functions Endpoints

| Endpoint | Description |
|----------|-------------|
| `/miniApp/mapUser/{zaloUserId}` | Map Zalo user to Firebase UID |
| `/miniApp/data/{firebaseUid}` | Get student summary |
| `/miniApp/notifications/{firebaseUid}` | Get notifications |
| `/miniApp/student/{firebaseUid}` | Get student details |
| `/miniApp/attendance/{firebaseUid}` | Get attendance info |
| `/miniApp/tuition/{firebaseUid}` | Get tuition info |
| `/miniApp/learning-path/{firebaseUid}` | Get learning path |

##  Deployment

### 1. Build

```bash
npm run build
```

### 2. Deploy via Zalo Developer Console

1. Go to https://developers.zalo.me
2. Select your app
3. Upload build files
4. Submit for review

### 3. Test

- Use Zalo app to scan QR code
- Or use Zalo Mini App Simulator

##  Screens

### Home Page
- Welcome header with avatar
- Stats grid (sessions remaining, tuition status)
- Quick actions (attendance, learning path, schedule)
- Recent notifications preview

### Dashboard
- Student info card
- Metrics grid (total sessions, attended, progress %)
- Current level with progress bar
- Recent activity feed

### Notifications
- Filter tabs (All, Unread, Tuition)
- Notification list with icons
- Mark as read on tap
- Action buttons for deep linking

### Tuition
- Payment status summary
- Remaining sessions & balance
- Payment history timeline

##  State Management

Global state stored in `app.globalData`:

```javascript
{
  firebaseUid: null,        // Firebase user ID
  zaloUserId: null,         // Zalo user ID
  student: null,            // Current student data
  unreadCount: 0,           // Unread notifications
  baseUrl: '...',           // Cloud Functions URL
}
```

##  Styling

Uses ZSS (Zalo Style Sheets) - similar to CSS:

```css
.stat-card {
  background: white;
  border-radius: 16px;
  padding: 20px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
}
```

##  Error Handling

All API calls wrapped in try-catch:

```javascript
try {
  const response = await api.getStudentSummary(firebaseUid);
  if (response.success) {
    // Update UI
  }
} catch (error) {
  console.error('Failed to load data:', error);
  // Show error state
}
```

##  License

ISC

##  Support

Contact: IVS Team
Email: support@ivs.edu.vn
