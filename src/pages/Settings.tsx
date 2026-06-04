import React, { FormEvent, useState } from 'react';
import { Link2, UserCircle } from 'lucide-react';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { requestParentStudentLink } from '../services/familyDataService';

export function Settings() {
  const { user, role } = useLearningCareAuth();
  const [studentCode, setStudentCode] = useState('');
  const [phoneLast4, setPhoneLast4]   = useState('');
  const [relationship, setRelationship] = useState<'mother' | 'father' | 'guardian'>('mother');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submitLink = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSubmitting(true);
    try {
      await requestParentStudentLink(user.uid, { studentCode, relationship, phoneLast4 });
      setMessage('Đã gửi yêu cầu liên kết! IVS sẽ xác thực và mở dữ liệu học viên.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="page-stack">
      <div className="section-heading">
        <span className="eyebrow">Tài khoản</span>
        <h2>Cài đặt</h2>
        <p>{user?.email}</p>
      </div>

      {/* Account info card */}
      <article className="glass" style={{ padding: '1.2rem 1.4rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <div style={{
          width: 48, height: 48, borderRadius: '50%',
          background: 'var(--grad-primary)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <UserCircle size={26} color="white" />
        </div>
        <div>
          <p style={{ fontWeight: 700, color: 'var(--c-text)', fontSize: '0.95rem' }}>{user?.displayName ?? 'Người dùng LearningCare'}</p>
          <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)' }}>{user?.email}</p>
          <span className={`badge ${role === 'PARENT' ? 'badge-blue' : 'badge-emerald'}`} style={{ marginTop: '0.35rem' }}>
            {role === 'PARENT' ? 'Phụ huynh' : 'Học viên'}
          </span>
        </div>
      </article>

      {/* Link form (Parent only) */}
      {role === 'PARENT' ? (
        <form className="settings-card" onSubmit={submitLink}>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            <Link2 size={18} color="var(--c-primary)" />
            <h3>Liên kết học viên</h3>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--c-text-muted)', marginTop: '-0.25rem' }}>
            Nhập mã học viên và 4 số cuối SĐT đã đăng ký tại trung tâm.
          </p>

          <label>
            <span className="label-text">Mã học viên</span>
            <input
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder="IVS-PT-2026-000123"
              required
            />
          </label>

          <label>
            <span className="label-text">Quan hệ</span>
            <select value={relationship} onChange={(e) => setRelationship(e.target.value as 'mother' | 'father' | 'guardian')}>
              <option value="mother">Mẹ</option>
              <option value="father">Ba</option>
              <option value="guardian">Người giám hộ</option>
            </select>
          </label>

          <label>
            <span className="label-text">4 số cuối SĐT</span>
            <input
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value)}
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              required
            />
          </label>

          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? 'Đang gửi...' : 'Gửi yêu cầu liên kết'}
          </button>

          {message && <p className="success-text">{message}</p>}
        </form>
      ) : (
        <article className="empty-card">
          <p style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🔒</p>
          <h3>Tài khoản học viên</h3>
          <p>Tài khoản được IVS kích hoạt và scope theo hồ sơ cá nhân.</p>
        </article>
      )}
    </section>
  );
}
