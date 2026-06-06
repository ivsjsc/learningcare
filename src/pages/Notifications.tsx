import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BookOpen, CreditCard, Gift, RefreshCw, Settings } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getActiveCmsAnnouncements, getFamilyNotifications } from '../services/familyDataService';
import type { CmsAnnouncement, FamilyNotification } from '../types/learningcare';

function toDateStr(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

const TYPE_CONFIG: Record<string, { icon: typeof Bell; color: string; label: string }> = {
  learning:   { icon: BookOpen,  color: 'var(--c-primary)', label: 'Học tập' },
  attendance: { icon: Bell,      color: 'var(--c-accent)',  label: 'Điểm danh' },
  tuition:    { icon: CreditCard, color: 'var(--c-warning)', label: 'Học phí' },
  voucher:    { icon: Gift,      color: 'var(--c-success)', label: 'Voucher' },
  renewal:    { icon: RefreshCw, color: 'var(--c-danger)',  label: 'Gia hạn' },
  system:     { icon: Settings,  color: 'var(--c-text-muted)', label: 'Hệ thống' },
};

// Map CMS announcement types → FamilyNotification type
const CMS_TYPE_MAP: Record<string, FamilyNotification['type']> = {
  general:   'system',
  academic:  'learning',
  tuition:   'tuition',
  event:     'system',
  urgent:    'system',
  marketing: 'system',
};

function formatRelativeTime(dateStr: string): string {
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Vừa xong';
    if (mins < 60) return `${mins} phút trước`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} ngày trước`;
    return new Date(dateStr).toLocaleDateString('vi-VN', {
      day: 'numeric', month: 'short',
    });
  } catch {
    return dateStr;
  }
}

const ALL_FILTER = '__all__';

export function Notifications() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<FamilyNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState(ALL_FILTER);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      getFamilyNotifications(user.uid),
      getActiveCmsAnnouncements(),
    ])
      .then(([systemItems, cmsItems]) => {
        const cmsNotifs: FamilyNotification[] = cmsItems.map((a: CmsAnnouncement) => ({
          id: `cms_${a.id}`,
          title: a.title,
          body: a.body ?? a.content ?? '',
          type: CMS_TYPE_MAP[a.type ?? ''] ?? 'system',
          createdAt: toDateStr(a.createdAt),
          read: false,
        }));
        setItems([...cmsNotifs, ...systemItems]);
      })
      .catch(() => setError('Không thể tải thông báo.'))
      .finally(() => setLoading(false));
  }, [user]);

  const unreadCount = items.filter((i) => !i.read).length;

  const typesPresent = useMemo(() => {
    const types = new Set(items.map((i) => i.type));
    return Array.from(types);
  }, [items]);

  const filtered = filter === ALL_FILTER
    ? items
    : items.filter((i) => i.type === filter);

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
        eyebrow="Thông báo"
        title="Thông báo"
        subtitle={unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Không có thông báo mới'}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {/* Type filter pills */}
      {typesPresent.length > 1 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          <button
            className={`spark-btn spark-btn-sm ${filter === ALL_FILTER ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
            onClick={() => setFilter(ALL_FILTER)}
            type="button"
            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            Tất cả ({items.length})
          </button>
          {typesPresent.map((type) => {
            const cfg = TYPE_CONFIG[type];
            if (!cfg) return null;
            const count = items.filter((i) => i.type === type).length;
            return (
              <button
                key={type}
                className={`spark-btn spark-btn-sm ${filter === type ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
                onClick={() => setFilter(type)}
                type="button"
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                {cfg.label} ({count})
              </button>
            );
          })}
        </div>
      )}

      {filtered.length > 0 ? (
        <article className="spark-list">
          {filtered.map((item) => {
            const cfg = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.system;
            const TypeIcon = cfg.icon;

            return (
              <div className="spark-notif" key={item.id} style={{
                background: item.read ? undefined : 'rgba(0,113,227,0.03)',
              }}>
                <div
                  className="notif-indicator"
                  style={{ background: item.read ? 'transparent' : 'var(--c-primary)' }}
                />
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 'var(--r-sm)',
                    background: `${cfg.color}18`,
                    display: 'grid', placeItems: 'center', flexShrink: 0, marginTop: 2,
                  }}>
                    <TypeIcon size={16} color={cfg.color} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <p className="notif-title" style={{ fontWeight: item.read ? 500 : 700 }}>
                        {item.title}
                      </p>
                      {item.createdAt && (
                        <span className="notif-time" style={{ flexShrink: 0 }}>
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      )}
                    </div>
                    <p className="notif-body">{item.body}</p>
                    <span className="spark-badge spark-badge-gray" style={{ marginTop: 6, fontSize: '0.68rem' }}>
                      {cfg.label}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </article>
      ) : items.length > 0 ? (
        <div className="spark-empty">
          <p style={{ color: 'var(--c-text-muted)', fontSize: '0.88rem' }}>
            Không có thông báo nào trong mục này.
          </p>
        </div>
      ) : (
        <SparkEmptyState
          icon={<Bell size={28} color="var(--c-primary)" />}
          title="Chưa có thông báo mới"
          description="Các thông báo từ IVS Academy sẽ xuất hiện tại đây."
        />
      )}
    </section>
  );
}
