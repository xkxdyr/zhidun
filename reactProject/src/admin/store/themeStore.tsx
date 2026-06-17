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
      body2: { fontSize: '0.875rem' },
      caption: { fontSize: '0.75rem' },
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
          outlined: {
            borderColor: tokens.colors.border,
            '&:hover': {
              borderColor: tokens.colors.primary,
              backgroundColor: isDark ? `${tokens.colors.primary}10` : `${tokens.colors.primary}08`,
            },
          },
          text: {
            '&:hover': {
              backgroundColor: isDark ? `${tokens.colors.primary}10` : `${tokens.colors.primary}08`,
            },
          },
          sizeSmall: {
            fontSize: '0.8125rem',
            padding: '4px 10px',
            borderRadius: 6,
          },
        },
      },
      MuiTableContainer: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            border: `1px solid ${tokens.colors.border}`,
          },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            '& .MuiTableCell-head': {
              backgroundColor: isDark ? '#111627' : '#f8f9fc',
              fontWeight: 600,
              fontSize: '0.8125rem',
              color: tokens.colors.mutedForeground,
              borderBottom: `1px solid ${tokens.colors.border}`,
              padding: '12px 16px',
              whiteSpace: 'nowrap',
            },
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            '&:hover': {
              backgroundColor: isDark ? `${tokens.colors.primary}08` : `${tokens.colors.primary}04`,
            },
            '& .MuiTableCell-body': {
              borderBottom: `1px solid ${tokens.colors.border}`,
              padding: '12px 16px',
              fontSize: '0.875rem',
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: { fontWeight: 600 },
        },
      },
      MuiTextField: {
        styleOverrides: {
          root: {
            '& .MuiOutlinedInput-root': {
              borderRadius: 8,
              fontSize: '0.875rem',
              '& fieldset': {
                borderColor: tokens.colors.border,
                transition: 'border-color 0.2s ease',
              },
              '&:hover fieldset': {
                borderColor: tokens.colors.primary,
              },
              '&.Mui-focused fieldset': {
                borderColor: tokens.colors.primary,
                borderWidth: 1.5,
              },
            },
            '& .MuiInputLabel-root': {
              fontSize: '0.875rem',
            },
          },
        },
      },
      MuiSelect: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontSize: '0.875rem',
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: tokens.colors.border,
            },
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: tokens.colors.primary,
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: tokens.colors.primary,
              borderWidth: 1.5,
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 500,
            borderRadius: 6,
          },
          sizeSmall: {
            height: 22,
            fontSize: '0.6875rem',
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
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            fontSize: '1.125rem',
            fontWeight: 600,
            padding: '20px 24px 12px',
          },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: {
            padding: '16px 24px',
          },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: {
            padding: '12px 24px 20px',
            gap: 8,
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
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: isDark ? '#1c2340' : '#1a1d2e',
            borderRadius: 6,
            fontSize: '0.75rem',
            padding: '6px 10px',
            boxShadow: isDark ? '0 4px 12px rgba(0,0,0,0.4)' : '0 4px 12px rgba(0,0,0,0.12)',
          },
          arrow: {
            color: isDark ? '#1c2340' : '#1a1d2e',
          },
        },
      },
      MuiSnackbar: {
        styleOverrides: {
          root: {
            '& .MuiAlert-root': {
              borderRadius: 10,
              boxShadow: isDark ? '0 4px 16px rgba(0,0,0,0.4)' : '0 4px 16px rgba(0,0,0,0.08)',
            },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            minHeight: 40,
          },
          indicator: {
            height: 2,
            borderRadius: 1,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            minHeight: 40,
            fontSize: '0.875rem',
            fontWeight: 500,
            borderRadius: 6,
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: {
            width: 42,
            height: 24,
            padding: 0,
            '& .MuiSwitch-switchBase': {
              padding: 0,
              margin: 2,
              '&.Mui-checked': {
                transform: 'translateX(18px)',
                color: '#fff',
                '& + .MuiSwitch-track': {
                  backgroundColor: tokens.colors.primary,
                  opacity: 1,
                },
              },
            },
            '& .MuiSwitch-thumb': {
              width: 20,
              height: 20,
            },
            '& .MuiSwitch-track': {
              borderRadius: 12,
              backgroundColor: isDark ? '#3a4560' : '#d1d5db',
              opacity: 1,
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: isDark ? `${tokens.colors.primary}14` : `${tokens.colors.primary}0a`,
            },
          },
          sizeSmall: {
            padding: 6,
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
