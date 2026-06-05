import React from 'react';
import {
  Bell,
  Calendar,
  CheckCircle,
  CreditCard,
  Gift,
  GraduationCap,
  Home,
  LogOut,
  Settings,
  Star,
  Trophy,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { signOutLearningCare } from '../firebase/auth';
import { useLearningCareAuth } from '../features/auth/AuthContext';

const parentLinks = [
  { to: '/parent/dashboard',     label: 'Tổng quan',   icon: Home },
  { to: '/parent/schedule',      label: 'Lịch học',    icon: Calendar },
  { to: '/parent/learning-path', label: 'Lộ trình',    icon: GraduationCap },
  { to: '/parent/tuition',       label: 'Học phí',     icon: CreditCard },
  { to: '/parent/vouchers',      label: 'Voucher',     icon: Gift },
  { to: '/notifications',        label: 'Thông báo',   icon: Bell },
  { to: '/settings',             label: 'Tài khoản',   icon: Settings },
];

const studentLinks = [
  { to: '/student/dashboard',     label: 'Tổng quan',   icon: Home },
  { to: '/student/attendance',    label: 'Điểm danh',   icon: CheckCircle },
  { to: '/student/vouchers',      label: 'Voucher',     icon: Gift },
  { to: '/student/tuition',       label: 'Học phí',     icon: CreditCard },
  { to: '/student/schedule',      label: 'Lịch học',    icon: Calendar },
  { to: '/student/learning-path', label: 'Lộ trình',    icon: GraduationCap },
  { to: '/student/goals',         label: 'Mục tiêu',    icon: Star },
  { to: '/student/rewards',       label: 'Điểm thưởng', icon: Trophy },
  { to: '/notifications',         label: 'Thông báo',   icon: Bell },
  { to: '/settings',              label: 'Tài khoản',   icon: Settings },
];

export function PortalShell() {
  const { role } = useLearningCareAuth();
  const links = role === 'STUDENT' ? studentLinks : parentLinks;

  return (
    <div className="portal-shell">
      {/* Sticky topbar */}
      <header className="topbar">
        <div className="topbar-brand">
          <img src="/logo.png" alt="LearningCare" className="topbar-logo" />
          <div className="topbar-title-group">
            <span className="topbar-eyebrow">LearningCare</span>
            <span className="topbar-title">by IVS Academy</span>
          </div>
        </div>

        <button
          className="ghost-button"
          onClick={() => void signOutLearningCare()}
          type="button"
        >
          <LogOut size={15} />
          <span className="topbar-logout-label">Đăng xuất</span>
        </button>
      </header>

      {/* Main content */}
      <main className="content-area">
        <Outlet />
      </main>

      {/* Bottom navigation */}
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
    </div>
  );
}
