# LearningCare Security And Sync Contract

LearningCare is a scoped Parent/Student portal for the existing `ivscentercare` Firebase project. It must read only materialized views that are prepared by trusted backend code from CenterCare admin data.

## Non-negotiable rules

- LearningCare does not read admin source collections such as `students`, `classes`, `attendance`, `tuition`, `finance`, `enrollments`, or payroll collections.
- LearningCare frontend does not calculate tuition, remaining sessions, billing impact, voucher eligibility, or renewal status.
- Cloud Functions/Admin SDK own all writes to materialized views, voucher wallets, summaries, and notifications.
- Zalo OA/ZNS is not required for MVP. In-app notifications and the web portal must work first at `learningcare.web.app`.

## Auth claims

Use custom claims to keep rules simple and auditable.

```ts
{
  role?: "PARENT" | "STUDENT" | "admin" | "staff",
  learningCareRole?: "PARENT" | "STUDENT",
  familyId?: string,
  familyIds?: string[],
  studentId?: string,
  studentIds?: string[]
}
```

Current frontend uses `parentUserId` as the `familyStudentViews/{familyId}` path. That is valid for Phase 1. If IVS later wants one family record shared by multiple guardians, set `familyId` or `familyIds` in the parent custom claims and write the same view under that family id.

## Scoped collections

```txt
familyStudentViews/{familyId}/students/{studentId}
studentSelfViews/{studentUserId}
studentLearningPaths/{studentId}
studentAttendanceSummaries/{studentId}
studentScheduleViews/{studentId}/sessions/{sessionId}
voucherWallets/{walletItemId}
familyNotifications/{userId}/items/{notificationId}
parentStudentLinkRequests/{requestId}
```

The active Firestore rules allow only these scoped reads for Parent/Student accounts. Writes are denied from the client except `parentStudentLinkRequests` creation by a `PARENT`.

## Minimum schema

### users

```ts
users/{userId} {
  uid: string;
  email?: string;
  displayName?: string;
  role: "admin" | "staff" | "teacher" | "PARENT" | "STUDENT";
  learningCareRole?: "PARENT" | "STUDENT";
  familyId?: string;
  studentId?: string;
  status: "active" | "disabled";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### families

```ts
families/{familyId} {
  familyId: string;
  primaryParentUserId: string;
  parentUserIds: string[];
  studentIds: string[];
  status: "active" | "inactive";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### student-parent links

```ts
parentStudentLinks/{parentUserId_studentId} {
  parentUserId: string;
  familyId: string;
  studentId: string;
  studentCode: string;
  relationship: "mother" | "father" | "guardian";
  status: "pending" | "active" | "revoked";
  verifiedByStaffId?: string;
  createdAt: Timestamp;
  activatedAt?: Timestamp;
  revokedAt?: Timestamp;
}
```

### student account provisioning

When a `parentStudentLinks` document is set to `status: 'active'`, the Cloud Function automatically provisions a Firebase Auth account for the student:

- **Email format**: `student.<tenantCodeOrTenantId>.<normalizedStudentCode>@learningcare.ivsacademy.edu.vn`
- **Password**: Auto-generated 32-character random password (students must use password reset)
- **Custom claims**: `learningCareRole: 'STUDENT'`, `role: 'STUDENT'`, `studentId`, `studentIds`
- **Idempotent**: Safe to run multiple times; skips if account already exists
- **Backfill script**: `node scripts/backfill-student-accounts.cjs` for existing active links

### voucher wallet

```ts
voucherWallets/{walletItemId} {
  ownerUserId: string;
  studentId: string;
  campaignId: string;
  voucherCode: string;
  title: string;
  status: "available" | "reserved" | "used" | "expired";
  validFrom?: Timestamp;
  validTo?: Timestamp;
  applicableCourseIds?: string[];
  source: "campaign" | "referral" | "re_enrollment" | "gift";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### notifications

```ts
familyNotifications/{userId}/items/{notificationId} {
  title: string;
  body: string;
  type: "learning" | "attendance" | "tuition" | "voucher" | "renewal" | "system";
  studentId?: string;
  enrollmentId?: string;
  read: boolean;
  createdAt: Timestamp;
  channels: {
    inApp: { status: "queued" | "delivered" | "read" };
    zalo?: { status: "not_configured" | "queued" | "sent" | "failed" };
  };
}
```

For MVP, `channels.zalo.status` stays `not_configured`; no OA/ZNS integration is required.

### learning path summary

```ts
studentLearningPaths/{studentId} {
  studentId: string;
  currentLevel: string;
  currentCourseId?: string;
  currentEnrollmentId?: string;
  progressPercent: number;
  completedMilestones: number;
  totalMilestones: number;
  nextSuggestedCourseId?: string;
  lastTeacherComment?: string;
  updatedAt: Timestamp;
}
```

### tuition summary

Tuition is embedded into `familyStudentViews/{familyId}/students/{studentId}` so parents can read one safe dashboard document.

```ts
tuition: {
  status: "paid" | "partial" | "unpaid" | "overdue";
  amountDue: number;
  dueDate?: Timestamp;
  lastPaymentAt?: Timestamp;
  nextAction?: "pay_tuition" | "contact_staff" | "none";
}
```

## Sync layer design

Use idempotent projectors. Every projector should rebuild the target document from source-of-truth data instead of applying blind deltas.

```txt
CenterCare admin write
  -> Cloud Function trigger or scheduled repair job
  -> load source data with Admin SDK
  -> compute safe summary
  -> write materialized LearningCare view
  -> enqueue in-app notification if needed
```

Recommended projectors:

```txt
onParentStudentLinkActivated
  parentStudentLinks -> provision student Firebase Auth account (student.<tenantCodeOrTenantId>.<normalizedStudentCode>@learningcare.ivsacademy.edu.vn)
  parentStudentLinks -> families, familyStudentViews, custom claims
  parentStudentLinks -> studentSelfViews (after provisioning)

syncFamilyStudentView
  students + enrollments + classes + tuition + attendance summary + vouchers
  -> familyStudentViews/{familyId}/students/{studentId}

syncStudentSelfView
  students + active enrollment summary
  -> studentSelfViews/{studentUserId}

syncStudentLearningPath
  enrollments + curriculum milestones + teacher comments
  -> studentLearningPaths/{studentId}

syncStudentAttendanceSummary
  enrollment.totalSessions + attendance billingImpact
  -> studentAttendanceSummaries/{studentId}

syncVoucherWallet
  voucher campaigns + referrals + renewal eligibility
  -> voucherWallets/{walletItemId}

syncFamilyNotifications
  renewal signals + tuition due + voucher events + learning comments
  -> familyNotifications/{parentUserId}/items/{notificationId}
```

## Idempotency keys

- `parentStudentLinks`: `${parentUserId}_${studentId}`
- `familyStudentViews`: `{familyId}/students/{studentId}`
- `studentSelfViews`: `{studentUserId}`
- `studentLearningPaths`: `{studentId}`
- `studentAttendanceSummaries`: `{studentId}`
- `voucherWallets`: `${studentId}_${campaignId}` for campaign vouchers
- `familyNotifications`: deterministic event id when possible, otherwise store `sourceEventId`

## Operational checks before deploy

1. Validate JSON: `firebase.json`, root `package.json`, `learningcare/package.json`.
2. Typecheck: `npm run typecheck:learningcare`.
3. Build: `npm run build:learningcare`.
4. Confirm hosting target: `.firebaserc` has `targets.ivscentercare.hosting.learningcare = ["learningcare"]`.
5. Deploy rules before exposing real users: `firebase deploy --only firestore:rules`.
6. Deploy portal: `firebase deploy --only hosting:learningcare`.
