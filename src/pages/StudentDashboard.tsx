import React, { useEffect, useState } from 'react';
import { MetricCard } from '../components/MetricCard';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getStudentSelfView } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function StudentDashboard() {
  const { user } = useLearningCareAuth();
  const [student, setStudent] = useState<LinkedStudentSummary | null>(null);

  useEffect(() => {
    if (user) {
      void getStudentSelfView(user.uid).then(setStudent);
    }
  }, [user]);

  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Học viên</span>
        <h2>Hôm nay học gì?</h2>
        <p>Theo dõi mục tiêu, tiến độ và điểm thưởng cá nhân của em.</p>
      </div>

      {student ? (
        <>
          <article className="student-card cheerful">
            <div>
              <span>{student.studentCode}</span>
              <h3>{student.studentName}</h3>
              <p>Khóa hiện tại: {student.courseName ?? 'Đang cập nhật'}</p>
            </div>
            <strong>{student.progressPercent}%</strong>
          </article>
          <div className="metric-grid">
            <MetricCard label="Buổi còn lại" value={student.remainingSessions} />
            <MetricCard label="Buổi học bù" value={student.makeupSessions} />
            <MetricCard label="Lịch kế tiếp" value={student.nextSession?.startTime ?? 'Đang cập nhật'} hint={student.nextSession?.roomName} />
          </div>
        </>
      ) : (
        <article className="empty-card">
          <h3>Hồ sơ học viên chưa sẵn sàng</h3>
          <p>Vui lòng liên hệ IVS để kích hoạt tài khoản học viên LearningCare.</p>
        </article>
      )}
    </section>
  );
}
