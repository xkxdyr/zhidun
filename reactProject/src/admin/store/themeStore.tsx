import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { getThemeTokens, type ThemeMode } from '../../shared/theme/unifiedTheme';

interface ThemeContextValue {
  mode: ThemeMode;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  toggleTheme: () => {},
  setThemeMode: () => {},
});

export function useAdminTheme() {
  return useContext(ThemeContext);
}

// ==================== MUI 主题工厂 ====================

function buildMuiTheme(mode: ThemeMode) {
  const tokens = getThemeTokens(mode);
  const isDark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: { main: tokens.colors.primary, light: isDark ? '#a5b4ff' : '#7B93FF', dark: isDark ? '#4F6EF7' : '#3A52DE' },
      secondary: { main: isDark ? '#a78bfa' : '#8b5cf6' },
      success: { main: isDark ? '#34d399' : '#10b981' },
      warning: { main: isDark ? '#fbbf24' : '#f59e0b' },
      error: { main: isDark ? '#f87171' : '#ef4444' },
      info: { main: isDark ? '#22d3ee' : '#06b6d4' },
      background: { default: tokens.colors.background, paper: tokens.colors.card },
      text: { primary: tokens.colors.foreground, secondary: tokens.colors.mutedForeground },
      divider: tokens.colors.border,
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
      h5: { fontWeight: 600 },
      h6: { fontWeight: 600 },
    },
    components: {
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            backgroundImage: 'none',
            border: `1px solid ${tokens.colors.border}`,
            boxShadow: isDark ? '0 1px 3px rgba(0,0,0,0.2)' : '0 1px 3px rgba(0,0,0,0.04)',
            transition: 'all 0.2s ease',
            '&:hover': {
              boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 20px rgba(0,0,0,0.06)',
            },
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 500,
            borderRadius: 8,
            transition: 'all 0.2s ease',
          },
          contained: {
            boxShadow: 'none',
            '&:hover': {
              boxShadow: '0 2px 8px rgba(79,110,247,0.25)',
              transform: 'translateY(-1px)',
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: { fontWeight: 600 },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 500,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
            backgroundImage: 'none',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
    },
  });
}

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      return (localStorage.getItem('admin-theme-mode') as ThemeMode) || 'light';
    } catch {
      return 'light';
    }
  });

  const toggleTheme = useCallback(() => {
    setMode(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('admin-theme-mode', next);
      // 同步到 document
      if (next === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return next;
    });
  }, []);

  const setThemeMode = useCallback((m: ThemeMode) => {
    setMode(m);
    localStorage.setItem('admin-theme-mode', m);
    if (m === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const theme = useMemo(() => buildMuiTheme(mode), [mode]);
  const contextValue = useMemo(() => ({ mode, toggleTheme, setThemeMode }), [mode, toggleTheme, setThemeMode]);

  return (
    <ThemeContext.Provider value={contextValue}>
      <MuiThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </MuiThemeProvider>
    </ThemeContext.Provider>
  );
}
