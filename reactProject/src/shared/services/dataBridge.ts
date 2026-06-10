/**
 * 数据桥接服务 —— 管理后台与客户端的核心数据通道
 * 
 * 管理端通过此服务下发配置，客户端通过此服务读取配置。
 * 目前基于 localStorage 实现，后续可无缝替换为后端 API。
 */

const STORAGE_KEYS = {
  // 黑名单
  BLACKLIST_URLS: 'bridge_blacklist_urls',
  BLACKLIST_PHONES: 'bridge_blacklist_phones',
  BLACKLIST_ACCOUNTS: 'bridge_blacklist_accounts',
  // 风险规则
  RISK_RULES: 'bridge_risk_rules',
  // 系统设置
  SYSTEM_SETTINGS: 'bridge_system_settings',
  // 公告通知
  ANNOUNCEMENTS: 'bridge_announcements',
  // 知识库同步版本
  KNOWLEDGE_VERSION: 'bridge_knowledge_version',
  // 活动数据
  ACTIVITIES: 'bridge_activities',
} as const;

// ==================== 数据类型 ====================

export interface BlacklistItem {
  id: string;
  type: 'url' | 'phone' | 'account';
  value: string;
  reason: string;
  createdAt: string;
}

export interface RiskRule {
  id: string;
  name: string;
  pattern: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SystemSetting {
  key: string;
  value: string;
  description: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  level: 'info' | 'warning' | 'critical';
  isActive: boolean;
  publishedAt: string;
  expiresAt?: string;
}

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  type: 'online' | 'offline';
  status: 'upcoming' | 'active' | 'ended';
  startDate: string;
  endDate: string;
  maxParticipants: number;
  currentParticipants: number;
  points: number;
}

export interface KnowledgeSyncMeta {
  version: string;
  updatedAt: string;
  fraudTypesCount: number;
}

// ==================== 事件总线 ====================

type EventCallback = (data: any) => void;
const eventBus = new Map<string, Set<EventCallback>>();

function emit(event: string, data?: any) {
  const listeners = eventBus.get(event);
  if (listeners) {
    listeners.forEach(cb => cb(data));
  }
}

export function onDataChange(event: string, callback: EventCallback): () => void {
  if (!eventBus.has(event)) {
    eventBus.set(event, new Set());
  }
  eventBus.get(event)!.add(callback);
  return () => {
    eventBus.get(event)?.delete(callback);
  };
}

// ==================== 管理端写操作 ====================

function save<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    emit(key, data);
  } catch (e) {
    console.error(`[DataBridge] 保存 ${key} 失败:`, e);
  }
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// -- 黑名单 --
export function adminSetBlacklists(items: BlacklistItem[]) {
  const urls = items.filter(i => i.type === 'url');
  const phones = items.filter(i => i.type === 'phone');
  const accounts = items.filter(i => i.type === 'account');
  save(STORAGE_KEYS.BLACKLIST_URLS, urls);
  save(STORAGE_KEYS.BLACKLIST_PHONES, phones);
  save(STORAGE_KEYS.BLACKLIST_ACCOUNTS, accounts);
  emit('blacklist-updated', { urls, phones, accounts });
}

export function adminAddBlacklist(item: BlacklistItem) {
  const keyMap: Record<string, string> = {
    url: STORAGE_KEYS.BLACKLIST_URLS,
    phone: STORAGE_KEYS.BLACKLIST_PHONES,
    account: STORAGE_KEYS.BLACKLIST_ACCOUNTS,
  };
  const key = keyMap[item.type];
  const list = load<BlacklistItem[]>(key, []);
  list.unshift(item);
  save(key, list);
  emit('blacklist-updated');
}

// -- 风险规则 --
export function adminSetRiskRules(rules: RiskRule[]) {
  save(STORAGE_KEYS.RISK_RULES, rules);
  emit('risk-rules-updated', rules);
}

// -- 系统设置 --
export function adminSetSystemSettings(settings: SystemSetting[]) {
  const map: Record<string, string> = {};
  settings.forEach(s => { map[s.key] = s.value; });
  save(STORAGE_KEYS.SYSTEM_SETTINGS, map);
  emit('settings-updated', map);
}

// -- 公告 --
export function adminSetAnnouncements(announcements: Announcement[]) {
  save(STORAGE_KEYS.ANNOUNCEMENTS, announcements);
  emit('announcements-updated', announcements);
}

// -- 活动 --
export function adminSetActivities(activities: ActivityItem[]) {
  save(STORAGE_KEYS.ACTIVITIES, activities);
  emit('activities-updated', activities);
}

// -- 知识库版本 --
export function adminSetKnowledgeVersion(meta: KnowledgeSyncMeta) {
  save(STORAGE_KEYS.KNOWLEDGE_VERSION, meta);
  emit('knowledge-updated', meta);
}

// ==================== 客户端读操作 ====================

export function clientGetBlacklists() {
  return {
    urls: load<BlacklistItem[]>(STORAGE_KEYS.BLACKLIST_URLS, []),
    phones: load<BlacklistItem[]>(STORAGE_KEYS.BLACKLIST_PHONES, []),
    accounts: load<BlacklistItem[]>(STORAGE_KEYS.BLACKLIST_ACCOUNTS, []),
  };
}

export function clientGetRiskRules(): RiskRule[] {
  return load<RiskRule[]>(STORAGE_KEYS.RISK_RULES, []);
}

export function clientGetSystemSettings(): Record<string, string> {
  return load<Record<string, string>>(STORAGE_KEYS.SYSTEM_SETTINGS, {});
}

export function clientGetAnnouncements(): Announcement[] {
  return load<Announcement[]>(STORAGE_KEYS.ANNOUNCEMENTS, []);
}

export function clientGetActiveAnnouncements(): Announcement[] {
  const all = clientGetAnnouncements();
  return all.filter(a => {
    if (!a.isActive) return false;
    if (a.expiresAt && new Date(a.expiresAt) < new Date()) return false;
    return true;
  });
}

export function clientGetActivities(): ActivityItem[] {
  return load<ActivityItem[]>(STORAGE_KEYS.ACTIVITIES, []);
}

export function clientGetKnowledgeVersion(): KnowledgeSyncMeta | null {
  return load<KnowledgeSyncMeta | null>(STORAGE_KEYS.KNOWLEDGE_VERSION, null);
}

/**
 * 检查内容是否命中黑名单
 */
export function checkBlacklist(content: string): BlacklistItem | null {
  const { urls, phones, accounts } = clientGetBlacklists();
  const all = [...urls, ...phones, ...accounts];
  for (const item of all) {
    if (content.toLowerCase().includes(item.value.toLowerCase())) {
      return item;
    }
  }
  return null;
}

/**
 * 匹配风险规则
 */
export function matchRiskRules(content: string): RiskRule[] {
  const rules = clientGetRiskRules().filter(r => r.enabled);
  const matched: RiskRule[] = [];
  for (const rule of rules) {
    try {
      if (new RegExp(rule.pattern, 'i').test(content)) {
        matched.push(rule);
      }
    } catch {
      // 无效正则跳过
    }
  }
  return matched;
}
