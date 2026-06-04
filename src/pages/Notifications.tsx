import React, { useEffect, useState } from 'react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { getFamilyNotifications } from '../services/familyDataService';
import type { FamilyNotification } from '../types/learningcare';

export function Notifications() {
  const { user } = useLearningCareAuth();
  const [items, setItems] = useState<FamilyNotification[]>([]);

  useEffect(() => {
    if (user) void getFamilyNotifications(user.uid).then(setItems);
  }, [user]);

  return <section className="page-stack"><div className="section-heading"><h2>Thông báo</h2><p>Thông báo in-app hoạt động độc lập với Zalo OA/ZNS.</p></div>{items.length ? items.map((item) => <article className="list-card" key={item.id}><strong>{item.title}</strong><span>{item.body}</span></article>) : <article className="empty-card">Chưa có thông báo mới.</article>}</section>;
}
