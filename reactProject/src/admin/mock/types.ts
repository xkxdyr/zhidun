export type UserStatus = 'active' | 'inactive' | 'banned';
export type AdminRole = 'super_admin' | 'admin' | 'editor' | 'viewer';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type RecordStatus = 'active' | 'inactive' | 'pending' | 'resolved' | 'blocked' | 'ignored';
export type BlacklistType = 'url' | 'phone' | 'account';
export type ReportType = 'fraud' | 'harassment' | 'spam' | 'phishing' | 'other';
export type ReportStatus = 'pending' | 'processing' | 'resolved' | 'rejected';
export type PointsType = 'earn' | 'spend' | 'bonus' | 'penalty';
export type ChatMessageRole = 'user' | 'assistant';
export type ChatMessageType = 'text' | 'image' | 'voice';
export type RiskAction = 'blocked' | 'warned' | 'logged' | 'manual_review';

export interface AdminUser {
  id: string;
  username: string;
  nickname: string;
  avatar: string;
  role: AdminRole;
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string;
  phone: string;
  email: string;
  hasPassword: boolean;
}

export interface FraudCaseRecord {
  id: string;
  fraudTypeId: string;
  title: string;
  summary: string;
  loss: string;
  createdAt: string;
}

export interface RiskDetectionRecord {
  id: string;
  userId: string;
  username: string;
  content: string;
  riskLevel: RiskLevel;
  fraudTypeId: string;
  fraudTypeName: string;
  detectedAt: string;
  status: RecordStatus;
  action: RiskAction;
  detail?: string;
}

export interface ReportRecord {
  id: string;
  userId: string;
  username: string;
  type: ReportType;
  content: string;
  url?: string;
  contact?: string;
  status: ReportStatus;
  createdAt: string;
  processedAt?: string;
  result?: string;
  handlerId?: string;
  handlerName?: string;
}

export interface BlacklistRecord {
  id: string;
  type: BlacklistType;
  value: string;
  reason: string;
  source: string;
  createdAt: string;
  status: RecordStatus;
  hitCount: number;
  lastHitAt?: string;
}

export interface ScenarioRecord {
  id: string;
  title: string;
  fraudTypeId: string;
  fraudTypeName: string;
  emoji: string;
  difficulty: 'easy' | 'medium' | 'hard';
  description: string;
  totalPoints: number;
  estimatedMinutes: number;
  stepCount: number;
  createdAt: string;
  updatedAt: string;
  status: RecordStatus;
  playCount: number;
  completeCount: number;
  avgScore: number;
}

export interface ChatSession {
  id: string;
  userId: string;
  username: string;
  avatar: string;
  startedAt: string;
  endedAt?: string;
  riskLevel: RiskLevel;
  messageCount: number;
  lastMessage: string;
  msgTypes?: ('text' | 'image' | 'voice')[];
  messages?: ChatMessageRecord[];
}

export interface ChatMessageRecord {
  id: string;
  sessionId: string;
  role: ChatMessageRole;
  type: ChatMessageType;
  text: string;
  createdAt: string;
  riskLevel?: string;
  detectedFraudType?: string;
  imageUrl?: string;
  voiceUrl?: string;
  voiceDuration?: number;
}

export interface PointsRecord {
  id: string;
  userId: string;
  username: string;
  amount: number;
  type: PointsType;
  description: string;
  createdAt: string;
}

export interface BadgeRecord {
  id: string;
  userId: string;
  username: string;
  badgeId: string;
  badgeName: string;
  badgeEmoji: string;
  unlockedAt: string;
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  emoji: string;
  conditionType: string;
  conditionValue: string;
  sortOrder: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatar: string;
  points: number;
  level: number;
  completedScenarios: number;
  reports: number;
}

export interface OperationLog {
  id: string;
  operatorId: string;
  operatorName: string;
  action: string;
  target: string;
  detail: string;
  ip: string;
  createdAt: string;
}

export interface SystemSetting {
  key: string;
  value: string;
  description: string;
  category: string;
  updatedAt: string;
}

export interface TrendData {
  date: string;
  newUsers: number;
  riskBlocked: number;
  reports: number;
}

export interface AiEngineStatus {
  isOnline: boolean;
  version: string;
  avgResponseTime: number;     // ms
  activeConversations: number;
  tokenUsageToday: number;
  tokenUsageMonth: number;
  tokenLimit: number;
  tokenUsagePercent: number;   // 0-100
  successRate: number;         // 0-100
  ruleEngineCount: number;
  knowledgeUpdateDate: string;
  todayApiRequests: number;
  systemStatus: 'online' | 'degraded' | 'offline';
  engineLoadPercent: number;   // 0-100
  activeUsers: number;
}

export interface DashboardStats {
  userCount: number;
  userCountChange: number;
  newUsersToday: number;
  newUsersTodayChange: number;
  activeToday: number;
  activeTodayChange: number;
  riskBlocked: number;
  riskBlockedChange: number;
  reportCount: number;
  reportCountChange: number;
  pendingReportCount: number;
  pointsIssued: number;
  pointsIssuedChange: number;
  chatSessionsToday: number;
  chatSessionsTodayChange: number;
  highRiskEvents: number;
  highRiskEventsChange: number;
  trends: TrendData[];
  fraudTypeDistribution: { name: string; value: number; color: string }[];
  riskLevelDistribution: { name: string; value: number; color: string }[];
  recentEvents: { id: string; user: string; type: string; riskLevel: RiskLevel; content: string; time: string; status: string }[];
  reportStats: { pending: number; processing: number; resolved: number };
  recentReports: { id: string; content: string; time: string; status: ReportStatus; type: ReportType }[];
}

export interface PaginatedResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ============ Model Config Types ============
export type ModelProvider = 'openai' | 'anthropic' | 'qwen' | 'glm' | 'deepseek' | 'hunyuan' | 'custom';
export type ModelStatus = 'connected' | 'disconnected' | 'error';

export interface ModelConfig {
  id: string;
  name: string;
  provider: ModelProvider;
  modelName: string;
  apiEndpoint: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
  topP: number;
  status: ModelStatus;
  isDefault: boolean;
  supportsVision: boolean;
  supportsAudio: boolean;
  applicableScenarios: string[];
  enabledFeatures: string[];
  createdAt: string;
  updatedAt: string;
  lastTestAt?: string;
  responseTime?: number;
  weight: number;
  autoAdjust: boolean;
}

export interface PromptTemplate {
  id: string;
  name: string;
  scenario: string;
  description: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  createdAt: string;
  updatedAt: string;
  status: RecordStatus;
  useCount: number;
}

export interface ModelCallLog {
  id: string;
  modelId: string;
  modelName: string;
  promptTemplateId?: string;
  scenario: string;
  inputPreview: string;
  outputPreview: string;
  tokensUsed: number;
  responseTime: number;
  success: boolean;
  errorMessage?: string;
  createdAt: string;
}

// ============ Sentiment Analysis Types ============
export type SentimentLabel = 'positive' | 'negative' | 'neutral' | 'anxious' | 'angry' | 'confused';

export interface SentimentRecord {
  id: string;
  userId: string;
  username: string;
  sessionId: string;
  label: SentimentLabel;
  confidence: number;
  keywords: string[];
  textPreview: string;
  advice?: string;
  riskLevel: RiskLevel;
  createdAt: string;
}

export interface SentimentTrend {
  date: string;
  positive: number;
  negative: number;
  anxious: number;
  angry: number;
  neutral: number;
  confused: number;
}

export interface SentimentStats {
  total: number;
  todayTotal: number;
  distribution: { label: string; value: number; color: string }[];
  trends: SentimentTrend[];
  highRiskCount: number;
  recentRecords: SentimentRecord[];
}

// ============ Activity Management Types ============
export type ActivityType = 'online' | 'offline' | 'reward' | 'campaign';
export type ActivityStatus = 'draft' | 'upcoming' | 'active' | 'ended' | 'cancelled';

export interface ActivityRecord {
  id: string;
  name: string;
  type: ActivityType;
  status: ActivityStatus;
  description: string;
  coverColor: string;
  startTime: string;
  endTime: string;
  rewardPoints: number;
  maxParticipants: number;
  currentParticipants: number;
  rules: string[];
  targetAudience: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  featured: boolean;
}

// ============ Self-Learning Types ============
export type SelfLearnTaskStatus = 'idle' | 'running' | 'paused' | 'completed';
export type SelfLearnReviewStatus = 'pending' | 'approved' | 'rejected' | 'modified';
export type SelfLearnGenerateType = 'fraud_case' | 'script' | 'risk_rule' | 'knowledge';
export type ContaminationRisk = 'low' | 'medium' | 'high';

export interface SelfLearnTask {
  id: string;
  name: string;
  modelId: string;
  modelName: string;
  sourceTypes: SelfLearnGenerateType[];
  sourceFilter?: string;
  generationCount: number;
  temperature: number;
  topP: number;
  status: SelfLearnTaskStatus;
  enabled: boolean;
  version: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  totalGenerated: number;
  totalReviewed: number;
  totalApproved: number;
  totalRejected: number;
  errorMessage?: string;
}

export interface SelfLearnReviewItem {
  id: string;
  taskId: string;
  taskName: string;
  version: string;
  sourceIds: string[];
  sourceNames: string[];
  generatedType: SelfLearnGenerateType;
  generatedData: Record<string, any>;
  originalData: Record<string, any>[];
  aiScore: number;
  aiEvaluation: string;
  contaminationRisk: ContaminationRisk;
  riskReason: string;
  status: SelfLearnReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewComment?: string;
  createdAt: string;
}

export interface SelfLearnMaterial {
  id: string;
  reviewItemId: string;
  version: string;
  type: SelfLearnGenerateType;
  content: Record<string, any>;
  sourceTaskId: string;
  sourceTaskName: string;
  sourceVersion: string;
  mergedTo: string;
  mergedAt: string;
  mergedBy: string;
  isActive: boolean;
  rollbackVersion?: string;
  fingerprint: string;
}

export interface SelfLearnMaterialContent {
  material: SelfLearnMaterial;
  reviewData?: Record<string, any>;
}
