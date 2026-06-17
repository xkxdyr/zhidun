/**
 * 管理后台 API 层 —— 对接真实后端 FastAPI
 * 函数签名与原 mock API 保持一致，确保所有管理页面无需修改导入即可使用
 */
import { api, setAuthToken, getAuthToken, endpoints } from '../../shared/services/apiService';
import type {
  PaginatedResult, DashboardStats, AdminUser, FraudCaseRecord,
  RiskDetectionRecord, ReportRecord, BlacklistRecord, ScenarioRecord,
  ChatSession, PointsRecord, BadgeRecord, BadgeDefinition, LeaderboardEntry,
  OperationLog, SystemSetting, ModelConfig, PromptTemplate,
  ModelCallLog, SentimentStats,
  SelfLearnTask, SelfLearnReviewItem, SelfLearnMaterial,
  ActivityRecord, AiEngineStatus,
} from './types';

// ==================== 辅助函数 ====================

/** snake_case → camelCase 转换 */
function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

/** 深度转换对象所有键名：snake_case → camelCase */
function transformKeys(obj: any): any {
  if (Array.isArray(obj)) return obj.map(transformKeys);
  if (obj !== null && typeof obj === 'object' && !(obj instanceof Date)) {
    const result: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      result[snakeToCamel(key)] = transformKeys(obj[key]);
    }
    return result;
  }
  return obj;
}

function extractList<T>(result: any): PaginatedResult<T> {
  const raw = result?.data ?? result;
  const data = transformKeys(raw);
  return {
    list: data?.list ?? data?.items ?? data ?? [],
    total: data?.total ?? 0,
    page: data?.page ?? 1,
    pageSize: data?.pageSize ?? 10,
  };
}

function extractData<T>(result: any, defaultValue?: T): T {
  const raw = (result?.data !== undefined ? result.data : result);
  return transformKeys(raw) ?? defaultValue;
}

// ==================== Dashboard ====================
export async function getDashboardStats(range = 30): Promise<DashboardStats> {
  const res = await api.get(endpoints.admin.dashboard, { params: { range } });
  return extractData(res) as DashboardStats;
}

/** 导出仪表盘统计数据为 CSV 文件 */
export async function exportDashboardStats(range = 30): Promise<void> {
  const token = getAuthToken();
  const params = new URLSearchParams();
  params.append('range', String(range));

  const resp = await fetch(`/api${endpoints.admin.dashboardExport}?${params.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || '导出失败');
  }

  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const disposition = resp.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
  const filename = match ? match[1].replace(/['"]/g, '') : `dashboard_export_${new Date().toISOString().slice(0, 10)}.csv`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==================== Users ====================
export async function getAdminUsers(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<AdminUser>> {
  const res = await api.get(endpoints.admin.users, { params: { page, page_size: pageSize, ...filters } });
  return extractList<AdminUser>(res);
}

export async function getAdminUserById(id: string): Promise<AdminUser | undefined> {
  try {
    const res = await api.get(`${endpoints.admin.users}/${id}`);
    return extractData(res) as AdminUser;
  } catch {
    return undefined;
  }
}

// ==================== Fraud Cases (真实案例) ====================
export async function getFraudCases(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<FraudCaseRecord>> {
  const res = await api.get('/admin/fraud-cases', { params: { page, page_size: pageSize, ...filters } });
  return extractList<FraudCaseRecord>(res);
}

export async function createFraudCase(data: { fraud_type_id: string; title: string; summary: string; loss: string }): Promise<any> {
  const res = await api.post('/admin/fraud-cases', data);
  return extractData(res);
}

export async function updateFraudCase(id: string, data: Partial<{ fraud_type_id: string; title: string; summary: string; loss: string }>): Promise<void> {
  await api.put(`/admin/fraud-cases/${id}`, data);
}

export async function deleteFraudCase(id: string): Promise<void> {
  await api.delete(`/admin/fraud-cases/${id}`);
}

// ==================== Risk Detections ====================
export async function getRiskDetections(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<RiskDetectionRecord>> {
  const res = await api.get(endpoints.admin.riskDetections, { params: { page, page_size: pageSize, ...filters } });
  return extractList<RiskDetectionRecord>(res);
}

export async function updateRiskDetection(id: string, data: Partial<RiskDetectionRecord>): Promise<RiskDetectionRecord | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.riskDetections}/${id}`, data);
    return extractData(res) as RiskDetectionRecord;
  } catch {
    return undefined;
  }
}

// ==================== Reports ====================
export async function getReports(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<ReportRecord>> {
  const res = await api.get(endpoints.admin.reports, { params: { page, page_size: pageSize, ...filters } });
  return extractList<ReportRecord>(res);
}

export async function updateReport(id: string, data: Partial<ReportRecord>): Promise<ReportRecord | undefined> {
  try {
    const res = await api.put(endpoints.admin.reportById(Number(id)), data);
    return extractData(res) as ReportRecord;
  } catch {
    return undefined;
  }
}

// ==================== Blacklist ====================
export async function getBlacklists(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<BlacklistRecord>> {
  const res = await api.get(endpoints.admin.blacklists, { params: { page, page_size: pageSize, ...filters } });
  return extractList<BlacklistRecord>(res);
}

export async function addBlacklist(data: Omit<BlacklistRecord, 'id' | 'createdAt' | 'hitCount'>): Promise<BlacklistRecord> {
  const res = await api.post(endpoints.admin.blacklists, data);
  return extractData(res) as BlacklistRecord;
}

export async function deleteBlacklist(id: string): Promise<boolean> {
  try {
    await api.delete(`${endpoints.admin.blacklists}/${id}`);
    return true;
  } catch {
    return false;
  }
}

// ==================== Scenarios ====================
export async function getScenarios(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<ScenarioRecord>> {
  const res = await api.get(endpoints.admin.scenarios, { params: { page, page_size: pageSize, ...filters } });
  return extractList<ScenarioRecord>(res);
}

export async function updateScenario(id: string, data: Partial<ScenarioRecord>): Promise<ScenarioRecord | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.scenarios}/${id}`, data);
    return extractData(res) as ScenarioRecord;
  } catch {
    return undefined;
  }
}

// ==================== Chat Sessions ====================
export async function getChatSessions(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<ChatSession>> {
  const res = await api.get(endpoints.admin.chatSessions, { params: { page, page_size: pageSize, ...filters } });
  return extractList<ChatSession>(res);
}

export interface ChatSessionStats {
  totalSessions: number;
  todaySessions: number;
  highRiskToday: number;
  deterred: number;
}

export async function getChatSessionStats(): Promise<ChatSessionStats> {
  const res = await api.get(endpoints.admin.chatSessionsStats);
  return (extractData(res) || { totalSessions: 0, todaySessions: 0, highRiskToday: 0, deterred: 0 }) as ChatSessionStats;
}

export async function getChatSessionMessages(sessionId: string): Promise<ChatMessageRecord[]> {
  const res = await api.get(endpoints.admin.chatSessionMessages(sessionId));
  const data = extractData(res) as any;
  return data?.messages ?? [];
}

/** 导出对话数据为 CSV 文件 */
export async function exportChatSessions(filters?: { keyword?: string; riskLevel?: string }): Promise<void> {
  const token = getAuthToken();
  const params = new URLSearchParams();
  if (filters?.keyword) params.append('keyword', filters.keyword);
  if (filters?.riskLevel) params.append('risk_level', filters.riskLevel);

  const resp = await fetch(`/api${endpoints.admin.chatSessionsExport}?${params.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || '导出失败');
  }

  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // 从 Content-Disposition 取文件名，或使用默认名
  const disposition = resp.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
  const filename = match ? match[1].replace(/['"]/g, '') : `chat_sessions_export_${new Date().toISOString().slice(0, 10)}.csv`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==================== Points ====================
export async function getPointsRecords(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<PointsRecord>> {
  const res = await api.get(endpoints.admin.points, { params: { page, page_size: pageSize, ...filters } });
  return extractList<PointsRecord>(res);
}

// ==================== Badges ====================
export async function getBadgeRecords(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<BadgeRecord>> {
  const res = await api.get(endpoints.admin.badges, { params: { page, page_size: pageSize, ...filters } });
  return extractList<BadgeRecord>(res);
}

export async function getBadgeDefinitions(): Promise<BadgeDefinition[]> {
  const res = await api.get(endpoints.admin.badgeDefinitions);
  return extractData<BadgeDefinition[]>(res) ?? [];
}

export async function createBadgeDefinition(data: {
  id: string; name: string; emoji: string; description: string;
  condition_type: string; condition_value: string; sort_order: number;
}): Promise<BadgeDefinition> {
  const res = await api.post(endpoints.admin.badges, data);
  return extractData(res) as BadgeDefinition;
}

export async function updateBadgeDefinition(id: string, data: Partial<{
  name: string; emoji: string; description: string;
  condition_type: string; condition_value: string; sort_order: number;
}>): Promise<BadgeDefinition> {
  const res = await api.put(endpoints.admin.badgeById(id), data);
  return extractData(res) as BadgeDefinition;
}

export async function deleteBadgeDefinition(id: string): Promise<boolean> {
  try {
    await api.delete(endpoints.admin.badgeById(id));
    return true;
  } catch {
    return false;
  }
}

export async function awardBadge(userId: string, badgeId: string): Promise<any> {
  const res = await api.post(endpoints.admin.badgeAward, { user_id: userId, badge_id: badgeId });
  return extractData(res);
}

// ==================== Leaderboard ====================
export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  const res = await api.get(endpoints.user.leaderboard);
  return extractData<LeaderboardEntry[]>(res) ?? [];
}

// ==================== Operation Logs ====================
export async function getOperationLogs(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<OperationLog>> {
  const res = await api.get(endpoints.admin.logs, { params: { page, page_size: pageSize, ...filters } });
  return extractList<OperationLog>(res);
}

/** 获取所有出现过的操作类型（去重） */
export async function getOperationLogActions(): Promise<string[]> {
  const res = await api.get(endpoints.admin.logsActions);
  const data = extractData(res);
  return Array.isArray(data) ? data : [];
}

/** 导出操作日志为 CSV 文件 */
export async function exportOperationLogs(filters?: Record<string, any>): Promise<void> {
  const token = getAuthToken();
  const params = new URLSearchParams();
  if (filters) {
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.append(k, String(v));
    });
  }

  const resp = await fetch(`/api${endpoints.admin.logsExport}?${params.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || '导出失败');
  }

  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const disposition = resp.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
  const filename = match ? match[1].replace(/['"]/g, '') : `operation_logs_export_${new Date().toISOString().slice(0, 10)}.csv`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==================== System Settings ====================
export async function getSystemSettings(): Promise<SystemSetting[]> {
  const res = await api.get(endpoints.admin.settings);
  return extractData<SystemSetting[]>(res) ?? [];
}

export async function updateSystemSetting(key: string, value: string): Promise<SystemSetting | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.settings}/${encodeURIComponent(key)}`, { value });
    return extractData(res) as SystemSetting;
  } catch {
    return undefined;
  }
}

// ==================== Model Config ====================
export async function getModelConfigs(): Promise<ModelConfig[]> {
  const res = await api.get(endpoints.admin.modelConfigs);
  return extractData<ModelConfig[]>(res) ?? [];
}

export async function createModelConfig(data: Partial<ModelConfig>): Promise<ModelConfig | undefined> {
  try {
    const res = await api.post(endpoints.admin.modelConfigs, data);
    const d = extractData(res) as any;
    // 后端返回 { id: ... }，需要补全字段再刷新列表
    return d as ModelConfig;
  } catch {
    return undefined;
  }
}

export async function updateModelConfig(id: string, data: Partial<ModelConfig>): Promise<ModelConfig | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.modelConfigs}/${id}`, data);
    return extractData(res) as ModelConfig;
  } catch {
    return undefined;
  }
}

export async function testModelConnection(id: string): Promise<{ status: ModelConfig['status']; lastTestAt: string; responseTime?: number }> {
  try {
    const res = await api.post(`${endpoints.admin.modelConfigs}/${id}/test`);
    return extractData(res) ?? { status: 'disconnected', lastTestAt: new Date().toISOString() };
  } catch {
    return { status: 'error', lastTestAt: new Date().toISOString() };
  }
}

export async function disconnectModelConfig(id: string): Promise<boolean> {
  try {
    await api.post(`${endpoints.admin.modelConfigs}/${id}/disconnect`);
    return true;
  } catch {
    return false;
  }
}

export async function deleteModelConfig(id: string): Promise<boolean> {
  try {
    await api.delete(`${endpoints.admin.modelConfigs}/${id}`);
    return true;
  } catch {
    return false;
  }
}

/** 新增模型时测试连通性（无需先保存，直接传表单数据，含能力测试） */
export async function testModelConfigConnection(data: {
  api_endpoint: string;
  api_key: string;
  model_name: string;
  supports_vision?: boolean;
  supports_audio?: boolean;
}): Promise<{ status: string; message: string; responseTime?: number }> {
  const res = await api.post(`${endpoints.admin.modelConfigs}/test`, data);
  const d = extractData(res) as any;
  return {
    status: d?.status || 'error',
    message: d?.message || (res as any)?.message || (d?.status === 'connected' ? '连接成功' : '测试失败'),
    responseTime: d?.responseTime ?? d?.response_time,
  };
}

// ==================== Prompt Templates ====================
export async function getPromptTemplates(): Promise<PromptTemplate[]> {
  const res = await api.get(endpoints.admin.promptTemplates);
  return extractData<PromptTemplate[]>(res) ?? [];
}

export async function updatePromptTemplate(id: string, data: Partial<PromptTemplate>): Promise<PromptTemplate | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.promptTemplates}/${id}`, data);
    return extractData(res) as PromptTemplate;
  } catch {
    return undefined;
  }
}

export async function createPromptTemplate(data: {
  name: string; scenario: string; description: string;
  system_prompt: string; temperature: number; max_tokens: number;
}): Promise<PromptTemplate | undefined> {
  try {
    const res = await api.post(endpoints.admin.promptTemplates, data);
    return extractData(res) as PromptTemplate;
  } catch {
    return undefined;
  }
}

export async function deletePromptTemplate(id: string): Promise<boolean> {
  try {
    await api.delete(`${endpoints.admin.promptTemplates}/${id}`);
    return true;
  } catch {
    return false;
  }
}

/** 使用大模型生成 Prompt 模板 */
export async function generatePromptTemplate(data: {
  model_config_id: string;
  scenario: string;
  requirement: string;
}): Promise<{
  success: boolean;
  data?: { name: string; description: string; systemPrompt: string; temperature: number; maxTokens: number; responseTime: number };
  message?: string;
}> {
  try {
    const res = await api.post(`${endpoints.admin.promptTemplates}/generate`, data);
    const d = extractData(res) as any;
    return {
      success: true,
      data: {
        name: d?.name || '',
        description: d?.description || '',
        systemPrompt: d?.system_prompt || d?.systemPrompt || '',
        temperature: d?.temperature ?? 0.7,
        maxTokens: d?.max_tokens ?? d?.maxTokens ?? 2048,
        responseTime: d?.response_time ?? d?.responseTime ?? 0,
      },
    };
  } catch (e: any) {
    const detail = e?.response?.data?.detail ?? e?.message ?? '生成失败';
    return { success: false, message: typeof detail === 'string' ? detail : JSON.stringify(detail) };
  }
}

/** 一键初始化所有场景的 Prompt 模板（支持多模型并行） */
export async function initializePromptTemplates(data: {
  model_config_ids: string[];
}): Promise<{
  success: boolean;
  data?: { items: Array<{ id?: string; scenario: string; name?: string; description?: string; responseTime?: number; status: string; error?: string; modelUsed?: string }>; total: number; succeeded: number; skipped: number; failed: number; modelsUsed: number };
  message?: string;
}> {
  try {
    const res = await api.post(`${endpoints.admin.promptTemplates}/initialize`, data);
    const d = extractData(res) as any;
    return {
      success: true,
      data: {
        items: d?.items ?? [],
        total: d?.total ?? 0,
        succeeded: d?.succeeded ?? 0,
        skipped: d?.skipped ?? 0,
        failed: d?.failed ?? 0,
        modelsUsed: d?.models_used ?? d?.modelsUsed ?? 1,
      },
      message: d?.message ?? '',
    };
  } catch (e: any) {
    const detail = e?.response?.data?.detail ?? (e as any)?.message ?? '初始化失败';
    return { success: false, message: typeof detail === 'string' ? detail : JSON.stringify(detail) };
  }
}

// ==================== Model Call Logs ====================
export async function getModelCallLogs(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<ModelCallLog>> {
  const res = await api.get(endpoints.admin.modelCallLogs, { params: { page, page_size: pageSize, ...filters } });
  return extractList<ModelCallLog>(res);
}

// ==================== Model Call Stats ====================
export interface ModelCallStats {
  todayCalls: number;
  avgResponseTime: number; // ms
}

export async function getModelCallStats(): Promise<ModelCallStats> {
  const res = await api.get(endpoints.admin.modelCallStats);
  return (extractData(res) || { todayCalls: 0, avgResponseTime: 0 }) as ModelCallStats;
}

// ==================== Per-Model Call Stats (各模型调用统计) ====================
export interface ModelPerModelStat {
  modelName: string;
  modelId: string;
  callCount: number;
  totalTokens: number;
  avgResponseTime: number;
  successCount: number;
  successRate: number;
  color: string;
}

export interface ModelCallPerModelStats {
  items: ModelPerModelStat[];
  rangeDays: number;
}

export async function getModelCallPerModelStats(range = 30): Promise<ModelCallPerModelStats> {
  const res = await api.get(endpoints.admin.modelCallPerModelStats, { params: { range } });
  return (extractData(res) || { items: [], rangeDays: range }) as ModelCallPerModelStats;
}

// ==================== Sentiment Analysis ====================
export async function getSentimentStats(): Promise<SentimentStats> {
  const res = await api.get(endpoints.admin.sentiment);
  return extractData(res) as SentimentStats;
}

// ==================== Self-Learning ====================
export async function getSelfLearnTasks(): Promise<SelfLearnTask[]> {
  const res = await api.get(endpoints.admin.selfLearnTasks);
  return extractData<SelfLearnTask[]>(res) ?? [];
}

export async function getSelfLearnTaskById(id: string): Promise<SelfLearnTask | undefined> {
  try {
    const res = await api.get(`${endpoints.admin.selfLearnTasks}/${id}`);
    return extractData(res) as SelfLearnTask;
  } catch {
    return undefined;
  }
}

/** 将 SelfLearnTask 的 camelCase 字段转为后端期望的 snake_case */
function taskToSnake(data: Record<string, any>): Record<string, any> {
  const keyMap: Record<string, string> = {
    modelId: 'model_id', modelName: 'model_name',
    sourceTypes: 'source_types', sourceFilter: 'source_filter',
    generationCount: 'generation_count', topP: 'top_p',
  };
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    result[keyMap[k] || k] = v;
  }
  return result;
}

export async function updateSelfLearnTask(id: string, data: Partial<SelfLearnTask>): Promise<SelfLearnTask | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.selfLearnTasks}/${id}`, taskToSnake(data));
    return extractData(res) as SelfLearnTask;
  } catch {
    return undefined;
  }
}

export async function createSelfLearnTask(data: Omit<SelfLearnTask, 'id' | 'createdAt' | 'totalGenerated' | 'totalReviewed' | 'totalApproved' | 'totalRejected'>): Promise<SelfLearnTask> {
  const res = await api.post(endpoints.admin.selfLearnTasks, taskToSnake(data));
  return extractData(res) as SelfLearnTask;
}

export async function getSelfLearnReviews(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<SelfLearnReviewItem>> {
  const res = await api.get(endpoints.admin.selfLearnReviews, { params: { page, page_size: pageSize, ...filters } });
  return extractList<SelfLearnReviewItem>(res);
}

export async function reviewSelfLearnItem(id: string, status: SelfLearnReviewItem['status'], comment: string): Promise<SelfLearnReviewItem | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.selfLearnReviews}/${id}`, { status, review_comment: comment });
    return extractData(res) as SelfLearnReviewItem;
  } catch {
    return undefined;
  }
}

export interface BatchReviewResult {
  successCount: number;
  skipCount: number;
  failCount: number;
  items: Array<{ id: string; status: string; reviewedBy?: string; reviewedAt?: string }>;
  failedItems?: Array<{ id: string; error: string }>;
}

export async function reviewSelfLearnItemsBatch(
  ids: string[],
  status: 'approved' | 'rejected',
  comment: string,
): Promise<BatchReviewResult> {
  const res = await api.put(`${endpoints.admin.selfLearnReviews}/batch`, {
    review_ids: ids,
    status,
    review_comment: comment,
  });
  return extractData(res) as BatchReviewResult;
}

export async function getSelfLearnMaterials(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<SelfLearnMaterial>> {
  const res = await api.get(endpoints.admin.selfLearnMaterials, { params: { page, page_size: pageSize, ...filters } });
  return extractList<SelfLearnMaterial>(res);
}

export async function rollbackMaterial(id: string, rollbackTo: string): Promise<SelfLearnMaterial | undefined> {
  try {
    const res = await api.post(`${endpoints.admin.selfLearnMaterials}/${id}/rollback`, { rollback_to: rollbackTo });
    return extractData(res) as SelfLearnMaterial;
  } catch {
    return undefined;
  }
}

export async function startSelfLearnTask(id: string): Promise<SelfLearnTask | undefined> {
  try {
    const res = await api.post(`${endpoints.admin.selfLearnTasks}/${id}/start`);
    return extractData(res) as SelfLearnTask;
  } catch {
    return undefined;
  }
}

export async function stopSelfLearnTask(id: string): Promise<SelfLearnTask | undefined> {
  try {
    const res = await api.post(`${endpoints.admin.selfLearnTasks}/${id}/stop`);
    return extractData(res) as SelfLearnTask;
  } catch {
    return undefined;
  }
}

export async function deleteSelfLearnTask(id: string): Promise<boolean> {
  try {
    await api.delete(`${endpoints.admin.selfLearnTasks}/${id}`);
    return true;
  } catch {
    return false;
  }
}

// ==================== Activity Management ====================
export async function getActivities(page = 1, pageSize = 10, filters?: Record<string, any>): Promise<PaginatedResult<ActivityRecord>> {
  const res = await api.get(endpoints.admin.activities, { params: { page, page_size: pageSize, ...filters } });
  return extractList<ActivityRecord>(res);
}

export async function getActivityById(id: string): Promise<ActivityRecord | undefined> {
  try {
    const res = await api.get(`${endpoints.admin.activities}/${id}`);
    return extractData(res) as ActivityRecord;
  } catch {
    return undefined;
  }
}

export async function createActivity(data: Omit<ActivityRecord, 'id' | 'createdAt' | 'updatedAt' | 'currentParticipants'>): Promise<ActivityRecord> {
  const res = await api.post(endpoints.admin.activities, data);
  return extractData(res) as ActivityRecord;
}

export async function updateActivity(id: string, data: Partial<ActivityRecord>): Promise<ActivityRecord | undefined> {
  try {
    const res = await api.put(`${endpoints.admin.activities}/${id}`, data);
    return extractData(res) as ActivityRecord;
  } catch {
    return undefined;
  }
}

export async function deleteActivity(id: string): Promise<boolean> {
  try {
    await api.delete(`${endpoints.admin.activities}/${id}`);
    return true;
  } catch {
    return false;
  }
}

// ==================== AI 引擎实时状态 ====================
export async function getAiEngineStatus(): Promise<AiEngineStatus> {
  const res = await api.get(endpoints.admin.aiEngineStatus);
  return extractData(res) as AiEngineStatus;
}
