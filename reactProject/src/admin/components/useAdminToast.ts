/**
 * Admin 通用 Toast Hook
 * 替代所有页面中重复的 Snackbar 状态管理代码
 */
import { useState, useCallback } from 'react';

export type ToastSeverity = 'success' | 'info' | 'warning' | 'error';

export interface ToastState {
  open: boolean;
  message: string;
  severity: ToastSeverity;
}

export function useAdminToast() {
  const [toast, setToast] = useState<ToastState>({
    open: false,
    message: '',
    severity: 'info',
  });

  const showToast = useCallback(
    (message: string, severity: ToastSeverity = 'info') => {
      setToast({ open: true, message, severity });
    },
    [],
  );

  const hideToast = useCallback(() => {
    setToast(prev => ({ ...prev, open: false }));
  }, []);

  return { toast, showToast, hideToast };
}
