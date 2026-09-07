import React, { FormEvent, useState } from 'react';
import { CheckCircle, Link2, UserCircle, Shield, Phone } from 'lucide-react';
import { SparkPageHeader } from '../components/SparkPageHeader';
import { useLearningCareAuth } from '../features/auth/AuthContext';
import { requestParentStudentLink } from '../services/familyDataService';

export function Settings() {
  const { user, role } = useLearningCareAuth();
  const [tenantCode, setTenantCode] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [relationship, setRelationship] = useState<'mother' | 'father' | 'guardian'>('mother');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submitLink = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;

    if (!tenantCode.trim()) {
      setError('Vui lòng nhập mã trung tâm.');
      return;
    }

    if (phoneLast4.length !== 4 || !/^\d{4}$/.test(phoneLast4)) {
      setError('Vui lòng nhập đúng 4 chữ số cuối SĐT.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await requestParentStudentLink(user.uid, { tenantCode, studentCode, relationship, phoneLast4 });
      setMessage('Đã gửi yêu cầu liên kết! Trung tâm sẽ xác thực đúng mã trung tâm + mã học viên trước khi mở dữ liệu.');
      setTenantCode('');
      setStudentCode('');
      setPhoneLast4('');
    } catch {
      setError('Không thể gửi yêu cầu. Vui lòng kiểm tra thông tin và thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="page-stack">
      <SparkPageHeader
        eyebrow="Tài khoản"
        title="Cài đặt"
        subtitle={user?.email ?? ''}
      />

      {/* Account info card */}
      <article className="spark-card" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{
          width: 52, height: 52, borderRadius: '50%',
          background: 'var(--grad-primary)',
          display: 'grid', placeItems: 'center', flexShrink: 0,
        }}>
          <UserCircle size={28} color="white" />
        </div>
        <div>
          <p style={{ fontWeight: 700, color: 'var(--c-text)', fontSize: '1rem' }}>
            {user?.displayName ?? 'Người dùng LearningCare'}
          </p>
          <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)' }}>{user?.email}</p>
          <span
            className={`spark-badge ${role === 'PARENT' ? 'spark-badge-blue' : 'spark-badge-green'}`}
            style={{ marginTop: 6 }}
          >
            <Shield size={11} />
            {role === 'PARENT' ? 'Phụ huynh' : 'Học viên'}
          </span>
        </div>
      </article>

      {/* Link form (Parent only) */}
      {role === 'PARENT' ? (
        <form className="settings-card" onSubmit={submitLink}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Link2 size={18} color="var(--c-primary)" />
            <h3>Liên kết học viên</h3>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--c-text-muted)' }}>
            Liên kết được xác định theo cặp mã trung tâm + mã học viên để tránh nhầm học viên trùng mã giữa các cơ sở.
          </p>

          <label>
            <span className="label-text">Mã trung tâm</span>
            <input
              autoComplete="organization"
              value={tenantCode}
              onChange={(e) => setTenantCode(e.target.value)}
              placeholder="Ví dụ: longthanh"
              required
            />
          </label>

          <label>
            <span className="label-text">Mã học viên</span>
            <input
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder="Ví dụ: IVS-PT-2026-000123"
              required
            />
          </label>

          <label>
            <span className="label-text">Quan hệ</span>
            <select
              value={relationship}
              onChange={(e) => setRelationship(e.target.value as 'mother' | 'father' | 'guardian')}
            >
              <option value="mother">Mẹ</option>
              <option value="father">Ba</option>
              <option value="guardian">Người giám hộ</option>
            </select>
          </label>

          <label>
            <span className="label-text">4 số cuối SĐT</span>
            <input
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              maxLength={4}
              placeholder="1234"
              pattern="\d{4}"
              required
            />
          </label>

          {error && (
            <div className="error-banner" role="alert">
              <p>{error}</p>
            </div>
          )}

          {message && (
            <div className="spark-success-banner">
              <CheckCircle size={16} color="var(--c-success)" />
              <p>{message}</p>
            </div>
          )}

          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? 'Đang gửi...' : 'Gửi yêu cầu liên kết'}
          </button>
        </form>
      ) : (
        <article className="spark-empty">
          <div className="empty-icon" style={{ background: 'var(--c-primary-bg)' }}>
            <Shield size={28} color="var(--c-primary)" />
          </div>
          <h3>Tài khoản học viên</h3>
          <p>Tài khoản được IVS Academy kích hoạt và quản lý theo hồ sơ học viên.</p>
        </article>
      )}

      {/* Zalo note */}
      <div className="spark-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 'var(--r-sm)',
          background: 'var(--c-primary-bg)', display: 'grid', placeItems: 'center', flexShrink: 0,
        }}>
          <Phone size={18} color="var(--c-primary)" />
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--c-text-muted)', lineHeight: 1.5 }}>
          Chưa liên kết Zalo? Truy cập <strong>learningcare.web.app</strong>
          {' '}để nhận thông báo qua email.
        </p>
      </div>
    </section>
  );
}
