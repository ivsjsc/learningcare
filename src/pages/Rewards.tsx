import React, { useEffect, useState } from 'react';
import { Trophy, Star, Calendar, CheckCircle } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getStudentRewardPoints, getStudentSelfView, getParentStudentViews } from '../services/familyDataService';
import type { StudentRewardPoints } from '../types/learningcare';

export function Rewards() {
  const { user, role } = useLearningCareAuth();
  const [rewards, setRewards] = useState<StudentRewardPoints | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const loadRewards = async () => {
      try {
        let studentId: string | null = null;
        let sourceTenantId: string | null = null;
        if (role === 'STUDENT') {
          const view = await getStudentSelfView(user.uid);
          studentId = view?.studentId || null;
          sourceTenantId = view?.sourceTenantId || null;
        } else {
          // Parent — use first linked student (if any)
          const views = await getParentStudentViews(user.uid);
          studentId = views[0]?.studentId || null;
          sourceTenantId = views[0]?.sourceTenantId || null;
        }
        if (!studentId || !sourceTenantId) {
          setRewards(null);
          return;
        }
        const data = await getStudentRewardPoints(studentId, sourceTenantId);
        setRewards(data);
      } catch {
        setError('Không thể tải điểm thưởng. Vui lòng thử lại.');
      }
    };

    loadRewards().finally(() => setLoading(false));
  }, [user, role]);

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
        eyebrow="Điểm thưởng"
        title="Quà tặng & Điểm thưởng"
        subtitle="Sổ điểm thưởng theo tài khoản và học viên."
      />

      {error && <div className="spark-error-banner" role="alert"><p>{error}</p></div>}

      {/* Empty state - no data at all (show first, hide stats) */}
      {!rewards && !error && (
        <SparkEmptyState
          icon={<Trophy size={28} />}
          title="Chưa có dữ liệu tích điểm"
          description="Điểm thưởng sẽ được cập nhật sau khi trung tâm ghi nhận điểm danh. Vui lòng liên hệ trung tâm nếu bạn đã đi học nhưng chưa có điểm."
        />
      )}

      {/* Empty state - has document but all zeros (show first, hide stats) */}
      {rewards && rewards.totalPoints === 0 && rewards.entries.length === 0 && !error && (
        <SparkEmptyState
          icon={<Calendar size={28} />}
          title="Chưa có dữ liệu điểm danh"
          description="Bạn chưa có lịch sử điểm danh nào được ghi nhận. Điểm thưởng sẽ tự động cập nhật khi trung tâm xác nhận điểm danh."
        />
      )}

      {/* Points overview - only show when there's actual data or entries */}
      {rewards && (rewards.totalPoints > 0 || rewards.entries.length > 0) && (
        <article className="spark-card" style={{ textAlign: 'center' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--c-warning-bg), #fde68a40)',
            display: 'grid', placeItems: 'center',
            margin: '0 auto 16px',
          }}>
            <Trophy size={28} color="var(--c-warning)" />
          </div>
          <p style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--c-text)', letterSpacing: '-0.02em' }}>
            {rewards.totalPoints}
          </p>
          <p style={{ fontSize: '0.88rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
            Điểm thưởng
          </p>
        </article>
      )}

      {/* Stats - only show when there's actual data */}
      {rewards && (rewards.totalPresent > 0 || rewards.totalLate > 0 || rewards.totalAbsent > 0) && (
        <div className="spark-metric-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="spark-achievement">
            <div className="ach-icon" style={{ background: 'var(--c-success-bg)' }}>
              <CheckCircle size={20} color="var(--c-success)" />
            </div>
            <h4>{rewards.totalPresent}</h4>
            <p>Đi học</p>
          </div>
          <div className="spark-achievement">
            <div className="ach-icon" style={{ background: 'var(--c-warning-bg)' }}>
              <Calendar size={20} color="var(--c-warning)" />
            </div>
            <h4>{rewards.totalLate}</h4>
            <p>Đi trễ</p>
          </div>
          <div className="spark-achievement">
            <div className="ach-icon" style={{ background: 'var(--c-surface-3)' }}>
              <Star size={20} color="var(--c-text-muted)" />
            </div>
            <h4>{rewards.totalAbsent}</h4>
            <p>Vắng mặt</p>
          </div>
        </div>
      )}

      {/* Recent entries */}
      {rewards && rewards.entries.length > 0 && (
        <>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--c-text)', margin: '8px 0 4px' }}>
            Lịch sử tích điểm ({rewards.entries.length} gần nhất)
          </h3>
          <div className="spark-card" style={{ padding: 0, overflow: 'hidden' }}>
            {rewards.entries.slice(0, 20).map((entry, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 16px',
                  borderBottom: idx < Math.min(rewards.entries.length, 20) - 1
                    ? '1px solid var(--c-border)' : 'none',
                  fontSize: '0.85rem',
                }}
              >
                <div>
                  <span style={{ fontWeight: 600, color: 'var(--c-text)' }}>
                    {entry.status === 'present' ? 'Đi học' : entry.status === 'late' ? 'Đi trễ' : 'Vắng mặt'}
                  </span>
                  {entry.date && (
                    <span style={{ color: 'var(--c-text-muted)', marginLeft: 8, fontSize: '0.78rem' }}>
                      {new Date(entry.date).toLocaleDateString('vi-VN')}
                    </span>
                  )}
                </div>
                <span style={{
                  fontWeight: 700,
                  color: entry.points > 0 ? 'var(--c-success)' : 'var(--c-error)',
                }}>
                  {entry.points > 0 ? '+' : ''}{entry.points}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
