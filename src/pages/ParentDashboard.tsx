import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CreditCard,
  GraduationCap,
  Ticket,
} from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

const TUITION_STATUS_LABEL: Record<string, string> = {
  paid: 'Đã thanh toán',
  unpaid: 'Chưa thanh toán',
  partial: 'Thanh toán một phần',
  overdue: 'Quá hạn',
};

const TUITION_BADGE: Record<string, string> = {
  paid: 'badge-emerald',
  unpaid: 'badge-amber',
  partial: 'badge-amber',
  overdue: 'badge-rose',
};

export function ParentDashboard() {
  const { user } = useLearningCareAuth();
  const navigate = useNavigate();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getParentStudentViews(user.uid)
      .then((result) => {
        setStudents(result);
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
      <SparkPageHeader
        eyebrow="Phụ huynh"
        title="Tổng quan gia đình"
        subtitle="Theo dõi hành trình học tập, lịch học và học phí của con em bạn."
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
              {student.studentCode && <span className="sc-code">{student.studentCode}</span>}
              <h3>{student.studentName}</h3>
              <p className="sc-sub">
                {student.currentClassName ?? 'Đang cập nhật lớp'}
                {student.teacherName ? ` · GV: ${student.teacherName}` : ''}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="sc-percent">{student.progressPercent ?? 0}%</span>
              <p className="hero-label" style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: 4 }}>
                tiến độ
              </p>
            </div>
          </article>

          {/* Metric grid */}
          <div className="metric-grid">
            <MetricCard
              label="Buổi còn lại"
              value={student.remainingSessions ?? '—'}
              hint={student.totalSessions != null ? `Tổng ${student.totalSessions} buổi` : undefined}
              icon={<Calendar size={16} />}
              variant="blue"
              onClick={() => navigate('/parent/attendance')}
            />
            <MetricCard
              label="Đã học"
              value={student.countedSessions ?? '—'}
              hint={student.nextSession?.startTime ? `Tiếp: ${student.nextSession.startTime}` : undefined}
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Voucher"
              value={student.vouchers?.availableCount ?? 0}
              hint={student.vouchers?.bestVoucherTitle}
              icon={<Ticket size={16} />}
              variant="amber"
              onClick={() => navigate('/parent/vouchers')}
            />
            <MetricCard
              label="Học phí"
              value={TUITION_STATUS_LABEL[student.tuition?.status ?? ''] ?? '—'}
              hint={student.tuition?.dueDate}
              icon={<CreditCard size={16} />}
              variant={student.tuition?.status === 'overdue' ? 'rose' : 'emerald'}
              onClick={() => navigate('/parent/tuition')}
            />
          </div>

          {/* Quick action CTAs */}
          <div className="spark-cta-row">
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/parent/learning-path')}
              type="button"
            >
              <GraduationCap size={15} />
              Xem lộ trình
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/parent/schedule')}
              type="button"
            >
              <Calendar size={15} />
              Lịch học
            </button>
            <button
              className="spark-btn spark-btn-secondary spark-btn-sm"
              onClick={() => navigate('/parent/attendance')}
              type="button"
            >
              <BookOpen size={15} />
              Điểm danh
            </button>
          </div>

          {/* Renewal reminder */}
          {student.renewal?.shouldRemind && (
            <div className="spark-announcement" style={{ borderLeft: '3px solid var(--c-warning)' }}>
              <span className="ann-type" style={{ color: 'var(--c-warning)' }}>Nhắc nhở</span>
              <h4>Sắp hết buổi học</h4>
              <p>
                {student.renewal.reason ?? `Học viên còn ${student.remainingSessions} buổi. Vui lòng liên hệ trung tâm để tái ghi danh.`}
                {student.renewal.suggestedCourseName && (
                  <> Gợi ý khóa tiếp theo: <strong>{student.renewal.suggestedCourseName}</strong>.</>
                )}
              </p>
            </div>
          )}

          {/* Next session */}
          {student.nextSession && (
            <div className="spark-card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{
                width: 44, height: 44, borderRadius: 'var(--r-sm)',
                background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
              }}>
                <Calendar size={20} color="var(--c-primary)" />
              </div>
              <div>
                <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', fontWeight: 600 }}>Buổi học kế tiếp</p>
                <p style={{ fontWeight: 600, color: 'var(--c-text)' }}>{student.nextSession.startTime}</p>
                {student.nextSession.roomName && (
                  <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)' }}>
                    {student.nextSession.roomName}
                    {student.nextSession.teacherName ? ` · ${student.nextSession.teacherName}` : ''}
                  </p>
                )}
              </div>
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
