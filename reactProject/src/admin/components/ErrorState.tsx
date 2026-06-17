/**
 * Admin 通用错误状态组件
 * 统一所有页面中的数据加载失败展示
 */
import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  /** 错误信息 */
  message?: string;
  /** 重试回调 */
  onRetry?: () => void;
  /** 重试按钮文字 */
  retryLabel?: string;
  /** 最小高度 */
  minHeight?: number | string;
}

export default function ErrorState({
  message = '数据加载失败，请检查网络连接或稍后重试',
  onRetry,
  retryLabel = '重新加载',
  minHeight = 240,
}: ErrorStateProps) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight,
        py: 6,
        px: 3,
        textAlign: 'center',
      }}
    >
      <Box
        sx={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          bgcolor: 'error.light',
          color: 'error.main',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mb: 2,
          opacity: 0.8,
        }}
      >
        <AlertTriangle size={28} />
      </Box>
      <Typography
        variant="subtitle1"
        sx={{ fontWeight: 500, mb: 0.5, color: 'error.main' }}
      >
        加载失败
      </Typography>
      <Typography
        variant="body2"
        sx={{ color: 'text.secondary', mb: onRetry ? 2.5 : 0, maxWidth: 360 }}
      >
        {message}
      </Typography>
      {onRetry && (
        <Button
          variant="outlined"
          size="small"
          color="primary"
          onClick={onRetry}
          startIcon={<RefreshCw size={14} />}
          sx={{ borderRadius: 2 }}
        >
          {retryLabel}
        </Button>
      )}
    </Box>
  );
}
