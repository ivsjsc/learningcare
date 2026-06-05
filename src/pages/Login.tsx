import React, { FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  resetLearningCarePassword,
  signInLearningCareStudentWithCode,
  signInLearningCareWithEmail,
  signInLearningCareWithGoogle,
} from '../firebase/auth';
import { useLearningCareAuth } from '../features/auth/AuthContext';

type LoginMode = 'parent' | 'student';

export function Login() {
  const { user, role, loading } = useLearningCareAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<LoginMode>('parent');
  const [email, setEmail] = useState('');
  const [tenantCode, setTenantCode] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  if (!loading && user && role === 'PARENT') {
    return <Navigate to="/parent/dashboard" replace />;
  }
  if (!loading && user && role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'student') {
        await signInLearningCareStudentWithCode(tenantCode, studentCode, password);
      } else {
        await signInLearningCareWithEmail(email.trim(), password);
      }
      navigate((location.state as { from?: Location })?.from?.pathname ?? '/', { replace: true });
    } catch {
      setError('Không thể đăng nhập. Vui lòng kiểm tra thông tin, mật khẩu hoặc quyền truy cập.');
    } finally {
      setSubmitting(false);
    }
  };

  const onGoogle = async () => {
    setError('');
    setSubmitting(true);
    try {
      await signInLearningCareWithGoogle();
      navigate('/', { replace: true });
    } catch {
      setError('Không thể đăng nhập Google. Vui lòng thử lại hoặc liên hệ trung tâm.');
    } finally {
      setSubmitting(false);
    }
  };

  const onForgotPassword = async () => {
    if (!email.trim()) {
      setError('Vui lòng nhập email để đặt lại mật khẩu.');
      return;
    }
    setError('');
    try {
      await resetLearningCarePassword(email.trim());
      setResetSent(true);
    } catch {
      setError('Không thể gửi email đặt lại mật khẩu. Vui lòng kiểm tra email và thử lại.');
    }
  };

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setError('');
  };

  return (
    <main className="login-page">
      <div className="login-background">
        <picture>
          <source media="(max-width: 768px)" srcSet="/mobile-banner.png" />
          <img src="/desktop-banner.png" alt="" />
        </picture>
      </div>

      <section className="login-hero">
        <img src="/logo.png" alt="LearningCare Logo" className="login-logo" />
        <span className="hero-eyebrow">LearningCare by IVS</span>
        <h1>Cổng theo dõi học tập dành cho Phụ huynh & Học viên</h1>
        <p>
          Theo dõi lộ trình học tập, lịch học, học phí, voucher và nhận thông báo từ trung tâm IVS Academy.
        </p>
        <div className="hero-pills">
          <span>Lộ trình học</span>
          <span>Điểm danh</span>
          <span>Học phí</span>
          <span>Voucher</span>
          <span>Thông báo</span>
        </div>
      </section>

      <form className="login-card" onSubmit={onSubmit} noValidate>
        <div className="login-card-header">
          <h2>Đăng nhập</h2>
          <p className="login-subtitle">
            Cổng thông tin LearningCare dành cho phụ huynh và học viên IVS
          </p>
        </div>

        <div className="login-mode-toggle" role="tablist" aria-label="Loại tài khoản">
          <button
            aria-selected={mode === 'parent'}
            className={mode === 'parent' ? 'active' : ''}
            onClick={() => switchMode('parent')}
            role="tab"
            type="button"
          >
            Phụ huynh
          </button>
          <button
            aria-selected={mode === 'student'}
            className={mode === 'student' ? 'active' : ''}
            onClick={() => switchMode('student')}
            role="tab"
            type="button"
          >
            Học viên
          </button>
        </div>

        <div className="login-fields">
          {mode === 'student' ? (
            <>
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
                  autoComplete="username"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="Ví dụ: LC-LT-0001"
                  required
                />
              </label>
            </>
          ) : (
            <label>
              <span className="label-text">Email</span>
              <input
                autoComplete="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                required
              />
            </label>
          )}
          <label>
            <span className="label-text">Mật khẩu</span>
            <div className="input-password">
              <input
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? (
                  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </label>
        </div>

        {mode === 'parent' && (
          <button
            type="button"
            className="forgot-password-link"
            onClick={onForgotPassword}
            disabled={submitting}
          >
            Quên mật khẩu?
          </button>
        )}

        {error && (
          <div className="error-banner" role="alert">
            <svg className="error-icon" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <p>{error}</p>
          </div>
        )}

        {resetSent && (
          <div className="success-banner" role="status">
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, color: 'var(--c-success)', marginTop: 2 }}>
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <p style={{ fontSize: '0.86rem', color: '#1a7f37', fontWeight: 500 }}>
              Email đặt lại mật khẩu đã được gửi. Vui lòng kiểm tra hộp thư.
            </p>
          </div>
        )}

        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>

        {mode === 'parent' && (
          <>
            <div className="login-divider"><span>hoặc</span></div>
            <button className="google-button" onClick={onGoogle} type="button" disabled={submitting}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              Tiếp tục bằng Google
            </button>
          </>
        )}

        <p className="fine-print">
          Chỉ tài khoản có vai trò PARENT hoặc STUDENT được truy cập cổng LearningCare.
        </p>
      </form>
    </main>
  );
}
