import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Chip, Button, Stack, Paper,
  LinearProgress, IconButton, Tooltip,
} from '@mui/material';
import {
  TrendingUp, Users, AlertTriangle, Shield, Eye, BarChart3,
  Frown, Angry, HelpCircle, Smile, Meh, Zap,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';
import type { SentimentStats } from '../mock/types';
import { getSentimentStats } from '../mock/api';

const labelConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  positive: { label: '积极', color: '#10b981', icon: <Smile size={14} /> },
  negative: { label: '消极', color: '#ef4444', icon: <Frown size={14} /> },
  neutral: { label: '中性', color: '#6b7280', icon: <Meh size={14} /> },
  anxious: { label: '焦虑', color: '#f59e0b', icon: <AlertTriangle size={14} /> },
  angry: { label: '愤怒', color: '#dc2626', icon: <Angry size={14} /> },
  confused: { label: '困惑', color: '#8b5cf6', icon: <HelpCircle size={14} /> },
};

export default function Sentiment() {
  const [stats, setStats] = useState<SentimentStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSentimentStats().then(data => {
      setStats(data);
      setLoading(false);
    });
  }, []);

  if (loading || !stats) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <LinearProgress sx={{ width: 200 }} />
      </Box>
    );
  }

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
          <Button variant="contained" startIcon={<Zap size={16} />}>实时分析</Button>
        </Box>

        {/* Stats Cards */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 2 }}>
          {[
            { label: '总分析量', value: stats.total.toLocaleString(), icon: BarChart3, color: '#4F6EF7' },
            { label: '今日分析', value: stats.todayTotal.toLocaleString(), icon: TrendingUp, color: '#10b981' },
            { label: '高风险用户', value: stats.highRiskCount, icon: AlertTriangle, color: '#ef4444' },
            { label: '需关注会话', value: stats.recentRecords.length, icon: Shield, color: '#8b5cf6' },
          ].map((stat, i) => {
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
              <Typography variant="subtitle1" fontWeight={600} mb={2}>情感趋势分析</Typography>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={stats.trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <ReTooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="positive" name="积极" stroke="#10b981" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="anxious" name="焦虑" stroke="#f59e0b" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="negative" name="消极" stroke="#ef4444" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="angry" name="愤怒" stroke="#dc2626" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="confused" name="困惑" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Distribution Pie */}
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} mb={1}>情感分布</Typography>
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
            </CardContent>
          </Card>
        </Box>

        {/* Recent Records */}
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>最新情感分析记录</Typography>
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
                  {stats.recentRecords.map(record => {
                    const lc = labelConfig[record.label] || labelConfig.neutral;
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
                            {record.keywords.slice(0, 3).map((kw, i) => (
                              <Chip key={i} label={kw} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
                            ))}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={record.riskLevel === 'high' ? '高风险' : record.riskLevel === 'critical' ? '极高' : record.riskLevel === 'medium' ? '中风险' : '低风险'}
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
          </CardContent>
        </Card>
      </Stack>
    </motion.div>
  );
}
