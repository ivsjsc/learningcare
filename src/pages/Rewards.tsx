import React from 'react';
import { Trophy, Star, Gift, Users } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';

export function Rewards() {
  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Điểm thưởng"
        title="Quà tặng & Điểm thưởng"
        subtitle="Sổ điểm thưởng theo tài khoản và học viên."
      />

      {/* Points overview — static placeholder for Phase 2 */}
      <article className="spark-card" style={{ textAlign: 'center' }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--c-warning-bg), #fde68a40)',
          display: 'grid', placeItems: 'center',
          margin: '0 auto 16px',
        }}>
          <Trophy size={28} color="var(--c-warning)" />
        </div>
        <p style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--c-text)', letterSpacing: '-0.02em' }}>
          —
        </p>
        <p style={{ fontSize: '0.88rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
          Điểm thưởng
        </p>
      </article>

      {/* Feature cards */}
      <div className="spark-metric-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-warning-bg)' }}>
            <Star size={24} color="var(--c-warning)" />
          </div>
          <h4>Tích điểm</h4>
          <p>Tích lũy điểm từ điểm danh và học tập</p>
        </div>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-success-bg)' }}>
            <Gift size={24} color="var(--c-success)" />
          </div>
          <h4>Đổi quà</h4>
          <p>Đổi điểm thành quà tặng hoặc ưu đãi</p>
        </div>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-primary-bg)' }}>
            <Users size={24} color="var(--c-primary)" />
          </div>
          <h4>Giới thiệu</h4>
          <p>Nhận thưởng khi giới thiệu học viên mới</p>
        </div>
        <div className="spark-achievement">
          <div className="ach-icon" style={{ background: 'var(--c-accent-bg)' }}>
            <Trophy size={24} color="var(--c-accent)" />
          </div>
          <h4>Bảng xếp hạng</h4>
          <p>So sánh tiến độ với bạn học</p>
        </div>
      </div>

      {/* Phase 2 notice */}
      <div className="spark-card" style={{
        textAlign: 'center',
        padding: '20px',
        borderStyle: 'dashed',
      }}>
        <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--c-text)' }}>
          Sắp ra mắt — Phase 2
        </p>
        <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', marginTop: 4 }}>
          Tính năng điểm thưởng và gamification đang được phát triển.
          Tiếp tục học tốt nhé!
        </p>
      </div>
    </section>
  );
}
