import React from 'react';
import { Trophy } from 'lucide-react';

export function Rewards() {
  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Điểm thưởng</span>
        <h2>Quà tặng &amp; Điểm thưởng</h2>
        <p>Sổ điểm thưởng scope theo tài khoản/học viên hiện tại.</p>
      </div>

      <article className="empty-card">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.75rem' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--c-amber-bg), #fde68a40)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Trophy size={28} color="var(--c-amber)" />
          </div>
        </div>
        <h3>Sắp ra mắt — Phase 2</h3>
        <p>Tính năng điểm thưởng đang được phát triển và sẽ ra mắt sớm.<br />Em tiếp tục học tốt nhé! 🌟</p>
      </article>
    </section>
  );
}
