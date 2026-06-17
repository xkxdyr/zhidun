/**
 * Admin 通用 Snackbar 组件
 * 替代所有页面中重复的 Snackbar + Alert JSX 代码
 */
import React from 'react';
import { Snackbar, Alert } from '@mui/material';
import { ToastState } from './useAdminToast';

interface AdminSnackbarProps {
  toast: ToastState;
  onClose: () => void;
  autoHideDuration?: number;
}

export default function AdminSnackbar({
  toast,
  onClose,
  autoHideDuration = 3000,
}: AdminSnackbarProps) {
  return (
    <Snackbar
      open={toast.open}
      autoHideDuration={autoHideDuration}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
    >
      <Alert
        onClose={onClose}
        severity={toast.severity}
        variant="filled"
        sx={{ width: '100%', borderRadius: 2 }}
      >
        {toast.message}
      </Alert>
    </Snackbar>
  );
}
