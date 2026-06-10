import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getThemeTokens, type ThemeMode } from '../../shared/theme/unifiedTheme';

type Theme = 'dark' | 'light';

const ThemeContext = createContext<{
  theme: Theme;
  toggle: () => void;
  setTheme: (t: Theme) => void;
} | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('theme') as Theme) ?? 'dark';
    } catch {
      return 'dark';
    }
  });

  const applyTheme = useCallback((t: Theme) => {
    const root = document.documentElement;
    const tokens = getThemeTokens(t);
    // 设置 Tailwind dark class
    if (t === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    // 设置 CSS 变量（覆盖 theme.css 中的默认值）
    root.style.setProperty('--background', tokens.colors.background);
    root.style.setProperty('--foreground', tokens.colors.foreground);
    root.style.setProperty('--card', tokens.colors.card);
    root.style.setProperty('--card-foreground', tokens.colors.cardForeground);
    root.style.setProperty('--primary', tokens.colors.primary);
    root.style.setProperty('--primary-foreground', tokens.colors.primaryForeground);
    root.style.setProperty('--secondary', tokens.colors.secondary);
    root.style.setProperty('--secondary-foreground', tokens.colors.secondaryForeground);
    root.style.setProperty('--muted', tokens.colors.muted);
    root.style.setProperty('--muted-foreground', tokens.colors.mutedForeground);
    root.style.setProperty('--accent', tokens.colors.accent);
    root.style.setProperty('--accent-foreground', tokens.colors.accentForeground);
    root.style.setProperty('--destructive', tokens.colors.destructive);
    root.style.setProperty('--border', tokens.colors.border);
    root.style.setProperty('--input', tokens.colors.input);
    root.style.setProperty('--ring', tokens.colors.ring);
    root.style.setProperty('--sidebar', t === 'dark' ? '#0f1428' : '#ffffff');
    root.style.setProperty('--sidebar-foreground', t === 'dark' ? '#e8ecf4' : '#1a1d2e');
    root.style.setProperty('--sidebar-primary', tokens.colors.primary);
    root.style.setProperty('--sidebar-accent', t === 'dark' ? '#1c2340' : '#eef1fb');
    root.style.setProperty('--sidebar-accent-foreground', t === 'dark' ? '#94a3b8' : '#4a5568');
    root.style.setProperty('--sidebar-border', t === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(79,110,247,0.08)');
    // 统一渐变色：所有地方使用同一组过渡色
    root.style.setProperty('--primary-gradient', t === 'dark'
      ? 'linear-gradient(135deg, #5B7FF8 0%, #8B93FA 100%)'
      : 'linear-gradient(135deg, #4F6EF7 0%, #7B83F0 100%)');
    root.style.setProperty('--primary-gradient-subtle', t === 'dark'
      ? 'linear-gradient(135deg, rgba(91,127,248,0.12) 0%, rgba(139,147,250,0.06) 100%)'
      : 'linear-gradient(135deg, rgba(79,110,247,0.08) 0%, rgba(123,131,240,0.04) 100%)');
    root.style.setProperty('--primary-soft', t === 'dark'
      ? 'rgba(91,127,248,0.10)'
      : 'rgba(79,110,247,0.08)');
    root.style.setProperty('--risk-low', tokens.colors.riskLow);
    root.style.setProperty('--risk-medium', tokens.colors.riskMedium);
    root.style.setProperty('--risk-high', tokens.colors.riskHigh);
    root.style.setProperty('--risk-critical', tokens.colors.riskCritical);
    localStorage.setItem('theme', t);
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme, applyTheme]);

  const toggle = useCallback(() => {
    setThemeState(t => {
      const next = t === 'dark' ? 'light' : 'dark';
      return next;
    });
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggle, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
