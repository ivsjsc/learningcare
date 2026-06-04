import React, { useEffect, useState } from 'react';
import { BookOpen, Calendar, CreditCard, Ticket } from 'lucide-react';
import { MetricCard } from '../components/MetricCard';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getParentStudentViews } from '../services/familyDataService';
import type { LinkedStudentSummary } from '../types/learningcare';

export function ParentDashboard() {
  const { user } = useLearningCareAuth();
  const [students, setStudents] = useState<LinkedStudentSummary[]>([]);

  useEffect(() => {
    if (user) void getParentStudentViews(user.uid).then(setStudents);
  }, [user]);

  const s = students[0];

  return (
    <section className="page-stack">
      {/* Heading */}
      <div className="section-heading">
        <span className="eyebrow">Phụ huynh</span>
        <h2>Tổng quan gia đình</h2>
        <p>Dữ liệu được liên kết theo xác thực phụ huynh – học viên từ CenterCare.</p>
      </div>

      {s ? (
        <>
          {/* Student hero card */}
          <article className="student-card">
            <div>
              <span className="sc-code">{s.studentCode}</span>
              <h3>{s.studentName}</h3>
              <p className="sc-sub">
                {s.currentClassName ?? 'Đang cập nhật lớp'}
                {s.teacherName ? ` · GV: ${s.teacherName}` : ''}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className="sc-percent">{s.progressPercent}%</span>
              <p style={{ fontSize: '0.75rem', opacity: 0.75, marginTop: '0.2rem' }}>tiến độ</p>
            </div>
          </article>

          {/* Metric grid */}
          <div className="metric-grid">
            <MetricCard
              label="Buổi còn lại"
              value={s.remainingSessions}
              hint="Tính từ điểm danh"
              icon={<Calendar size={16} />}
              variant="blue"
            />
            <MetricCard
              label="Đã học"
              value={s.countedSessions}
              hint={`Tổng ${s.totalSessions} buổi`}
              icon={<BookOpen size={16} />}
              variant="teal"
            />
            <MetricCard
              label="Voucher"
              value={s.vouchers?.availableCount ?? 0}
              hint={s.vouchers?.bestVoucherTitle}
              icon={<Ticket size={16} />}
              variant="amber"
            />
            <MetricCard
              label="Học phí"
              value={s.tuition?.status ?? '—'}
              hint={s.tuition?.dueDate}
              icon={<CreditCard size={16} />}
              variant="emerald"
            />
          </div>
        </>
      ) : (
        <article className="empty-card">
          <p style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>👨‍👩‍👧</p>
          <h3>Chưa có học viên liên kết</h3>
          <p>Vào <strong>Tài khoản</strong> để gửi yêu cầu liên kết bằng mã học viên và 4 số cuối SĐT đã lưu tại trung tâm.</p>
        </article>
      )}
    </section>
  );
}
