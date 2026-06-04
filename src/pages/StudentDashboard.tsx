import React, { useEffect, useState } from 'react';
import { BookOpen, Calendar, Clock } from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function StudentDashboard() {
  const { user } = useLearningCareAuth();
  const [student, setStudent] = useState<LinkedStudentSummary | null>(null);

  useEffect(() => {
    if (user) void getStudentSelfView(user.uid).then(setStudent);
  }, [user]);

  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Học viên</span>
        <h2>Hôm nay học gì?</h2>
        <p>Theo dõi mục tiêu, tiến độ và điểm thưởng cá nhân.</p>
      </div>

      {student ? (
        <>
          {/* Student hero card – cheerful green */}
          <article className="student-card cheerful">
            <div>
              <span className="sc-code">{student.studentCode}</span>
              <h3>{student.studentName}</h3>
              <p className="sc-sub">Khóa: {student.courseName ?? 'Đang cập nhật'}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="sc-percent">{student.progressPercent}%</span>
              <p style={{ fontSize: '0.75rem', opacity: 0.75, marginTop: '0.2rem' }}>tiến độ</p>
            </div>
          </article>

          {/* Metric grid */}
          <div className="metric-grid">
            <MetricCard
              label="Buổi còn lại"
              value={student.remainingSessions}
              icon={<Calendar size={16} />}
              variant="blue"
            />
            <MetricCard
              label="Buổi học bù"
              value={student.makeupSessions}
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Lịch kế tiếp"
              value={student.nextSession?.startTime ?? '—'}
              hint={student.nextSession?.roomName}
              icon={<Clock size={16} />}
              variant="emerald"
            />
          </div>
        </>
      ) : (
        <article className="empty-card">
          <p style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🎓</p>
          <h3>Hồ sơ chưa sẵn sàng</h3>
          <p>Vui lòng liên hệ IVS để kích hoạt tài khoản học viên LearningCare.</p>
        </article>
      )}
    </section>
  );
}
