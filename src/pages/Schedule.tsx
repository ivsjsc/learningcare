import React, { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin, User } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function Schedule() {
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
        setError('Không thể tải lịch học.');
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

  const sched = student?.schedule;
  const classes = student?.classes ?? [];

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Lịch học"
        title="Lịch học"
        subtitle="Thông tin lịch học được đồng bộ từ CenterCare."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {sched ? (
        <>
          {/* Primary schedule card */}
          <article className="spark-card" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 'var(--r-sm)',
              background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
            }}>
              <Calendar size={20} color="var(--c-primary)" />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 700, color: 'var(--c-text)', fontSize: '1rem' }}>
                {sched.className ?? 'Lớp học'}
              </p>
              {sched.scheduleDetails && (
                <p style={{ fontSize: '0.88rem', color: 'var(--c-text-muted)', marginTop: 4, lineHeight: 1.5 }}>
                  {sched.scheduleDetails}
                </p>
              )}
              <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
                {sched.teacherName && (
                  <span style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <User size={13} /> {sched.teacherName}
                  </span>
                )}
                {sched.room && (
                  <span style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={13} /> {sched.room}
                  </span>
                )}
              </div>
            </div>
          </article>

          {/* Multi-class schedules */}
          {classes.length > 1 && (
            <>
              <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--c-text-muted)', marginTop: 8 }}>
                Tất cả lớp ({classes.length})
              </p>
              <article className="spark-list">
                {classes.map((cls) => (
                  <div className="spark-list-item" key={cls.classId}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: 'var(--r-sm)',
                        background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
                      }}>
                        <Calendar size={16} color="var(--c-primary)" />
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600, color: 'var(--c-text)', fontSize: '0.92rem' }}>
                          {cls.className ?? cls.classId}
                        </p>
                        {cls.schedule?.scheduleDetails && (
                          <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 2 }}>
                            {cls.schedule.scheduleDetails}
                          </p>
                        )}
                        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                          {cls.teacher && (
                            <span style={{ fontSize: '0.78rem', color: 'var(--c-text-subtle)' }}>
                              GV: {cls.teacher}
                            </span>
                          )}
                          {cls.warnings.length > 0 && (
                            <span className="spark-badge spark-badge-amber">
                              {cls.warnings.length} cảnh báo
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </article>
            </>
          )}

          {/* Info note */}
          <div className="spark-card" style={{ padding: '12px 16px' }}>
            <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', lineHeight: 1.5 }}>
              Lịch học được đồng bộ từ hệ thống CenterCare.
              Buổi học bị hủy không tính vào số buổi đã sử dụng.
            </p>
          </div>
        </>
      ) : (
        <SparkEmptyState
          icon={<Calendar size={28} color="var(--c-primary)" />}
          title="Chưa có lịch học"
          description="Lịch học sẽ xuất hiện khi trung tâm sắp xếp lớp cho học viên."
        />
      )}
    </section>
  );
}
