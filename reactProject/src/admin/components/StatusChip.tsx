/**
 * Admin 通用状态标签组件
 * 统一所有页面中的风险等级/状态/类型 Chip 样式
 */
import React from 'react';
import { Chip, type ChipProps } from '@mui/material';

// ==================== 预设状态映射 ====================

export const STATUS_CONFIG: Record<
  string,
  { label: string; color: ChipProps['color']; variant?: ChipProps['variant'] }
> = {
  // 通用状态
  active: { label: '活跃', color: 'success' },
  online: { label: '在线', color: 'success' },
  success: { label: '成功', color: 'success' },
  passed: { label: '通过', color: 'success' },
  completed: { label: '已完成', color: 'success' },
  resolved: { label: '已解决', color: 'success' },
  // 警告/待处理
  pending: { label: '待处理', color: 'warning' },
  processing: { label: '处理中', color: 'warning' },
  warning: { label: '警告', color: 'warning' },
  review: { label: '审核中', color: 'warning' },
  // 错误/危险
  failed: { label: '失败', color: 'error' },
  error: { label: '错误', color: 'error' },
  banned: { label: '已封禁', color: 'error' },
  blocked: { label: '已屏蔽', color: 'error' },
  rejected: { label: '已驳回', color: 'error' },
  // 中性
  inactive: { label: '不活跃', color: 'default' },
  offline: { label: '离线', color: 'default' },
  draft: { label: '草稿', color: 'default' },
  archived: { label: '已归档', color: 'default' },
  // 风险等级
  critical: { label: '严重', color: 'error' },
  high: { label: '高风险', color: 'error' },
  medium: { label: '中风险', color: 'warning' },
  low: { label: '低风险', color: 'success' },
  // 信息来源
  system: { label: '系统', color: 'primary', variant: 'outlined' },
  user: { label: '用户', color: 'info', variant: 'outlined' },
  admin: { label: '管理员', color: 'secondary', variant: 'outlined' },
};

// ==================== 组件 ====================

interface StatusChipProps extends Omit<ChipProps, 'color'> {
  status: string;
  customLabel?: string;
}

export default function StatusChip({
  status,
  customLabel,
  size = 'small',
  variant,
  sx,
  ...rest
}: StatusChipProps) {
  const lower = status?.toLowerCase() || '';
  const config = STATUS_CONFIG[lower];

  if (!config) {
    return (
      <Chip
        label={customLabel || status}
        size={size}
        variant={variant || 'outlined'}
        color="default"
        sx={{ fontWeight: 500, ...sx }}
        {...rest}
      />
    );
  }

  return (
    <Chip
      label={customLabel || config.label}
      size={size}
      color={config.color}
      variant={variant || config.variant || 'filled'}
      sx={{ fontWeight: 500, ...sx }}
      {...rest}
    />
  );
}
