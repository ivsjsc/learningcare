import React, { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin, User, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSchedule, getStudentSelfView } from '../services/familyDataService';
import type { ScheduleSession } from '../types/learningcare';

const ATTENDANCE_BADGE: Record<string, string> = {
  present: 'spark-badge-green',
  absent:  'spark-badge-rose',
  late:    'spark-badge-amber',
  excused: 'spark-badge-blue',
};

const ATTENDANCE_LABEL: Record<string, string> = {
  present: 'Có mặt',
  absent:  'Vắng',
  late:    'Đi trễ',
  excused: 'Có phép',
};

function parseDate(dateStr: string): { day: string; month: string; isPast: boolean } {
  try {
    const d = new Date(dateStr);
    const day = d.getDate().toString().padStart(2, '0');
    const month = d.toLocaleDateString('vi-VN', { month: 'short' });
    const isPast = d < new Date();
    return { day, month, isPast };
  } catch {
    return { day: '--', month: '', isPast: false };
  }
}

export function Schedule() {
  const { user, role } = useLearningCareAuth();
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const fetchSchedule = async () => {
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
          const data = await getStudentSchedule(studentId);
          setSessions(data);
        }
      } catch {
        setError('Không thể tải lịch học.');
      } finally {
        setLoading(false);
      }
    };

    fetchSchedule();
  }, [role, user]);

  const now = new Date();
  const upcoming = sessions
    .filter((s) => !s.status || s.status === 'scheduled' || new Date(s.startTime) >= now)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  const past = sessions
    .filter((s) => s.status === 'completed' || (s.attendanceStatus && new Date(s.startTime) < now))
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());

  const displaySessions = tab === 'upcoming' ? upcoming : past;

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
        eyebrow="Lịch học"
        title="Lịch học"
        subtitle="Lịch học và điểm danh được đồng bộ từ CenterCare."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {/* Tab filter */}
      {sessions.length > 0 && (
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`spark-btn spark-btn-sm ${tab === 'upcoming' ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
            onClick={() => setTab('upcoming')}
            type="button"
          >
            Sắp tới ({upcoming.length})
          </button>
          <button
            className={`spark-btn spark-btn-sm ${tab === 'past' ? 'spark-btn-primary' : 'spark-btn-ghost'}`}
            onClick={() => setTab('past')}
            type="button"
          >
            Đã học ({past.length})
          </button>
        </div>
      )}

      {displaySessions.length > 0 ? (
        <article className="spark-list">
          {displaySessions.map((session) => {
            const dateInfo = parseDate(session.startTime);
            const isCancelled = session.status === 'cancelled';

            return (
              <div
                className={`spark-schedule-item ${isCancelled ? 'cancelled' : ''}`}
                key={session.id}
              >
                <div className="sched-date">
                  <p className="sched-day">{dateInfo.day}</p>
                  <p className="sched-month">{dateInfo.month}</p>
                </div>
                <div className="sched-info">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <p className="sched-title">
                      {session.subject ?? session.className ?? 'Buổi học'}
                      {isCancelled && (
                        <span className="spark-badge spark-badge-gray" style={{ marginLeft: 8 }}>
                          Đã hủy
                        </span>
                      )}
                    </p>
                    {session.attendanceStatus && !isCancelled && (
                      <span className={`spark-badge ${ATTENDANCE_BADGE[session.attendanceStatus] ?? 'spark-badge-gray'}`}>
                        {ATTENDANCE_LABEL[session.attendanceStatus] ?? session.attendanceStatus}
                      </span>
                    )}
                  </div>
                  <p className="sched-meta">
                    <Clock size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                    {new Date(session.startTime).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {session.endTime && ` - ${new Date(session.endTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}
                    {session.teacherName && (
                      <>
                        <span style={{ margin: '0 6px' }}>·</span>
                        <User size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 2 }} />
                        {session.teacherName}
                      </>
                    )}
                    {session.roomName && (
                      <>
                        <span style={{ margin: '0 6px' }}>·</span>
                        <MapPin size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 2 }} />
                        {session.roomName}
                      </>
                    )}
                  </p>
                  {isCancelled && (
                    <p style={{ fontSize: '0.78rem', color: 'var(--c-text-subtle)', marginTop: 4 }}>
                      Buổi hủy không tính vào số buổi đã sử dụng.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </article>
      ) : sessions.length > 0 ? (
        <SparkEmptyState
          icon={<Calendar size={28} color="var(--c-primary)" />}
          title={tab === 'upcoming' ? 'Không có lịch học sắp tới' : 'Chưa có buổi học nào'}
          description="Hãy kiểm tra lại sau."
        />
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
