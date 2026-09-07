import React, { useEffect, useState } from 'react';
import { Target, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getStudentGoals, getStudentSelfView } from '../services/familyDataService';
import type { StudentGoal } from '../types/learningcare';

const STATUS_CONFIG: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  achieved: { icon: <CheckCircle size={16} />, color: 'var(--c-success)', label: 'Đã đạt' },
  in_progress: { icon: <Clock size={16} />, color: 'var(--c-warning)', label: 'Đang thực hiện' },
  not_started: { icon: <AlertCircle size={16} />, color: 'var(--c-text-muted)', label: 'Chưa bắt đầu' },
};

export function StudentGoals() {
  const { user } = useLearningCareAuth();
  const [goals, setGoals] = useState<StudentGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getStudentSelfView(user.uid)
      .then(async (view) => {
        const studentId = view?.studentId;
        if (!studentId) {
          setGoals([]);
          return;
        }
        const data = await getStudentGoals(studentId, view.sourceTenantId);
        setGoals(data);
      })
      .catch(() => setError('Không thể tải mục tiêu. Vui lòng thử lại.'))
      .finally(() => setLoading(false));
  }, [user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const achieved = goals.filter((g) => g.status === 'achieved');
  const inProgress = goals.filter((g) => g.status === 'in_progress');
  const notStarted = goals.filter((g) => g.status === 'not_started');

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Cá nhân"
        title="Mục tiêu học tập"
        subtitle={`${goals.length} mục tiêu từ giáo viên`}
      />

      {error && <div className="spark-error-banner" role="alert"><p>{error}</p></div>}

      {goals.length === 0 && (
        <SparkEmptyState
          icon={<Target size={28} />}
          title="Chưa có mục tiêu"
          description="Giáo viên sẽ cập nhật mục tiêu cho bạn sau buổi học kế tiếp."
        />
      )}

      {achieved.length > 0 && (
        <>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--c-success)', margin: '8px 0 4px' }}>
            Đã đạt ({achieved.length})
          </h3>
          {achieved.map((goal) => (
            <GoalCard key={goal.goalId} goal={goal} />
          ))}
        </>
      )}

      {inProgress.length > 0 && (
        <>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--c-warning)', margin: '12px 0 4px' }}>
            Đang thực hiện ({inProgress.length})
          </h3>
          {inProgress.map((goal) => (
            <GoalCard key={goal.goalId} goal={goal} />
          ))}
        </>
      )}

      {notStarted.length > 0 && (
        <>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--c-text-muted)', margin: '12px 0 4px' }}>
            Chưa bắt đầu ({notStarted.length})
          </h3>
          {notStarted.map((goal) => (
            <GoalCard key={goal.goalId} goal={goal} />
          ))}
        </>
      )}
    </section>
  );
}

function GoalCard({ goal }: { goal: StudentGoal }) {
  const cfg = STATUS_CONFIG[goal.status] || STATUS_CONFIG.not_started;
  return (
    <div className="spark-card" style={{ padding: '12px 16px', marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ color: cfg.color, marginTop: 2 }}>{cfg.icon}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--c-text)', margin: 0 }}>
            {goal.title}
          </p>
          {goal.description && goal.description !== goal.title && (
            <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', margin: '4px 0 0' }}>
              {goal.description}
            </p>
          )}
          <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: '0.78rem', color: 'var(--c-text-muted)' }}>
            <span style={{ color: cfg.color, fontWeight: 600 }}>{cfg.label}</span>
            {goal.score != null && <span>Điểm: {goal.score}</span>}
            {goal.updatedAt && <span>{new Date(goal.updatedAt).toLocaleDateString('vi-VN')}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
