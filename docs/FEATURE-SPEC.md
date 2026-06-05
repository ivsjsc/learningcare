# LearningCare Feature Specification

**Version**: 1.0  
**Date**: 2026-06-05  
**Status**: Living document — reflects current production state  
**Scope**: Frontend portal at `learningcare.web.app`  
**Baseline**: CenterCare-to-LearningCare sync contract (`SECURITY_AND_SYNC.md`)

---

## 1. Overview

LearningCare is a standalone Parent/Student portal for IVS Academy. It reads materialized views synced from CenterCare (the admin system) via Firestore. It does not write to admin source collections.

### 1.1 Target Users

| Role | Description |
|------|-------------|
| **PARENT** | Parent/guardian monitoring their child(ren)'s learning progress |
| **STUDENT** | Student viewing their own learning data |

### 1.2 Non-Goals

- Admin/staff features (those live in CenterCare)
- Direct writes to source Firestore collections
- Tuition calculation, billing, or payment processing
- Voucher eligibility logic
- Attendance recording

---

## 2. Module Inventory

### 2.1 Authentication

| ID | Feature | Status |
|----|---------|--------|
| AUTH-01 | Parent login (email + password) | Implemented |
| AUTH-02 | Student login (tenantCode + studentCode + password) | Implemented |
| AUTH-03 | Google OAuth sign-in (parent only) | Implemented |
| AUTH-04 | Forgot password (email reset) | Implemented |
| AUTH-05 | Role-based route guard (`RequireLearningCareRole`) | Implemented |
| AUTH-06 | Auth persistence (browser local) | Implemented |
| AUTH-07 | Auto-redirect on authenticated visit | Implemented |

**Student email format**: `student.<tenantCode>.<studentCode>@learningcare.ivsacademy.edu.vn`

---

### 2.2 Parent Modules

| ID | Module | Route | Data Source | Status |
|----|--------|-------|-------------|--------|
| PAR-01 | Dashboard | `/parent/dashboard` | `familyStudentViews/{uid}/students` | Implemented |
| PAR-02 | Student List | `/parent/students` | `familyStudentViews/{uid}/students` | Implemented |
| PAR-03 | Learning Path | `/parent/learning-path` | `studentLearningPaths/{studentId}` | Implemented |
| PAR-04 | Schedule | `/parent/schedule` | `studentScheduleViews/{studentId}/sessions` | Implemented |
| PAR-05 | Attendance | `/parent/attendance` | `studentAttendanceSummaries/{studentId}` | Implemented |
| PAR-06 | Tuition | `/parent/tuition` | `familyStudentViews` (embedded `.tuition`) | Implemented |
| PAR-07 | Vouchers | `/parent/vouchers` | `voucherWallets` (where ownerUserId) | Implemented |
| PAR-08 | Rewards | `/parent/rewards` | None (static placeholder) | Placeholder |

---

### 2.3 Student Modules

| ID | Module | Route | Data Source | Status |
|----|--------|-------|-------------|--------|
| STU-01 | Dashboard | `/student/dashboard` | `studentSelfViews/{uid}` | Implemented |
| STU-02 | Learning Path | `/student/learning-path` | `studentLearningPaths/{studentId}` | Implemented |
| STU-03 | Schedule | `/student/schedule` | `studentScheduleViews/{studentId}/sessions` | Implemented |
| STU-04 | Goals | `/student/goals` | None (static placeholder) | Placeholder |
| STU-05 | Badges | `/student/badges` | None (static placeholder) | Placeholder |
| STU-06 | Rewards | `/student/rewards` | None (static placeholder) | Placeholder |

---

### 2.4 Shared Modules

| ID | Module | Route | Data Source | Status |
|----|--------|-------|-------------|--------|
| SHARED-01 | Notifications | `/notifications` | `familyNotifications/{uid}/items` | Implemented |
| SHARED-02 | Settings / Profile | `/settings` | Auth context | Implemented |
| SHARED-03 | Parent-Student Link Request | `/settings` (form) | `parentStudentLinkRequests` (CREATE) | Implemented |

---

## 3. Feature Details

### 3.1 Dashboard

#### Parent Dashboard (PAR-01)
- Multi-student selector (switch between linked children)
- Student hero card: name, code, class, teacher, progress %
- Metric grid: remaining sessions, attended sessions, voucher count, tuition status
- Quick action CTAs: learning path, schedule, attendance
- Renewal reminder (when sessions running low)
- Next session card (time, room, teacher)

#### Student Dashboard (STU-01)
- Student hero card: name, code, course, progress %
- Metric grid: remaining sessions, attended sessions, makeup sessions, next session
- Quick action CTAs: learning path, goals, badges
- Next session card
- Renewal reminder

---

### 3.2 Learning Path

Shared component used by both parent and student routes.

- Progress ring visualization (SVG)
- Current level display
- Milestone breakdown: completed / remaining / total
- Progress bar
- Teacher comment (if available)

**Firestore collection**: `studentLearningPaths/{studentId}`  
**Required fields**: studentId, currentLevel, progressPercent, completedMilestones, totalMilestones  
**Optional fields**: currentCourseId, currentEnrollmentId, nextSuggestedCourseId, lastTeacherComment

---

### 3.3 Schedule

Shared component used by both parent and student routes.

- Tab filter: Upcoming / Past
- Session list items with: date badge, subject/class, time range, teacher, room
- Attendance status badges (present/absent/late/excused)
- Cancelled session indicator

**Firestore collection**: `studentScheduleViews/{studentId}/sessions/{sessionId}`  
**Required fields**: sessionId, startTime  
**Optional fields**: className, subject, teacherName, roomName, endTime, date, status, attendanceStatus

---

### 3.4 Attendance

Parent-only module (student does not have `/student/attendance` route).

- Attendance rate card with progress bar
- Metric grid: present, late, absent, excused (with percentage hints)
- Info note about billing impact

**Firestore collection**: `studentAttendanceSummaries/{studentId}`  
**Required fields**: studentId, present, late, absent, excused, remainingSessions

---

### 3.5 Tuition Summary

Parent-only module (student does not have `/student/tuition` route).

- Per-student tuition card (multi-student support)
- Status badge (paid/unpaid/partial/overdue)
- Amount due (VND formatted)
- Due date
- Remaining sessions / total
- Overdue warning banner
- Re-enrollment reminder

**Data source**: Embedded `tuition` object in `familyStudentViews/{uid}/students/{studentId}`  
**Required fields**: tuition.status, tuition.amountDue  
**Optional fields**: tuition.dueDate, renewal.shouldRemind, renewal.suggestedCourseName

---

### 3.6 Vouchers

Parent-only module (student does not have `/student/vouchers` route).

- Filter tabs: All / Available / Used / Expired
- Voucher cards with: source badge, status badge, title, code, validity dates
- Source icons: campaign, referral, re_enrollment, gift

**Firestore collection**: `voucherWallets/{walletItemId}`  
**Required fields**: id, ownerUserId, studentId, campaignId, voucherCode, title, status, source  
**Optional fields**: validFrom, validTo

---

### 3.7 Notifications

Shared module (both parent and student).

- Notification list with unread indicator
- Type-based icons: learning, attendance, tuition, voucher, renewal, system
- Created-at timestamp (Vietnamese locale)
- Unread count in header

**Firestore collection**: `familyNotifications/{userId}/items/{notificationId}`  
**Required fields**: id, title, body, type, read  
**Optional fields**: createdAt

---

### 3.8 Settings / Profile

Shared module (both parent and student).

- Account info card: display name, email, role badge
- Parent-student link request form (parent only):
  - Student code input
  - Relationship selector (mother/father/guardian)
  - Phone last 4 digits input
  - Validation and success/error feedback
- Student view: info card explaining account is managed by IVS
- Zalo integration note

**Firestore operations**:
- READ: Auth context (custom claims)
- CREATE: `parentStudentLinkRequests/{requestId}`

---

### 3.9 Student List (Parent)

- List of all linked students
- Per-student: name, code, class, teacher, course, progress %
- Progress bar per student

**Firestore collection**: `familyStudentViews/{uid}/students`

---

### 3.10 Placeholders (No Data Connection)

#### Rewards (PAR-08, STU-06)
- Static cards: tích điểm, đổi quà, giới thiệu, bảng xếp hạng
- "Sắp ra mắt" notice
- **No Firestore collection**

#### Student Goals (STU-04)
- Static cards: mục tiêu tuần, mục tiêu tháng, tiến bộ, thử thách
- "Chưa có mục tiêu mới" notice
- **No Firestore collection**

#### Student Badges (STU-05)
- Static badge cards: Streak Master, Top Performer, Goal Crusher, Rising Star
- "Chưa có huy hiệu" notice
- **No Firestore collection**

---

## 4. Navigation Structure

### Parent Bottom Nav (7 items)

| Order | Label | Route |
|-------|-------|-------|
| 1 | Tổng quan | `/parent/dashboard` |
| 2 | Lịch học | `/parent/schedule` |
| 3 | Lộ trình | `/parent/learning-path` |
| 4 | Học phí | `/parent/tuition` |
| 5 | Voucher | `/parent/vouchers` |
| 6 | Thông báo | `/notifications` |
| 7 | Tài khoản | `/settings` |

### Student Bottom Nav (7 items)

| Order | Label | Route |
|-------|-------|-------|
| 1 | Tổng quan | `/student/dashboard` |
| 2 | Lịch học | `/student/schedule` |
| 3 | Lộ trình | `/student/learning-path` |
| 4 | Mục tiêu | `/student/goals` |
| 5 | Điểm thưởng | `/student/rewards` |
| 6 | Thông báo | `/notifications` |
| 7 | Tài khoản | `/settings` |

---

## 5. Data Contract Summary

### 5.1 Firestore Collections (Read Models)

| Collection | Path | Written By |
|------------|------|-----------|
| familyStudentViews | `{familyId}/students/{studentId}` | Cloud Functions |
| studentSelfViews | `{studentUserId}` | Cloud Functions |
| studentLearningPaths | `{studentId}` | Cloud Functions |
| studentAttendanceSummaries | `{studentId}` | Cloud Functions |
| studentScheduleViews | `{studentId}/sessions/{sessionId}` | Cloud Functions |
| voucherWallets | `{walletItemId}` | Cloud Functions |
| familyNotifications | `{userId}/items/{notificationId}` | Cloud Functions |
| parentStudentLinkRequests | `{requestId}` | LearningCare frontend (CREATE) |

### 5.2 Security Rules

- All LearningCare collections: `allow write: if false` (except parentStudentLinkRequests create)
- Role check: `request.auth.token.learningCareRole` or `request.auth.token.role`
- Parent access: uid match or familyId/familyIds claim match
- Student access: studentId in token match
- Multi-tenant isolation: `sourceTenantId` field on view documents

### 5.3 Sync Layer (CenterCare → LearningCare)

All writes to LearningCare collections are performed by Cloud Functions/Admin SDK using idempotent projectors:

```
onParentStudentLinkActivated  → families, familyStudentViews, studentSelfViews, student Firebase Auth
syncFamilyStudentView         → familyStudentViews/{familyId}/students/{studentId}
syncStudentSelfView           → studentSelfViews/{studentUserId}
syncStudentLearningPath       → studentLearningPaths/{studentId}
syncStudentAttendanceSummary  → studentAttendanceSummaries/{studentId}
syncVoucherWallet             → voucherWallets/{walletItemId}
syncFamilyNotifications       → familyNotifications/{userId}/items/{notificationId}
```

---

## 6. Non-Functional Requirements

| ID | Requirement | Status |
|----|-------------|--------|
| NFR-01 | Mobile-first responsive design | Implemented |
| NFR-02 | Works inside Zalo browser (PWA banner, mobile optimization) | Implemented |
| NFR-03 | Works as standalone web portal (no Zalo dependency) | Implemented |
| NFR-04 | Vietnamese language UI | Implemented |
| NFR-05 | Loading skeletons on all data-fetching pages | Implemented |
| NFR-06 | Error banners with retry (page reload) | Implemented |
| NFR-07 | Empty states for all modules | Implemented |
| NFR-08 | Firebase Hosting (production at learningcare.web.app) | Implemented |

---

## 7. Known Gaps & Future Work

### 7.1 Missing Student-Parity Routes

| Module | Parent Route | Student Route | Gap |
|--------|-------------|---------------|-----|
| Attendance | `/parent/attendance` | -- | Student cannot view own attendance summary |
| Tuition | `/parent/tuition` | -- | Student cannot view tuition status |
| Vouchers | `/parent/vouchers` | -- | Student cannot view own voucher wallet |
| Students List | `/parent/students` | -- | N/A (student is self) |

### 7.2 Placeholder Modules (No Data)

| Module | Needs Firestore Collection | Needs Sync Projector |
|--------|--------------------------|---------------------|
| Rewards | `studentRewardPoints/{studentId}` or similar | syncStudentRewards |
| Goals | `studentGoals/{studentId}/items/{goalId}` | syncStudentGoals |
| Badges | `studentBadges/{studentId}/items/{badgeId}` | syncStudentBadges |

### 7.3 Missing Modules (Not Built)

| Module | Description |
|--------|-------------|
| Support / Help | FAQ, contact support, help desk |
| Profile Edit | Display name, password change, notification preferences |
| Attendance Detail | Per-session attendance history (not just summary) |
| Notification Preferences | Opt-in/out for notification types |

### 7.4 Zalo Integration (Phase 2)

- ZNS template approval and deployment
- Deep link from Zalo OA menu
- Push notifications via ZNS
- Zalo Mini App (if needed)

---

## 8. Implementation File Map

| Module | Component File | Service Function | Type |
|--------|---------------|-----------------|------|
| Login | `src/pages/Login.tsx` | `firebase/auth.ts` | -- |
| Parent Dashboard | `src/pages/ParentDashboard.tsx` | `getParentStudentViews` | `LinkedStudentSummary` |
| Student Dashboard | `src/pages/StudentDashboard.tsx` | `getStudentSelfView` | `LinkedStudentSummary` |
| Student List | `src/pages/ParentStudents.tsx` | `getParentStudentViews` | `LinkedStudentSummary` |
| Learning Path | `src/pages/LearningPath.tsx` | `getStudentLearningPath` | `StudentLearningPath` |
| Schedule | `src/pages/Schedule.tsx` | `getStudentSchedule` | `ScheduleSession` |
| Attendance | `src/pages/Attendance.tsx` | `getAttendanceSummary` | `AttendanceSummary` |
| Tuition | `src/pages/TuitionSummary.tsx` | `getParentStudentViews` | `LinkedStudentSummary` |
| Vouchers | `src/pages/Vouchers.tsx` | `getVoucherWallet` | `VoucherWalletItem` |
| Notifications | `src/pages/Notifications.tsx` | `getFamilyNotifications` | `FamilyNotification` |
| Settings | `src/pages/Settings.tsx` | `requestParentStudentLink` | `ParentStudentLinkRequest` |
| Rewards | `src/pages/Rewards.tsx` | -- (static) | -- |
| Goals | `src/pages/StudentGoals.tsx` | -- (static) | -- |
| Badges | `src/pages/StudentBadges.tsx` | -- (static) | -- |
| Nav Shell | `src/components/PortalShell.tsx` | -- | -- |
| Auth Guard | `src/features/auth/RequireLearningCareRole.tsx` | -- | -- |
| Data Service | `src/services/familyDataService.ts` | All Firestore queries | -- |
| Types | `src/types/learningcare.ts` | -- | All interfaces |
