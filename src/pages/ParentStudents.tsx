import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, GraduationCap, CheckCircle, AlertCircle, Clock } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { SparkEmptyState } from '../components/SparkEmptyState';
import { SparkSkeleton } from '../components/SparkSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

const TUITION_BADGE: Record<string, { cls: string; label: string; icon: typeof CheckCircle }> = {
  paid:    { cls: 'spark-badge-green', label: 'Đã thanh toán',   icon: CheckCircle },
  unpaid:  { cls: 'spark-badge-amber', label: 'Chưa thanh toán', icon: Clock },
  partial: { cls: 'spark-badge-amber', label: 'Thanh toán 1 phần', icon: Clock },
  overdue: { cls: 'spark-badge-rose',  label: 'Quá hạn',         icon: AlertCircle },
};

export function ParentStudents() {
  const { user } = useLearningCareAuth();
  const navigate = useNavigate();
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
        subtitle={students.length > 0
          ? `${students.length} học viên · Nhấn để xem chi tiết`
          : 'Một phụ huynh có thể theo dõi nhiều học viên đã được trung tâm xác thực.'}
      />

      {error && <ErrorBanner message={error} onRetry={() => window.location.reload()} />}

      {students.length > 0 ? (
        <article className="spark-list">
          {students.map((student) => {
            const att = student.attendance;
            const total = att?.total ?? 0;
            const attRate = total > 0
              ? Math.round(((att.present + att.late) / total) * 100)
              : null;

            const tuitionKey = student.tuition?.status ?? '';
            const tuitionCfg = TUITION_BADGE[tuitionKey];
            const TuitionIcon = tuitionCfg?.icon;

            return (
              <div
                className="spark-list-item"
                key={student.studentId}
                onClick={() => navigate('/parent/attendance')}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <div style={{
                    width: 46, height: 46, borderRadius: '50%',
                    background: 'var(--grad-primary)',
                    display: 'grid', placeItems: 'center', flexShrink: 0,
                  }}>
                    <GraduationCap size={20} color="white" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="spark-list-item-row" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <span className="list-title">{student.studentName}</span>
                        <p className="list-sub" style={{ marginTop: 2 }}>
                          {student.studentCode}
                          {student.className ? ` · ${student.className}` : ''}
                        </p>
                        {student.schedule?.teacherName && (
                          <p className="list-sub" style={{ marginTop: 2 }}>
                            GV: {student.schedule.teacherName}
                          </p>
                        )}
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
                        <p style={{ fontWeight: 700, fontSize: '1.15rem', color: 'var(--c-primary)', lineHeight: 1 }}>
                          {student.remainingSessions?.remainingSessions ?? '—'}
                        </p>
                        <p style={{ fontSize: '0.68rem', color: 'var(--c-text-muted)', marginTop: 2 }}>buổi còn</p>
                      </div>
                    </div>

                    {/* Badges row */}
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {attRate != null && (
                        <span className={`spark-badge ${attRate >= 80 ? 'spark-badge-green' : attRate >= 60 ? 'spark-badge-amber' : 'spark-badge-rose'}`}>
                          Chuyên cần {attRate}%
                        </span>
                      )}
                      {tuitionCfg && (
                        <span className={`spark-badge ${tuitionCfg.cls}`}>
                          <TuitionIcon size={10} />
                          {tuitionCfg.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </article>
      ) : (
        <SparkEmptyState
          icon={<Users size={28} color="var(--c-primary)" />}
          title="Chưa có học viên liên kết"
          description="Vào Tài khoản để gửi yêu cầu liên kết bằng mã học viên."
          action={
            <button
              className="spark-btn spark-btn-primary spark-btn-sm"
              onClick={() => navigate('/settings')}
              type="button"
            >
              Liên kết học viên
            </button>
          }
        />
      )}
    </section>
  );
}
