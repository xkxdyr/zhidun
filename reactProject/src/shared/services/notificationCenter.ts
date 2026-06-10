/**
 * 通知中心 —— 基于后端 API 的通知服务
 * 
 * 支持：
 * - 从后端拉取通知列表
 * - 未读计数管理
 * - 标记已读 / 全部已读 / 删除
 * - 变更订阅（供组件刷新 UI）
 */

import { api, getAuthToken } from './apiService';

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  type: 'info' | 'warning' | 'error' | 'success' | 'alert';
  source: 'system' | 'risk' | 'report' | 'activity' | 'admin';
  read: boolean;
  createdAt: string;
  link?: string;
}

// ==================== 事件 ====================

type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach(cb => cb());
}

// ==================== API 调用 ====================

/**
 * 获取通知列表
 */
export async function fetchNotifications(page = 1, pageSize = 20): Promise<{ list: NotificationItem[]; total: number }> {
  if (!getAuthToken()) return { list: [], total: 0 };
  try {
    const res = await api.get<{ list: NotificationItem[]; total: number }>(
      `/notifications`,
      { params: { page, page_size: pageSize } },
    );
    return res.data ?? { list: [], total: 0 };
  } catch {
    return { list: [], total: 0 };
  }
}

/**
 * 获取未读数量
 */
export async function fetchUnreadCount(): Promise<number> {
  if (!getAuthToken()) return 0;
  try {
    const res = await api.get<{ count: number }>(`/notifications/unread-count`);
    return res.data?.count ?? 0;
  } catch {
    return 0;
  }
}

/**
 * 标记已读
 */
export async function markAsRead(id: string): Promise<void> {
  if (!getAuthToken()) return;
  try {
    await api.put(`/notifications/${id}/read`);
    notify();
  } catch {}
}

/**
 * 全部标记已读
 */
export async function markAllAsRead(): Promise<void> {
  if (!getAuthToken()) return;
  try {
    await api.put(`/notifications/read-all`);
    notify();
  } catch {}
}

/**
 * 删除通知
 */
export async function deleteNotification(id: string): Promise<void> {
  if (!getAuthToken()) return;
  try {
    await api.delete(`/notifications/${id}`);
    notify();
  } catch {}
}

/**
 * 订阅通知变化
 */
export function onNotificationsChange(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
