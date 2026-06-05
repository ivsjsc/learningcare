import React, { useEffect, useState } from 'react';
import { GraduationCap, MessageSquare } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function LearningPath() {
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
        setError('Không thể tải lộ trình học. Vui lòng thử lại.');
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

  const notes = student?.teacherNotes;

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Học tập"
        title="Lộ trình học tập"
        subtitle="Theo dõi nhận xét từ giáo viên và tiến độ học tập."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {notes && notes.available && notes.items.length > 0 ? (
        <>
          {/* Progress summary card */}
          <article className="spark-card" style={{ textAlign: 'center' }}>
            <p style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--c-text)' }}>
              {student?.className ?? 'Lớp học'}
            </p>
            <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
              {notes.items.length} nhận xét từ giáo viên
            </p>
          </article>

          {/* Teacher notes list */}
          <article className="spark-list">
            {notes.items.map((note, idx) => (
              <div className="spark-list-item" key={idx}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 'var(--r-sm)',
                    background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
                  }}>
                    <MessageSquare size={16} color="var(--c-primary)" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--c-text)' }}>
                        {note.teacherName ?? 'Giáo viên'}
                      </p>
                      {note.score != null && (
                        <span className="spark-badge spark-badge-green">{note.score}</span>
                      )}
                    </div>
                    {note.comment && (
                      <p style={{ fontSize: '0.88rem', color: 'var(--c-text)', lineHeight: 1.5, marginTop: 4, fontStyle: 'italic' }}>
                        {note.comment}
                      </p>
                    )}
                    {note.updatedAt && (
                      <p style={{ fontSize: '0.75rem', color: 'var(--c-text-subtle)', marginTop: 4 }}>
                        {note.updatedAt}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </article>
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
