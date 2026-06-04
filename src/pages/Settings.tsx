import React, { FormEvent, useState } from 'react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { requestParentStudentLink } from '../services/familyDataService';

export function Settings() {
  const { user, role } = useLearningCareAuth();
  const [studentCode, setStudentCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [relationship, setRelationship] = useState<'mother' | 'father' | 'guardian'>('mother');
  const [message, setMessage] = useState('');

  const submitLink = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    await requestParentStudentLink(user.uid, { studentCode, relationship, phoneLast4 });
    setMessage('Đã gửi yêu cầu liên kết. IVS sẽ xác thực trước khi mở dữ liệu học viên.');
  };

  return <section className="page-stack"><div className="section-heading"><h2>Tài khoản</h2><p>{user?.email}</p></div>{role === 'PARENT' ? <form className="settings-card" onSubmit={submitLink}><h3>Liên kết học viên</h3><label>Mã học viên<input value={studentCode} onChange={(event) => setStudentCode(event.target.value)} placeholder="IVS-PT-2026-000123" /></label><label>Quan hệ<select value={relationship} onChange={(event) => setRelationship(event.target.value as 'mother' | 'father' | 'guardian')}><option value="mother">Mẹ</option><option value="father">Ba</option><option value="guardian">Người giám hộ</option></select></label><label>4 số cuối SĐT<input value={phoneLast4} onChange={(event) => setPhoneLast4(event.target.value)} inputMode="numeric" maxLength={4} /></label><button className="primary-button" type="submit">Gửi yêu cầu</button>{message ? <p className="success-text">{message}</p> : null}</form> : <article className="empty-card">Tài khoản học viên do IVS kích hoạt và scope theo hồ sơ cá nhân.</article>}</section>;
}
