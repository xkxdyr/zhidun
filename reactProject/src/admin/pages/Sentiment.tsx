import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Chip, Button, Stack,
  LinearProgress, IconButton, Tooltip, Alert,
} from '@mui/material';
import {
  TrendingUp, AlertTriangle, Shield, Eye, BarChart3,
  Frown, Angry, HelpCircle, Smile, Meh, RefreshCw,
} from 'lucide-react';
import {
  Line, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend, ComposedChart,
} from 'recharts';
import type { SentimentStats, SentimentLabel } from '../mock/types';
import { getSentimentStats } from '../mock/api';

// ---- 共享常量 ----
const LABEL_CONFIG: Record<SentimentLabel, { label: string; color: string; icon: React.ReactNode }> = {
  positive: { label: '积极', color: '#10b981', icon: <Smile size={14} /> },
  negative: { label: '消极', color: '#ef4444', icon: <Frown size={14} /> },
  neutral: { label: '中性', color: '#6b7280', icon: <Meh size={14} /> },
  anxious: { label: '焦虑', color: '#f59e0b', icon: <AlertTriangle size={14} /> },
  angry: { label: '愤怒', color: '#dc2626', icon: <Angry size={14} /> },
  confused: { label: '困惑', color: '#8b5cf6', icon: <HelpCircle size={14} /> },
};

const TREND_LINES: { key: SentimentLabel; name: string; color: string; dashed?: boolean }[] = [
  { key: 'positive', name: '积极', color: '#10b981' },
  { key: 'anxious', name: '焦虑', color: '#f59e0b' },
  { key: 'negative', name: '消极', color: '#ef4444' },
  { key: 'angry', name: '愤怒', color: '#dc2626' },
  { key: 'confused', name: '困惑', color: '#8b5cf6' },
  { key: 'neutral', name: '中性', color: '#6b7280', dashed: true },
];

const RISK_MAP: Record<string, string> = {
  high: '高风险', critical: '极高', medium: '中风险', low: '低风险',
};

function formatDateLabel(dateStr: string): string {
  // "2026-06-12" → "06-12"
  return dateStr.length === 10 ? dateStr.slice(5) : dateStr;
}

// ---- 组件 ----
export default function Sentiment() {
  const [stats, setStats] = useState<SentimentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(() => {
    setLoading(true);
    setError(null);
    getSentimentStats()
      .then(data => { setStats(data); setLoading(false); })
      .catch((e: any) => {
        setError(e?.message ?? e?.detail ?? '加载失败，请检查网络连接');
        setLoading(false);
      });
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ---- 加载态 ----
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <LinearProgress sx={{ width: 200 }} />
      </Box>
    );
  }

  // ---- 错误态 ----
  if (error) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <Stack alignItems="center" spacing={2}>
          <Alert severity="error" sx={{ minWidth: 300 }}>{error}</Alert>
          <Button variant="outlined" startIcon={<RefreshCw size={14} />} onClick={fetchData}>
            重试
          </Button>
        </Stack>
      </Box>
    );
  }

  // ---- 空数据态 ----
  if (!stats || stats.total === 0) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <Stack spacing={3}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h5" fontWeight={700}>情感分析监控</Typography>
              <Typography variant="body2" color="text.secondary">
                实时监测用户情感变化，辅助风险研判与精准劝阻
              </Typography>
            </Box>
          </Box>
          <Card variant="outlined" sx={{ textAlign: 'center', py: 8 }}>
            <CardContent>
              <Typography variant="body1" color="text.secondary">
                暂无情感分析数据，用户进行聊天后将自动生成分析记录
              </Typography>
            </CardContent>
          </Card>
        </Stack>
      </motion.div>
    );
  }

  // ---- 数据就绪 ----
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>情感分析监控</Typography>
            <Typography variant="body2" color="text.secondary">
              实时监测用户情感变化，辅助风险研判与精准劝阻
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<RefreshCw size={16} />} onClick={fetchData}>
            刷新数据
          </Button>
        </Box>

        {/* Stats Cards */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 2 }}>
          {([
            { label: '总分析量', value: stats.total.toLocaleString(), icon: BarChart3, color: '#4F6EF7' },
            { label: '今日分析', value: stats.todayTotal.toLocaleString(), icon: TrendingUp, color: '#10b981' },
            { label: '高风险用户', value: stats.highRiskCount, icon: AlertTriangle, color: '#ef4444' },
            { label: '需关注会话', value: (stats.recentRecords?.length ?? 0), icon: Shield, color: '#8b5cf6' },
          ] as const).map((stat, i) => {
            const Icon = stat.icon;
            return (
              <Card key={i} variant="outlined">
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
                    <Icon size={16} color={stat.color} />
                  </Stack>
                  <Typography variant="h5" fontWeight={700} mt={0.5} color={stat.color}>
                    {stat.value}
                  </Typography>
                </CardContent>
              </Card>
            );
          })}
        </Box>

        {/* Charts */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 1fr' }, gap: 2 }}>
          {/* Trend Line */}
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} mb={2}>情感趋势分析（近7日）</Typography>
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={stats.trends ?? []}>
                  <defs>
                    {TREND_LINES.map(({ key, color }) => (
                      <linearGradient key={key} id={`gradient-${key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={color} stopOpacity={0.1} />
                        <stop offset="95%" stopColor={color} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.12)" />
                  <XAxis dataKey="date" tickFormatter={formatDateLabel} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <ReTooltip
                    contentStyle={{ borderRadius: 8, fontSize: 12, border: '1px solid #e5e7eb' }}
                    labelFormatter={(label) => formatDateLabel(label as string)}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {TREND_LINES.map(({ key, name, color, dashed }) => (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      name={name}
                      stroke={color}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      strokeDasharray={dashed ? '4 4' : undefined}
                    />
                  ))}
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Distribution Pie */}
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} mb={1}>情感分布</Typography>
              {stats.distribution.length === 0 ? (
                <Typography variant="body2" color="text.secondary" textAlign="center" py={6}>
                  暂无分布数据
                </Typography>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie
                        data={stats.distribution}
                        cx="50%" cy="50%"
                        innerRadius={50} outerRadius={80}
                        dataKey="value" nameKey="label"
                      >
                        {stats.distribution.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <ReTooltip contentStyle={{ borderRadius: 8, fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <Box sx={{ mt: 1 }}>
                    {stats.distribution.map(item => (
                      <Stack key={item.label} direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 0.3 }}>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color }} />
                          <Typography variant="caption">{item.label}</Typography>
                        </Stack>
                        <Typography variant="caption" fontWeight={600}>{item.value}</Typography>
                      </Stack>
                    ))}
                  </Box>
                </>
              )}
            </CardContent>
          </Card>
        </Box>

        {/* Recent Records */}
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>最新情感分析记录</Typography>
            {(stats.recentRecords?.length ?? 0) === 0 ? (
              <Typography variant="body2" color="text.secondary" textAlign="center" py={4}>
                暂无记录
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>用户</TableCell>
                      <TableCell>会话内容</TableCell>
                      <TableCell>情感标签</TableCell>
                      <TableCell>置信度</TableCell>
                      <TableCell>关键词</TableCell>
                      <TableCell>风险等级</TableCell>
                      <TableCell>分析时间</TableCell>
                      <TableCell>操作</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(stats.recentRecords ?? []).map(record => {
                      const lc = LABEL_CONFIG[record.label] || LABEL_CONFIG.neutral;
                      return (
                        <TableRow key={record.id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>{record.username}</Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {record.textPreview}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              icon={lc.icon as any}
                              label={lc.label}
                              sx={{ bgcolor: `${lc.color}18`, color: lc.color, fontWeight: 600 }}
                            />
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={1} alignItems="center">
                              <LinearProgress
                                variant="determinate"
                                value={record.confidence * 100}
                                sx={{ width: 60, height: 6, borderRadius: 3, bgcolor: `${lc.color}22`,
                                  '& .MuiLinearProgress-bar': { bgcolor: lc.color } }}
                              />
                              <Typography variant="caption">{(record.confidence * 100).toFixed(0)}%</Typography>
                            </Stack>
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5} flexWrap="wrap">
                              {(record.keywords ?? []).slice(0, 3).map((kw, i) => (
                                <Chip key={i} label={kw} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
                              ))}
                            </Stack>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={RISK_MAP[record.riskLevel] ?? '低风险'}
                              color={record.riskLevel === 'high' || record.riskLevel === 'critical' ? 'error' : record.riskLevel === 'medium' ? 'warning' : 'success'}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption" color="text.secondary">{record.createdAt}</Typography>
                          </TableCell>
                          <TableCell>
                            <Tooltip title="查看详情">
                              <IconButton size="small"><Eye size={14} /></IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </Stack>
    </motion.div>
  );
}
