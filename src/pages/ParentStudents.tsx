import React, { useEffect, useState } from 'react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function ParentStudents() {
  const { user } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);

  useEffect(() => {
    if (user) {
      void getParentStudentViews(user.uid).then(setStudents);
    }
  }, [user]);

  return (
    <section className="page-stack">
      <div className="section-heading"><h2>Học viên liên kết</h2><p>Một phụ huynh có thể theo dõi nhiều học viên đã được trung tâm xác thực.</p></div>
      {students.map((student) => (
        <article className="list-card" key={student.studentId}>
          <strong>{student.studentName}</strong>
          <span>{student.studentCode} · {student.currentClassName ?? 'Đang cập nhật lớp'}</span>
        </article>
      ))}
    </section>
  );
}
