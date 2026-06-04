import React from 'react';
import { Award, Star, Target, Flame } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';

export function StudentBadges() {
  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Thành tích"
        title="Huy hiệu"
        subtitle="Huy hiệu khuyến khích học viên duy trì thói quen học tập tốt."
      />

      {/* Badge showcase — empty state with visual cards */}
      <div className="spark-metric-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="spark-achievement" style={{ opacity: 0.4 }}>
          <div className="ach-icon" style={{ background: 'var(--c-surface-3)' }}>
            <Flame size={24} color="var(--c-text-subtle)" />
          </div>
          <h4>Streak Master</h4>
          <p>Đi học liên tục 7 ngày</p>
        </div>
        <div className="spark-achievement" style={{ opacity: 0.4 }}>
          <div className="ach-icon" style={{ background: 'var(--c-surface-3)' }}>
            <Star size={24} color="var(--c-text-subtle)" />
          </div>
          <h4>Top Performer</h4>
          <p>Hoàn thành xuất sắc</p>
        </div>
        <div className="spark-achievement" style={{ opacity: 0.4 }}>
          <div className="ach-icon" style={{ background: 'var(--c-surface-3)' }}>
            <Target size={24} color="var(--c-text-subtle)" />
          </div>
          <h4>Goal Crusher</h4>
          <p>Hoàn thành 5 mục tiêu</p>
        </div>
        <div className="spark-achievement" style={{ opacity: 0.4 }}>
          <div className="ach-icon" style={{ background: 'var(--c-surface-3)' }}>
            <Award size={24} color="var(--c-text-subtle)" />
          </div>
          <h4>Rising Star</h4>
          <p>Tiến bộ vượt bậc</p>
        </div>
      </div>

      <div className="spark-card" style={{
        textAlign: 'center',
        padding: '20px',
        borderStyle: 'dashed',
      }}>
        <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--c-text)' }}>
          Chưa có huy hiệu
        </p>
        <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
          Tiếp tục học tập chăm chỉ để nhận huy hiệu từ giáo viên!
        </p>
      </div>
    </section>
  );
}
