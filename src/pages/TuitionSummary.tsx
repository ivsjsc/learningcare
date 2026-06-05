import React, { useEffect, useState } from 'react';
import { CreditCard, AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

const STATUS_LABEL: Record<string, string> = {
  paid: 'Đã thanh toán',
  unpaid: 'Chưa thanh toán',
  partial: 'Thanh toán một phần',
  overdue: 'Quá hạn',
};

const STATUS_BADGE: Record<string, string> = {
  paid: 'spark-badge-green',
  unpaid: 'spark-badge-amber',
  partial: 'spark-badge-amber',
  overdue: 'spark-badge-rose',
};

const STATUS_ICON: Record<string, typeof CheckCircle> = {
  paid: CheckCircle,
  unpaid: Clock,
  partial: Clock,
  overdue: AlertCircle,
};

function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
}

export function TuitionSummary() {
  const { user, role } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const fetchStudents = async () => {
      try {
        if (role === 'PARENT') {
          const result = await getParentStudentViews(user.uid);
          setStudents(result);
        } else {
          const self = await getStudentSelfView(user.uid);
          setStudents(self ? [self] : []);
        }
      } catch {
        setError('Không thể tải thông tin học phí.');
      } finally {
        setLoading(false);
      }
    };

    fetchStudents();
  }, [role, user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const studentsWithTuition = students.filter((s) => s.tuition);

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Tài chính"
        title="Học phí"
        subtitle="Theo dõi trạng thái thanh toán và hạn học phí."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {studentsWithTuition.length > 0 ? (
        studentsWithTuition.map((student) => {
          const tuition = student.tuition!;
          const statusKey = tuition.status ?? 'unpaid';
          const StatusIcon = STATUS_ICON[statusKey] ?? Clock;
          const isOverdue = statusKey === 'overdue';

          return (
            <article className="spark-tuition-card" key={student.studentId}>
              <div className="tuition-header">
                <div>
                  <p style={{ fontWeight: 700, color: 'var(--c-text)', fontSize: '1rem' }}>
                    {student.studentName}
                  </p>
                  <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)' }}>
                    {student.studentCode}
                  </p>
                </div>
                <span className={`spark-badge ${STATUS_BADGE[statusKey] ?? 'spark-badge-gray'}`}>
                  <StatusIcon size={12} />
                  {STATUS_LABEL[statusKey] ?? statusKey}
                </span>
              </div>

              {tuition.remainingAmount > 0 && (
                <p className="tuition-amount" style={{ color: isOverdue ? 'var(--c-danger)' : 'var(--c-text)' }}>
                  {formatVND(tuition.remainingAmount)}
                </p>
              )}

              <div className="tuition-detail" style={{ marginTop: 12 }}>
                <div className="tuition-row">
                  <span className="label">Trạng thái</span>
                  <span className="value">{STATUS_LABEL[statusKey] ?? 'Đang cập nhật'}</span>
                </div>
                {tuition.estimatedRenewalDate && (
                  <div className="tuition-row">
                    <span className="label">Hạn thanh toán</span>
                    <span className="value" style={{ color: isOverdue ? 'var(--c-danger)' : undefined }}>
                      {tuition.estimatedRenewalDate}
                    </span>
                  </div>
                )}
                {tuition.month && tuition.year && (
                  <div className="tuition-row">
                    <span className="label">Kỳ học phí</span>
                    <span className="value">{tuition.month}/{tuition.year}</span>
                  </div>
                )}
                <div className="tuition-row">
                  <span className="label">Số buổi</span>
                  <span className="value">
                    {student.remainingSessions?.usedSessions ?? 0} / {tuition.sessionsCount}
                  </span>
                </div>
                {tuition.ratePerSession > 0 && (
                  <div className="tuition-row">
                    <span className="label">Đơn giá/buổi</span>
                    <span className="value">{formatVND(tuition.ratePerSession)}</span>
                  </div>
                )}
              </div>

              {/* Overdue warning */}
              {isOverdue && (
                <div className="spark-error-banner" style={{ marginTop: 12 }}>
                  <AlertCircle size={16} className="error-icon" />
                  <p>Học phí quá hạn. Vui lòng liên hệ trung tâm để thanh toán.</p>
                </div>
              )}

              {/* Renewal reminder */}
              {student.remainingSessions?.remainingSessions != null
                && student.remainingSessions.remainingSessions <= 3
                && student.remainingSessions.remainingSessions > 0 && (
                <div style={{
                  marginTop: 12,
                  padding: '10px 14px',
                  background: 'var(--c-warning-bg)',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid rgba(255,149,0,0.15)',
                }}>
                  <p style={{ fontSize: '0.82rem', color: '#92400e', fontWeight: 500 }}>
                    Sắp hết buổi học — Vui lòng liên hệ trung tâm để tái ghi danh.
                  </p>
                </div>
              )}
            </article>
          );
        })
      ) : students.length > 0 ? (
        <SparkEmptyState
          icon={<CreditCard size={28} color="var(--c-primary)" />}
          title="Chưa có thông tin học phí"
          description="Thông tin học phí sẽ được cập nhật khi trung tâm ghi nhận."
        />
      ) : (
        <SparkEmptyState
          icon={<AlertCircle size={28} color="var(--c-primary)" />}
          title="Chưa có học viên liên kết"
          description="Vào Tài khoản để liên kết học viên với trung tâm."
        />
      )}
    </section>
  );
}
