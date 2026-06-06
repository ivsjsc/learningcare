import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Calendar,
  CheckCircle,
  CreditCard,
  Gift,
  GraduationCap,
  Settings,
  Target,
  Trophy,
} from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import {
  getStudentSelfView,
  getStudentRewardPoints,
  getParentStudentViews,
} from '../services/familyDataService';
import type { LinkedStudentSummary, StudentRewardPoints } from '../types/learningcare';

interface FeatureCard {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  route: string;
  preview?: string;
  badge?: string;
}

interface FeatureGroup {
  title: string;
  features: FeatureCard[];
}

export function StudentFeatures() {
  const { user, role } = useLearningCareAuth();
  const navigate = useNavigate();
  const [student, setStudent] = useState<LinkedStudentSummary | null>(null);
  const [rewards, setRewards] = useState<StudentRewardPoints | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const loadData = async () => {
      try {
        let studentId: string | null = null;

        // Load student view based on role
        if (role === 'STUDENT') {
          const view = await getStudentSelfView(user.uid);
          studentId = view?.studentId || null;
          setStudent(view);
        } else {
          // Parent role - use first linked student
          const views = await getParentStudentViews(user.uid);
          studentId = views[0]?.studentId || null;
          setStudent(views[0] || null);
        }

        // Load reward points if we have a student
        if (studentId) {
          const pointsData = await getStudentRewardPoints(studentId);
          setRewards(pointsData);
        }
      } catch {
        setError('Không thể tải dữ liệu. Vui lòng thử lại.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [user, role]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  if (error) {
    return (
      <section className="page-stack">
        <SparkPageHeader
          eyebrow="HỌC VIÊN"
          title="Tính năng học viên"
          subtitle="Truy cập nhanh lịch học, điểm danh, học phí, lộ trình và điểm thưởng."
        />
        <SparkEmptyState
          icon={<Settings size={28} />}
          title="Lỗi tải dữ liệu"
          description={error}
        />
      </section>
    );
  }

  // Build feature groups with real data previews
  const featureGroups: FeatureGroup[] = [
    {
      title: 'Học tập',
      features: [
        {
          id: 'schedule',
          title: 'Lịch học',
          description: 'Xem lịch học và phòng học',
          icon: <Calendar size={22} />,
          route: '/student/schedule',
          preview: student?.schedule
            ? formatSchedulePreview(student.schedule)
            : undefined,
        },
        {
          id: 'attendance',
          title: 'Điểm danh',
          description: 'Theo dõi chuyên cần',
          icon: <CheckCircle size={22} />,
          route: '/student/attendance',
          preview: student?.attendance?.total
            ? `${student.attendance.total} buổi đã ghi nhận`
            : undefined,
        },
        {
          id: 'learning-path',
          title: 'Lộ trình',
          description: 'Theo dõi tiến độ học tập',
          icon: <GraduationCap size={22} />,
          route: '/student/learning-path',
          preview: student?.summary?.activeClassCount
            ? `${student.summary.activeClassCount} lớp đang học`
            : undefined,
        },
        {
          id: 'goals',
          title: 'Mục tiêu',
          description: 'Mục tiêu học tập cá nhân',
          icon: <Target size={22} />,
          route: '/student/goals',
        },
      ],
    },
    {
      title: 'Tài chính',
      features: [
        {
          id: 'tuition',
          title: 'Tài chính học tập',
          description: 'Học phí, công nợ, lịch sử thanh toán',
          icon: <CreditCard size={22} />,
          route: '/student/tuition',
          preview: student?.tuition
            ? formatTuitionPreview(student.tuition)
            : undefined,
        },
        {
          id: 'vouchers',
          title: 'Voucher',
          description: 'Ưu đãi và mã khuyến học',
          icon: <Gift size={22} />,
          route: '/student/vouchers',
          badge: student?.vouchers?.items?.length
            ? `${student.vouchers.items.length} voucher`
            : undefined,
        },
      ],
    },
    {
      title: 'Thành tích',
      features: [
        {
          id: 'rewards',
          title: 'Điểm thưởng',
          description: 'Điểm tích lũy từ quá trình học',
          icon: <Trophy size={22} />,
          route: '/student/rewards',
          preview: rewards?.totalPoints !== undefined
            ? rewards.totalPoints > 0
              ? `${rewards.totalPoints} điểm`
              : 'Chưa có dữ liệu tích điểm'
            : undefined,
        },
        {
          id: 'badges',
          title: 'Huy hiệu',
          description: 'Thành tích và huy hiệu học tập',
          icon: <Award size={22} />,
          route: '/student/badges',
        },
      ],
    },
    {
      title: 'Hỗ trợ',
      features: [
        {
          id: 'notifications',
          title: 'Thông báo',
          description: 'Tin tức và thông báo từ trung tâm',
          icon: <Bell size={22} />,
          route: '/notifications',
        },
        {
          id: 'settings',
          title: 'Tài khoản',
          description: 'Cài đặt và thông tin cá nhân',
          icon: <Settings size={22} />,
          route: '/settings',
        },
      ],
    },
  ];

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="HỌC VIÊN"
        title="Tính năng học viên"
        subtitle="Truy cập nhanh lịch học, điểm danh, học phí, lộ trình và điểm thưởng."
      />

      {/* Student hero card */}
      {student && (
        <article className="student-card cheerful">
          <div>
            <span className="sc-code">{student.studentCode}</span>
            <h3>{student.studentName}</h3>
            <p className="sc-sub">{student.className ?? 'Đang cập nhật lớp'}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="sc-percent">
              {student.remainingSessions?.remainingSessions ?? '—'}
            </span>
            <p
              className="hero-label"
              style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: 4 }}
            >
              buổi còn lại
            </p>
          </div>
        </article>
      )}

      {/* Feature groups */}
      {featureGroups.map((group) => (
        <div key={group.title}>
          <h3
            style={{
              fontSize: '0.85rem',
              fontWeight: 700,
              color: 'var(--c-text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              margin: '24px 0 12px',
            }}
          >
            {group.title}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {group.features.map((feature) => (
              <FeatureCardItem key={feature.id} feature={feature} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

/**
 * Feature card component with icon, title, description, preview, and navigation
 */
function FeatureCardItem({ feature }: { feature: FeatureCard }) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => navigate(feature.route)}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '14px',
        padding: '16px',
        background: 'var(--c-surface-1)',
        border: '1px solid var(--c-border)',
        borderRadius: '12px',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
        transition: 'all 0.2s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'var(--c-surface-2)';
        e.currentTarget.style.borderColor = 'var(--c-primary)';
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'var(--c-surface-1)';
        e.currentTarget.style.borderColor = 'var(--c-border)';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Icon */}
      <div
        style={{
          width: '44px',
          height: '44px',
          borderRadius: '10px',
          background: 'var(--c-primary-bg)',
          display: 'grid',
          placeItems: 'center',
          flexShrink: 0,
          color: 'var(--c-primary)',
        }}
      >
        {feature.icon}
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '4px',
          }}
        >
          <h4
            style={{
              fontSize: '0.95rem',
              fontWeight: 600,
              color: 'var(--c-text)',
              margin: 0,
            }}
          >
            {feature.title}
          </h4>
          {feature.badge && (
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '12px',
                background: 'var(--c-primary-bg)',
                color: 'var(--c-primary)',
                flexShrink: 0,
              }}
            >
              {feature.badge}
            </span>
          )}
        </div>
        <p
          style={{
            fontSize: '0.82rem',
            color: 'var(--c-text-muted)',
            margin: '0 0 6px',
            lineHeight: 1.4,
          }}
        >
          {feature.description}
        </p>
        {feature.preview && (
          <p
            style={{
              fontSize: '0.78rem',
              color: 'var(--c-text)',
              fontWeight: 500,
              margin: 0,
              opacity: 0.85,
            }}
          >
            {feature.preview}
          </p>
        )}
      </div>

      {/* Chevron */}
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        style={{ flexShrink: 0, opacity: 0.4, marginTop: '14px' }}
      >
        <path
          d="M6 3l5 5-5 5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/**
 * Format schedule preview from schedule data
 */
function formatSchedulePreview(schedule: any): string {
  try {
    // If schedule is an array of sessions
    if (Array.isArray(schedule) && schedule.length > 0) {
      const days = new Set<string>();
      schedule.forEach((session: any) => {
        if (session.dayOfWeek) days.add(session.dayOfWeek);
      });
      if (days.size > 0) {
        return Array.from(days).slice(0, 3).join(', ');
      }
    }

    // If schedule is an object with days
    if (typeof schedule === 'object' && !Array.isArray(schedule)) {
      const days = Object.keys(schedule);
      if (days.length > 0) {
        return days.slice(0, 3).join(', ');
      }
    }

    return 'Xem chi tiết lịch học';
  } catch {
    return 'Xem chi tiết lịch học';
  }
}

/**
 * Format tuition preview from tuition data
 */
function formatTuitionPreview(tuition: any): string {
  try {
    if (!tuition) return 'Chưa có dữ liệu học phí';

    const status = tuition.status || 'unknown';
    const amountDue = tuition.amountDue ?? 0;

    if (status === 'paid' || amountDue === 0) {
      return 'Đã thanh toán';
    }

    if (status === 'partial') {
      return `Còn lại: ${formatCurrency(amountDue)}`;
    }

    if (status === 'unpaid' || status === 'overdue') {
      return `Chưa thanh toán: ${formatCurrency(amountDue)}`;
    }

    return 'Xem chi tiết học phí';
  } catch {
    return 'Xem chi tiết học phí';
  }
}

/**
 * Format currency to Vietnamese Dong
 */
function formatCurrency(amount: number): string {
  if (amount === 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    minimumFractionDigits: 0,
  }).format(amount);
}
