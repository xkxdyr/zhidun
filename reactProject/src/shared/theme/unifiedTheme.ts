/**
 * 统一主题上下文 —— 跨 Admin/Client 共享主题状态
 * 
 * Admin 端: 使用 MUI ThemeProvider (在 themeStore.tsx 中)
 * Client 端: 使用 Tailwind dark class (在 themeStore.tsx 中)
 * UniApp 端: 使用 CSS 变量切换
 * 
 * 此模块提供主题名称、色调、CSS 变量集合的统一接口
 */

import { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type ThemeMode = 'light' | 'dark';

export interface ThemeTokens {
  mode: ThemeMode;
  colors: {
    background: string;
    foreground: string;
    card: string;
    cardForeground: string;
    primary: string;
    primaryForeground: string;
    secondary: string;
    secondaryForeground: string;
    muted: string;
    mutedForeground: string;
    accent: string;
    accentForeground: string;
    destructive: string;
    destructiveForeground: string;
    border: string;
    input: string;
    ring: string;
    // 风险等级色
    riskLow: string;
    riskMedium: string;
    riskHigh: string;
    riskCritical: string;
    // 图表色
    chart1: string;
    chart2: string;
    chart3: string;
    chart4: string;
    chart5: string;
  };
  radius: string;
}

// ==================== 主题令牌定义 ====================

const LIGHT_TOKENS: ThemeTokens = {
  mode: 'light',
  colors: {
    background: '#f4f6fc',
    foreground: '#1a1d2e',
    card: '#ffffff',
    cardForeground: '#1a1d2e',
    primary: '#4F6EF7',
    primaryForeground: '#ffffff',
    secondary: '#f0f3fa',
    secondaryForeground: '#4a5568',
    muted: '#f0f3fa',
    mutedForeground: '#8b95a5',
    accent: '#4F6EF7',
    accentForeground: '#ffffff',
    destructive: '#ef4444',
    destructiveForeground: '#ffffff',
    border: 'rgba(79, 110, 247, 0.12)',
    input: '#ffffff',
    ring: '#4F6EF7',
    riskLow: '#059669',
    riskMedium: '#f59e0b',
    riskHigh: '#ef4444',
    riskCritical: '#dc2626',
    chart1: '#4F6EF7',
    chart2: '#10b981',
    chart3: '#f59e0b',
    chart4: '#8b5cf6',
    chart5: '#ef4444',
  },
  radius: '0.75rem',
};

const DARK_TOKENS: ThemeTokens = {
  mode: 'dark',
  colors: {
    background: '#0c1022',
    foreground: '#e8ecf4',
    card: '#141930',
    cardForeground: '#e8ecf4',
    primary: '#5B7FF8',
    primaryForeground: '#ffffff',
    secondary: '#1c2340',
    secondaryForeground: '#94a3b8',
    muted: '#1c2340',
    mutedForeground: '#6b7a94',
    accent: '#5B7FF8',
    accentForeground: '#ffffff',
    destructive: '#ef4444',
    destructiveForeground: '#ffffff',
    border: 'rgba(255, 255, 255, 0.07)',
    input: '#141930',
    ring: '#5B7FF8',
    riskLow: '#10b981',
    riskMedium: '#fbbf24',
    riskHigh: '#f97316',
    riskCritical: '#ef4444',
    chart1: '#5B7FF8',
    chart2: '#34d399',
    chart3: '#fbbf24',
    chart4: '#a78bfa',
    chart5: '#f87171',
  },
  radius: '0.75rem',
};

// ==================== 渐变预设 ====================

export const GRADIENTS = {
  primary: 'linear-gradient(135deg, #4F6EF7 0%, #8b5cf6 100%)',
  primaryDark: 'linear-gradient(135deg, #5B7FF8 0%, #a78bfa 100%)',
  success: 'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
  warning: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
  danger: 'linear-gradient(135deg, #ef4444 0%, #f87171 100%)',
  card: 'linear-gradient(145deg, rgba(79,110,247,0.06) 0%, rgba(139,92,246,0.06) 100%)',
  cardDark: 'linear-gradient(145deg, rgba(91,127,248,0.08) 0%, rgba(167,139,250,0.06) 100%)',
  hero: 'linear-gradient(135deg, #4F6EF7 0%, #8b5cf6 50%, #ec4899 100%)',
  heroDark: 'linear-gradient(135deg, #5B7FF8 0%, #a78bfa 50%, #f472b6 100%)',
  glass: 'linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 100%)',
  glassDark: 'linear-gradient(135deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%)',
} as const;

// ==================== Context ====================

interface ThemeContextValue {
  theme: ThemeTokens;
  mode: ThemeMode;
  toggle: () => void;
  setMode: (mode: ThemeMode) => void;
}

const UnifiedThemeContext = createContext<ThemeContextValue>({
  theme: DARK_TOKENS,
  mode: 'dark',
  toggle: () => {},
  setMode: () => {},
});

export function useUnifiedTheme() {
  return useContext(UnifiedThemeContext);
}

// ==================== Hook: 获取 CSS 变量形式 ====================

export function useThemeCSSVars(): Record<string, string> {
  const { theme } = useUnifiedTheme();
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme.colors)) {
    vars[`--color-${key}`] = value;
  }
  vars['--radius'] = theme.radius;
  return vars;
}

// ==================== 工具函数 ====================

export function getThemeTokens(mode: ThemeMode): ThemeTokens {
  return mode === 'dark' ? DARK_TOKENS : LIGHT_TOKENS;
}

/**
 * 获取风险等级对应的颜色
 */
export function getRiskColor(level: string, tokens: ThemeTokens): string {
  const map: Record<string, string> = {
    low: tokens.colors.riskLow,
    medium: tokens.colors.riskMedium,
    high: tokens.colors.riskHigh,
    critical: tokens.colors.riskCritical,
  };
  return map[level] || tokens.colors.mutedForeground;
}

/**
 * 获取状态对应的颜色
 */
export function getStatusColor(status: string, tokens: ThemeTokens): string {
  const map: Record<string, string> = {
    active: tokens.colors.riskLow,
    online: tokens.colors.riskLow,
    success: tokens.colors.riskLow,
    pending: tokens.colors.riskMedium,
    processing: tokens.colors.chart1,
    warning: tokens.colors.riskMedium,
    error: tokens.colors.riskHigh,
    banned: tokens.colors.riskCritical,
    offline: tokens.colors.mutedForeground,
    inactive: tokens.colors.mutedForeground,
  };
  return map[status.toLowerCase()] || tokens.colors.mutedForeground;
}

export { LIGHT_TOKENS, DARK_TOKENS };
export default UnifiedThemeContext;
