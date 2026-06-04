import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getFamilyNotifications } from '../services/familyDataService';
import type { FamilyNotification } from '../types/learningcare';

export function Notifications() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<FamilyNotification[]>([]);

  useEffect(() => {
    if (user) void getFamilyNotifications(user.uid).then(setItems);
  }, [user]);

  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Hệ thống</span>
        <h2>Thông báo</h2>
        <p>Thông báo in-app hoạt động độc lập với Zalo OA/ZNS.</p>
      </div>

      {items.length ? (
        <article className="list-card">
          {items.map((item) => (
            <div className="notif-item" key={item.id}>
              <strong>
                <span className="notif-dot" />
                {item.title}
              </strong>
              <span>{item.body}</span>
            </div>
          ))}
        </article>
      ) : (
        <article className="empty-card">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.75rem' }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'var(--c-primary-bg)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Bell size={24} color="var(--c-primary)" />
            </div>
          </div>
          <h3>Chưa có thông báo mới</h3>
          <p>Các thông báo từ IVS sẽ xuất hiện tại đây.</p>
        </article>
      )}
    </section>
  );
}
