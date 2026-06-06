import React, { useEffect, useState } from 'react';
import { CreditCard, AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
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

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN');
  } catch {
    return dateStr;
  }
}

export function TuitionSummary() {
  const { user, role } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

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

  useEffect(() => {
    if (students.length > 0 && !selectedStudentId) {
      setSelectedStudentId(students[0].studentId);
    }
  }, [students]);

  const selectedStudent = students.find((s) => s.studentId === selectedStudentId);
  const studentsWithTuition = students.filter((s) => s.tuition);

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
        eyebrow="Tài chính"
        title="Học phí"
        subtitle="Theo dõi trạng thái thanh toán và hạn học phí."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {studentsWithTuition.length > 0 ? (
        <>
          {/* Student selector for multi-student families */}
          {students.length > 1 && (
            <StudentSelector
              students={students}
              selectedId={selectedStudentId}
              onSelect={setSelectedStudentId}
            />
          )}

          {selectedStudent && <OverviewTab student={selectedStudent} />}
        </>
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

// ─── Overview (tuition details from projection) ───

function OverviewTab({ student }: { student: LinkedStudentSummary }) {
  const tuition = student.tuition;

  if (!tuition) {
    return (
      <SparkEmptyState
        icon={<CreditCard size={28} color="var(--c-primary)" />}
        title="Chưa có dữ liệu học phí"
        description="Dữ liệu học phí đang được cập nhật từ trung tâm."
      />
    );
  }

  const statusKey = tuition.status ?? 'unpaid';
  const StatusIcon = STATUS_ICON[statusKey] ?? Clock;
  const isOverdue = statusKey === 'overdue';

  return (
    <div className="spark-card">
      {/* Summary metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div>
          <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginBottom: 4 }}>Tổng học phí</p>
          <p style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--c-text)' }}>
            {formatVND(tuition.totalAmount ?? 0)}
          </p>
        </div>
        <div>
          <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginBottom: 4 }}>Đã thanh toán</p>
          <p style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--c-success)' }}>
            {formatVND(tuition.paidAmount ?? 0)}
          </p>
        </div>
        <div>
          <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginBottom: 4 }}>Còn lại</p>
          <p style={{ fontSize: '1.5rem', fontWeight: 700, color: isOverdue ? 'var(--c-danger)' : 'var(--c-text)' }}>
            {formatVND(tuition.remainingAmount ?? 0)}
          </p>
        </div>
      </div>

      {/* Status and details */}
      <div className="tuition-detail">
        <div className="tuition-row">
          <span className="label">Trạng thái</span>
          <span className="value">
            <span className={`spark-badge ${STATUS_BADGE[statusKey] ?? 'spark-badge-gray'}`}>
              <StatusIcon size={12} />
              {STATUS_LABEL[statusKey] ?? statusKey}
            </span>
          </span>
        </div>
        {tuition.sessionsCount > 0 && (
          <div className="tuition-row">
            <span className="label">Số buổi</span>
            <span className="value">{tuition.sessionsCount}</span>
          </div>
        )}
        {tuition.ratePerSession > 0 && (
          <div className="tuition-row">
            <span className="label">Đơn giá/buổi</span>
            <span className="value">{formatVND(tuition.ratePerSession)}</span>
          </div>
        )}
        {tuition.month && tuition.year && (
          <div className="tuition-row">
            <span className="label">Kỳ học</span>
            <span className="value">Tháng {tuition.month}/{tuition.year}</span>
          </div>
        )}
        {tuition.startDate && (
          <div className="tuition-row">
            <span className="label">Ngày bắt đầu</span>
            <span className="value">{formatDate(tuition.startDate)}</span>
          </div>
        )}
        {tuition.estimatedRenewalDate && (
          <div className="tuition-row">
            <span className="label">Dự kiến tái ghi danh</span>
            <span className="value">{formatDate(tuition.estimatedRenewalDate)}</span>
          </div>
        )}
        {tuition.paidAt && (
          <div className="tuition-row">
            <span className="label">Ngày thanh toán</span>
            <span className="value">{formatDate(tuition.paidAt)}</span>
          </div>
        )}
        {tuition.invoiceCode && (
          <div className="tuition-row">
            <span className="label">Mã hóa đơn</span>
            <span className="value">{tuition.invoiceCode}</span>
          </div>
        )}
      </div>

      {/* Overdue warning */}
      {isOverdue && (
        <div className="spark-error-banner" style={{ marginTop: 16 }}>
          <AlertCircle size={16} className="error-icon" />
          <p>Học phí quá hạn. Vui lòng liên hệ trung tâm để thanh toán.</p>
        </div>
      )}

      {/* Missing price warning */}
      {tuition.missingPriceWarning && (
        <div style={{
          marginTop: 16,
          padding: '10px 14px',
          background: 'var(--c-warning-bg)',
          borderRadius: 'var(--r-sm)',
          border: '1px solid rgba(255,149,0,0.15)',
        }}>
          <p style={{ fontSize: '0.82rem', color: '#92400e', fontWeight: 500 }}>
            {tuition.missingPriceWarning}
          </p>
        </div>
      )}

      {/* Renewal reminder */}
      {student.remainingSessions?.remainingSessions != null
        && student.remainingSessions.remainingSessions <= 3
        && student.remainingSessions.remainingSessions > 0 && (
        <div style={{
          marginTop: 16,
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
    </div>
  );
}
