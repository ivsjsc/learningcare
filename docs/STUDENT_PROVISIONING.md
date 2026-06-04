# LearningCare Student Account Provisioning

## Overview

LearningCare now automatically provisions Firebase Auth accounts for students when a `parentStudentLinks` document is activated by IVS staff. This enables students to log in using their CenterCare StudentID/studentCode as their email.

## How It Works

### Automatic Provisioning Flow

1. **IVS staff verifies** parent-student relationship in CenterCare admin
2. **Staff sets** `parentStudentLinks/{linkId}` with `status: 'active'`
3. **Cloud Function** `onLearningCareParentStudentLinkWritten` triggers
4. **Projector** calls `provisionStudentAccount()` with the student's `studentCode`
5. **Firebase Auth account created** with:
   - Email: `{studentCode}@learningcare.ivs` (e.g., `ST001@learningcare.ivs`)
   - Password: Auto-generated 32-character random password
   - Display name: Student's full name from CenterCare
   - Custom claims: `learningCareRole: 'STUDENT'`, `role: 'STUDENT'`, `studentId`, `studentIds`
6. **Materialized views** are built for the student portal
7. **Student can log in** at `learningcare.web.app` using their provisioned credentials

### Idempotent Design

The provisioning is **safe to run multiple times**:
- If the account already exists, it skips creation and only syncs custom claims
- If the account doesn't exist, it creates it and syncs claims
- Failed attempts are logged with detailed error information

## Implementation Details

### Cloud Function Integration

**File**: `functions/learningcare-projector.js`

```javascript
// Main provisioning function
async function provisionStudentAccount(studentCode, studentId, studentData = {}) {
  const studentEmail = `${studentCode.toUpperCase()}@learningcare.ivs`;
  
  // Check if account exists
  try {
    const existingUser = await auth.getUserByEmail(studentEmail);
    // Account exists - just sync claims
    await syncStudentClaims(existingUser.uid, studentId);
    return { provisioned: false, alreadyExists: true };
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') throw error;
  }
  
  // Create new account
  const userRecord = await auth.createUser({
    email: studentEmail,
    emailVerified: false,
    password: generateSecurePassword(),
    displayName: studentData.fullName || studentCode,
  });
  
  // Sync custom claims
  await syncStudentClaims(userRecord.uid, studentId);
  
  return { provisioned: true, studentUserId: userRecord.uid };
}
```

### Trigger Points

1. **`syncLink()`** - Called when `parentStudentLinks/{linkId}` is set to `active`
2. **`projectStudent()`** - Called during materialized view sync; provisions if no `studentUserId` exists
3. **Backfill script** - Manual provisioning for existing active links

## Backfill Script

For provisioning accounts for **existing active links**, use the backfill script:

### Usage

```bash
# Dry run (preview only)
node scripts/backfill-student-accounts.cjs --dry-run

# Provision all active links
node scripts/backfill-student-accounts.cjs

# Provision for specific tenant only
node scripts/backfill-student-accounts.cjs --tenant-id <tenantId>
```

### Requirements

- Firebase Admin SDK credentials configured via:
  - `GOOGLE_APPLICATION_CREDENTIALS` environment variable, OR
  - `FIREBASE_CONFIG` environment variable
- Node.js 18+ runtime

### Output Example

```
🔍 Querying active parentStudentLinks...
📊 Found 150 active links

👤 Processing: ST001 (studentId: student_001)
  ✅ Provisioned: ST001@learningcare.ivs (UID: abc123...)

👤 Processing: ST002 (studentId: student_002)
  ℹ️  Skipped: already exists

📋 Backfill Summary:
  Total links: 150
  Provisioned: 145
  Already exists: 3
  Skipped: 0
  Failed: 2
```

## Student Login Flow

### For Students

1. **Navigate** to `https://learningcare.web.app`
2. **Enter credentials**:
   - Email: `{studentCode}@learningcare.ivs` (e.g., `ST001@learningcare.ivs`)
   - Password: Provided by IVS staff or reset via Firebase password reset
3. **Access student portal** with:
   - Learning path & milestones
   - Attendance summary
   - Rewards & badges
   - Goals & progress

### Password Reset

Since passwords are auto-generated, students should use Firebase's password reset flow:

```javascript
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from './firebase/client';

await sendPasswordResetEmail(auth, 'ST001@learningcare.ivs');
```

## Security Considerations

### Password Management

- **Auto-generated passwords** are 32 characters (A-Z, a-z, 0-9)
- Passwords are **not stored in Firestore** - only in Firebase Auth
- Students **must reset** their password on first login (recommended)
- IVS staff can trigger password reset emails programmatically

### Custom Claims

Provisioned student accounts receive these claims:

```json
{
  "learningCareRole": "STUDENT",
  "role": "STUDENT",
  "studentId": "student_001",
  "studentIds": ["student_001"]
}
```

These claims are:
- **Synced automatically** when links are activated/updated
- **Validated by Firestore rules** to ensure tenant isolation
- **Used by frontend** to route to student portal views

### Tenant Isolation

- Students can **only access** their own data via `studentSelfViews/{studentUserId}`
- Firestore rules validate `studentId` claim matches requested resource
- Cross-tenant access is **blocked by security rules**

## Troubleshooting

### Common Issues

1. **"User not found" error**
   - Check if `studentCode` exists in CenterCare `students` collection
   - Verify `parentStudentLinks` has correct `studentCode` field
   - Run backfill script with `--dry-run` to preview

2. **"Permission denied" on student views**
   - Verify custom claims are synced: `user.getIdTokenResult().claims`
   - Check Firestore rules allow `STUDENT` role access
   - Ensure `studentSelfViews/{studentUserId}` document exists

3. **Backfill script fails**
   - Check Firebase Admin credentials are configured
   - Verify network connectivity to Firebase
   - Check Cloud Function logs for detailed errors

### Debugging

```bash
# Check student account exists
firebase auth:export students.csv --format csv

# Check custom claims
node -e "
const admin = require('firebase-admin');
admin.initializeApp();
admin.auth().getUserByEmail('ST001@learningcare.ivs')
  .then(user => console.log(user.customClaims));
"

# Check Firestore views
firebase firestore:get studentSelfViews/STUDENT_UID
```

## Deployment Checklist

Before deploying to production:

- [ ] Test with 3 users: Parent A, Parent B, Student A
- [ ] Verify tenant isolation (Parent A cannot see Parent B's data)
- [ ] Run backfill script with `--dry-run` first
- [ ] Deploy Cloud Functions: `firebase deploy --only functions`
- [ ] Activate test `parentStudentLinks` document
- [ ] Verify student account created in Firebase Auth
- [ ] Test student login at `learningcare.web.app`
- [ ] Verify custom claims are set correctly
- [ ] Run full test suite: `npm test`

## Future Enhancements

- [ ] Add email verification flow for students
- [ ] Support parent-provided student passwords
- [ ] Add SMS-based login via phone number
- [ ] Implement account linking (Google + email)
- [ ] Add student account status (active, suspended, graduated)
- [ ] Bulk password reset for security incidents

## References

- [SECURITY_AND_SYNC.md](../SECURITY_AND_SYNC.md) - Full security contract
- [learningcare-projector.js](../functions/learningcare-projector.js) - Provisioning implementation
- [learningcare-sync.js](../functions/learningcare-sync.js) - Cloud Function triggers
- [backfill-student-accounts.cjs](../scripts/backfill-student-accounts.cjs) - Backfill script
