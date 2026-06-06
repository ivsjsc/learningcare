import React, { useEffect, useState } from 'react';
import { Calendar, MapPin, User } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';
import {
  SHORT_DAYS,
  type ScheduleSlot,
  parseScheduleDetails,
  formatTime,
  formatScheduleSummary,
} from '../utils/scheduleUtils';

// ─── Weekly grid view ───

const ALL_DAYS = [2, 3, 4, 5, 6, 7, 1];

function WeeklyScheduleView({ slots }: { slots: ScheduleSlot[] }) {
  const daySlots: Record<number, ScheduleSlot[]> = {};
  for (const d of ALL_DAYS) daySlots[d] = [];
  for (const slot of slots) {
    for (const d of slot.weekdays) {
      if (daySlots[d]) daySlots[d].push(slot);
    }
  }

  const hasAnySlot = Object.values(daySlots).some((arr) => arr.length > 0);
  if (!hasAnySlot) return null;

  const maxSlots = Math.max(...Object.values(daySlots).map((a) => a.length), 1);
  const todayJS = new Date().getDay(); // 0=Sun, 1=Mon...

  return (
    <div style={{ overflowX: 'auto', margin: '0 -4px' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${ALL_DAYS.length}, 1fr)`,
        gap: 4,
        minWidth: 0,
      }}>
        {ALL_DAYS.map((d) => {
          const isToday = todayJS === (d === 7 ? 0 : d);
          return (
            <div key={`h-${d}`} style={{
              textAlign: 'center',
              fontSize: '0.78rem',
              fontWeight: isToday ? 800 : 600,
              color: isToday ? 'var(--c-primary)' : 'var(--c-text-muted)',
              padding: '8px 2px',
              borderBottom: isToday ? '2px solid var(--c-primary)' : '1px solid var(--c-border)',
            }}>
              {SHORT_DAYS[d]}
            </div>
          );
        })}

        {ALL_DAYS.map((d) => {
          const dayClassSlots = daySlots[d];
          const hasClass = dayClassSlots.length > 0;
          const isToday = todayJS === (d === 7 ? 0 : d);

          return (
            <div key={`c-${d}`} style={{
              minHeight: 52 * maxSlots,
              borderRadius: 'var(--r-sm)',
              background: hasClass
                ? isToday ? 'var(--c-primary-bg)' : 'var(--c-surface-2)'
                : 'transparent',
              padding: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}>
              {dayClassSlots.map((slot, idx) => (
                <div key={idx} style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: isToday ? 'var(--c-primary)' : 'var(--c-text)',
                  lineHeight: 1.3,
                  padding: '4px 2px',
                  textAlign: 'center',
                }}>
                  {slot.startTime && (
                    <div style={{ fontWeight: 700, color: isToday ? 'var(--c-primary)' : 'var(--c-text)' }}>
                      {formatTime(slot.startTime)}
                    </div>
                  )}
                  {slot.endTime && (
                    <div style={{ fontSize: '0.68rem', fontWeight: 400, color: 'var(--c-text-subtle)' }}>
                      {formatTime(slot.endTime)}
                    </div>
                  )}
                  {slot.room && (
                    <div style={{ fontSize: '0.65rem', color: 'var(--c-text-muted)', marginTop: 2 }}>
                      {slot.room}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main page ───

export function Schedule() {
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
        .catch(() => setError('Không thể tải lịch học.'))
        .finally(() => setLoading(false));
    } else {
      getStudentSelfView(user.uid)
        .then((self) => { if (self) { setStudents([self]); setSelectedId(self.studentId); } })
        .catch(() => setError('Không thể tải lịch học.'))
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

  const sched = student?.schedule;
  const classes = student?.classes ?? [];
  const parsedSlots = parseScheduleDetails(sched?.scheduleDetails ?? null);
  const readableSchedule = parsedSlots ? formatScheduleSummary(parsedSlots) : null;

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Lịch học"
        title="Lịch học"
        subtitle="Thông tin lịch học được đồng bộ từ CenterCare."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {role === 'PARENT' && students.length > 1 && (
        <StudentSelector
          students={students}
          selectedId={student?.studentId ?? ''}
          onSelect={setSelectedId}
        />
      )}

      {sched ? (
        <>
          {/* Primary schedule card */}
          <article className="spark-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12 }}>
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
                {readableSchedule && (
                  <p style={{ fontSize: '0.88rem', color: 'var(--c-primary)', marginTop: 2, fontWeight: 600 }}>
                    {readableSchedule}
                  </p>
                )}
              </div>
            </div>

            {parsedSlots && (
              <div style={{ marginTop: 8, marginBottom: 12 }}>
                <WeeklyScheduleView slots={parsedSlots} />
              </div>
            )}

            <div style={{
              display: 'flex', gap: 12, flexWrap: 'wrap',
              paddingTop: 12, borderTop: '1px solid var(--c-border)',
            }}>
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
              {sched.status && sched.status !== 'active' && (
                <span className="spark-badge spark-badge-amber">{sched.status}</span>
              )}
            </div>
          </article>

          {/* Multi-class schedules */}
          {classes.length > 1 && (
            <>
              <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--c-text-muted)', marginTop: 8 }}>
                Tất cả lớp ({classes.length})
              </p>
              <article className="spark-list">
                {classes.map((cls) => {
                  const clsParsed = parseScheduleDetails(cls.schedule?.scheduleDetails ?? null);
                  const clsReadable = clsParsed
                    ? formatScheduleSummary(clsParsed)
                    : null;

                  return (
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
                          {clsReadable && (
                            <p style={{ fontSize: '0.82rem', color: 'var(--c-primary)', marginTop: 2, fontWeight: 600 }}>
                              {clsReadable}
                            </p>
                          )}
                          <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                            {cls.teacher && (
                              <span style={{ fontSize: '0.78rem', color: 'var(--c-text-subtle)', display: 'flex', alignItems: 'center', gap: 3 }}>
                                <User size={11} /> {cls.teacher}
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
                  );
                })}
              </article>
            </>
          )}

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
