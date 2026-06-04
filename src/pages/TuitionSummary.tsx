import React, { useEffect, useState } from 'react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function TuitionSummary() {
  const { user } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);

  useEffect(() => {
    if (user) void getParentStudentViews(user.uid).then(setStudents);
  }, [user]);

  return <section className="page-stack"><div className="section-heading"><h2>Học phí</h2><p>Phụ huynh chỉ xem trạng thái tổng hợp, không query trực tiếp tuitionRecords.</p></div>{students.map((student) => <article className="list-card" key={student.studentId}><strong>{student.studentName}</strong><span>Trạng thái: {student.tuition?.status ?? 'Đang cập nhật'}</span><span>Còn phải đóng: {(student.tuition?.amountDue ?? 0).toLocaleString('vi-VN')}đ</span></article>)}</section>;
}
