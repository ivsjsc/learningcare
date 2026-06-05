import React, { useEffect, useState } from 'react';
import { Users, GraduationCap, BookOpen } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function ParentStudents() {
  const { user } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getParentStudentViews(user.uid)
      .then(setStudents)
      .catch(() => setError('Không thể tải danh sách học viên.'))
      .finally(() => setLoading(false));
  }, [user]);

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
        eyebrow="Phụ huynh"
        title="Học viên liên kết"
        subtitle="Một phụ huynh có thể theo dõi nhiều học viên đã được trung tâm xác thực."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {students.length > 0 ? (
        <article className="spark-list">
          {students.map((student) => (
            <div className="spark-list-item" key={student.studentId}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                <div style={{
                  width: 44, height: 44, borderRadius: '50%',
                  background: 'var(--grad-primary)',
                  display: 'grid', placeItems: 'center', flexShrink: 0,
                }}>
                  <GraduationCap size={20} color="white" />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="spark-list-item-row">
                    <span className="list-title">{student.studentName}</span>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--c-primary)' }}>
                        {student.progressPercent ?? 0}%
                      </p>
                      <p style={{ fontSize: '0.72rem', color: 'var(--c-text-muted)' }}>tiến độ</p>
                    </div>
                  </div>
                  <p className="list-sub">
                    {student.studentCode} · {student.currentClassName ?? 'Đang cập nhật lớp'}
                  </p>
                  {student.teacherName && (
                    <p className="list-sub" style={{ marginTop: 4 }}>
                      GV: {student.teacherName}
                      {student.courseName ? ` · ${student.courseName}` : ''}
                    </p>
                  )}
                </div>
              </div>
              {/* Progress bar */}
              <div style={{ marginTop: 12 }}>
                <div className="spark-progress-bar">
                  <div
                    className="bar-fill"
                    style={{ width: `${student.progressPercent ?? 0}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </article>
      ) : (
        <SparkEmptyState
          icon={<Users size={28} color="var(--c-primary)" />}
          title="Chưa có học viên liên kết"
          description="Vào Tài khoản để gửi yêu cầu liên kết bằng mã học viên."
        />
      )}
    </section>
  );
}
