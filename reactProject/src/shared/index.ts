/**
 * shared 模块导出入口
 */

// 主题
export {
  getThemeTokens, getRiskColor, getStatusColor,
  LIGHT_TOKENS, DARK_TOKENS, GRADIENTS,
  useUnifiedTheme, useThemeCSSVars,
  type ThemeMode, type ThemeTokens,
} from './theme/unifiedTheme';

// 数据桥接
export {
  adminSetBlacklists, adminSetRiskRules, adminSetSystemSettings,
  adminSetAnnouncements, adminSetActivities, adminSetKnowledgeVersion,
  adminAddBlacklist,
  clientGetBlacklists, clientGetRiskRules, clientGetSystemSettings,
  clientGetAnnouncements, clientGetActiveAnnouncements,
  clientGetActivities, clientGetKnowledgeVersion,
  checkBlacklist, matchRiskRules, onDataChange,
  type BlacklistItem, type RiskRule, type SystemSetting,
  type Announcement, type ActivityItem, type KnowledgeSyncMeta,
} from './services/dataBridge';

// 通知中心
export {
  fetchNotifications, fetchUnreadCount,
  markAsRead, markAllAsRead, deleteNotification,
  onNotificationsChange,
  type NotificationItem,
} from './services/notificationCenter';

// API 服务
export {
  api, endpoints, ApiError, config as apiConfig,
  type ApiResponse, type PaginatedData, type RequestOptions,
} from './services/apiService';

// Hooks
export { useAdminSync } from './hooks/useAdminSync';
