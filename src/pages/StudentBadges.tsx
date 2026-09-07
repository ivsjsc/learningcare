import React, { useEffect, useState } from 'react';
import { Award, CheckCircle, Trophy } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getStudentBadges, getStudentSelfView } from '../services/familyDataService';
import type { StudentBadge } from '../types/learningcare';

const CATEGORY_ICON: Record<string, React.ReactNode> = {
  attendance: <CheckCircle size={22} />,
  milestone: <Trophy size={22} />,
};

export function StudentBadges() {
  const { user } = useLearningCareAuth();
  const [badges, setBadges] = useState<StudentBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getStudentSelfView(user.uid)
      .then(async (view) => {
        const studentId = view?.studentId;
        if (!studentId) {
          setBadges([]);
          return;
        }
        const data = await getStudentBadges(studentId, view.sourceTenantId);
        setBadges(data);
      })
      .catch(() => setError('Không thể tải huy hiệu. Vui lòng thử lại.'))
      .finally(() => setLoading(false));
  }, [user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const earned = badges.filter((b) => b.earned);

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Thành tích"
        title="Huy hiệu"
        subtitle={earned.length > 0 ? `${earned.length} huy hiệu đã nhận` : 'Chưa có huy hiệu'}
      />

      {error && <div className="spark-error-banner" role="alert"><p>{error}</p></div>}

      {earned.length === 0 && (
        <SparkEmptyState
          icon={<Award size={28} />}
          title="Chưa có huy hiệu"
          description="Tiếp tục học tập chăm chỉ để nhận huy hiệu từ giáo viên!"
        />
      )}

      {earned.length > 0 && (
        <div className="spark-metric-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          {earned.map((badge) => (
            <div
              key={badge.badgeId}
              className="spark-achievement"
            >
              <div
                className="ach-icon"
                style={{
                  background: badge.category === 'attendance'
                    ? 'var(--c-success-bg)'
                    : 'var(--c-warning-bg)',
                }}
              >
                <span style={{
                  color: badge.category === 'attendance'
                    ? 'var(--c-success)'
                    : 'var(--c-warning)',
                }}>
                  {CATEGORY_ICON[badge.category] || <Award size={22} />}
                </span>
              </div>
              <h4>{badge.title}</h4>
              <p>{badge.description || 'Huy hiệu'}</p>
              {badge.earnedAt && (
                <p style={{ fontSize: '0.72rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
                  {new Date(badge.earnedAt).toLocaleDateString('vi-VN')}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
