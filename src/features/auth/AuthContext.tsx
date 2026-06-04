import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { configureAuthPersistence, getLearningCareRole, onLearningCareAuthState } from '../../firebase/auth';
import type { LearningCareRole } from '../../types/learningcare';

interface AuthContextValue {
  user: User | null;
  role: LearningCareRole | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  role: null,
  loading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<LearningCareRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void configureAuthPersistence();

    return onLearningCareAuthState((currentUser) => {
      setUser(currentUser);

      if (!currentUser) {
        setRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      void getLearningCareRole(currentUser)
        .then((resolvedRole) => {
          setRole(resolvedRole);
          setLoading(false);
        })
        .catch(() => {
          setRole(null);
          setLoading(false);
        });
    });
  }, []);

  const value = useMemo(() => ({ user, role, loading }), [user, role, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useLearningCareAuth = () => useContext(AuthContext);
