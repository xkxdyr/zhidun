/**
 * 管理后台认证状态管理
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, setAuthToken, getAuthToken, endpoints } from '../../shared/services/apiService';

export interface AdminUser {
  id: string;
  username: string;
  nickname: string;
  avatar: string;
  role: string;
}

interface AdminAuthState {
  isLoaded: boolean;
  isAuthenticated: boolean;
  admin: AdminUser | null;
}

interface AdminAuthContextValue extends AdminAuthState {
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

const ADMIN_TOKEN_KEY = 'admin_token';
const ADMIN_USER_KEY = 'admin_user';

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AdminAuthState>({
    isLoaded: false,
    isAuthenticated: false,
    admin: null,
  });

  // 恢复登录状态
  useEffect(() => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    const userStr = localStorage.getItem(ADMIN_USER_KEY);
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr);
        // 验证角色
        if (user.role === 'super_admin' || user.role === 'admin') {
          setAuthToken(token);
          setState({ isLoaded: true, isAuthenticated: true, admin: user });
          return;
        }
      } catch {}
    }
    // 未认证
    setAuthToken(null);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_USER_KEY);
    setState({ isLoaded: true, isAuthenticated: false, admin: null });
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.post(endpoints.auth.login, { username, password });
    const token = res.data?.access_token || res.data?.token;
    const user = res.data?.user;

    if (!token || !user) {
      throw new Error('登录失败');
    }

    // 验证管理员角色
    if (user.role !== 'super_admin' && user.role !== 'admin') {
      throw new Error('无管理员权限');
    }

    setAuthToken(token);
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
    setState({ isLoaded: true, isAuthenticated: true, admin: user });
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_USER_KEY);
    setState({ isLoaded: true, isAuthenticated: false, admin: null });
  }, []);

  return (
    <AdminAuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
