import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { api, setAuthToken, getAuthToken, endpoints } from '../../shared/services/apiService';

// ==================== 类型定义 ====================

export interface Badge {
  id: string;
  name: string;
  description: string;
  emoji: string;
  unlockedAt?: string;
}

export interface UserState {
  userId: string | null;
  username: string;
  nickname: string;
  avatar: string;
  points: number;
  level: number;
  badges: Badge[];
  completedScenarios: string[];
  reportedItems: number;
  chatMessagesCount: number;
  knowledgeViewed: string[];
  isLoaded: boolean;
  isOnline: boolean;
  hasPassword: boolean;
  phone: string;
  email: string;
}

function getLevelFromPoints(points: number): number {
  if (points < 100) return 1;
  if (points < 300) return 2;
  if (points < 600) return 3;
  if (points < 1000) return 4;
  if (points < 1500) return 5;
  return 6;
}

// ==================== Reducer ====================

type Action =
  | { type: 'SET_USER'; userId: string; profile: any }
  | { type: 'UPDATE_STATE'; partial: Partial<UserState> }
  | { type: 'SET_LOADED' }
  | { type: 'SET_OFFLINE' };

const defaultState: UserState = {
  userId: null,
  username: '',
  nickname: '访客',
  avatar: '',
  points: 0,
  level: 1,
  badges: [],
  completedScenarios: [],
  reportedItems: 0,
  chatMessagesCount: 0,
  knowledgeViewed: [],
  isLoaded: false,
  isOnline: true,
  hasPassword: false,
  phone: '',
  email: '',
};

function reducer(state: UserState, action: Action): UserState {
  switch (action.type) {
    case 'SET_USER':
      return {
        ...state,
        userId: action.userId,
        username: action.profile?.username || '',
        nickname: action.profile?.nickname || '访客',
        avatar: action.profile?.avatar || '',
        points: action.profile?.points || 0,
        level: getLevelFromPoints(action.profile?.points || 0),
        badges: (action.profile?.badges || []).map((b: any) => ({
          id: b.badge_id || b.id || b.name,
          name: b.badge_name || b.name,
          emoji: b.badge_emoji || b.emoji || '🏅',
          description: b.description || '',
          unlockedAt: b.unlocked_at || b.unlockedAt,
        })),
        completedScenarios: action.profile?.completed_scenarios || [],
        reportedItems: action.profile?.reported_items || 0,
        chatMessagesCount: action.profile?.chat_messages_count || 0,
        knowledgeViewed: action.profile?.knowledge_viewed || [],
        hasPassword: action.profile?.has_password ?? false,
        phone: action.profile?.phone || '',
        email: action.profile?.email || '',
        isLoaded: true,
        isOnline: true,
      };
    case 'UPDATE_STATE':
      return { ...state, ...action.partial };
    case 'SET_LOADED':
      return { ...state, isLoaded: true };
    case 'SET_OFFLINE':
      return { ...state, isOnline: false, isLoaded: true };
    default:
      return state;
  }
}

// ==================== Context ====================

interface AppContextValue {
  state: UserState;
  dispatch: React.Dispatch<Action>;
  /** 登录 */
  login: (username: string, password: string) => Promise<void>;
  /** 注册新用户 */
  register: (username: string, password: string, nickname?: string) => Promise<void>;
  /** 游客注册 */
  guestLogin: () => Promise<void>;
  /** 设置密码 */
  setPassword: (password: string) => Promise<void>;
  /** 退出登录 */
  logout: () => void;
  /** 更新个人资料（手机号、邮箱等） */
  updateProfile: (data: { phone?: string; email?: string; nickname?: string }) => Promise<void>;
  /** 刷新用户资料 */
  refreshProfile: () => Promise<void>;
  /** 获取用户 dashboard 数据 */
  getDashboard: () => Promise<any>;
  /** 获取排行榜 */
  getLeaderboard: () => Promise<any[]>;
}

const AppContext = createContext<AppContextValue | null>(null);

// ==================== ALL_BADGES 常量 ====================

export const ALL_BADGES: Badge[] = [
  { id: 'first_chat', name: '初识守护', emoji: '🌱', description: '首次使用反诈助手' },
  { id: 'first_scenario', name: '勇闯难关', emoji: '⚔️', description: '完成第一个情景模拟' },
  { id: 'all_scenarios', name: '反诈达人', emoji: '🏆', description: '完成所有情景模拟' },
  { id: 'first_report', name: '举报先锋', emoji: '🚩', description: '首次举报可疑内容' },
  { id: 'knowledge_explorer', name: '知识探索者', emoji: '📚', description: '浏览5种以上诈骗类型' },
  { id: 'points_100', name: '积分新星', emoji: '⭐', description: '累计获得100积分' },
  { id: 'points_500', name: '反诈卫士', emoji: '🛡️', description: '累计获得500积分' },
  { id: 'points_1000', name: '守护英雄', emoji: '🦸', description: '累计获得1000积分' },
];

// ==================== Provider ====================

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, defaultState);

  // 从本地恢复用户凭证（只存 token + userId，不再存明文密码）
  useEffect(() => {
    autoLogin();
  }, []);

  async function autoLogin() {
    try {
      const savedToken = localStorage.getItem('auth_token');
      const savedUserId = localStorage.getItem('user_id');

      // 如果有有效 token，直接用 userId 拉取 profile
      if (savedToken && savedUserId) {
        try {
          setAuthToken(savedToken);
          const res = await api.get(endpoints.user.profile(savedUserId));
          if (res.data) {
            dispatch({ type: 'SET_USER', userId: savedUserId, profile: res.data });
            return;
          }
        } catch {
          // Token 过期，清除
          setAuthToken(null);
          localStorage.removeItem('auth_token');
          localStorage.removeItem('user_id');
        }
      }

      // 没有有效 token：不自动游客注册，跳转到登录页
      dispatch({ type: 'SET_LOADED' });
    } catch {
      dispatch({ type: 'SET_OFFLINE' });
    }
  }

  async function guestLogin() {
    const res = await api.post(endpoints.auth.guest, {});
    setAuthToken(res.data?.access_token || res.data?.token);
    if (res.data?.user) {
      localStorage.setItem('user_id', res.data.user.id);
      dispatch({ type: 'SET_USER', userId: res.data.user.id, profile: res.data.user });
    }
  }

  async function setPassword(password: string) {
    if (!state.userId) return;
    await api.post(endpoints.auth.setPassword, { password });
    // 乐观更新：后端成功后立即标记 hasPassword，不等 refreshProfile
    dispatch({ type: 'UPDATE_STATE', partial: { hasPassword: true } });
    // 再刷新 profile 同步其他字段（积分、等级等）
    await refreshProfile();
  }

  function logout() {
    setAuthToken(null);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_id');
    dispatch({ type: 'UPDATE_STATE', partial: { userId: null, username: '', nickname: '访客', avatar: '', points: 0, level: 1, badges: [], hasPassword: false, phone: '', email: '' } });
  }

  async function updateProfile(data: { phone?: string; email?: string; nickname?: string }) {
    if (!state.userId) return;
    await api.put(endpoints.user.updateProfile(state.userId), data);
    dispatch({ type: 'UPDATE_STATE', partial: data });
  }

  async function login(username: string, password: string) {
    const res = await api.post(endpoints.auth.login, { username, password });
    setAuthToken(res.data?.access_token || res.data?.token);
    if (res.data?.user) {
      localStorage.setItem('user_id', res.data.user.id);
      dispatch({ type: 'SET_USER', userId: res.data.user.id, profile: res.data.user });
    }
  }

  async function register(username: string, password: string, nickname?: string) {
    try {
      const res = await api.post(endpoints.auth.register, {
        username,
        password,
        nickname: nickname || username,
      });
      setAuthToken(res.data?.access_token || res.data?.token);
      if (res.data?.user) {
        localStorage.setItem('user_id', res.data.user.id);
        dispatch({ type: 'SET_USER', userId: res.data.user.id, profile: res.data.user });
      }
    } catch (e: any) {
      // 如果用户已存在，尝试登录
      if (e.message?.includes('已存在') || e.message?.includes('exist') || e.code === 409) {
        await login(username, password);
      } else {
        throw e;
      }
    }
  }

  const refreshProfile = useCallback(async () => {
    if (!state.userId) return;
    try {
      const res = await api.get(endpoints.user.profile(state.userId));
      const profile = res.data;
      if (profile) {
        dispatch({ type: 'SET_USER', userId: state.userId, profile });
      }
    } catch {
      dispatch({ type: 'SET_OFFLINE' });
    }
  }, [state.userId]);

  const getDashboard = useCallback(async () => {
    if (!state.userId) return {};
    try {
      const res = await api.get(endpoints.user.dashboard(state.userId));
      return res.data || {};
    } catch {
      return {};
    }
  }, [state.userId]);

  const getLeaderboardData = useCallback(async () => {
    try {
      const res = await api.get(endpoints.user.leaderboard);
      return res.data || [];
    } catch {
      return [];
    }
  }, []);

  const value: AppContextValue = {
    state,
    dispatch,
    login,
    register,
    guestLogin,
    setPassword,
    logout,
    updateProfile,
    refreshProfile,
    getDashboard,
    getLeaderboard: getLeaderboardData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// ==================== Hook ====================

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used within AppProvider');
  return ctx;
}
