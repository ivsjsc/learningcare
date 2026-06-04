import React from 'react';
import { Bell, Gift, GraduationCap, Home, LogOut, Settings, Trophy } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { signOutLearningCare } from '../firebase/auth';
import { useLearningCareAuth } from '../features/auth/AuthContext';

const parentLinks = [
  { to: '/parent/dashboard',    label: 'Tổng quan', icon: Home },
  { to: '/parent/learning-path',label: 'Lộ trình',  icon: GraduationCap },
  { to: '/parent/vouchers',     label: 'Voucher',    icon: Gift },
  { to: '/parent/rewards',      label: 'Điểm thưởng',icon: Trophy },
  { to: '/notifications',       label: 'Thông báo',  icon: Bell },
  { to: '/settings',            label: 'Tài khoản',  icon: Settings },
];

const studentLinks = [
  { to: '/student/dashboard',    label: 'Tổng quan',  icon: Home },
  { to: '/student/goals',        label: 'Mục tiêu',   icon: Trophy },
  { to: '/student/learning-path',label: 'Lộ trình',   icon: GraduationCap },
  { to: '/student/rewards',      label: 'Điểm thưởng',icon: Gift },
  { to: '/notifications',        label: 'Thông báo',  icon: Bell },
  { to: '/settings',             label: 'Tài khoản',  icon: Settings },
];

export function PortalShell() {
  const { role, user } = useLearningCareAuth();
  const links = role === 'STUDENT' ? studentLinks : parentLinks;

  return (
    <div className="portal-shell">
      {/* ── Sticky topbar ── */}
      <header className="topbar">
        <div className="topbar-brand">
          <img src="/logo.png" alt="LearningCare Logo" className="topbar-logo" />
          <div>
            <span className="eyebrow">LearningCare by IVS</span>
            <p className="topbar-title">Đồng hành phụ huynh &amp; học viên</p>
          </div>
        </div>

        <button className="ghost-button" onClick={() => void signOutLearningCare()} type="button">
          <LogOut size={16} />
          Đăng xuất
        </button>
      </header>

      {/* ── Main content ── */}
      <main className="content-area">
        <Outlet />
      </main>

      {/* ── Bottom navigation ── */}
      <nav className="bottom-nav" aria-label="LearningCare menu">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => (isActive ? 'active' : undefined)}
          >
            <Icon size={20} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* ── Zalo note (mobile only) ── */}
      <aside className="zalo-note glass">
        Chưa liên kết Zalo? Cổng web:{' '}
        <strong>learningcare.web.app</strong>{' '}
        <span style={{ color: 'var(--c-text-subtle)' }}>
          ({user?.email ?? 'tài khoản của bạn'})
        </span>
      </aside>
    </div>
  );
}
