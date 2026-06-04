import React, { useEffect, useState } from 'react';
import { MetricCard } from '../components/MetricCard';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getAttendanceSummary, getParentStudentViews } from '../services/familyDataService';
import type { AttendanceSummary } from '../types/learningcare';

export function Attendance() {
  const { user } = useLearningCareAuth();
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);

  useEffect(() => {
    if (user) {
      void getParentStudentViews(user.uid).then((students) => {
        if (students[0]) void getAttendanceSummary(students[0].studentId).then(setSummary);
      });
    }
  }, [user]);

  return <section className="page-stack"><div className="section-heading"><h2>Điểm danh</h2><p>Không đọc trực tiếp collection attendanceRecords; chỉ hiển thị summary đã scope.</p></div>{summary ? <div className="metric-grid"><MetricCard label="Có mặt" value={summary.present} /><MetricCard label="Đi trễ" value={summary.late} /><MetricCard label="Vắng" value={summary.absent} /><MetricCard label="Nghỉ phép" value={summary.excused} /></div> : <article className="empty-card">Chưa có tổng hợp điểm danh.</article>}</section>;
}
