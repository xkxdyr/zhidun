/**
 * useClientBridge —— 客户端读取管理端下发的数据
 * 
 * 客户端页面通过此 hook 获取管理端同步过来的配置
 */

import { useState, useEffect, useCallback } from 'react';
import {
  clientGetBlacklists, clientGetRiskRules, clientGetSystemSettings,
  clientGetActiveAnnouncements, clientGetActivities, clientGetKnowledgeVersion,
  checkBlacklist, matchRiskRules, onDataChange,
  type BlacklistItem, type RiskRule, type Announcement,
  type ActivityItem, type KnowledgeSyncMeta,
} from '../services/dataBridge';

export function useClientBridge() {
  const [blacklists, setBlacklists] = useState<{
    urls: BlacklistItem[];
    phones: BlacklistItem[];
    accounts: BlacklistItem[];
  }>({ urls: [], phones: [], accounts: [] });
  const [riskRules, setRiskRules] = useState<RiskRule[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [knowledgeVersion, setKnowledgeVersion] = useState<KnowledgeSyncMeta | null>(null);

  const refresh = useCallback(() => {
    setBlacklists(clientGetBlacklists());
    setRiskRules(clientGetRiskRules());
    setSettings(clientGetSystemSettings());
    setAnnouncements(clientGetActiveAnnouncements());
    setActivities(clientGetActivities());
    setKnowledgeVersion(clientGetKnowledgeVersion());
  }, []);

  useEffect(() => {
    refresh();
    const unsub1 = onDataChange('blacklist-updated', () => setBlacklists(clientGetBlacklists()));
    const unsub2 = onDataChange('risk-rules-updated', () => setRiskRules(clientGetRiskRules()));
    const unsub3 = onDataChange('settings-updated', () => setSettings(clientGetSystemSettings()));
    const unsub4 = onDataChange('announcements-updated', () => setAnnouncements(clientGetActiveAnnouncements()));
    const unsub5 = onDataChange('activities-updated', () => setActivities(clientGetActivities()));
    const unsub6 = onDataChange('knowledge-updated', () => setKnowledgeVersion(clientGetKnowledgeVersion()));
    return () => {
      unsub1(); unsub2(); unsub3();
      unsub4(); unsub5(); unsub6();
    };
  }, [refresh]);

  return {
    blacklists,
    riskRules,
    settings,
    announcements,
    activities,
    knowledgeVersion,
    checkContent: (content: string) => checkBlacklist(content),
    matchRules: (content: string) => matchRiskRules(content),
    refresh,
  };
}
