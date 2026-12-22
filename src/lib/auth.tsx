import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiRequestError, authenticate, changePassword as apiChangePassword, logout as apiLogout, refreshSession, setSessionListener } from './api';
import type { User } from './types';

type Result = { ok: true } | { ok: false; error: string };

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<Result>;
  register: (name: string, email: string, password: string) => Promise<Result>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<Result>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const fail = (err: unknown): Result => ({
  ok: false,
  error: err instanceof ApiRequestError ? err.message : 'Cannot reach the server. Check your connection.',
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setSessionListener(setUser);
    refreshSession().finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<Result> => {
    try {
      await authenticate('/api/auth/login', { email, password });
      return { ok: true };
    } catch (e) {
      return fail(e);
    }
  }, []);

  const register = useCallback(async (name: string, email: string, password: string): Promise<Result> => {
    try {
      await authenticate('/api/auth/register', { name, email, password });
      return { ok: true };
    } catch (e) {
      return fail(e);
    }
  }, []);

  const logout = useCallback(() => apiLogout(), []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string): Promise<Result> => {
    try {
      await apiChangePassword(currentPassword, newPassword);
      return { ok: true };
    } catch (e) {
      return fail(e);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, changePassword }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
