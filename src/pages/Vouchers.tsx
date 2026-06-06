import React, { useEffect, useState } from 'react';
import { Copy, Ticket } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary, VoucherItem } from '../types/learningcare';

const STATUS_BADGE: Record<string, string> = {
  available: 'spark-badge-green',
  used:      'spark-badge-gray',
  expired:   'spark-badge-rose',
};

const STATUS_LABEL: Record<string, string> = {
  available: 'Khả dụng',
  used:      'Đã dùng',
  expired:   'Hết hạn',
};

function VoucherCard({ item }: { item: VoucherItem }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    const code = item.code ?? item.id ?? '';
    if (!code) return;
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  const statusKey = item.status ?? 'available';

  return (
    <article className="spark-voucher" style={{
      opacity: statusKey === 'expired' || statusKey === 'used' ? 0.65 : 1,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="vc-source">
          <Ticket size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
          {item.source ?? 'Ưu đãi'}
        </span>
        <span className={`spark-badge ${STATUS_BADGE[statusKey] ?? 'spark-badge-blue'}`}>
          {STATUS_LABEL[statusKey] ?? statusKey}
        </span>
      </div>
      <h3>{item.title ?? 'Voucher'}</h3>
      <button
        className="vc-code"
        onClick={handleCopy}
        type="button"
        title={item.code ? 'Nhấn để sao chép' : undefined}
        style={{ cursor: item.code ? 'pointer' : 'default' }}
      >
        <Ticket size={14} />
        {item.code ?? item.id ?? '—'}
        {item.code && (
          <Copy size={12} style={{ marginLeft: 4, color: copied ? 'var(--c-success)' : 'var(--c-text-subtle)' }} />
        )}
      </button>
      {copied && (
        <p style={{ fontSize: '0.72rem', color: 'var(--c-success)', fontWeight: 600 }}>
          Đã sao chép!
        </p>
      )}
      {(item.validFrom || item.validTo) && (
        <span className="vc-validity">
          {item.validFrom && `Từ: ${item.validFrom}`}
          {item.validFrom && item.validTo && ' · '}
          {item.validTo && `Đến: ${item.validTo}`}
        </span>
      )}
    </article>
  );
}

export function Vouchers() {
  const { user, role } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    if (role === 'PARENT') {
      getParentStudentViews(user.uid)
        .then((result) => {
          setStudents(result);
          setSelectedId((prev) => prev || result[0]?.studentId || '');
        })
        .catch(() => setError('Không thể tải voucher.'))
        .finally(() => setLoading(false));
    } else {
      getStudentSelfView(user.uid)
        .then((self) => { if (self) { setStudents([self]); setSelectedId(self.studentId); } })
        .catch(() => setError('Không thể tải voucher.'))
        .finally(() => setLoading(false));
    }
  }, [role, user]);

  const student = students.find((s) => s.studentId === selectedId) ?? students[0] ?? null;

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const items: VoucherItem[] = student?.vouchers?.items ?? [];
  const availableCount = items.filter((i) => i.status === 'available').length;

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Ưu đãi"
        title="Voucher của bạn"
        subtitle={items.length > 0
          ? `${availableCount} khả dụng · ${items.length} tổng cộng`
          : 'Voucher được khóa theo tài khoản'}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {role === 'PARENT' && students.length > 1 && (
        <StudentSelector
          students={students}
          selectedId={student?.studentId ?? ''}
          onSelect={setSelectedId}
        />
      )}

      {items.length > 0 ? (
        <div className="page-stack">
          {items.map((item, idx) => (
            <VoucherCard key={item.id ?? idx} item={item} />
          ))}
        </div>
      ) : (
        <SparkEmptyState
          icon={<Ticket size={28} color="var(--c-warning)" />}
          iconBg="var(--c-warning-bg)"
          title="Chưa có voucher"
          description="Voucher ưu đãi sẽ được cấp khi hoàn thành khóa học hoặc đáp ứng điều kiện từ IVS Academy."
        />
      )}
    </section>
  );
}
