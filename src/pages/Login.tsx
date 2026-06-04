import React, { FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { signInLearningCareWithEmail, signInLearningCareWithGoogle } from '../firebase/auth';
import { useLearningCareAuth } from '../features/auth/AuthContext';

export function Login() {
  const { user, role, loading } = useLearningCareAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (!loading && user && role === 'PARENT') {
    return <Navigate to="/parent/dashboard" replace />;
  }

  if (!loading && user && role === 'STUDENT') {
    return <Navigate to="/student/dashboard" replace />;
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    try {
      await signInLearningCareWithEmail(email, password);
      navigate((location.state as { from?: Location })?.from?.pathname ?? '/', { replace: true });
    } catch {
      setError('Không thể đăng nhập. Vui lòng kiểm tra email, mật khẩu hoặc quyền Parent/Student.');
    }
  };

  const onGoogle = async () => {
    setError('');

    try {
      await signInLearningCareWithGoogle();
      navigate('/', { replace: true });
    } catch {
      setError('Không thể đăng nhập Google. Vui lòng thử lại hoặc liên hệ trung tâm.');
    }
  };

  return (
    <main className="login-page">
      <section className="login-hero">
        <span className="eyebrow">LearningCare by IVS</span>
        <h1>Đồng hành cùng phụ huynh và học viên</h1>
        <p>theo dõi lộ trình học, mục tiêu, điểm thưởng và ưu đãi học tập.</p>
        <div className="hero-pills">
          <span>Lộ trình học</span>
          <span>Điểm danh</span>
          <span>Học phí</span>
          <span>Voucher</span>
        </div>
      </section>

      <form className="login-card" onSubmit={onSubmit}>
        <h2>Đăng nhập cổng LearningCare</h2>
        <label>
          Email
          <input autoComplete="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          Mật khẩu
          <input
            autoComplete="current-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error ? <p className="error-text">{error}</p> : null}
        <button className="primary-button" type="submit">Đăng nhập</button>
        <button className="secondary-button" onClick={onGoogle} type="button">Đăng nhập bằng Google</button>
        <p className="fine-print">Chỉ tài khoản có vai trò PARENT hoặc STUDENT được truy cập cổng này.</p>
      </form>
    </main>
  );
}
