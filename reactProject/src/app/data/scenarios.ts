/**
 * 情景模拟数据层 —— 从后端 API 动态获取
 * 保留类型导出，数据通过 fetchScenarios() 获取并缓存
 */
import React from 'react';
import { api, endpoints } from '../../shared/services/apiService';

export interface ScenarioChoice {
  id: string;
  text: string;
  isCorrect: boolean;
  feedback: string;
  points: number;
}

export interface ScenarioStep {
  id: string;
  narrative: string;
  scammerMessage?: string;
  question: string;
  choices: ScenarioChoice[];
}

export interface Scenario {
  id: string;
  title: string;
  fraudTypeId: string;
  emoji: string;
  difficulty: 'easy' | 'medium' | 'hard';
  description: string;
  totalPoints: number;
  estimatedMinutes: number;
  steps: ScenarioStep[];
  completionMessage: string;
}

// 缓存
let _cachedScenarios: Scenario[] | null = null;
let _fetchPromise: Promise<Scenario[]> | null = null;

/** 从后端 API 获取情景模拟数据（带缓存） */
export async function fetchScenarios(): Promise<Scenario[]> {
  if (_cachedScenarios) return _cachedScenarios;
  if (_fetchPromise) return _fetchPromise;

  _fetchPromise = (async () => {
    try {
      const res = await api.get(endpoints.knowledge.scenarios);
      const data = res.data;
      const items = Array.isArray(data) ? data : [];
      _cachedScenarios = items.map((s: any) => ({
        id: s.id,
        title: s.title || '',
        fraudTypeId: s.fraudTypeId || s.fraud_type_id || '',
        emoji: s.emoji || '🎮',
        difficulty: s.difficulty || 'easy',
        description: s.description || '',
        totalPoints: s.totalPoints || s.total_points || 100,
        estimatedMinutes: s.estimatedMinutes || s.estimated_minutes || 5,
        completionMessage: s.completionMessage || s.completion_message || '',
        steps: (s.steps || []).map((st: any) => ({
          id: st.id,
          narrative: st.narrative || '',
          scammerMessage: st.scammerMessage || st.scammer_message || '',
          question: st.question || '',
          choices: (st.choices || []).map((c: any) => ({
            id: c.id || c.choice_label || '',
            text: c.text || '',
            isCorrect: !!c.isCorrect || !!c.is_correct,
            feedback: c.feedback || '',
            points: c.points || 0,
          })),
        })),
      }));
      return _cachedScenarios!;
    } catch (e) {
      console.error('Failed to fetch scenarios:', e);
      return [];
    } finally {
      _fetchPromise = null;
    }
  })();

  return _fetchPromise;
}

/** 同步获取缓存数据 */
export function getCachedScenarios(): Scenario[] {
  return _cachedScenarios || [];
}

/** 清除缓存 */
export function clearScenariosCache(): void {
  _cachedScenarios = null;
}

// 兼容性同步导出
export const scenarios: Scenario[] = [];
export const scenarioMap: Record<string, Scenario> = {};

/** React Hook: 获取情景模拟数据 */
export function useScenarios() {
  const [scenariosData, setScenariosData] = React.useState<Scenario[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetchScenarios().then(data => {
      setScenariosData(data);
      setLoading(false);
    });
  }, []);

  return { scenarios: scenariosData, loading };
}
