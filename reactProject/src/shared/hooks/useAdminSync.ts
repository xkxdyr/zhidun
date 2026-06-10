/**
 * useAdminSync —— 管理端数据同步 Hook
 * 
 * 当管理员修改配置时，自动通过 dataBridge 下发到客户端
 * 通知已改为后端驱动，此处的同步仅更新 localStorage 数据桥
 */

import { useCallback } from 'react';
import {
  adminSetBlacklists, adminSetRiskRules, adminSetSystemSettings,
  adminSetAnnouncements, adminSetActivities, adminSetKnowledgeVersion,
  type BlacklistItem, type RiskRule, type SystemSetting,
  type Announcement, type ActivityItem, type KnowledgeSyncMeta,
} from '../services/dataBridge';

export function useAdminSync() {
  // 同步黑名单
  const syncBlacklists = useCallback((items: BlacklistItem[]) => {
    adminSetBlacklists(items);
  }, []);

  // 同步风险规则
  const syncRiskRules = useCallback((rules: RiskRule[]) => {
    adminSetRiskRules(rules);
  }, []);

  // 同步系统设置
  const syncSystemSettings = useCallback((settings: SystemSetting[]) => {
    adminSetSystemSettings(settings);
  }, []);

  // 发布公告
  const publishAnnouncement = useCallback((announcement: Announcement) => {
    const existing = JSON.parse(localStorage.getItem('bridge_announcements') || '[]');
    existing.unshift(announcement);
    adminSetAnnouncements(existing);
  }, []);

  // 同步活动
  const syncActivities = useCallback((activities: ActivityItem[]) => {
    adminSetActivities(activities);
  }, []);

  // 同步知识库版本
  const syncKnowledgeVersion = useCallback((meta: KnowledgeSyncMeta) => {
    adminSetKnowledgeVersion(meta);
  }, []);

  // 推送风险告警（已由后端自动处理）
  const pushRiskAlert = useCallback((_title: string, _content: string, _link?: string) => {
    // 通知由后端 interaction.py 自动创建，无需前端手动推送
  }, []);

  return {
    syncBlacklists,
    syncRiskRules,
    syncSystemSettings,
    publishAnnouncement,
    syncActivities,
    syncKnowledgeVersion,
    pushRiskAlert,
  };
}
