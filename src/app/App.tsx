import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PortalShell } from '../components/PortalShell';
import { ZaloBanner, MobileOptimization } from '../components/ZaloBanner';
import { RequireLearningCareRole } from '../features/auth/RequireLearningCareRole';
import { Attendance } from '../pages/Attendance';
import { LearningPath } from '../pages/LearningPath';
import { Login } from '../pages/Login';
import { NotificationCenter } from '../pages/NotificationCenter';
import { Notifications } from '../pages/Notifications';
import { ParentDashboard } from '../pages/ParentDashboard';
import { ParentStudents } from '../pages/ParentStudents';
import { Rewards } from '../pages/Rewards';
import { Schedule } from '../pages/Schedule';
import { Settings } from '../pages/Settings';
import { StudentBadges } from '../pages/StudentBadges';
import { StudentDashboard } from '../pages/StudentDashboard';
import { StudentFeatures } from '../pages/StudentFeatures';
import { StudentGoals } from '../pages/StudentGoals';
import { TuitionSummary } from '../pages/TuitionSummary';
import { Vouchers } from '../pages/Vouchers';
import { useLearningCareAuth } from '../features/auth/AuthContext';

function HomeRedirect() {
  const { role, loading } = useLearningCareAuth();
  if (loading) return <main className="screen-center">Đang mở LearningCare...</main>;
  if (role === 'PARENT') return <Navigate to="/parent/dashboard" replace />;
  if (role === 'STUDENT') return <Navigate to="/student/dashboard" replace />;
  return <Navigate to="/login" replace />;
}

export function App() {
  return (
    <>
      {/* Zalo & Mobile Optimizations */}
      <MobileOptimization />
      <ZaloBanner />
      
      <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<PortalShell />}>
        <Route index element={<HomeRedirect />} />

        {/* Parent routes */}
        <Route path="/parent/dashboard" element={<RequireLearningCareRole roles={['PARENT']}><ParentDashboard /></RequireLearningCareRole>} />
        <Route path="/parent/students" element={<RequireLearningCareRole roles={['PARENT']}><ParentStudents /></RequireLearningCareRole>} />
        <Route path="/parent/learning-path" element={<RequireLearningCareRole roles={['PARENT']}><LearningPath /></RequireLearningCareRole>} />
        <Route path="/parent/schedule" element={<RequireLearningCareRole roles={['PARENT']}><Schedule /></RequireLearningCareRole>} />
        <Route path="/parent/attendance" element={<RequireLearningCareRole roles={['PARENT']}><Attendance /></RequireLearningCareRole>} />
        <Route path="/parent/tuition" element={<RequireLearningCareRole roles={['PARENT']}><TuitionSummary /></RequireLearningCareRole>} />
        <Route path="/parent/vouchers" element={<RequireLearningCareRole roles={['PARENT']}><Vouchers /></RequireLearningCareRole>} />
        <Route path="/parent/rewards" element={<RequireLearningCareRole roles={['PARENT']}><Rewards /></RequireLearningCareRole>} />

        {/* Student routes */}
        <Route path="/student/dashboard" element={<RequireLearningCareRole roles={['STUDENT']}><StudentDashboard /></RequireLearningCareRole>} />
        <Route path="/student/features" element={<RequireLearningCareRole roles={['STUDENT']}><StudentFeatures /></RequireLearningCareRole>} />
        <Route path="/student/attendance" element={<RequireLearningCareRole roles={['STUDENT']}><Attendance /></RequireLearningCareRole>} />
        <Route path="/student/vouchers" element={<RequireLearningCareRole roles={['STUDENT']}><Vouchers /></RequireLearningCareRole>} />
        <Route path="/student/tuition" element={<RequireLearningCareRole roles={['STUDENT']}><TuitionSummary /></RequireLearningCareRole>} />
        <Route path="/student/goals" element={<RequireLearningCareRole roles={['STUDENT']}><StudentGoals /></RequireLearningCareRole>} />
        <Route path="/student/learning-path" element={<RequireLearningCareRole roles={['STUDENT']}><LearningPath /></RequireLearningCareRole>} />
        <Route path="/student/schedule" element={<RequireLearningCareRole roles={['STUDENT']}><Schedule /></RequireLearningCareRole>} />
        <Route path="/student/badges" element={<RequireLearningCareRole roles={['STUDENT']}><StudentBadges /></RequireLearningCareRole>} />
        <Route path="/student/rewards" element={<RequireLearningCareRole roles={['STUDENT']}><Rewards /></RequireLearningCareRole>} />

        {/* Shared routes */}
        <Route path="/notifications" element={<RequireLearningCareRole roles={['PARENT', 'STUDENT']}><Notifications /></RequireLearningCareRole>} />
        
        {/* Internal/Debug routes (not in navigation) */}
        <Route path="/internal/notification-center" element={<RequireLearningCareRole roles={['PARENT', 'STUDENT']}><NotificationCenter /></RequireLearningCareRole>} />
        
        <Route path="/settings" element={<RequireLearningCareRole roles={['PARENT', 'STUDENT']}><Settings /></RequireLearningCareRole>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
