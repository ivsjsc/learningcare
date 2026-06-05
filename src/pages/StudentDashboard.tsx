import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  Clock,
  GraduationCap,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function StudentDashboard() {
  const { user } = useLearningCareAuth();
  const navigate = useNavigate();
  const [student, setStudent] = useState<LinkedStudentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getStudentSelfView(user.uid)
      .then(setStudent)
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
      <SparkPageHeader
        eyebrow="Học viên"
        title="Hôm nay học gì?"
        subtitle="Theo dõi mục tiêu, tiến độ và điểm thưởng cá nhân."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {student ? (
        <>
          {/* Student hero card */}
          <article className="student-card cheerful">
            <div>
              <span className="sc-code">{student.studentCode}</span>
              <h3>{student.studentName}</h3>
              <p className="sc-sub">
                Lớp: {student.className ?? 'Đang cập nhật'}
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
            />
            <MetricCard
              label="Đã học"
              value={student.remainingSessions?.usedSessions ?? '—'}
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Buổi nợ"
              value={student.remainingSessions?.debtSessions ?? 0}
              icon={<Clock size={16} />}
              variant="amber"
            />
            <MetricCard
              label="Chuyên cần"
              value={student.attendance?.total > 0
                ? `${Math.round(((student.attendance.present + student.attendance.late) / student.attendance.total) * 100)}%`
                : '—'}
              icon={<Calendar size={16} />}
              variant="emerald"
            />
          </div>

          {/* Quick actions */}
          <div className="spark-cta-row">
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/student/learning-path')}
              type="button"
            >
              <GraduationCap size={15} />
              Lộ trình học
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
              onClick={() => navigate('/student/badges')}
              type="button"
            >
              <Trophy size={15} />
              Huy hiệu
            </button>
          </div>

          {/* Schedule info */}
          {student.schedule && (
            <div className="spark-card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 'var(--r-sm)',
                background: 'var(--c-success-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
              }}>
                <Calendar size={20} color="var(--c-success)" />
              </div>
              <div>
                <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', fontWeight: 600 }}>Lịch học</p>
                <p style={{ fontWeight: 600, color: 'var(--c-text)' }}>
                  {student.schedule.className ?? 'Đang cập nhật'}
                </p>
                {student.schedule.scheduleDetails && (
                  <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)' }}>
                    {student.schedule.scheduleDetails}
                    {student.schedule.teacherName ? ` · GV: ${student.schedule.teacherName}` : ''}
                  </p>
                )}
              </div>
            </div>
          )}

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
