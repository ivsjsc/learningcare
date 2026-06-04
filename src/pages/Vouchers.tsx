import React, { useEffect, useState } from 'react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getVoucherWallet } from '../services/familyDataService';
import type { VoucherWalletItem } from '../types/learningcare';

export function Vouchers() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<VoucherWalletItem[]>([]);

  useEffect(() => {
    if (user) void getVoucherWallet(user.uid).then(setItems);
  }, [user]);

  return <section className="page-stack"><div className="section-heading"><h2>Voucher</h2><p>Voucher được khóa theo parentUserId/studentId để tránh dùng sai học viên.</p></div>{items.length ? items.map((item) => <article className="voucher-card" key={item.id}><span>{item.source}</span><h3>{item.title}</h3><strong>{item.voucherCode}</strong><p>Trạng thái: {item.status}</p></article>) : <article className="empty-card">Chưa có voucher khả dụng.</article>}</section>;
}
