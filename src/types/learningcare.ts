export type LearningCareRole = 'PARENT' | 'STUDENT';

export interface LinkedStudentSummary {
  studentId: string;
  studentCode: string;
  studentName: string;
  currentClassName?: string;
  teacherName?: string;
  courseName?: string;
  progressPercent: number;
  totalSessions: number;
  countedSessions: number;
  remainingSessions: number;
  makeupSessions: number;
  nextSession?: {
    startTime: string;
    roomName?: string;
    teacherName?: string;
  };
  tuition?: {
    status: 'paid' | 'partial' | 'unpaid' | 'overdue';
    amountDue: number;
    dueDate?: string;
  };
  renewal?: {
    shouldRemind: boolean;
    reason?: string;
    suggestedCourseName?: string;
  };
  vouchers?: {
    availableCount: number;
    bestVoucherTitle?: string;
  };
}

export interface StudentLearningPath {
  studentId: string;
  currentLevel: string;
  currentCourseId?: string;
  currentEnrollmentId?: string;
  progressPercent: number;
  completedMilestones: number;
  totalMilestones: number;
  nextSuggestedCourseId?: string;
  lastTeacherComment?: string;
}

export interface AttendanceSummary {
  studentId: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  remainingSessions: number;
}

export interface VoucherWalletItem {
  id: string;
  ownerUserId: string;
  studentId: string;
  campaignId: string;
  voucherCode: string;
  title: string;
  status: 'available' | 'reserved' | 'used' | 'expired';
  validFrom?: string;
  validTo?: string;
  source: 'campaign' | 'referral' | 're_enrollment' | 'gift';
}

export interface FamilyNotification {
  id: string;
  title: string;
  body: string;
  type: 'learning' | 'attendance' | 'tuition' | 'voucher' | 'renewal' | 'system';
  createdAt?: string;
  read: boolean;
}

export interface ScheduleSession {
  id: string;
  sessionId: string;
  className?: string;
  subject?: string;
  teacherName?: string;
  roomName?: string;
  startTime: string;
  endTime?: string;
  date?: string;
  status?: 'scheduled' | 'completed' | 'cancelled' | 'no_show';
  attendanceStatus?: 'present' | 'absent' | 'late' | 'excused';
}

export interface ParentStudentLinkRequest {
  studentCode: string;
  relationship: 'mother' | 'father' | 'guardian';
  phoneLast4: string;
}
