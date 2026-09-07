export type LearningCareRole = 'PARENT' | 'STUDENT';

export interface CmsDashboardContent {
  id?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  primaryCtaLabel?: string;
  primaryCtaUrl?: string;
  secondaryCtaLabel?: string;
  secondaryCtaUrl?: string;
  dashboardNoticeTitle?: string;
  dashboardNoticeBody?: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

// ─── Dashboard projection (matches backend buildLearningCareStudentProjection) ───

export interface LinkedStudentSummary {
  // Top-level identity
  studentId: string;
  studentCode: string | null;
  studentName: string | null;
  className: string | null;
  classId: string | null;
  status: string | null;

  // Nested sections (matching backend projection)
  schedule: ScheduleSection | null;
  tuition: TuitionSection | null;
  remainingSessions: RemainingSessionsSection | null;
  attendance: AttendanceSection;
  vouchers: VoucherSection;
  teacherNotes: TeacherNotesSection;

  // Multi-class
  classes: ClassEntry[];
  summary: DashboardSummary;

  // Enhanced tuition data (from backend projection)
  tuitionSummary: LearningCareTuitionSummary | null;
  recentInvoices: LearningCareInvoiceRecord[];
  recentPayments: LearningCarePaymentRecord[];

  // Metadata
  permissions: Record<string, unknown> | null;
  sourceTenantId: string;
  contractVersion?: 'centercare.learning.v1';
  sourceMode?: 'cloud';
  multiClassWarning: string | null;
  projectionSyncedAt: string;
  updatedAt: unknown;
}

export interface ScheduleSection {
  classId: string | null;
  className: string | null;
  teacherId?: string | null;
  teacherName: string | null;
  scheduleDetails: string | null;
  weekdayConvention?: 'vi-day-number-v1';
  roomId?: string | null;
  room: string | null;
  campusId?: string | null;
  status: string | null;
  enrollmentStatus: string | null;
}

export interface TuitionSection {
  month: string | null;
  year: string | null;
  status: string | null;
  sessionsCount: number;
  ratePerSession: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  startDate: string | null;
  registrationDate: string | null;
  estimatedRenewalDate: string | null;
  paidAt: string | null;
  invoiceCode: string | null;
  missingPriceWarning?: string;
  scope?: string | null;
}

export interface RemainingSessionsSection {
  sessionsCount: number;
  remainingSessions: number | null;
  usedSessions: number | null;
  attendedSessions?: number | null;
  absentSessions?: number | null;
  excusedSessions?: number | null;
  entitlementCount?: number | null;
  debtSessions: number | null;
  estimatedRenewalDate: string | null;
  syncedAt: string | null;
  scope?: string | null;
}

export interface AttendanceSection {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  recent: AttendanceRecord[];
}

export interface AttendanceRecord {
  date: string | null;
  sessionId: string | null;
  classId: string | null;
  status: string | null;
  note: string | null;
}

export interface VoucherSection {
  items: VoucherItem[];
  available: boolean;
}

export interface VoucherItem {
  id?: string;
  title?: string;
  code?: string;
  status?: string;
  source?: string;
  validFrom?: string;
  validTo?: string;
}

export interface TeacherNotesSection {
  items: TeacherNote[];
  available: boolean;
}

export interface TeacherNote {
  classId: string | null;
  teacherName: string | null;
  score: number | null;
  comment: string | null;
  updatedAt: string | null;
}

export interface ClassEntry {
  classId: string;
  className: string | null;
  status: string | null;
  enrollmentStatus: string | null;
  teacher: string | null;
  schedule: ScheduleSection | null;
  tuition: TuitionSection | null;
  remainingSessions: RemainingSessionsSection | null;
  attendance: AttendanceSection;
  teacherNotes: TeacherNotesSection;
  warnings: string[];
}

export interface DashboardSummary {
  activeClassCount: number;
  hasMultipleActiveClasses: boolean;
  totalRemainingSessions: number | null;
  unpaidTuitionCount: number;
  hasMissingTuitionPrice: boolean;
  hasMissingSchedule: boolean;
}

// ─── Enhanced Tuition Data (from backend projection) ───

export interface LearningCareTuitionSummary {
  totalRecords: number;
  totalAmount: number;
  totalPaid: number;
  totalRemaining: number;
  overdueAmount: number;
  unpaidCount: number;
  partialCount: number;
  overdueCount: number;
  paidCount: number;
  oldestUnpaid: string | null;
  latestPayment: string | null;
  currency: string;
  latestInvoiceId: string | null;
  latestInvoiceCode: string | null;
  latestDueDate: string | null;
  updatedAt: string | null;
}

export interface LearningCareInvoiceRecord {
  id: string | null;
  invoiceCode: string | null;
  title: string | null;
  billingPeriod: string | null;
  month: number | null;
  year: number | null;
  status: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  issuedAt: string | null;
  registrationDate: string | null;
  paidAt: string | null;
  className: string | null;
  classId: string | null;
  sessionsCount: number;
  ratePerSession: number;
  createdAt: string | null;
}

export interface LearningCarePaymentRecord {
  paymentId: string | null;
  tuitionId: string | null;
  invoiceId: string | null;
  invoiceCode: string | null;
  receiptCode: string | null;
  paidAt: string | null;
  amount: number;
  paidAmount: number;
  totalAmount: number;
  method: string | null;
  paymentMethod: string | null;
  month: number | null;
  year: number | null;
  className: string | null;
  classId: string | null;
  status: string | null;
}

// ─── CMS content ───

export interface CmsAnnouncement {
  id: string;
  title: string;
  body?: string;
  content?: string;
  type?: string;
  isActive?: boolean;
  publishAt?: string;
  expireAt?: string;
  startAt?: string;
  endAt?: string;
  audience?: string | string[];
  isPinned?: boolean;
  createdAt?: unknown;
}

// ─── Notification Core Types ───

export type NotificationEventType =
  | 'TUITION_DUE'
  | 'TUITION_PAID'
  | 'TUITION_OVERDUE'
  | 'ATTENDANCE_ABSENT'
  | 'ATTENDANCE_PRESENT'
  | 'ATTENDANCE_LATE'
  | 'SCHEDULE_CHANGED'
  | 'CLASS_REMINDER'
  | 'CMS_ANNOUNCEMENT'
  | 'ACCOUNT_ACTIVATED';

export type NotificationChannel = 'inApp' | 'zalo';

export type NotificationDeliveryStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'opted_out'
  | 'skipped';

export interface NotificationEvent {
  eventId: string;
  userId: string; // parent or student Firebase UID
  studentId: string;
  eventType: NotificationEventType;
  idempotencyKey: string; // e.g., "TUITION_DUE_{studentId}_{month}_{year}"
  priority: 'low' | 'normal' | 'high' | 'urgent';
  templateKey: string; // maps to Zalo template + inApp message
  templateData: Record<string, string | number | boolean>;
  metadata?: Record<string, unknown>;
  createdAt: string;
  sourceTenantId: string;
}

export interface NotificationDelivery {
  deliveryId: string;
  eventId: string;
  userId: string;
  channel: NotificationChannel;
  status: NotificationDeliveryStatus;
  providerMessageId?: string; // Zalo message ID or internal ID
  errorCode?: string;
  errorMessage?: string;
  attemptCount: number;
  nextRetryAt?: string;
  sentAt?: string;
  createdAt: string;
}

export interface NotificationPreferences {
  userId: string;
  channels: {
    inApp: boolean;
    zalo: boolean;
  };
  eventTypes: Record<NotificationEventType, boolean>; // true = enabled
  updatedAt: string;
}

export interface ZaloUserLink {
  linkId: string; // Firebase UID
  firebaseUid: string;
  zaloUserId?: string; // Zalo user ID (idByOA)
  zaloPhoneHash?: string; // SHA256 hash of phone for ZBS/ZNS
  followStatus: 'following' | 'unfollowed' | 'unknown';
  linkedAt: string;
  lastVerifiedAt?: string;
}

// ─── Notifications (legacy - familyNotifications subcollection) ───

export interface FamilyNotification {
  id: string;
  title: string;
  body: string;
  type: 'learning' | 'attendance' | 'tuition' | 'voucher' | 'renewal' | 'system';
  createdAt?: string;
  read: boolean;
}

// ─── Parent-Student Link Request ───

export interface ParentStudentLinkRequest {
  tenantCode: string;
  studentCode: string;
  relationship: 'mother' | 'father' | 'guardian';
  phoneLast4: string;
}

// ─── Goals / Badges / Rewards (real data from CenterCare projectors) ───

export interface StudentGoal {
  goalId: string;
  studentId: string;
  classId: string | null;
  title: string;
  description: string | null;
  score: number | null;
  status: 'achieved' | 'in_progress' | 'not_started';
  sourceTenantId: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StudentBadge {
  badgeId: string;
  studentId: string;
  title: string;
  description: string | null;
  category: 'attendance' | 'milestone';
  earned: boolean;
  earnedAt: string | null;
  sourceTenantId: string;
}

export interface StudentRewardPoints {
  studentId: string;
  totalPoints: number;
  totalPresent: number;
  totalLate: number;
  totalAbsent: number;
  entries: RewardPointEntry[];
  sourceTenantId: string;
  updatedAt: string;
}

export interface RewardPointEntry {
  date: string | null;
  classId: string | null;
  status: string;
  points: number;
}
