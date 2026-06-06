import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle, Clock, XCircle, AlertTriangle } from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { StudentSelector } from '../components/StudentSelector';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

const STATUS_LABEL: Record<string, string> = {
  present: 'Có mặt',
  late:    'Đi trễ',
  absent:  'Vắng',
  excused: 'Có phép',
};

const STATUS_BADGE: Record<string, string> = {
  present: 'spark-badge-green',
  late:    'spark-badge-amber',
  absent:  'spark-badge-rose',
  excused: 'spark-badge-blue',
};

export function Attendance() {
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
        .catch(() => setError('Không thể tải dữ liệu điểm danh.'))
        .finally(() => setLoading(false));
    } else {
      getStudentSelfView(user.uid)
        .then((self) => { if (self) { setStudents([self]); setSelectedId(self.studentId); } })
        .catch(() => setError('Không thể tải dữ liệu điểm danh.'))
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

  const att = student?.attendance;
  const total = att?.total ?? 0;
  const attendanceRate = total > 0
    ? Math.round(((att!.present + att!.late) / total) * 100)
    : 0;

  const rateColor = attendanceRate >= 80 ? 'var(--c-success)'
    : attendanceRate >= 60 ? 'var(--c-warning)'
    : 'var(--c-danger)';

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Theo dõi"
        title="Điểm danh"
        subtitle="Tổng hợp chuyên cần và lịch sử điểm danh của học viên."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {role === 'PARENT' && students.length > 1 && (
        <StudentSelector
          students={students}
          selectedId={student?.studentId ?? ''}
          onSelect={setSelectedId}
        />
      )}

      {att && total > 0 ? (
        <>
          {/* Attendance rate card */}
          <article className="spark-card" style={{ textAlign: 'center' }}>
            {student && (
              <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--c-text-muted)', marginBottom: 4 }}>
                {student.studentName}
                {student.className ? ` · ${student.className}` : ''}
              </p>
            )}
            <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--c-text-muted)', marginBottom: 12 }}>
              Tỷ lệ chuyên cần
            </p>
            <div className="spark-progress-bar" style={{ height: 10, marginBottom: 8 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${attendanceRate}%`,
                  background: rateColor,
                  transition: 'width 0.6s ease',
                }}
              />
            </div>
            <p style={{ fontSize: '1.8rem', fontWeight: 800, color: rateColor, letterSpacing: '-0.02em' }}>
              {attendanceRate}%
            </p>
            <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
              Tổng {total} buổi đã điểm danh
            </p>
          </article>

          {/* Metric grid */}
          <div className="metric-grid">
            <MetricCard
              label="Có mặt"
              value={att.present}
              hint={total > 0 ? `${Math.round((att.present / total) * 100)}%` : undefined}
              icon={<CheckCircle size={16} />}
              variant="emerald"
            />
            <MetricCard
              label="Đi trễ"
              value={att.late}
              hint={total > 0 ? `${Math.round((att.late / total) * 100)}%` : undefined}
              icon={<Clock size={16} />}
              variant="amber"
            />
            <MetricCard
              label="Vắng"
              value={att.absent}
              hint={total > 0 ? `${Math.round((att.absent / total) * 100)}%` : undefined}
              icon={<XCircle size={16} />}
              variant="rose"
            />
            <MetricCard
              label="Có phép"
              value={att.excused}
              icon={<AlertTriangle size={16} />}
              variant="blue"
            />
          </div>

          {/* Recent attendance history */}
          {att.recent.length > 0 && (
            <>
              <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--c-text-muted)', marginTop: 8 }}>
                Lịch sử gần đây ({att.recent.length} buổi)
              </p>
              <article className="spark-list">
                {att.recent.map((record, idx) => (
                  <div className="spark-list-item" key={idx}>
                    <div className="spark-list-item-row">
                      <div>
                        <span className="list-title">{record.date ?? '—'}</span>
                        {record.classId && (
                          <span style={{ fontSize: '0.78rem', color: 'var(--c-text-subtle)', marginLeft: 8 }}>
                            {record.classId}
                          </span>
                        )}
                        {record.note && (
                          <p style={{ fontSize: '0.78rem', color: 'var(--c-text-muted)', marginTop: 2, fontStyle: 'italic' }}>
                            {record.note}
                          </p>
                        )}
                      </div>
                      <span className={`spark-badge ${STATUS_BADGE[record.status ?? ''] ?? 'spark-badge-gray'}`}>
                        {STATUS_LABEL[record.status ?? ''] ?? record.status ?? '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </article>
            </>
          )}

          <div className="spark-card" style={{ padding: '12px 16px' }}>
            <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', lineHeight: 1.5 }}>
              Buổi học bị hủy hoặc nghỉ có phép không tính vào số buổi đã sử dụng.
              Dữ liệu được đồng bộ từ hệ thống CenterCare.
            </p>
          </div>
        </>
      ) : (
        <SparkEmptyState
          icon={<Calendar size={28} color="var(--c-primary)" />}
          title="Chưa có tổng hợp điểm danh"
          description="Dữ liệu điểm danh sẽ xuất hiện sau khi học viên tham gia buổi học đầu tiên."
        />
      )}
    </section>
  );
}
