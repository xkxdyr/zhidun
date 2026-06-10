/**
 * 反诈知识库数据层 —— 从后端 API 动态获取
 * 保留类型导出，数据通过 fetchFraudTypes() 获取并缓存
 */
import { api, endpoints } from '../../shared/services/apiService';

export interface FraudCase {
  title: string;
  summary: string;
  loss: string;
}

export interface FraudType {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  color: string;
  bgColor: string;
  riskLevel: 'medium' | 'high' | 'critical';
  description: string;
  characteristics: string[];
  typicalScript: string[];
  redFlags: string[];
  prevention: string[];
  legalReference: string;
  hotline: string;
  cases: FraudCase[];
  keywords: string[];
  responseTemplates: string[];
}

// 缓存
let _cachedFraudTypes: FraudType[] | null = null;
let _fetchPromise: Promise<FraudType[]> | null = null;

/** 从后端 API 获取诈骗类型数据（带缓存） */
export async function fetchFraudTypes(): Promise<FraudType[]> {
  if (_cachedFraudTypes) return _cachedFraudTypes;
  if (_fetchPromise) return _fetchPromise;

  _fetchPromise = (async () => {
    try {
      const res = await api.get(endpoints.knowledge.fraudTypes);
      const data = res.data;
      const items = Array.isArray(data) ? data : [];
      _cachedFraudTypes = items.map((ft: any) => ({
        id: ft.id,
        name: ft.name || '',
        shortName: ft.shortName || ft.short_name || ft.name?.substring(0, 4) || '',
        emoji: ft.emoji || '📋',
        color: ft.color || '#4F6EF7',
        bgColor: ft.color ? `${ft.color}18` : 'rgba(79,110,247,0.1)',
        riskLevel: ft.riskLevel || ft.risk_level || 'medium',
        description: ft.description || '',
        characteristics: ft.characteristics || [],
        typicalScript: ft.typicalScript || ft.typical_script || [],
        redFlags: ft.redFlags || ft.red_flags || [],
        prevention: ft.prevention || [],
        legalReference: ft.legalReference || ft.legal_reference || '',
        hotline: ft.hotline || '96110',
        cases: (ft.cases || []).map((c: any) => ({
          title: c.title || '',
          summary: c.summary || '',
          loss: c.loss || '',
        })),
        keywords: ft.keywords || [],
        responseTemplates: ft.responseTemplates || ft.response_templates || [],
      }));
      return _cachedFraudTypes!;
    } catch (e) {
      console.error('Failed to fetch fraud types:', e);
      return [];
    } finally {
      _fetchPromise = null;
    }
  })();

  return _fetchPromise;
}

/** 同步获取缓存数据（可能为空） */
export function getCachedFraudTypes(): FraudType[] {
  return _cachedFraudTypes || [];
}

/** 清除缓存（用于强制刷新） */
export function clearFraudTypesCache(): void {
  _cachedFraudTypes = null;
}

// 兼容性：提供同步导出（初始为空数组，需要组件通过 useEffect 调用 fetchFraudTypes 后更新）
export const fraudTypes: FraudType[] = [];

// 延迟填充——在首次 import 时触发异步获取
fetchFraudTypes().then(data => {
  // 直接修改导出数组的引用无法生效，
  // 因此组件应该使用 fetchFraudTypes() 或 useKnowledgeFraudTypes hook
});

export const fraudTypeMap: Record<string, FraudType> = {};

export const allKeywords: Array<{ keyword: string; fraudTypeId: string }> = [];

/** React Hook: 获取诈骗类型数据 */
export function useKnowledgeFraudTypes() {
  const [types, setTypes] = React.useState<FraudType[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetchFraudTypes().then(data => {
      setTypes(data);
      setLoading(false);
    });
  }, []);

  return { fraudTypes: types, loading };
}

import React from 'react';
