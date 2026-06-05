import React, { useEffect, useState } from 'react';
import { Ticket, Gift, Users, RefreshCw } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getVoucherWallet } from '../services/familyDataService';
import type { VoucherWalletItem } from '../types/learningcare';

const STATUS_BADGE: Record<string, string> = {
  available: 'spark-badge-green',
  reserved:  'spark-badge-blue',
  used:      'spark-badge-gray',
  expired:   'spark-badge-rose',
};

const STATUS_LABEL: Record<string, string> = {
  available: 'Khả dụng',
  reserved:  'Đã đặt',
  used:      'Đã dùng',
  expired:   'Hết hạn',
};

const SOURCE_LABEL: Record<string, string> = {
  campaign:     'Chiến dịch',
  referral:     'Giới thiệu',
  re_enrollment: 'Tái ghi danh',
  gift:         'Quà tặng',
};

const SOURCE_ICON: Record<string, typeof Ticket> = {
  campaign:     Ticket,
  referral:     Users,
  re_enrollment: RefreshCw,
  gift:         Gift,
};

export function Vouchers() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<VoucherWalletItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'available' | 'used' | 'expired'>('all');

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getVoucherWallet(user.uid)
      .then(setItems)
      .catch(() => setError('Không thể tải voucher.'))
      .finally(() => setLoading(false));
  }, [user]);

  const filtered = filter === 'all' ? items : items.filter((i) => i.status === filter);
  const availableCount = items.filter((i) => i.status === 'available').length;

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
        eyebrow="Ưu đãi"
        title="Voucher của bạn"
        subtitle={`${availableCount} voucher khả dụng · Voucher được khóa theo tài khoản.`}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {/* Filter tabs */}
      {items.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {(['all', 'available', 'used', 'expired'] as const).map((f) => (
            <button
              key={f}
              className={`spark-btn spark-btn-sm ${filter === f ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
              onClick={() => setFilter(f)}
              type="button"
              style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              {f === 'all' ? 'Tất cả' : STATUS_LABEL[f]}
            </button>
          ))}
        </div>
      )}

      {filtered.length > 0 ? (
        <div className="page-stack">
          {filtered.map((item) => {
            const SourceIcon = SOURCE_ICON[item.source] ?? Ticket;
            return (
              <article className="spark-voucher" key={item.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="vc-source">
                    <SourceIcon size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
                    {SOURCE_LABEL[item.source] ?? item.source}
                  </span>
                  <span className={`spark-badge ${STATUS_BADGE[item.status] ?? 'spark-badge-gray'}`}>
                    {STATUS_LABEL[item.status] ?? item.status}
                  </span>
                </div>
                <h3>{item.title}</h3>
                <div className="vc-code">
                  <Ticket size={14} />
                  {item.voucherCode}
                </div>
                {(item.validFrom || item.validTo) && (
                  <span className="vc-validity">
                    {item.validFrom && `Từ: ${item.validFrom}`}
                    {item.validFrom && item.validTo && ' · '}
                    {item.validTo && `Đến: ${item.validTo}`}
                  </span>
                )}
              </article>
            );
          })}
        </div>
      ) : items.length > 0 ? (
        <SparkEmptyState
          icon={<Ticket size={28} color="var(--c-warning)" />}
          iconBg="var(--c-warning-bg)"
          title={`Không có voucher ${filter !== 'all' ? STATUS_LABEL[filter]?.toLowerCase() : ''}`}
          description="Hãy thử bộ lọc khác."
        />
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
