/**
 * API 服务层 —— 统一的 HTTP 请求封装（已对接真实后端 FastAPI）
 */

// ==================== 配置 ====================

interface ApiConfig {
  baseURL: string;
  timeout: number;
}

const config: ApiConfig = {
  baseURL: '/api',
  timeout: 15000,
};

// ==================== 类型 ====================

export interface ApiResponse<T = any> {
  code: number;
  data: T;
  message: string;
  timestamp: string;
}

export interface PaginatedData<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  params?: Record<string, any>;
  signal?: AbortSignal;
  /** 不经过 /api 前缀（直接使用完整 URL） */
  noPrefix?: boolean;
}

// ==================== 错误类型 ====================

export class ApiError extends Error {
  constructor(
    public code: number,
    message: string,
    public data?: any,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ==================== 认证工具 ====================

let _tokenCache: string | null = null;

export function setAuthToken(token: string | null) {
  _tokenCache = token;
  if (token) {
    try { localStorage.setItem('auth_token', token); } catch {}
  } else {
    try { localStorage.removeItem('auth_token'); } catch {}
  }
}

export function getAuthToken(): string | null {
  if (_tokenCache) return _tokenCache;
  try {
    _tokenCache = localStorage.getItem('auth_token');
    return _tokenCache;
  } catch {
    return null;
  }
}

// ==================== 请求核心 ====================

async function request<T>(
  method: string,
  url: string,
  data?: any,
  options?: RequestOptions,
): Promise<ApiResponse<T>> {
  const fullURL = options?.noPrefix ? url : `${config.baseURL}${url}`;
  const isFormData = data instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...options?.headers,
  };
  // 删除值为 undefined 的 header key（如前端传 { 'Content-Type': undefined }）
  Object.keys(headers).forEach((k) => { if (headers[k] === undefined) delete headers[k]; });

  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let queryString = '';
  if (options?.params) {
    const params = new URLSearchParams();
    Object.entries(options.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    });
    queryString = params.toString() ? `?${params.toString()}` : '';
  }

  try {
    const response = await fetch(`${fullURL}${queryString}`, {
      method,
      headers,
      body: data ? (isFormData ? data : JSON.stringify(data)) : undefined,
      signal: options?.signal,
    });

    if (response.status === 401) {
      const isAuthEndpoint = url.startsWith('/auth/');
      // 尝试从响应体读取后端返回的真实错误消息
      let serverMsg = '登录已过期，请重新登录';
      try {
        const body = await response.json();
        serverMsg = body?.message || body?.detail || body?.msg || serverMsg;
      } catch {}
      // 非认证接口：清除 token 并跳转登录页
      if (!isAuthEndpoint) {
        setAuthToken(null);
        try { localStorage.removeItem('admin_token'); localStorage.removeItem('admin_user'); localStorage.removeItem('user_id'); localStorage.removeItem('cached_user'); } catch {}
        try {
          const currentPath = window.location.pathname;
          if (currentPath.startsWith('/admin')) {
            window.location.href = '/admin/login';
          }
        } catch {}
      }
      throw new ApiError(401, serverMsg);
    }

    const contentType = response.headers.get('content-type') || '';
    let result: any;
    if (contentType.includes('application/json')) {
      result = await response.json();
    } else {
      const text = await response.text();
      result = { code: response.ok ? 0 : -1, data: text, message: response.statusText };
    }

    if (!response.ok) {
      throw new ApiError(
        result.code || response.status,
        result.message || result.detail || '请求失败',
        result.data,
      );
    }

    // FastAPI 后端返回 { success, message, data }
    if (result && typeof result === 'object' && 'success' in result && 'data' in result) {
      return {
        code: result.success ? 0 : -1,
        data: result.data as T,
        message: result.message || '',
        timestamp: new Date().toISOString(),
      };
    }
    // 其他后端返回 { code: 0, data:..., message:... }
    if (result && typeof result === 'object' && 'code' in result) {
      return result as ApiResponse<T>;
    }
    // 后端直接返回数据
    return { code: 0, data: result as T, message: 'ok', timestamp: new Date().toISOString() };
  } catch (error: any) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(-1, '请求已取消');
    }
    throw new ApiError(-1, error.message || '网络错误，请检查网络连接');
  }
}

// ==================== HTTP 方法 ====================

export const api = {
  get<T>(url: string, options?: RequestOptions) {
    return request<T>('GET', url, undefined, options);
  },
  post<T>(url: string, data?: any, options?: RequestOptions) {
    return request<T>('POST', url, data, options);
  },
  put<T>(url: string, data?: any, options?: RequestOptions) {
    return request<T>('PUT', url, data, options);
  },
  patch<T>(url: string, data?: any, options?: RequestOptions) {
    return request<T>('PATCH', url, data, options);
  },
  delete<T>(url: string, options?: RequestOptions) {
    return request<T>('DELETE', url, undefined, options);
  },
};

// ==================== 端点定义 ====================

export const endpoints = {
  // 认证
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    guest: '/auth/guest',
    setPassword: '/auth/set-password',
    checkin: '/auth/checkin',
    checkinStatus: '/auth/checkin/status',
  },
  // 用户
  user: {
    profile: (id: string | number) => `/user/profile/${id}`,
    updateProfile: (id: string | number) => `/user/profile/${id}`,
    badges: (id: string | number) => `/user/badges/${id}`,
    allBadges: '/user/badges/all',
    points: (id: string | number) => `/user/points/${id}`,
    leaderboard: '/user/leaderboard',
    dashboard: (id: string | number) => `/user/dashboard/${id}`,
  },
  // 知识库
  knowledge: {
    fraudTypes: '/knowledge/fraud-types',
    fraudTypeById: (id: string | number) => `/knowledge/fraud-types/${id}`,
    scenarios: '/knowledge/scenarios',
    riskRules: '/knowledge/risk-rules',
  },
  // 交互
  interaction: {
    chat: (userId: string | number) => `/chat/${userId}`,
    chatSessions: (userId: string | number) => `/chat/${userId}/sessions`,
    chatSessionById: (sessionId: string | number) => `/chat/sessions/${sessionId}`,
    report: (userId: string | number) => `/report/${userId}`,
    knowledgeView: (userId: string | number) => `/knowledge/view/${userId}`,
    scenarioStart: (scenarioId: string | number) => `/scenario/start/${scenarioId}`,
    scenarioComplete: (userId: string | number) => `/scenario/complete/${userId}`,
  },
  // 风险检测
  detect: {
    link: '/detect/link',
    content: '/detect/content',
    image: '/detect/image',
    file: '/detect/file',
  },
  // 邀请好友
  invite: {
    myCode: '/invite/my-code',
    redeem: '/invite/redeem',
    stats: '/invite/stats',
  },
  // 积分商城
  shop: {
    prizes: '/shop/prizes',
    exchange: '/shop/exchange',
    exchangeHistory: '/shop/exchange-history',
  },
  // 管理后台
  admin: {
    dashboard: '/admin/dashboard',
    dashboardExport: '/admin/dashboard/export',
    users: '/admin/users',
    userStatus: (id: string | number) => `/admin/users/${id}/status`,
    fraudTypes: '/admin/fraud-types',
    fraudTypeById: (id: string | number) => `/admin/fraud-types/${id}`,
    scenarios: '/admin/scenarios',
    riskRules: '/admin/risk-rules',
    riskDetections: '/admin/risk-detections',
    reports: '/admin/reports',
    reportById: (id: string | number) => `/admin/reports/${id}`,
    blacklists: '/admin/blacklists',
    chatSessions: '/admin/chat-sessions',
    chatSessionsExport: '/admin/chat-sessions/export',
    chatSessionsStats: '/admin/chat-sessions-stats',
    chatSessionMessages: (sessionId: string | number) => `/admin/chat-sessions/${sessionId}/messages`,
    points: '/admin/points',
    badges: '/admin/badges',
    badgeDefinitions: '/admin/badge-definitions',
    badgeById: (id: string | number) => `/admin/badges/${id}`,
    badgeAward: '/admin/badges/award',
    logs: '/admin/logs',
    logsExport: '/admin/logs/export',
    logsActions: '/admin/logs/actions',
    settings: '/admin/settings',
    dict: '/admin/dict',
    dictById: (id: string | number) => `/admin/dict/${id}`,
    modelConfigs: '/admin/model-configs',
    promptTemplates: '/admin/prompt-templates',
    modelCallLogs: '/admin/model-call-logs',
    modelCallStats: '/admin/model-call-stats',
    modelCallPerModelStats: '/admin/model-call-per-model-stats',
    sentiment: '/admin/sentiment',
    selfLearnTasks: '/admin/self-learn/tasks',
    selfLearnReviews: '/admin/self-learn/reviews',
    selfLearnMaterials: '/admin/self-learn/materials',
    activities: '/admin/activities',
    aiEngineStatus: '/admin/ai-engine-status',
    notifications: '/admin/notifications',
    notificationStats: '/admin/notifications/stats',
    notificationBatchDelete: '/admin/notifications/batch-delete',
    prizes: '/admin/prizes',
    prizeById: (id: string | number) => `/admin/prizes/${id}`,
    exchangeRecords: '/admin/exchange-records',
    exchangeRecordById: (id: string | number) => `/admin/exchange-records/${id}`,
    campuses: '/admin/campuses',
    campusById: (id: string | number) => `/admin/campuses/${id}`,
  },
  // 校园排行
  campus: {
    search: '/campus/search',
    myCampus: '/campus/my-campus',
    join: (campusId: string) => `/campus/join/${campusId}`,
    leave: '/campus/leave',
    leaderboard: (campusId: string) => `/campus/${campusId}/leaderboard`,
  },
  // 视觉竞赛模块 — 人脸安全检测
  vision: {
    models: '/vision/models',
    modelInfo: '/vision/model-info',
    faceRegister: '/vision/face-register',
    infer: '/vision/infer',
    annotatedInfer: '/vision/annotated-infer',
    screenshots: '/vision/screenshots',
    screenshotById: (id: string) => `/vision/screenshots/${id}`,
    expertScore: (id: string) => `/vision/expert-score/${id}`,
    expertSummary: '/vision/expert-summary',
    report: '/vision/report',
  },
};

export { config };
export default api;
