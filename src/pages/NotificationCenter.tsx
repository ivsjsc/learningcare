import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Clock, RefreshCw, Settings, XCircle } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import {
  getNotificationDeliveries,
  getFailedDeliveries,
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../services/notificationService';
import type { NotificationDelivery, NotificationPreferences } from '../types/learningcare';

const STATUS_CONFIG: Record<string, { icon: typeof CheckCircle; color: string; label: string }> = {
  sent: { icon: CheckCircle, color: 'var(--c-success)', label: 'Đã gửi' },
  failed: { icon: XCircle, color: 'var(--c-danger)', label: 'Thất bại' },
  pending: { icon: Clock, color: 'var(--c-warning)', label: 'Đang chờ' },
  opted_out: { icon: AlertCircle, color: 'var(--c-text-muted)', label: 'Đã tắt' },
  skipped: { icon: RefreshCw, color: 'var(--c-text-muted)', label: 'Bỏ qua' },
};

const CHANNEL_CONFIG: Record<string, { label: string; icon: string }> = {
  inApp: { label: 'Trong ứng dụng', icon: '🔔' },
  zalo: { label: 'Zalo', icon: '💬' },
};

export function NotificationCenter() {
  const { user } = useLearningCareAuth();
  const [deliveries, setDeliveries] = useState<NotificationDelivery[]>([]);
  const [failedDeliveries, setFailedDeliveries] = useState<NotificationDelivery[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'failed'>('all');

  useEffect(() => {
    if (!user) return;

    setLoading(true);
    Promise.all([
      getNotificationDeliveries(user.uid),
      getFailedDeliveries(user.uid, 20),
      getNotificationPreferences(user.uid),
    ])
      .then(([allDeliveries, failed, prefs]) => {
        setDeliveries(allDeliveries);
        setFailedDeliveries(failed);
        setPreferences(prefs);
      })
      .catch(() => setError('Không thể tải thông tin thông báo.'))
      .finally(() => setLoading(false));
  }, [user]);

  const displayedDeliveries = filter === 'failed' ? failedDeliveries : deliveries;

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
        eyebrow="Trung tâm thông báo"
        title="Trung tâm thông báo"
        subtitle="Quản lý trạng thái gửi và tùy chọn nhận thông báo"
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {/* Summary Stats */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: 12,
        marginBottom: 20,
      }}>
        <StatCard
          label="Đã gửi thành công"
          value={deliveries.filter(d => d.status === 'sent').length}
          icon={<CheckCircle size={18} color="var(--c-success)" />}
          color="var(--c-success)"
        />
        <StatCard
          label="Thất bại"
          value={failedDeliveries.length}
          icon={<XCircle size={18} color="var(--c-danger)" />}
          color="var(--c-danger)"
        />
        <StatCard
          label="Đang chờ"
          value={deliveries.filter(d => d.status === 'pending').length}
          icon={<Clock size={18} color="var(--c-warning)" />}
          color="var(--c-warning)"
        />
        <StatCard
          label="Đã tắt"
          value={deliveries.filter(d => d.status === 'opted_out').length}
          icon={<AlertCircle size={18} color="var(--c-text-muted)" />}
          color="var(--c-text-muted)"
        />
      </div>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          className={`spark-btn spark-btn-sm ${filter === 'all' ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
          onClick={() => setFilter('all')}
          type="button"
        >
          Tất cả ({deliveries.length})
        </button>
        <button
          className={`spark-btn spark-btn-sm ${filter === 'failed' ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
          onClick={() => setFilter('failed')}
          type="button"
          style={{
            background: filter === 'failed' ? 'var(--c-danger)' : undefined,
            borderColor: filter === 'failed' ? 'var(--c-danger)' : undefined,
          }}
        >
          Thất bại ({failedDeliveries.length})
        </button>
      </div>

      {/* Delivery List */}
      {displayedDeliveries.length > 0 ? (
        <article className="spark-list">
          {displayedDeliveries.map((delivery) => {
            const cfg = STATUS_CONFIG[delivery.status] ?? STATUS_CONFIG.pending;
            const StatusIcon = cfg.icon;
            const channelCfg = CHANNEL_CONFIG[delivery.channel];

            return (
              <div className="spark-list-item" key={delivery.deliveryId}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{
                    width: 32,
                    height: 32,
                    borderRadius: 'var(--r-sm)',
                    background: `${cfg.color}18`,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}>
                    <StatusIcon size={16} color={cfg.color} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}>
                      <p style={{ fontWeight: 600, fontSize: '0.88rem', margin: 0 }}>
                        {channelCfg?.icon} {channelCfg?.label || delivery.channel}
                      </p>
                      <span style={{
                        fontSize: '0.75rem',
                        color: cfg.color,
                        fontWeight: 500,
                      }}>
                        {cfg.label}
                      </span>
                    </div>
                    <p style={{
                      fontSize: '0.75rem',
                      color: 'var(--c-text-muted)',
                      margin: '4px 0 0',
                    }}>
                      Event: {delivery.eventId.slice(0, 8)}...
                    </p>
                    {delivery.errorMessage && (
                      <p style={{
                        fontSize: '0.75rem',
                        color: 'var(--c-danger)',
                        margin: '4px 0 0',
                      }}>
                        Lỗi: {delivery.errorMessage}
                      </p>
                    )}
                    {delivery.sentAt && (
                      <p style={{
                        fontSize: '0.7rem',
                        color: 'var(--c-text-muted)',
                        margin: '4px 0 0',
                      }}>
                        Gửi lúc: {new Date(delivery.sentAt as any).toLocaleString('vi-VN')}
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
          icon={<Settings size={28} color="var(--c-primary)" />}
          title="Không có thông báo nào"
          description="Lịch sử gửi thông báo sẽ xuất hiện tại đây."
        />
      )}

      {/* Preferences Section */}
      {preferences && (
        <div style={{
          marginTop: 24,
          padding: 16,
          background: 'var(--c-bg-elevated)',
          borderRadius: 'var(--r-md)',
          border: '1px solid var(--c-border)',
        }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: 12 }}>
            Tùy chọn nhận thông báo
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <ToggleRow
              label="Nhận thông báo trong ứng dụng"
              enabled={preferences.channels?.inApp ?? true}
              onChange={async (val) => {
                if (!user) return;
                const result = await updateNotificationPreferences(user.uid, {
                  channels: { inApp: val },
                });
                if (result.success) {
                  setPreferences(result.preferences);
                }
              }}
            />
            <ToggleRow
              label="Nhận thông báo qua Zalo"
              enabled={preferences.channels?.zalo ?? true}
              onChange={async (val) => {
                if (!user) return;
                const result = await updateNotificationPreferences(user.uid, {
                  channels: { zalo: val },
                });
                if (result.success) {
                  setPreferences(result.preferences);
                }
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

// ─── Subcomponents ───

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div style={{
      padding: 12,
      background: 'var(--c-bg-elevated)',
      borderRadius: 'var(--r-md)',
      border: '1px solid var(--c-border)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        {icon}
        <span style={{ fontSize: '0.75rem', color: 'var(--c-text-muted)' }}>{label}</span>
      </div>
      <p style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0, color }}>{value}</p>
    </div>
  );
}

function ToggleRow({
  label,
  enabled,
  onChange,
}: {
  label: string;
  enabled: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '8px 0',
      borderBottom: '1px solid var(--c-border)',
    }}>
      <span style={{ fontSize: '0.88rem' }}>{label}</span>
      <button
        type="button"
        onClick={() => onChange(!enabled)}
        style={{
          width: 44,
          height: 24,
          borderRadius: 12,
          background: enabled ? 'var(--c-primary)' : 'var(--c-border)',
          border: 'none',
          cursor: 'pointer',
          position: 'relative',
          transition: 'background 0.2s',
        }}
      >
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: '50%',
            background: 'white',
            position: 'absolute',
            top: 2,
            left: enabled ? 22 : 2,
            transition: 'left 0.2s',
          }}
        />
      </button>
    </div>
  );
}
