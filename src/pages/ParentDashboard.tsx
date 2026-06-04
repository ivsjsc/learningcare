import React, { useEffect, useState } from 'react';
import { MetricCard } from '../components/MetricCard';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function ParentDashboard() {
  const { user } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);

  useEffect(() => {
    if (user) {
      void getParentStudentViews(user.uid).then(setStudents);
    }
  }, [user]);

  const primaryStudent = students[0];

  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Phụ huynh</span>
        <h2>Tổng quan gia đình</h2>
        <p>Dữ liệu được scope theo liên kết phụ huynh - học viên đã xác thực từ CenterCare.</p>
      </div>

      {primaryStudent ? (
        <>
          <article className="student-card">
            <div>
              <span>{primaryStudent.studentCode}</span>
              <h3>{primaryStudent.studentName}</h3>
              <p>{primaryStudent.currentClassName ?? 'Đang cập nhật lớp'} · {primaryStudent.teacherName ?? 'Đang cập nhật GV'}</p>
            </div>
            <strong>{primaryStudent.progressPercent}%</strong>
          </article>
          <div className="metric-grid">
            <MetricCard label="Buổi còn lại" value={primaryStudent.remainingSessions} hint="Tính từ dữ liệu điểm danh" />
            <MetricCard label="Đã học/tính buổi" value={primaryStudent.countedSessions} hint={`${primaryStudent.totalSessions} buổi toàn khóa`} />
            <MetricCard label="Voucher khả dụng" value={primaryStudent.vouchers?.availableCount ?? 0} hint={primaryStudent.vouchers?.bestVoucherTitle} />
            <MetricCard label="Học phí" value={primaryStudent.tuition?.status ?? 'updating'} hint={primaryStudent.tuition?.dueDate} />
          </div>
        </>
      ) : (
        <article className="empty-card">
          <h3>Chưa có học viên liên kết</h3>
          <p>Vào Tài khoản để gửi yêu cầu liên kết bằng mã học viên và OTP/số điện thoại đã lưu tại trung tâm.</p>
        </article>
      )}
    </section>
  );
}
