import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle, Clock, XCircle, AlertTriangle } from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getAttendanceSummary, getParentStudentViews, getStudentSelfView } from '../services/familyDataService';
import type { AttendanceSummary } from '../types/learningcare';

export function Attendance() {
  const { user, role } = useLearningCareAuth();
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const fetchSummary = async () => {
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
          const data = await getAttendanceSummary(studentId);
          setSummary(data);
        }
      } catch {
        setError('Không thể tải dữ liệu điểm danh.');
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [role, user]);

  if (loading) {
    return (
      <section className="page-stack">
        <SparkSkeleton type="page" />
      </section>
    );
  }

  const total = summary
    ? summary.present + summary.late + summary.absent + summary.excused
    : 0;
  const attendanceRate = total > 0
    ? Math.round(((summary!.present + summary!.late) / total) * 100)
    : 0;

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Theo dõi"
        title="Điểm danh"
        subtitle="Tổng hợp chuyên cần và lịch sử điểm danh của học viên."
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {summary ? (
        <>
          {/* Attendance rate card */}
          <article className="spark-card" style={{ textAlign: 'center' }}>
            <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--c-text-muted)', marginBottom: 12 }}>
              Tỷ lệ chuyên cần
            </p>
            <div className="spark-progress-bar" style={{ height: 10, marginBottom: 8 }}>
              <div
                className={`bar-fill ${attendanceRate >= 80 ? 'green' : attendanceRate >= 60 ? 'amber' : ''}`}
                style={{
                  width: `${attendanceRate}%`,
                  background: attendanceRate < 60 ? 'var(--c-danger)' : undefined,
                }}
              />
            </div>
            <p style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--c-text)', letterSpacing: '-0.02em' }}>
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
              value={summary.present}
              hint={total > 0 ? `${Math.round((summary.present / total) * 100)}%` : undefined}
              icon={<CheckCircle size={16} />}
              variant="emerald"
            />
            <MetricCard
              label="Đi trễ"
              value={summary.late}
              icon={<Clock size={16} />}
              variant="amber"
            />
            <MetricCard
              label="Vắng"
              value={summary.absent}
              hint={total > 0 ? `${Math.round((summary.absent / total) * 100)}%` : undefined}
              icon={<XCircle size={16} />}
              variant="rose"
            />
            <MetricCard
              label="Có phép"
              value={summary.excused}
              icon={<AlertTriangle size={16} />}
              variant="blue"
            />
          </div>

          {/* Info note */}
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
