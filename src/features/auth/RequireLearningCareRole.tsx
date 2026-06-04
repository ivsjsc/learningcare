import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { LearningCareRole } from '../../types/learningcare';
import { useLearningCareAuth } from './AuthContext';

export function RequireLearningCareRole({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles: LearningCareRole[];
}) {
  const { user, role, loading } = useLearningCareAuth();
  const location = useLocation();

  if (loading) {
    return <main className="screen-center">Đang kiểm tra quyền truy cập LearningCare...</main>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!role || !roles.includes(role)) {
    return <Navigate to="/login?reason=family-role-required" replace />;
  }

  return children;
}
