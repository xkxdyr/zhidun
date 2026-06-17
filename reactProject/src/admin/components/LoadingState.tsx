/**
 * Admin 通用加载状态组件
 * 统一所有页面中的数据加载中展示
 */
import React from 'react';
import { Box, LinearProgress, CircularProgress, Typography } from '@mui/material';

interface LoadingStateProps {
  /** 加载类型 */
  variant?: 'linear' | 'circular' | 'skeleton';
  /** 提示文字 */
  text?: string;
  /** 最小高度 */
  minHeight?: number | string;
}

export default function LoadingState({
  variant = 'linear',
  text,
  minHeight = 240,
}: LoadingStateProps) {
  if (variant === 'circular') {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight,
          py: 6,
          gap: 1.5,
        }}
      >
        <CircularProgress size={36} thickness={4} />
        {text && (
          <Typography variant="body2" color="text.secondary">
            {text}
          </Typography>
        )}
      </Box>
    );
  }

  if (variant === 'skeleton') {
    return (
      <Box sx={{ minHeight, py: 4, px: 2 }}>
        <Box
          className="skeleton-shimmer"
          sx={{
            height: 16,
            borderRadius: 1,
            width: '40%',
            mb: 2,
            bgcolor: 'action.hover',
          }}
        />
        <Box
          className="skeleton-shimmer"
          sx={{
            height: 14,
            borderRadius: 1,
            width: '100%',
            mb: 1.5,
            bgcolor: 'action.hover',
          }}
        />
        <Box
          className="skeleton-shimmer"
          sx={{
            height: 14,
            borderRadius: 1,
            width: '85%',
            mb: 1.5,
            bgcolor: 'action.hover',
          }}
        />
        <Box
          className="skeleton-shimmer"
          sx={{
            height: 14,
            borderRadius: 1,
            width: '70%',
            bgcolor: 'action.hover',
          }}
        />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 6, minHeight }}>
      <Box sx={{ width: 200 }}>
        <LinearProgress />
        {text && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', textAlign: 'center', mt: 1 }}
          >
            {text}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
