import React from 'react';
import { Target, BookOpen, Clock, TrendingUp } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';

export function StudentGoals() {
  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Cá nhân"
        title="Mục tiêu học tập"
        subtitle="Các mục tiêu tuần/tháng được giáo viên cập nhật để học viên tự theo dõi."
      />

      {/* Goal categories — visual placeholder */}
      <div className="spark-metric-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-primary-bg)' }}>
            <BookOpen size={24} color="var(--c-primary)" />
          </div>
          <h4>Mục tiêu tuần</h4>
          <p>Mục tiêu ngắn hạn theo tuần</p>
        </div>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-accent-bg)' }}>
            <Clock size={24} color="var(--c-accent)" />
          </div>
          <h4>Mục tiêu tháng</h4>
          <p>Kết quả cần đạt trong tháng</p>
        </div>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-success-bg)' }}>
            <TrendingUp size={24} color="var(--c-success)" />
          </div>
          <h4>Tiến bộ</h4>
          <p>Theo dõi sự cải thiện</p>
        </div>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-warning-bg)' }}>
            <Target size={24} color="var(--c-warning)" />
          </div>
          <h4>Thử thách</h4>
          <p>Thử thách đặc biệt từ giáo viên</p>
        </div>
      </div>

      <div className="spark-card" style={{
        textAlign: 'center',
        padding: '20px',
        borderStyle: 'dashed',
      }}>
        <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--c-text)' }}>
          Chưa có mục tiêu mới
        </p>
        <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
          Hãy kiểm tra lại sau buổi học kế tiếp. Giáo viên sẽ cập nhật mục tiêu cho bạn.
        </p>
      </div>
    </section>
  );
}
