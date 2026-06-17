/**
 * Admin 通用空状态组件
 * 统一所有页面中的空数据/无内容展示
 */
import React from 'react';
import { Box, Typography, Button } from '@mui/material';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  minHeight?: number | string;
}

export default function EmptyState({
  icon,
  title = '暂无数据',
  description,
  actionLabel,
  onAction,
  minHeight = 240,
}: EmptyStateProps) {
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
        color: 'text.secondary',
      }}
    >
      {icon && (
        <Box sx={{ mb: 2, opacity: 0.5, '& svg': { width: 56, height: 56 } }}>
          {icon}
        </Box>
      )}
      <Typography
        variant="subtitle1"
        sx={{ fontWeight: 500, mb: 0.5, color: 'text.secondary' }}
      >
        {title}
      </Typography>
      {description && (
        <Typography
          variant="body2"
          sx={{ color: 'text.disabled', mb: actionLabel ? 2.5 : 0, maxWidth: 360 }}
        >
          {description}
        </Typography>
      )}
      {actionLabel && onAction && (
        <Button
          variant="outlined"
          size="small"
          onClick={onAction}
          sx={{ borderRadius: 2 }}
        >
          {actionLabel}
        </Button>
      )}
    </Box>
  );
}
