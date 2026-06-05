import React, { useEffect, useState } from 'react';
import { GraduationCap, MessageSquare } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkProgressRing } from '../components/SparkProgressRing';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentLearningPath, getStudentSelfView } from '../services/familyDataService';
import type { StudentLearningPath } from '../types/learningcare';

export function LearningPath() {
  const { user, role } = useLearningCareAuth();
  const [path, setPath] = useState<StudentLearningPath | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const fetchPath = async () => {
      try {
        let studentId: string | undefined;

        if (role === 'PARENT') {
          const students = await getParentStudentViews(user.uid);
          studentId = students[0]?.studentId;
        } else {
          const student = await getStudentSelfView(user.uid);
          studentId = student?.studentId;
        }

        if (studentId) {
          const learningPath = await getStudentLearningPath(studentId);
          setPath(learningPath);
        }
      } catch {
        setError('Không thể tải lộ trình học. Vui lòng thử lại.');
      } finally {
        setLoading(false);
      }
    };

    fetchPath();
  }, [role, user]);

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
        eyebrow="Học tập"
        title="Lộ trình học tập"
        subtitle="Theo dõi tiến độ và cột mốc học tập của học viên."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {path ? (
        <>
          {/* Progress ring card */}
          <article className="spark-card" style={{ textAlign: 'center' }}>
            <SparkProgressRing
              percent={path.progressPercent}
              size={140}
              strokeWidth={10}
            />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: 16, color: 'var(--c-text)' }}>
              {path.currentLevel}
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
              Hoàn thành {path.completedMilestones}/{path.totalMilestones} cột mốc
            </p>

            {/* Progress bar */}
            <div style={{ marginTop: 20 }}>
              <div className="spark-progress-bar">
                <div
                  className="bar-fill"
                  style={{ width: `${path.progressPercent}%` }}
                />
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--c-text-subtle)', marginTop: 6 }}>
                {path.progressPercent}% hoàn thành
              </p>
            </div>
          </article>

          {/* Milestone breakdown */}
          <article className="spark-list">
            <div className="spark-list-item">
              <div className="spark-list-item-row">
                <span className="list-title">Cột mốc hoàn thành</span>
                <span className="spark-badge spark-badge-green">{path.completedMilestones}</span>
              </div>
            </div>
            <div className="spark-list-item">
              <div className="spark-list-item-row">
                <span className="list-title">Cột mốc còn lại</span>
                <span className="spark-badge spark-badge-amber">
                  {path.totalMilestones - path.completedMilestones}
                </span>
              </div>
            </div>
            <div className="spark-list-item">
              <div className="spark-list-item-row">
                <span className="list-title">Tổng cột mốc</span>
                <span className="spark-badge spark-badge-blue">{path.totalMilestones}</span>
              </div>
            </div>
          </article>

          {/* Teacher comment */}
          {path.lastTeacherComment && (
            <article className="spark-card">
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 'var(--r-sm)',
                  background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
                }}>
                  <MessageSquare size={16} color="var(--c-primary)" />
                </div>
                <div>
                  <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--c-text-muted)', marginBottom: 4 }}>
                    Nhận xét từ giáo viên
                  </p>
                  <p style={{ fontSize: '0.9rem', color: 'var(--c-text)', lineHeight: 1.5, fontStyle: 'italic' }}>
                    {path.lastTeacherComment}
                  </p>
                </div>
              </div>
            </article>
          )}
        </>
      ) : (
        <SparkEmptyState
          icon={<GraduationCap size={28} color="var(--c-primary)" />}
          title="Chưa có dữ liệu lộ trình"
          description="Lộ trình học tập sẽ được cập nhật khi giáo viên ghi nhận các cột mốc học tập. Vui lòng liên hệ trung tâm để biết thêm chi tiết."
        />
      )}
    </section>
  );
}
