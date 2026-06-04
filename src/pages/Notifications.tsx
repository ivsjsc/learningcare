import React, { useEffect, useState } from 'react';
import { Bell, BookOpen, CreditCard, Gift, RefreshCw, Settings } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getFamilyNotifications } from '../services/familyDataService';
import type { FamilyNotification } from '../types/learningcare';

const TYPE_ICON: Record<string, typeof Bell> = {
  learning:   BookOpen,
  attendance: Bell,
  tuition:    CreditCard,
  voucher:    Gift,
  renewal:    RefreshCw,
  system:     Settings,
};

const TYPE_COLOR: Record<string, string> = {
  learning:   'var(--c-primary)',
  attendance: 'var(--c-accent)',
  tuition:    'var(--c-warning)',
  voucher:    'var(--c-success)',
  renewal:    'var(--c-danger)',
  system:     'var(--c-text-muted)',
};

export function Notifications() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<FamilyNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getFamilyNotifications(user.uid)
      .then(setItems)
      .catch(() => setError('Không thể tải thông báo.'))
      .finally(() => setLoading(false));
  }, [user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Thông báo"
        title="Thông báo"
        subtitle={`${unreadCount > 0 ? `${unreadCount} chưa đọc · ` : ''}Thông báo in-app hoạt động độc lập với Zalo OA/ZNS.`}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {items.length > 0 ? (
        <article className="spark-list">
          {items.map((item) => {
            const TypeIcon = TYPE_ICON[item.type] ?? Bell;
            const iconColor = TYPE_COLOR[item.type] ?? 'var(--c-text-muted)';

            return (
              <div className="spark-notif" key={item.id}>
                <div
                  className="notif-indicator"
                  style={{ background: item.read ? 'transparent' : 'var(--c-primary)' }}
                />
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 'var(--r-sm)',
                    background: `${iconColor}15`,
                    display: 'grid', placeItems: 'center', flexShrink: 0, marginTop: 2,
                  }}>
                    <TypeIcon size={15} color={iconColor} />
                  </div>
                  <div>
                    <p className="notif-title">{item.title}</p>
                    <p className="notif-body">{item.body}</p>
                    {item.createdAt && (
                      <p className="notif-time">
                        {new Date(item.createdAt).toLocaleDateString('vi-VN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </article>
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
