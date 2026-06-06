import React, { useEffect, useState } from 'react';
import { CreditCard, AlertCircle, CheckCircle, Clock, FileText, Receipt } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary, LearningCareTuitionSummary, LearningCareInvoiceRecord, LearningCarePaymentRecord } from '../types/learningcare';

type TuitionTab = 'current' | 'invoices' | 'payments';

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

const METHOD_LABEL: Record<string, string> = {
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
  card: 'Thẻ',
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
  const [activeTab, setActiveTab] = useState<TuitionTab>('current');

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
  const studentsWithTuition = students.filter((s) => s.tuition || (s.tuitionSummary && s.tuitionSummary.totalRecords > 0));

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
        title="Tài chính học tập"
        subtitle="Theo dõi học phí, công nợ và lịch sử thanh toán."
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

          {selectedStudent && (
            <>
              {/* Tab Navigation */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 24, borderBottom: '1px solid var(--c-border)', paddingBottom: 12 }}>
                <button
                  onClick={() => setActiveTab('current')}
                  style={{
                    padding: '8px 16px',
                    border: 'none',
                    background: activeTab === 'current' ? 'var(--c-primary)' : 'transparent',
                    color: activeTab === 'current' ? 'white' : 'var(--c-text-muted)',
                    borderRadius: 'var(--r-sm)',
                    fontWeight: activeTab === 'current' ? 600 : 400,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  Kỳ hiện tại
                </button>
                <button
                  onClick={() => setActiveTab('invoices')}
                  style={{
                    padding: '8px 16px',
                    border: 'none',
                    background: activeTab === 'invoices' ? 'var(--c-primary)' : 'transparent',
                    color: activeTab === 'invoices' ? 'white' : 'var(--c-text-muted)',
                    borderRadius: 'var(--r-sm)',
                    fontWeight: activeTab === 'invoices' ? 600 : 400,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  Lịch sử học phí
                </button>
                <button
                  onClick={() => setActiveTab('payments')}
                  style={{
                    padding: '8px 16px',
                    border: 'none',
                    background: activeTab === 'payments' ? 'var(--c-primary)' : 'transparent',
                    color: activeTab === 'payments' ? 'white' : 'var(--c-text-muted)',
                    borderRadius: 'var(--r-sm)',
                    fontWeight: activeTab === 'payments' ? 600 : 400,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  Lịch sử thanh toán
                </button>
              </div>

              {/* Tab Content */}
              {activeTab === 'current' && <CurrentTuitionTab student={selectedStudent} />}
              {activeTab === 'invoices' && <InvoiceHistoryTab student={selectedStudent} />}
              {activeTab === 'payments' && <PaymentHistoryTab student={selectedStudent} />}
            </>
          )}
        </>
      ) : students.length > 0 ? (
        <SparkEmptyState
          icon={<CreditCard size={28} color="var(--c-primary)" />}
          title="Chưa có thông tin học phí"
          description="Trung tâm sẽ cập nhật khi phát hành học phí."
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

// ─── Current Tuition Tab ───

function CurrentTuitionTab({ student }: { student: LinkedStudentSummary }) {
  const tuition = student.tuition;
  const summary = student.tuitionSummary;

  // Show empty state if no tuition data at all
  if (!tuition && (!summary || summary.totalRecords === 0)) {
    return (
      <SparkEmptyState
        icon={<CreditCard size={28} color="var(--c-primary)" />}
        title="Chưa có dữ liệu học phí"
        description="Dữ liệu học phí đang được cập nhật từ trung tâm."
      />
    );
  }

  const statusKey = tuition?.status ?? 'unpaid';
  const StatusIcon = STATUS_ICON[statusKey] ?? Clock;
  const isOverdue = statusKey === 'overdue';

  return (
    <div>
      {/* Summary Cards */}
      {summary && summary.totalRecords > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
          <div className="spark-card" style={{ background: 'var(--c-bg-secondary)' }}>
            <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginBottom: 4 }}>Tổng đã phát sinh</p>
            <p style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--c-text)' }}>
              {formatVND(summary.totalAmount)}
            </p>
          </div>
          <div className="spark-card" style={{ background: 'var(--c-bg-secondary)' }}>
            <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginBottom: 4 }}>Đã thanh toán</p>
            <p style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--c-success)' }}>
              {formatVND(summary.totalPaid)}
            </p>
          </div>
          <div className="spark-card" style={{ background: 'var(--c-bg-secondary)' }}>
            <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginBottom: 4 }}>Còn lại</p>
            <p style={{ fontSize: '1.5rem', fontWeight: 700, color: summary.totalRemaining > 0 ? 'var(--c-danger)' : 'var(--c-text)' }}>
              {formatVND(summary.totalRemaining)}
            </p>
          </div>
          {summary.overdueAmount > 0 && (
            <div className="spark-card" style={{ background: 'var(--c-danger-bg)' }}>
              <p style={{ fontSize: '0.78rem', color: 'var(--c-danger)', marginBottom: 4 }}>Quá hạn</p>
              <p style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--c-danger)' }}>
                {formatVND(summary.overdueAmount)}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Current Tuition Details */}
      {tuition && (
        <div className="spark-card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 16 }}>
            Kỳ học phí hiện tại
          </h3>

          {/* Status badge */}
          <div style={{ marginBottom: 20 }}>
            <span className={`spark-badge ${STATUS_BADGE[statusKey] ?? 'spark-badge-gray'}`}>
              <StatusIcon size={12} />
              {STATUS_LABEL[statusKey] ?? statusKey}
            </span>
          </div>

          {/* Details with proper label/value separation */}
          <div style={{ display: 'grid', gap: 12 }}>
            {tuition.month && tuition.year && (
              <DetailRow label="Kỳ học" value={`Tháng ${tuition.month}/${tuition.year}`} />
            )}
            {student.className && (
              <DetailRow label="Lớp" value={student.className} />
            )}
            {tuition.sessionsCount > 0 && (
              <DetailRow label="Số buổi" value={tuition.sessionsCount.toString()} />
            )}
            {tuition.ratePerSession > 0 && (
              <DetailRow label="Đơn giá/buổi" value={formatVND(tuition.ratePerSession)} />
            )}
            <DetailRow label="Tổng học phí" value={formatVND(tuition.totalAmount ?? 0)} />
            <DetailRow label="Đã thanh toán" value={formatVND(tuition.paidAmount ?? 0)} />
            <DetailRow
              label="Còn lại"
              value={formatVND(tuition.remainingAmount ?? 0)}
              highlight={tuition.remainingAmount > 0}
            />
            {tuition.startDate && (
              <DetailRow label="Ngày bắt đầu" value={formatDate(tuition.startDate)} />
            )}
            {tuition.estimatedRenewalDate && (
              <DetailRow label="Dự kiến gia hạn" value={formatDate(tuition.estimatedRenewalDate)} />
            )}
            {tuition.paidAt && (
              <DetailRow label="Ngày thanh toán" value={formatDate(tuition.paidAt)} />
            )}
            {tuition.invoiceCode && (
              <DetailRow label="Mã hóa đơn" value={tuition.invoiceCode} />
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

// ─── Invoice History Tab ───

function InvoiceHistoryTab({ student }: { student: LinkedStudentSummary }) {
  const invoices = student.recentInvoices || [];

  if (invoices.length === 0) {
    return (
      <SparkEmptyState
        icon={<FileText size={28} color="var(--c-primary)" />}
        title="Chưa có lịch sử học phí"
        description="Lịch sử học phí sẽ hiển thị khi trung tâm phát hành các kỳ học phí trước đó."
      />
    );
  }

  return (
    <div className="spark-card">
      <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 16 }}>
        Lịch sử học phí ({invoices.length})
      </h3>
      <div style={{ display: 'grid', gap: 12 }}>
        {invoices.map((invoice) => (
          <InvoiceCard key={invoice.id || invoice.invoiceCode} invoice={invoice} />
        ))}
      </div>
    </div>
  );
}

function InvoiceCard({ invoice }: { invoice: LearningCareInvoiceRecord }) {
  const statusKey = invoice.status ?? 'unpaid';
  const StatusIcon = STATUS_ICON[statusKey] ?? Clock;

  return (
    <div style={{
      padding: 16,
      border: '1px solid var(--c-border)',
      borderRadius: 'var(--r-md)',
      background: 'var(--c-bg-secondary)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
        <div>
          <p style={{ fontWeight: 600, marginBottom: 4 }}>{invoice.title || 'Học phí'}</p>
          {invoice.className && (
            <p style={{ fontSize: '0.85rem', color: 'var(--c-text-muted)' }}>{invoice.className}</p>
          )}
        </div>
        <span className={`spark-badge ${STATUS_BADGE[statusKey] ?? 'spark-badge-gray'}`}>
          <StatusIcon size={12} />
          {STATUS_LABEL[statusKey] ?? statusKey}
        </span>
      </div>
      <div style={{ display: 'grid', gap: 8, fontSize: '0.9rem' }}>
        <DetailRow label="Tổng" value={formatVND(invoice.totalAmount)} />
        <DetailRow label="Đã thanh toán" value={formatVND(invoice.paidAmount)} />
        <DetailRow label="Còn lại" value={formatVND(invoice.remainingAmount)} />
        {invoice.dueDate && <DetailRow label="Hạn thanh toán" value={formatDate(invoice.dueDate)} />}
        {invoice.invoiceCode && <DetailRow label="Mã hóa đơn" value={invoice.invoiceCode} />}
      </div>
    </div>
  );
}

// ─── Payment History Tab ───

function PaymentHistoryTab({ student }: { student: LinkedStudentSummary }) {
  const payments = student.recentPayments || [];

  if (payments.length === 0) {
    return (
      <SparkEmptyState
        icon={<Receipt size={28} color="var(--c-primary)" />}
        title="Chưa có lịch sử thanh toán"
        description="Lịch sử thanh toán sẽ hiển thị khi có giao dịch được ghi nhận."
      />
    );
  }

  return (
    <div className="spark-card">
      <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 16 }}>
        Lịch sử thanh toán ({payments.length})
      </h3>
      <div style={{ display: 'grid', gap: 12 }}>
        {payments.map((payment, index) => (
          <PaymentCard key={payment.paymentId || payment.invoiceCode || index} payment={payment} />
        ))}
      </div>
    </div>
  );
}

function PaymentCard({ payment }: { payment: LearningCarePaymentRecord }) {
  return (
    <div style={{
      padding: 16,
      border: '1px solid var(--c-border)',
      borderRadius: 'var(--r-md)',
      background: 'var(--c-bg-secondary)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
        <div>
          <p style={{ fontWeight: 600, marginBottom: 4 }}>{formatVND(payment.amount)}</p>
          {payment.className && (
            <p style={{ fontSize: '0.85rem', color: 'var(--c-text-muted)' }}>{payment.className}</p>
          )}
        </div>
        <span className="spark-badge spark-badge-green">
          <CheckCircle size={12} />
          Đã thanh toán
        </span>
      </div>
      <div style={{ display: 'grid', gap: 8, fontSize: '0.9rem' }}>
        {payment.paidAt && <DetailRow label="Ngày thanh toán" value={formatDate(payment.paidAt)} />}
        {payment.paymentMethod && (
          <DetailRow label="Phương thức" value={METHOD_LABEL[payment.paymentMethod] || payment.paymentMethod} />
        )}
        {payment.invoiceCode && <DetailRow label="Mã hóa đơn" value={payment.invoiceCode} />}
        {payment.receiptCode && <DetailRow label="Mã biên lai" value={payment.receiptCode} />}
      </div>
    </div>
  );
}

// ─── Utility Components ───

function DetailRow({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '140px 1fr',
      gap: 12,
      alignItems: 'baseline',
    }}>
      <span style={{ fontSize: '0.88rem', color: 'var(--c-text-muted)', fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: '0.95rem', color: highlight ? 'var(--c-danger)' : 'var(--c-text)', fontWeight: highlight ? 600 : 400 }}>
        {value}
      </span>
    </div>
  );
}
