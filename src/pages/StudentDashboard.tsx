import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckCircle,
  Clock,
  CreditCard,
  GraduationCap,
  LayoutGrid,
  Star,
  Target,
  Ticket,
  Trophy,
} from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { DashboardCmsHeader } from '../components/DashboardCmsHeader';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getCmsDashboardContent, getStudentSelfView } from '../services/familyDataService';
import { formatScheduleLabel } from '../utils/scheduleUtils';
import type { CmsDashboardContent, LinkedStudentSummary } from '../types/learningcare';

export function StudentDashboard() {
  const { user } = useLearningCareAuth();
  const navigate = useNavigate();
  const [student, setStudent] = useState<LinkedStudentSummary | null>(null);
  const [cmsContent, setCmsContent] = useState<CmsDashboardContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      getStudentSelfView(user.uid),
      getCmsDashboardContent().catch(() => null),
    ])
      .then(([studentView, dashboardContent]) => {
        setStudent(studentView);
        setCmsContent(dashboardContent);
      })
      .catch(() => {
        setError('Không thể tải hồ sơ học viên. Vui lòng thử lại.');
      })
      .finally(() => setLoading(false));
  }, [user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  return (
    <section className="page-stack">
      <DashboardCmsHeader
        eyebrow="Học viên"
        fallbackTitle="Tổng quan học tập"
        fallbackSubtitle="Theo dõi mục tiêu, tiến độ và lịch học của bạn."
        content={cmsContent}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {student ? (
        <>
          {/* Student hero card */}
          <article className="student-card cheerful">
            <div>
              <h3>{student.studentName}</h3>
              <span className="sc-code">Mã HV: {student.studentCode ?? student.studentId}</span>
              <p className="sc-sub">
                {student.className ?? 'Đang cập nhật lớp'}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="sc-percent">
                {student.remainingSessions?.remainingSessions ?? '—'}
              </span>
              <p className="hero-label" style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: 4 }}>
                buổi còn lại
              </p>
            </div>
          </article>

          {/* View all features CTA */}
          <button
            className="spark-btn spark-btn-primary"
            onClick={() => navigate('/student/features')}
            type="button"
            style={{
              width: '100%',
              justifyContent: 'center',
              padding: '14px 20px',
              fontSize: '0.95rem',
              fontWeight: 600,
              marginBottom: '8px',
            }}
          >
            <LayoutGrid size={18} />
            Xem tất cả tính năng
          </button>

          {/* Metric grid */}
          <div className="metric-grid">
            <MetricCard
              label="Buổi còn lại"
              value={student.remainingSessions?.remainingSessions ?? '—'}
              hint={student.remainingSessions?.sessionsCount != null
                ? `Tổng ${student.remainingSessions.sessionsCount} buổi`
                : undefined}
              icon={<Calendar size={16} />}
              variant="blue"
            />
            <MetricCard
              label="Đã sử dụng"
              value={student.remainingSessions?.usedSessions ?? '—'}
              hint="Có mặt + đi trễ + vắng không phép"
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Chuyên cần"
              value={student.attendance?.total > 0
                ? `${Math.round(((student.attendance.present + student.attendance.late) / student.attendance.total) * 100)}%`
                : '—'}
              icon={<CheckCircle size={16} />}
              variant="emerald"
            />
            <MetricCard
              label="Học phí"
              value={student.tuition?.status === 'paid' ? 'Đã thanh toán'
                : student.tuition?.status === 'unpaid' ? 'Chưa thanh toán'
                : student.tuition?.status === 'partial' ? 'Thanh toán một phần'
                : student.tuition?.status === 'overdue' ? 'Quá hạn'
                : '—'}
              hint={student.tuition?.estimatedRenewalDate
                ? `Gia hạn: ${new Date(student.tuition.estimatedRenewalDate).toLocaleDateString('vi-VN')}`
                : undefined}
              icon={<CreditCard size={16} />}
              variant={student.tuition?.status === 'overdue' ? 'rose' : 'emerald'}
              onClick={() => navigate('/student/tuition')}
            />
          </div>

          {/* Schedule card — prominent */}
          {student.schedule ? (
            <div className="spark-card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 48, height: 48, borderRadius: 'var(--r-md)',
                background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
              }}>
                <Calendar size={22} color="var(--c-primary)" />
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Lịch học
                </p>
                <p style={{ fontWeight: 700, color: 'var(--c-text)', fontSize: '1rem' }}>
                  {student.schedule.className ?? 'Đang cập nhật'}
                </p>
                {(() => {
                  const label = formatScheduleLabel(student.schedule.scheduleDetails);
                  if (!label) return null;
                  return (
                    <p style={{ fontSize: '0.88rem', color: 'var(--c-primary)', marginTop: 4, fontWeight: 600 }}>
                      {label}
                    </p>
                  );
                })()}
                {student.schedule.teacherName && (
                  <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 2 }}>
                    GV: {student.schedule.teacherName}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="spark-card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 48, height: 48, borderRadius: 'var(--r-md)',
                background: 'var(--c-surface-3)', display: 'grid', placeItems: 'center', flexShrink: 0,
              }}>
                <Calendar size={22} color="var(--c-text-subtle)" />
              </div>
              <div>
                <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Lịch học
                </p>
                <p style={{ fontSize: '0.88rem', color: 'var(--c-text-muted)' }}>
                  Chưa có lịch học — trung tâm sẽ cập nhật.
                </p>
              </div>
            </div>
          )}

          {/* Quick actions */}
          <div className="spark-cta-row">
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/attendance')}
              type="button"
            >
              <CheckCircle size={15} />
              Điểm danh
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/schedule')}
              type="button"
            >
              <Calendar size={15} />
              Lịch học
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/tuition')}
              type="button"
            >
              <CreditCard size={15} />
              Học phí
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/goals')}
              type="button"
            >
              <Target size={15} />
              Mục tiêu
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/rewards')}
              type="button"
            >
              <Trophy size={15} />
              Điểm thưởng
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/vouchers')}
              type="button"
            >
              <Ticket size={15} />
              Voucher
            </button>
          </div>

          {/* Renewal reminder */}
          {student.remainingSessions?.remainingSessions != null
            && student.remainingSessions.remainingSessions <= 3
            && student.remainingSessions.remainingSessions > 0 && (
            <div className="spark-announcement" style={{ borderLeft: '3px solid var(--c-warning)' }}>
              <span className="ann-type" style={{ color: 'var(--c-warning)' }}>Nhắc nhở</span>
              <h4>Sắp hết buổi học</h4>
              <p>
                Còn {student.remainingSessions.remainingSessions} buổi.
                Hãy nhắc phụ huynh liên hệ trung tâm nhé!
              </p>
            </div>
          )}
        </>
      ) : (
        <SparkEmptyState
          icon={<Star size={28} color="var(--c-success)" />}
          iconBg="var(--c-success-bg)"
          title="Hồ sơ chưa sẵn sàng"
          description="Vui lòng liên hệ IVS Academy để kích hoạt tài khoản học viên LearningCare."
        />
      )}
    </section>
  );
}
