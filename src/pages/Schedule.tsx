import React, { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin, User } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

// ─── Schedule parsing helpers ───

const VIETNAMESE_DAYS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'CN',
};

const SHORT_DAYS: Record<number, string> = {
  1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7', 7: 'CN',
};

interface ScheduleSlot {
  weekdays: number[];
  startTime?: string;
  endTime?: string;
  room?: string;
  note?: string;
}

/**
 * Try to parse scheduleDetails as JSON array of schedule slots.
 * Returns null if not valid JSON or not in expected format.
 */
function parseScheduleDetails(raw: string | null): ScheduleSlot[] | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    // Validate structure
    if (arr.length === 0 || !arr[0]?.weekdays) return null;
    return arr as ScheduleSlot[];
  } catch {
    return null;
  }
}

/**
 * Format a time string "HH:MM" to a shorter display.
 */
function formatTime(time?: string): string {
  if (!time) return '';
  // Already "HH:MM" format
  if (/^\d{1,2}:\d{2}$/.test(time)) return time;
  return time;
}

/**
 * Build a human-readable summary from parsed schedule slots.
 */
function formatScheduleSummary(slots: ScheduleSlot[]): string {
  return slots.map((slot) => {
    const days = slot.weekdays
      .sort((a, b) => a - b)
      .map((d) => VIETNAMESE_DAYS[d] || `Day ${d}`)
      .join(', ');
    const time = slot.startTime
      ? ` ${formatTime(slot.startTime)}${slot.endTime ? ` - ${formatTime(slot.endTime)}` : ''}`
      : '';
    return `${days}${time}`;
  }).join(' | ');
}

// ─── Weekly view component ───

const ALL_DAYS = [2, 3, 4, 5, 6, 7, 1]; // Mon-Sun display order

function WeeklyScheduleView({ slots, className }: { slots: ScheduleSlot[]; className?: string }) {
  // Build a map: day number -> slots on that day
  const daySlots: Record<number, ScheduleSlot[]> = {};
  for (const d of ALL_DAYS) daySlots[d] = [];
  for (const slot of slots) {
    for (const d of slot.weekdays) {
      if (daySlots[d]) daySlots[d].push(slot);
    }
  }

  const hasAnySlot = Object.values(daySlots).some((arr) => arr.length > 0);
  if (!hasAnySlot) return null;

  // Find the max number of overlapping slots in a single day
  const maxSlots = Math.max(...Object.values(daySlots).map((a) => a.length), 1);

  return (
    <div style={{ overflowX: 'auto', margin: '0 -4px' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${ALL_DAYS.length}, 1fr)`,
          gap: 4,
          minWidth: 0,
        }}
      >
        {/* Day headers */}
        {ALL_DAYS.map((d) => {
          const isToday = new Date().getDay() === (d === 7 ? 0 : d);
          return (
            <div
              key={`h-${d}`}
              style={{
                textAlign: 'center',
                fontSize: '0.78rem',
                fontWeight: isToday ? 800 : 600,
                color: isToday ? 'var(--c-primary)' : 'var(--c-text-muted)',
                padding: '8px 2px',
                borderBottom: isToday ? '2px solid var(--c-primary)' : '1px solid var(--c-border)',
              }}
            >
              {SHORT_DAYS[d]}
            </div>
          );
        })}

        {/* Slot cells */}
        {ALL_DAYS.map((d) => {
          const dayClassSlots = daySlots[d];
          const hasClass = dayClassSlots.length > 0;
          const isToday = new Date().getDay() === (d === 7 ? 0 : d);

          return (
            <div
              key={`c-${d}`}
              style={{
                minHeight: 44 * maxSlots,
                borderRadius: 'var(--r-sm)',
                background: hasClass
                  ? isToday ? 'var(--c-primary-bg)' : 'var(--c-surface-2)'
                  : 'transparent',
                padding: '4px',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              {dayClassSlots.map((slot, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: isToday ? 'var(--c-primary)' : 'var(--c-text)',
                    lineHeight: 1.3,
                    padding: '4px 2px',
                    textAlign: 'center',
                  }}
                >
                  {slot.startTime && (
                    <div style={{ fontSize: '0.7rem', fontWeight: 400, color: 'var(--c-text-muted)' }}>
                      {formatTime(slot.startTime)}
                    </div>
                  )}
                  {slot.endTime && (
                    <div style={{ fontSize: '0.68rem', fontWeight: 400, color: 'var(--c-text-subtle)' }}>
                      {formatTime(slot.endTime)}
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

  // Try parsing scheduleDetails
  const parsedSlots = parseScheduleDetails(sched?.scheduleDetails ?? null);
  const readableSchedule = parsedSlots
    ? formatScheduleSummary(parsedSlots)
    : sched?.scheduleDetails;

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

            {/* Weekly calendar grid */}
            {parsedSlots && (
              <div style={{ marginTop: 8, marginBottom: 12 }}>
                <WeeklyScheduleView slots={parsedSlots} className={sched.className ?? undefined} />
              </div>
            )}

            {/* Details */}
            <div style={{
              display: 'flex', gap: 12, flexWrap: 'wrap',
              paddingTop: 12, borderTop: '1px solid var(--c-border)',
            }}>
              {sched.teacherName && (
                <span style={{
                  fontSize: '0.82rem', color: 'var(--c-text-muted)',
                  display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  <User size={13} /> {sched.teacherName}
                </span>
              )}
              {sched.room && (
                <span style={{
                  fontSize: '0.82rem', color: 'var(--c-text-muted)',
                  display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  <MapPin size={13} /> {sched.room}
                </span>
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
                    : cls.schedule?.scheduleDetails;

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
                  );
                })}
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
