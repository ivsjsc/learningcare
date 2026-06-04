import React, { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getVoucherWallet } from '../services/familyDataService';
import type { VoucherWalletItem } from '../types/learningcare';

const STATUS_BADGE: Record<string, string> = {
  available: 'badge-emerald',
  used:      'badge-blue',
  expired:   'badge-rose',
};

const STATUS_LABEL: Record<string, string> = {
  available: 'Khả dụng',
  used:      'Đã dùng',
  expired:   'Hết hạn',
};

export function Vouchers() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<VoucherWalletItem[]>([]);

  useEffect(() => {
    if (user) void getVoucherWallet(user.uid).then(setItems);
  }, [user]);

  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Ưu đãi</span>
        <h2>Voucher của bạn</h2>
        <p>Voucher được khóa theo tài khoản phụ huynh/học viên để tránh sử dụng nhầm.</p>
      </div>

      {items.length ? (
        <div className="page-stack">
          {items.map((item) => (
            <article className="voucher-card" key={item.id}>
              <span className="vc-source">{item.source}</span>
              <h3>{item.title}</h3>
              <div className="vc-code">
                <Ticket size={14} />
                {item.voucherCode}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                <span className={`badge ${STATUS_BADGE[item.status] ?? 'badge-blue'}`}>
                  {STATUS_LABEL[item.status] ?? item.status}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <article className="empty-card">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.75rem' }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'var(--c-amber-bg)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Ticket size={24} color="var(--c-amber)" />
            </div>
          </div>
          <h3>Chưa có voucher</h3>
          <p>Voucher ưu đãi sẽ được cấp khi đủ điều kiện từ IVS.</p>
        </article>
      )}
    </section>
  );
}
