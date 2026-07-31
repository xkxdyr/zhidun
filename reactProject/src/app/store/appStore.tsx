import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { api, setAuthToken, getAuthToken, endpoints } from '../../shared/services/apiService';

// ==================== 类型定义 ====================

export interface Badge {
  id: string;
  name: string;
  description: string;
  emoji: string;
  conditionType?: string;
  conditionValue?: string;
  tier?: string;
  unlockedAt?: string;
}

export interface PrizeItem {
  id: string;
  name: string;
  description: string;
  emoji: string;
  image: string;
  points_required: number;
  stock: number;
  exchanged_count: number;
  category: string;
  status: string;
  sort_order: number;
}

export interface ExchangeRecordItem {
  id: string;
  user_id: string;
  prize_id: string;
  prize_name: string;
  prize_emoji: string;
  points_spent: number;
  status: string;
  created_at: string;
}

export interface CampusInfo {
  id: string;
  name: string;
  description: string;
  cover_color: string;
  member_count: number;
  joined_at?: string;
}

export interface CheckinStatus {
  checked_in: boolean;
  streak_days: number;
  today_points: number;
  next_points: number;
  earned_points?: number;
}

export interface UserState {
  userId: string | null;
  username: string;
  nickname: string;
  avatar: string;
  points: number;
  level: number;
  streakDays: number;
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
  refCode: string;
  inviteCount: number;
  myCampus: CampusInfo | null;
  checkinStatus: CheckinStatus | null;
  /** 安全模式：开启时监控摄像头，确保只有用户一人在画面中 */
  safeMode: boolean;
  /** ONNX 双引擎模式：开启时同时使用 MobileNetV3-Small CNN 分类 + ResNet-10 SSD 检测 */
  useOnnx: boolean;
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
  | { type: 'SET_SAFE_MODE'; safeMode: boolean }
  | { type: 'SET_USE_ONNX'; useOnnx: boolean }
  | { type: 'SET_LOADED' }
  | { type: 'SET_OFFLINE' };

const defaultState: UserState = {
  userId: null,
  username: '',
  nickname: '访客',
  avatar: '',
  points: 0,
  level: 1,
  streakDays: 0,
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
  refCode: '',
  inviteCount: 0,
  myCampus: null,
  checkinStatus: null,
  safeMode: false,
  useOnnx: false,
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
        streakDays: action.profile?.streak_days || 0,
        badges: (action.profile?.badges || []).map((b: any) => ({
          id: b.badge_id || b.id || b.name,
          name: b.badge_name || b.name,
          emoji: b.badge_emoji || b.emoji || '🏅',
          description: b.description || '',
          conditionType: b.condition_type || '',
          conditionValue: b.condition_value || '',
          unlockedAt: b.unlocked_at || b.unlockedAt,
        })),
        completedScenarios: action.profile?.completed_scenarios || [],
        reportedItems: action.profile?.reported_items || 0,
        chatMessagesCount: action.profile?.chat_messages_count || 0,
        knowledgeViewed: action.profile?.knowledge_viewed || [],
        hasPassword: action.profile?.has_password ?? false,
        phone: action.profile?.phone || '',
        email: action.profile?.email || '',
        refCode: action.profile?.ref_code || '',
        inviteCount: action.profile?.invite_count || 0,
        isLoaded: true,
        isOnline: true,
      };
    case 'UPDATE_STATE':
      return { ...state, ...action.partial };
    case 'SET_SAFE_MODE':
      localStorage.setItem('safe_mode', String(action.safeMode));
      return { ...state, safeMode: action.safeMode };
    case 'SET_USE_ONNX':
      localStorage.setItem('vision_use_onnx', String(action.useOnnx));
      return { ...state, useOnnx: action.useOnnx };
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
  register: (username: string, password: string, nickname?: string, refCode?: string) => Promise<void>;
  /** 游客注册 */
  guestLogin: (refCode?: string) => Promise<void>;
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
  /** 获取我的邀请码和邀请统计 */
  getInviteInfo: () => Promise<any>;
  /** 兑换邀请码 */
  redeemInviteCode: (refCode: string) => Promise<any>;
  /** 获取奖品列表 */
  getPrizes: (category?: string) => Promise<PrizeItem[]>;
  /** 兑换奖品 */
  exchangePrize: (prizeId: string) => Promise<any>;
  /** 获取兑换历史 */
  getExchangeHistory: (page?: number, pageSize?: number) => Promise<{list: ExchangeRecordItem[]; total: number}>;
  /** 搜索校园 */
  searchCampuses: (keyword: string) => Promise<CampusInfo[]>;
  /** 获取我的校园 */
  getMyCampus: () => Promise<CampusInfo | null>;
  /** 加入校园 */
  joinCampus: (campusId: string) => Promise<any>;
  /** 退出校园 */
  leaveCampus: () => Promise<any>;
  /** 获取校园排行榜 */
  getCampusLeaderboard: (campusId: string) => Promise<any>;
  /** 每日签到 */
  checkIn: () => Promise<CheckinStatus | null>;
  /** 获取签到状态 */
  getCheckinStatus: () => Promise<CheckinStatus | null>;
  /** 设置安全模式（全局 C 端功能） */
  setSafeMode: (enabled: boolean) => void;
  /** 设置 ONNX 双引擎模式 */
  setUseOnnx: (enabled: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

// ==================== 勋章等级映射和 ALL_BADGES ====================

export const BADGE_TIER_MAP: Record<string, string> = {
  first_chat: 'bronze',
  first_scenario: 'bronze',
  first_report: 'silver',
  knowledge_explorer: 'silver',
  points_100: 'bronze',
  points_500: 'gold',
  points_1000: 'gold',
  points_2000: 'platinum',
  all_scenarios: 'platinum',
  streak_30: 'gold',
  streak_100: 'legendary',
  leaderboard_top10: 'platinum',
  invite_5: 'gold',
  invite_20: 'legendary',
};

export const ALL_BADGES: Badge[] = [
  { id: 'first_chat', name: '初识守护', emoji: '🌱', description: '首次使用反诈助手', conditionValue: '完成首次对话', tier: 'bronze' },
  { id: 'first_scenario', name: '勇闯难关', emoji: '⚔️', description: '完成第一个情景模拟', conditionValue: '通过任意一个情景模拟关卡', tier: 'bronze' },
  { id: 'first_report', name: '举报先锋', emoji: '🚩', description: '首次举报可疑内容', conditionValue: '提交一次举报', tier: 'silver' },
  { id: 'knowledge_explorer', name: '知识探索者', emoji: '📚', description: '浏览5种以上诈骗类型', conditionValue: '浏览5种以上诈骗类型的知识', tier: 'silver' },
  { id: 'points_100', name: '积分新星', emoji: '⭐', description: '累计获得100积分', conditionValue: '累计获得100积分', tier: 'bronze' },
  { id: 'points_500', name: '反诈卫士', emoji: '🛡️', description: '累计获得500积分', conditionValue: '累计获得500积分', tier: 'gold' },
  { id: 'points_1000', name: '守护英雄', emoji: '🦸', description: '累计获得1000积分', conditionValue: '累计获得1000积分', tier: 'gold' },
  { id: 'points_2000', name: '钻石守护', emoji: '💎', description: '累计获得2000积分', conditionValue: '累计获得2000积分', tier: 'platinum' },
  { id: 'all_scenarios', name: '反诈达人', emoji: '🏆', description: '完成所有情景模拟', conditionValue: '通过全部情景模拟关卡', tier: 'platinum' },
  { id: 'streak_30', name: '全勤标兵', emoji: '🎖️', description: '连续30天登录学习', conditionValue: '连续登录30天', tier: 'gold' },
  { id: 'streak_100', name: '百日坚持', emoji: '🔥', description: '连续100天登录学习', conditionValue: '连续登录100天', tier: 'legendary' },
  { id: 'leaderboard_top10', name: '反诈之王', emoji: '👑', description: '排行榜进入前10名', conditionValue: '进入积分排行榜前10名', tier: 'platinum' },
  { id: 'invite_5', name: '防诈使者', emoji: '🤝', description: '成功邀请5位好友', conditionValue: '成功邀请5位好友', tier: 'gold' },
  { id: 'invite_20', name: '反诈传播大使', emoji: '📢', description: '成功邀请20位好友', conditionValue: '成功邀请20位好友', tier: 'legendary' },
];

// ==================== Provider ====================

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, defaultState);

  // 从本地恢复用户凭证（持久化 token + userId + 用户缓存）
  useEffect(() => {
    autoLogin();
    // 恢复安全模式状态
    const savedSafeMode = localStorage.getItem('safe_mode');
    if (savedSafeMode === 'true') {
      dispatch({ type: 'SET_SAFE_MODE', safeMode: true });
    }
    // 恢复 ONNX 双引擎状态
    if (localStorage.getItem('vision_use_onnx') === 'true') {
      dispatch({ type: 'SET_USE_ONNX', useOnnx: true });
    }
  }, []);

  /** 持久化登录凭证到 localStorage */
  function persistAuth(token: string, user: any) {
    setAuthToken(token);
    if (user?.id) {
      localStorage.setItem('user_id', user.id);
      // 缓存用户完整数据，作为离线 / API 失败时的兜底恢复
      try {
        localStorage.setItem('cached_user', JSON.stringify(user));
      } catch { /* quota 满了也不影响 */ }
    }
  }

  async function autoLogin() {
    try {
      const savedToken = localStorage.getItem('auth_token');
      const savedUserId = localStorage.getItem('user_id');

      // 如果有有效 token，先用 userId 拉取最新 profile
      if (savedToken && savedUserId) {
        try {
          setAuthToken(savedToken);
          const res = await api.get(endpoints.user.profile(savedUserId));
          if (res.data) {
            dispatch({ type: 'SET_USER', userId: savedUserId, profile: res.data });
            // 更新本地缓存，保证下次离线时有最新数据
            try {
              localStorage.setItem('cached_user', JSON.stringify(res.data));
            } catch { /* ignore */ }
            // 同步恢复校园状态
            await restoreCampusState();
            return;
          }
        } catch {
          // API 调用失败（网络异常 / token 过期）：尝试用本地缓存恢复
          const cachedUserStr = localStorage.getItem('cached_user');
          if (cachedUserStr) {
            try {
              const cachedUser = JSON.parse(cachedUserStr);
              if (cachedUser?.id === savedUserId) {
                // 有缓存数据，先用缓存让用户进入（后续 API 恢复正常会自动刷新）
                dispatch({ type: 'SET_USER', userId: savedUserId, profile: cachedUser });
                await restoreCampusState();
                return;
              }
            } catch { /* JSON 解析失败，忽略 */ }
          }
          // 缓存也没有 → 清除过期凭证
          setAuthToken(null);
          localStorage.removeItem('auth_token');
          localStorage.removeItem('user_id');
          localStorage.removeItem('cached_user');
        }
      }

      // 没有有效 token：跳转登录页
      dispatch({ type: 'SET_LOADED' });
    } catch {
      dispatch({ type: 'SET_OFFLINE' });
    }
  }

  async function restoreCampusState() {
    try {
      const res = await api.get(endpoints.campus.myCampus);
      const data = res.data;
      if (data?.campus) {
        dispatch({
          type: 'UPDATE_STATE',
          partial: { myCampus: { ...data.campus, joined_at: data.joined_at } },
        });
      }
    } catch {
      // 静默失败，campus 状态可在排行榜页异步恢复
    }
  }

  async function guestLogin(refCode?: string) {
    const options: any = {};
    if (refCode) options.params = { ref_code: refCode };
    const res = await api.post(endpoints.auth.guest, {}, options);
    const token = res.data?.access_token || res.data?.token;
    if (token && res.data?.user) {
      persistAuth(token, res.data.user);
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
    localStorage.removeItem('cached_user');
    dispatch({ type: 'UPDATE_STATE', partial: { userId: null, username: '', nickname: '访客', avatar: '', points: 0, level: 1, streakDays: 0, badges: [], hasPassword: false, phone: '', email: '', refCode: '', inviteCount: 0, checkinStatus: null } });
  }

  async function updateProfile(data: { phone?: string; email?: string; nickname?: string }) {
    if (!state.userId) return;
    await api.put(endpoints.user.updateProfile(state.userId), data);
    dispatch({ type: 'UPDATE_STATE', partial: data });
  }

  async function login(username: string, password: string) {
    const res = await api.post(endpoints.auth.login, { username, password });
    const token = res.data?.access_token || res.data?.token;
    if (token && res.data?.user) {
      persistAuth(token, res.data.user);
      dispatch({ type: 'SET_USER', userId: res.data.user.id, profile: res.data.user });
    }
  }

  async function register(username: string, password: string, nickname?: string, refCode?: string) {
    try {
      const res = await api.post(endpoints.auth.register, {
        username,
        password,
        nickname: nickname || username,
        ref_code: refCode || '',
      });
      const token = res.data?.access_token || res.data?.token;
      if (token && res.data?.user) {
        persistAuth(token, res.data.user);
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

  const getInviteInfoFn = useCallback(async () => {
    try {
      const res = await api.get(endpoints.invite.myCode);
      return res.data || {};
    } catch {
      return {};
    }
  }, []);

  const redeemInviteCodeFn = useCallback(async (refCode: string) => {
    const res = await api.post(endpoints.invite.redeem, undefined, { params: { ref_code: refCode } });
    // 刷新用户资料以更新积分
    await refreshProfile();
    return res.data || {};
  }, [refreshProfile]);

  const getLeaderboardData = useCallback(async () => {
    try {
      const res = await api.get(endpoints.user.leaderboard);
      return res.data || [];
    } catch {
      return [];
    }
  }, []);

  const getPrizes = useCallback(async (category?: string) => {
    try {
      const params: Record<string, any> = {};
      if (category) params.category = category;
      const res = await api.get(endpoints.shop.prizes, { params });
      return (res.data || []) as PrizeItem[];
    } catch {
      return [];
    }
  }, []);

  const exchangePrize = useCallback(async (prizeId: string) => {
    const res = await api.post(endpoints.shop.exchange, { prize_id: prizeId });
    // 刷新用户资料以更新积分
    await refreshProfile();
    return res.data || {};
  }, [refreshProfile]);

  const getExchangeHistory = useCallback(async (page = 1, pageSize = 10) => {
    try {
      const res = await api.get(endpoints.shop.exchangeHistory, {
        params: { page, page_size: pageSize },
      });
      const data = res.data;
      return {
        list: (data?.list || []) as ExchangeRecordItem[],
        total: data?.total || 0,
      };
    } catch {
      return { list: [] as ExchangeRecordItem[], total: 0 };
    }
  }, []);

  const searchCampuses = useCallback(async (keyword: string) => {
    try {
      const res = await api.get(endpoints.campus.search, { params: { q: keyword } });
      return (res.data || []) as CampusInfo[];
    } catch {
      return [];
    }
  }, []);

  const getMyCampus = useCallback(async () => {
    try {
      const res = await api.get(endpoints.campus.myCampus);
      const data = res.data;
      if (data?.campus) {
        const campus: CampusInfo = { ...data.campus, joined_at: data.joined_at };
        dispatch({ type: 'UPDATE_STATE', partial: { myCampus: campus } });
        return campus;
      }
      dispatch({ type: 'UPDATE_STATE', partial: { myCampus: null } });
      return null;
    } catch {
      return null;
    }
  }, []);

  const joinCampus = useCallback(async (campusId: string) => {
    const res = await api.post(endpoints.campus.join(campusId));
    await getMyCampus();
    return res.data || {};
  }, [getMyCampus]);

  const leaveCampus = useCallback(async () => {
    await api.post(endpoints.campus.leave);
    dispatch({ type: 'UPDATE_STATE', partial: { myCampus: null } });
  }, []);

  const getCampusLeaderboard = useCallback(async (campusId: string) => {
    try {
      const res = await api.get(endpoints.campus.leaderboard(campusId));
      return res.data || {};
    } catch {
      return {};
    }
  }, []);

  const getCheckinStatus = useCallback(async (): Promise<CheckinStatus | null> => {
    try {
      const res = await api.get(endpoints.auth.checkinStatus);
      const data = res.data;
      if (data) {
        const status: CheckinStatus = {
          checked_in: data.checked_in || false,
          streak_days: data.streak_days || 0,
          today_points: 0, // GET 接口不返回当日已获积分，仅返回状态信息
          next_points: data.next_checkin_points || 0,
        };
        dispatch({
          type: 'UPDATE_STATE',
          partial: {
            streakDays: status.streak_days,
            checkinStatus: status,
          },
        });
        return status;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const checkIn = useCallback(async (): Promise<CheckinStatus | null> => {
    try {
      const res = await api.post(endpoints.auth.checkin);
      const data = res.data;
      if (data) {
        // 使用后端返回值判断是否新签到（与 uniapp 一致）
        const status: CheckinStatus = {
          checked_in: data.checked_in ?? true,
          streak_days: data.streak_days || 0,
          today_points: data.points_awarded || 0,
          next_points: 0, // POST 接口不返回 next_checkin_points，签后由 getCheckinStatus 获取
          earned_points: data.points_awarded || 0,
        };
        dispatch({
          type: 'UPDATE_STATE',
          partial: {
            streakDays: status.streak_days,
            points: data.points ?? (state.points + (status.earned_points || 0)),
            checkinStatus: status,
          },
        });
        // 刷新 profile，同时获取最新签到状态（含 next_checkin_points）
        await refreshProfile();
        if (status.checked_in) {
          await getCheckinStatus();
        }
        return status;
      }
      return null;
    } catch {
      return null;
    }
  }, [state.points, refreshProfile, getCheckinStatus]);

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
    getInviteInfo: getInviteInfoFn,
    redeemInviteCode: redeemInviteCodeFn,
    getPrizes,
    exchangePrize,
    getExchangeHistory,
    searchCampuses,
    getMyCampus,
    joinCampus,
    leaveCampus,
    getCampusLeaderboard,
    checkIn,
    getCheckinStatus,
    setSafeMode: (enabled: boolean) => dispatch({ type: 'SET_SAFE_MODE', safeMode: enabled }),
    setUseOnnx: (enabled: boolean) => dispatch({ type: 'SET_USE_ONNX', useOnnx: enabled }),
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// ==================== Hook ====================

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used within AppProvider');
  return ctx;
}
