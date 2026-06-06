import React, { useEffect, useState } from 'react';
import { GraduationCap, MessageSquare, Star } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

function ScoreDisplay({ score }: { score: number }) {
  const color = score >= 8 ? 'var(--c-success)'
    : score >= 6 ? 'var(--c-warning)'
    : 'var(--c-danger)';
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 3,
      padding: '2px 8px', borderRadius: 'var(--r-full)',
      background: `${color}20`, border: `1px solid ${color}40`,
      flexShrink: 0,
    }}>
      <Star size={11} color={color} fill={color} />
      <span style={{ fontSize: '0.82rem', fontWeight: 700, color }}>{score}</span>
    </div>
  );
}

export function LearningPath() {
  const { user, role } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    if (role === 'PARENT') {
      getParentStudentViews(user.uid)
        .then((result) => {
          setStudents(result);
          setSelectedId((prev) => prev || result[0]?.studentId || '');
        })
        .catch(() => setError('Không thể tải lộ trình học. Vui lòng thử lại.'))
        .finally(() => setLoading(false));
    } else {
      getStudentSelfView(user.uid)
        .then((self) => { if (self) { setStudents([self]); setSelectedId(self.studentId); } })
        .catch(() => setError('Không thể tải lộ trình học. Vui lòng thử lại.'))
        .finally(() => setLoading(false));
    }
  }, [role, user]);

  const student = students.find((s) => s.studentId === selectedId) ?? students[0] ?? null;

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const notes = student?.teacherNotes;
  const hasNotes = notes?.available && (notes.items.length ?? 0) > 0;

  // Compute average score if notes exist
  const scoredNotes = (notes?.items ?? []).filter((n) => n.score != null);
  const avgScore = scoredNotes.length > 0
    ? Math.round((scoredNotes.reduce((acc, n) => acc + (n.score ?? 0), 0) / scoredNotes.length) * 10) / 10
    : null;

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Học tập"
        title="Lộ trình học tập"
        subtitle="Theo dõi nhận xét từ giáo viên và tiến độ học tập."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {role === 'PARENT' && students.length > 1 && (
        <StudentSelector
          students={students}
          selectedId={student?.studentId ?? ''}
          onSelect={setSelectedId}
        />
      )}

      {hasNotes ? (
        <>
          {/* Summary card */}
          <article className="spark-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--c-text)' }}>
                  {student?.className ?? 'Lớp học'}
                  {student?.studentName ? ` · ${student.studentName}` : ''}
                </p>
                <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
                  {notes!.items.length} nhận xét từ giáo viên
                </p>
              </div>
              {avgScore != null && (
                <div style={{ textAlign: 'center' }}>
                  <p style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--c-primary)', letterSpacing: '-0.02em', lineHeight: 1 }}>
                    {avgScore}
                  </p>
                  <p style={{ fontSize: '0.72rem', color: 'var(--c-text-muted)', marginTop: 2 }}>Điểm TB</p>
                </div>
              )}
            </div>
          </article>

          {/* Teacher notes list */}
          <article className="spark-list">
            {notes!.items.map((note, idx) => (
              <div className="spark-list-item" key={idx}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 'var(--r-sm)',
                    background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
                    marginTop: 2,
                  }}>
                    <MessageSquare size={16} color="var(--c-primary)" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--c-text)' }}>
                        {note.teacherName ?? 'Giáo viên'}
                        {note.classId && (
                          <span style={{ fontWeight: 400, color: 'var(--c-text-muted)', marginLeft: 6 }}>
                            · {note.classId}
                          </span>
                        )}
                      </p>
                      {note.score != null && <ScoreDisplay score={note.score} />}
                    </div>
                    {note.comment && (
                      <p style={{
                        fontSize: '0.88rem', color: 'var(--c-text)', lineHeight: 1.55,
                        marginTop: 6, fontStyle: 'italic',
                        borderLeft: '2px solid var(--c-primary)',
                        paddingLeft: 10,
                      }}>
                        {note.comment}
                      </p>
                    )}
                    {note.updatedAt && (
                      <p style={{ fontSize: '0.75rem', color: 'var(--c-text-subtle)', marginTop: 6 }}>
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
          description="Trung tâm chưa cập nhật lộ trình cho học viên này."
        />
      )}
    </section>
  );
}
