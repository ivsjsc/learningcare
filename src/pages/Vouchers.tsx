import React, { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary, VoucherItem } from '../types/learningcare';

export function Vouchers() {
  const { user, role } = useLearningCareAuth();
  const [student, setStudent] = useState<LinkedStudentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const fetchStudent = async () => {
      try {
        if (role === 'PARENT') {
          const students = await getParentStudentViews(user.uid);
          setStudent(students[0] ?? null);
        } else {
          const self = await getStudentSelfView(user.uid);
          setStudent(self);
        }
      } catch {
        setError('Không thể tải voucher.');
      } finally {
        setLoading(false);
      }
    };

    fetchStudent();
  }, [role, user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const voucherSection = student?.vouchers;
  const items: VoucherItem[] = voucherSection?.items ?? [];

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Ưu đãi"
        title="Voucher của bạn"
        subtitle={`${items.length} voucher · Voucher được khóa theo tài khoản.`}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {items.length > 0 ? (
        <div className="page-stack">
          {items.map((item, idx) => (
            <article className="spark-voucher" key={item.id ?? idx}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="vc-source">
                  <Ticket size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
                  {item.source ?? 'Ưu đãi'}
                </span>
                <span className={`spark-badge ${
                  item.status === 'available' ? 'spark-badge-green'
                    : item.status === 'used' ? 'spark-badge-gray'
                    : item.status === 'expired' ? 'spark-badge-rose'
                    : 'spark-badge-blue'
                }`}>
                  {item.status === 'available' ? 'Khả dụng'
                    : item.status === 'used' ? 'Đã dùng'
                    : item.status === 'expired' ? 'Hết hạn'
                    : item.status ?? '—'}
                </span>
              </div>
              <h3>{item.title ?? 'Voucher'}</h3>
              <div className="vc-code">
                <Ticket size={14} />
                {item.code ?? item.id}
              </div>
              {(item.validFrom || item.validTo) && (
                <span className="vc-validity">
                  {item.validFrom && `Từ: ${item.validFrom}`}
                  {item.validFrom && item.validTo && ' · '}
                  {item.validTo && `Đến: ${item.validTo}`}
                </span>
              )}
            </article>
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
