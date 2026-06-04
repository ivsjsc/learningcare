import React, { useEffect, useState } from 'react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews, getStudentLearningPath, getStudentSelfView } from '../services/familyDataService';
import type { StudentLearningPath } from '../types/learningcare';

export function LearningPath() {
  const { user, role } = useLearningCareAuth();
  const [path, setPath] = useState<StudentLearningPath | null>(null);

  useEffect(() => {
    if (!user) return;

    if (role === 'PARENT') {
      void getParentStudentViews(user.uid).then((students) => {
        if (students[0]) void getStudentLearningPath(students[0].studentId).then(setPath);
      });
    }

    if (role === 'STUDENT') {
      void getStudentSelfView(user.uid).then((student) => {
        if (student) void getStudentLearningPath(student.studentId).then(setPath);
      });
    }
  }, [role, user]);

  return (
    <section className="page-stack">
      <div className="section-heading"><h2>Lộ trình học</h2><p>Tiến độ được đồng bộ từ milestones đã scope theo studentId/enrollmentId.</p></div>
      {path ? (
        <article className="progress-card">
          <div className="progress-ring">{path.progressPercent}%</div>
          <h3>Level hiện tại: {path.currentLevel}</h3>
          <p>Hoàn thành {path.completedMilestones}/{path.totalMilestones} cột mốc.</p>
          <blockquote>{path.lastTeacherComment ?? 'Giáo viên sẽ cập nhật nhận xét định kỳ.'}</blockquote>
        </article>
      ) : <article className="empty-card">Chưa có dữ liệu lộ trình.</article>}
    </section>
  );
}
