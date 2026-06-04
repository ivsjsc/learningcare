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
import { SparkProgressRing } from '../components/SparkProgressRing';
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
          {/* Student hero card — cheerful green */}
          <article className="student-card cheerful">
            <div>
              <span className="sc-code">{student.studentCode}</span>
              <h3>{student.studentName}</h3>
              <p className="sc-sub">
                Khóa: {student.courseName ?? 'Đang cập nhật'}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="sc-percent">{student.progressPercent}%</span>
              <p className="hero-label" style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: 4 }}>
                tiến độ
              </p>
            </div>
          </article>

          {/* Metric grid */}
          <div className="metric-grid">
            <MetricCard
              label="Buổi còn lại"
              value={student.remainingSessions}
              hint={`Tổng ${student.totalSessions} buổi`}
              icon={<Calendar size={16} />}
              variant="blue"
            />
            <MetricCard
              label="Đã học"
              value={student.countedSessions}
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Buổi học bù"
              value={student.makeupSessions}
              icon={<Clock size={16} />}
              variant="amber"
            />
            <MetricCard
              label="Lịch kế tiếp"
              value={student.nextSession?.startTime ?? '—'}
              hint={student.nextSession?.roomName}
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

          {/* Next session card */}
          {student.nextSession && (
            <div className="spark-card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 'var(--r-sm)',
                background: 'var(--c-success-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
              }}>
                <Calendar size={20} color="var(--c-success)" />
              </div>
              <div>
                <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', fontWeight: 600 }}>Buổi học kế tiếp</p>
                <p style={{ fontWeight: 600, color: 'var(--c-text)' }}>{student.nextSession.startTime}</p>
                {student.nextSession.roomName && (
                  <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)' }}>
                    Phòng: {student.nextSession.roomName}
                    {student.nextSession.teacherName ? ` · GV: ${student.nextSession.teacherName}` : ''}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Renewal reminder */}
          {student.renewal?.shouldRemind && (
            <div className="spark-announcement" style={{ borderLeft: '3px solid var(--c-warning)' }}>
              <span className="ann-type" style={{ color: 'var(--c-warning)' }}>Nhắc nhở</span>
              <h4>Sắp hết buổi học</h4>
              <p>
                {student.renewal.reason ?? `Còn ${student.remainingSessions} buổi. Hãy nhắc phụ huynh liên hệ trung tâm nhé!`}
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
