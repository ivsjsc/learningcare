import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CreditCard,
  GraduationCap,
  Ticket,
  Users,
} from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { DashboardCmsHeader } from '../components/DashboardCmsHeader';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getCmsDashboardContent, getParentStudentViews } from '../services/familyDataService';
import { formatScheduleLabel } from '../utils/scheduleUtils';
import type { CmsDashboardContent, LinkedStudentSummary } from '../types/learningcare';

export function ParentDashboard() {
  const { user } = useLearningCareAuth();
  const navigate = useNavigate();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [cmsContent, setCmsContent] = useState<CmsDashboardContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      getParentStudentViews(user.uid),
      getCmsDashboardContent().catch(() => null),
    ])
      .then(([result, dashboardContent]) => {
        setStudents(result);
        setCmsContent(dashboardContent);
        if (result[0] && !selectedId) setSelectedId(result[0].studentId);
        setLoading(false);
      })
      .catch(() => {
        setError('Không thể tải dữ liệu học viên. Vui lòng thử lại.');
        setLoading(false);
      });
  }, [user]);

  const student = students.find((s) => s.studentId === selectedId) ?? students[0];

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
        eyebrow="Phụ huynh"
        fallbackTitle="Tổng quan gia đình"
        fallbackSubtitle="Theo dõi hành trình học tập, lịch học và học phí của con em bạn."
        content={cmsContent}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {student ? (
        <>
          {/* Multi-student selector */}
          <StudentSelector
            students={students}
            selectedId={student.studentId}
            onSelect={setSelectedId}
          />

          {/* Student hero card */}
          <article className="student-card">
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
              onClick={() => navigate('/parent/attendance')}
            />
            <MetricCard
              label="Đã sử dụng"
              value={student.remainingSessions?.usedSessions ?? '—'}
              hint="Có mặt + đi trễ + vắng không phép"
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Voucher"
              value={student.vouchers?.available ? (student.vouchers.items?.length ?? 0) : 0}
              icon={<Ticket size={16} />}
              variant="amber"
              onClick={() => navigate('/parent/vouchers')}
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
              onClick={() => navigate('/parent/tuition')}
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

          {/* Quick action CTAs */}
          <div className="spark-cta-row">
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/parent/learning-path')}
              type="button"
            >
              <GraduationCap size={15} />
              Lộ trình
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/parent/attendance')}
              type="button"
            >
              <BookOpen size={15} />
              Điểm danh
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/parent/vouchers')}
              type="button"
            >
              <Ticket size={15} />
              Voucher
            </button>
            {students.length > 1 && (
              <button
                className="spark-btn spark-btn-secondary spark-btn-sm"
                onClick={() => navigate('/parent/students')}
                type="button"
              >
                <Users size={15} />
                Học viên ({students.length})
              </button>
            )}
          </div>

          {/* Renewal reminder */}
          {student.remainingSessions?.remainingSessions != null
            && student.remainingSessions.remainingSessions <= 3
            && student.remainingSessions.remainingSessions > 0 && (
            <div className="spark-announcement" style={{ borderLeft: '3px solid var(--c-warning)' }}>
              <span className="ann-type" style={{ color: 'var(--c-warning)' }}>Nhắc nhở</span>
              <h4>Sắp hết buổi học</h4>
              <p>
                Học viên còn {student.remainingSessions.remainingSessions} buổi.
                Vui lòng liên hệ trung tâm để tái ghi danh.
              </p>
            </div>
          )}
        </>
      ) : (
        <SparkEmptyState
          icon={<AlertCircle size={28} color="var(--c-primary)" />}
          title="Chưa có học viên liên kết"
          description="Vào Tài khoản để gửi yêu cầu liên kết bằng mã học viên và 4 số cuối SĐT đã đăng ký tại trung tâm."
          action={
            <button
              className="spark-btn spark-btn-primary spark-btn-sm"
              onClick={() => navigate('/settings')}
              type="button"
            >
              Liên kết học viên
            </button>
          }
        />
      )}
    </section>
  );
}
