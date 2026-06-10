import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Tooltip, Button, Snackbar, Alert, Skeleton, useTheme,
} from '@mui/material';
import {
  Users, Activity, ShieldAlert, FileWarning, Award, AlertTriangle,
  TrendingUp, TrendingDown, PlusCircle, Shield, FileText,
  Download, Megaphone, Settings, Maximize, ArrowUpRight,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend, BarChart, Bar,
} from 'recharts';
import type { DashboardStats } from '../mock/types';
import { getDashboardStats } from '../mock/api';
import { useAdminTheme } from '../store/themeStore';
import { GRADIENTS, getRiskColor, getStatusColor, DARK_TOKENS, LIGHT_TOKENS } from '../../shared/theme/unifiedTheme';

const statCards = [
  { key: 'userCount', label: '用户总数', icon: Users, color: '#4F6EF7', gradient: GRADIENTS.primary },
  { key: 'activeToday', label: '今日活跃', icon: Activity, color: '#10b981', gradient: GRADIENTS.success },
  { key: 'riskBlocked', label: '风险劝阻', icon: ShieldAlert, color: '#8b5cf6', gradient: 'linear-gradient(135deg, #8b5cf6, #a78bfa)' },
  { key: 'reportCount', label: '举报总数', icon: FileWarning, color: '#f59e0b', gradient: GRADIENTS.warning },
  { key: 'pointsIssued', label: '积分发放', icon: Award, color: '#ec4899', gradient: 'linear-gradient(135deg, #ec4899, #f472b6)' },
  { key: 'highRiskEvents', label: '高风险事件', icon: AlertTriangle, color: '#ef4444', gradient: GRADIENTS.danger },
];

// 骨架屏
function DashboardSkeleton() {
  return (
    <Box sx={{ '& > * + *': { mt: 3 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
        <Box><Skeleton variant="text" width={200} height={40} /><Skeleton variant="text" width={160} height={20} /></Box>
        <Stack direction="row" spacing={1}><Skeleton variant="rounded" width={90} height={32} /><Skeleton variant="rounded" width={80} height={32} /></Stack>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 2 }}>
        {[...Array(6)].map((_, i) => (
          <Card key={i} variant="outlined"><CardContent><Skeleton variant="circular" width={42} height={42} /><Skeleton variant="text" width="60%" height={32} sx={{ mt: 2 }} /><Skeleton variant="text" width="40%" height={16} /></CardContent></Card>
        ))}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 1fr' }, gap: 2 }}>
        <Card variant="outlined"><CardContent><Skeleton variant="text" width={120} /><Skeleton variant="rounded" height={280} sx={{ mt: 2 }} /></CardContent></Card>
        <Card variant="outlined"><CardContent><Skeleton variant="text" width={100} /><Skeleton variant="rounded" height={200} sx={{ mt: 2 }} /></CardContent></Card>
      </Box>
    </Box>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('近30天');
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });
  const { mode } = useAdminTheme();
  const muiTheme = useTheme();
  const isDark = mode === 'dark';
  const tokens = isDark ? DARK_TOKENS : LIGHT_TOKENS;
  const navigate = useNavigate();

  useEffect(() => {
    getDashboardStats().then(data => {
      setStats(data);
      setLoading(false);
    });
  }, []);

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const handleExport = () => {
    showToast('报表导出中，请稍候...', 'info');
    setTimeout(() => showToast('报表导出成功！', 'success'), 1500);
  };

  const handleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  };

  const handleTimeRange = (range: string) => {
    setTimeRange(range);
  };

  if (loading || !stats) return <DashboardSkeleton />;

  return (
    <Box sx={{ '& > * + *': { mt: 3 } }}>
      {/* Welcome Section */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>
              欢迎回来，<Box component="span" sx={{ background: isDark ? GRADIENTS.heroDark : GRADIENTS.hero, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>管理员</Box>
            </Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              {new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<Download size={14} />} onClick={handleExport} sx={{ borderRadius: 2 }}>导出报表</Button>
            <Button variant="contained" size="small" startIcon={<Maximize size={14} />} onClick={handleFullscreen} sx={{ borderRadius: 2, boxShadow: 'none' }}>全屏模式</Button>
          </Stack>
        </Box>
      </motion.div>

      {/* Stat Cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' }, gap: 2 }}>
        {statCards.map((card, i) => {
          const value = (stats as any)[card.key];
          const change = (stats as any)[`${card.key}Change`];
          const Icon = card.icon;
          return (
            <motion.div
              key={card.key}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, type: 'spring', stiffness: 260, damping: 20 }}
            >
              <Card
                variant="outlined"
                sx={{
                  position: 'relative', overflow: 'hidden', cursor: 'pointer',
                  '&::before': {
                    content: '""', position: 'absolute', top: 0, left: 0, right: 0, height: 3,
                    background: card.gradient,
                  },
                }}
              >
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Box
                      sx={{
                        width: 42, height: 42, borderRadius: 2.5,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: isDark ? `linear-gradient(135deg, ${card.color}25, ${card.color}10)` : `linear-gradient(135deg, ${card.color}18, ${card.color}08)`,
                      }}
                    >
                      <Icon size={20} color={card.color} />
                    </Box>
                    {change !== undefined && (
                      <Chip
                        icon={change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        label={`${change >= 0 ? '+' : ''}${change}%`}
                        size="small"
                        sx={{
                          fontSize: 11, height: 22, fontWeight: 600,
                          bgcolor: change >= 0 ? `${tokens.colors.riskLow}15` : `${tokens.colors.riskCritical}15`,
                          color: change >= 0 ? tokens.colors.riskLow : tokens.colors.riskCritical,
                          border: 'none',
                        }}
                      />
                    )}
                  </Box>
                  <Typography variant="h5" fontWeight={700} mt={1.5} sx={{ letterSpacing: '-0.5px' }}>
                    {value?.toLocaleString() ?? '-'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>{card.label}</Typography>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </Box>

      {/* Charts Row */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, gap: 2 }}>
        {/* Trend Chart */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card variant="outlined">
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="subtitle1" fontWeight={600}>数据趋势统计</Typography>
                <Stack direction="row" spacing={0.5}>
                  {['近7天', '近30天', '近90天'].map(t => (
                    <Chip
                      key={t}
                      label={t}
                      size="small"
                      color={t === timeRange ? 'primary' : 'default'}
                      variant={t === timeRange ? 'filled' : 'outlined'}
                      sx={{ cursor: 'pointer', fontSize: 11, fontWeight: 500 }}
                      onClick={() => handleTimeRange(t)}
                    />
                  ))}
                </Stack>
              </Box>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={stats.trends}>
                  <defs>
                    <linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={tokens.colors.primary} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={tokens.colors.primary} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorRisk" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={tokens.colors.riskCritical} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={tokens.colors.riskCritical} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={tokens.colors.border} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke={tokens.colors.mutedForeground} />
                  <YAxis tick={{ fontSize: 11 }} stroke={tokens.colors.mutedForeground} />
                  <ReTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.colors.border}`, background: tokens.colors.card, fontSize: 12, color: tokens.colors.foreground }} />
                  <Area type="monotone" dataKey="newUsers" name="新增用户" stroke={tokens.colors.primary} fill="url(#colorUsers)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  <Area type="monotone" dataKey="riskBlocked" name="风险劝阻" stroke={tokens.colors.riskCritical} fill="url(#colorRisk)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  <Area type="monotone" dataKey="reports" name="举报数量" stroke={tokens.colors.riskLow} fill="transparent" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        {/* Fraud Type Pie */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} mb={2}>风险类型分布</Typography>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={stats.fraudTypeDistribution} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" nameKey="name" paddingAngle={2}>
                    {stats.fraudTypeDistribution.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} stroke={tokens.colors.card} strokeWidth={2} />
                    ))}
                  </Pie>
                  <ReTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.colors.border}`, background: tokens.colors.card, fontSize: 11, color: tokens.colors.foreground }} />
                </PieChart>
              </ResponsiveContainer>
              <Box mt={1}>
                {stats.fraudTypeDistribution.map(item => {
                  const total = stats.fraudTypeDistribution.reduce((s, i) => s + i.value, 0);
                  return (
                    <Box key={item.name} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.4 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color, boxShadow: `0 0 6px ${item.color}80` }} />
                        <Typography variant="caption">{item.name}</Typography>
                      </Stack>
                      <Typography variant="caption" fontWeight={600}>
                        {((item.value / total) * 100).toFixed(1)}%
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </CardContent>
          </Card>
        </motion.div>
      </Box>

      {/* Bottom Row */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 2fr 1fr' }, gap: 2 }}>
        {/* Risk Level Pie */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} mb={2}>风险等级分布</Typography>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={stats.riskLevelDistribution} cx="50%" cy="50%" innerRadius={45} outerRadius={70} dataKey="value" nameKey="name" paddingAngle={2}>
                    {stats.riskLevelDistribution.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} stroke={tokens.colors.card} strokeWidth={2} />
                    ))}
                  </Pie>
                  <ReTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.colors.border}`, background: tokens.colors.card, fontSize: 11, color: tokens.colors.foreground }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Events */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
          <Card variant="outlined">
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="subtitle1" fontWeight={600}>最新风险事件</Typography>
                <Button size="small" sx={{ fontSize: 11, borderRadius: 2 }} endIcon={<ArrowUpRight size={12} />} onClick={() => navigate('/admin/risk-detections')}>查看更多</Button>
              </Box>
              {stats.recentEvents.map(evt => (
                <Box key={evt.id} sx={{ display: 'flex', gap: 1.5, py: 1.5, borderBottom: `1px solid ${tokens.colors.border}`, '&:last-child': { borderBottom: 'none' } }}>
                  <Box sx={{ width: 32, height: 32, borderRadius: '50%', background: isDark ? GRADIENTS.glassDark : GRADIENTS.glass, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Users size={14} color={tokens.colors.primary} />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2" fontWeight={500}>{evt.user}</Typography>
                      <Chip
                        label={evt.riskLevel === 'critical' ? '极高' : evt.riskLevel === 'high' ? '高' : '中'}
                        size="small"
                        sx={{
                          height: 18, fontSize: 10, fontWeight: 600,
                          bgcolor: `${getRiskColor(evt.riskLevel, tokens)}15`,
                          color: getRiskColor(evt.riskLevel, tokens),
                        }}
                      />
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {evt.content}
                    </Typography>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" mt={0.3}>
                      <Typography variant="caption" color="text.disabled">{evt.time}</Typography>
                      <Typography variant="caption" fontWeight={500} color={evt.status === '已劝阻' ? tokens.colors.riskLow : tokens.colors.riskCritical}>
                        {evt.status}
                      </Typography>
                    </Stack>
                  </Box>
                </Box>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        {/* Report Stats */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} mb={2}>举报处理统计</Typography>
              <Box sx={{ display: 'flex', justifyContent: 'space-around', mb: 2 }}>
                {[
                  { label: '待处理', value: stats.reportStats.pending, color: tokens.colors.riskMedium },
                  { label: '处理中', value: stats.reportStats.processing, color: tokens.colors.primary },
                  { label: '已处理', value: stats.reportStats.resolved, color: tokens.colors.riskLow },
                ].map(item => (
                  <Box key={item.label} textAlign="center">
                    <Typography variant="h4" fontWeight={700} sx={{ color: item.color }}>{item.value}</Typography>
                    <Typography variant="caption" color="text.secondary">{item.label}</Typography>
                  </Box>
                ))}
              </Box>
              <Typography variant="caption" fontWeight={600} color="text.secondary">最新举报</Typography>
              {stats.recentReports.map(rpt => (
                <Box key={rpt.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1, borderBottom: `1px solid ${tokens.colors.border}`, '&:last-child': { borderBottom: 'none' } }}>
                  <Box>
                    <Typography variant="body2">{rpt.content}</Typography>
                    <Typography variant="caption" color="text.disabled">{rpt.time}</Typography>
                  </Box>
                  <Chip
                    label={rpt.status === 'pending' ? '待处理' : rpt.status === 'processing' ? '处理中' : '已处理'}
                    size="small"
                    sx={{
                      fontSize: 10, height: 20, fontWeight: 500,
                      bgcolor: rpt.status === 'pending' ? `${tokens.colors.riskMedium}15` : rpt.status === 'processing' ? `${tokens.colors.primary}15` : `${tokens.colors.riskLow}15`,
                      color: rpt.status === 'pending' ? tokens.colors.riskMedium : rpt.status === 'processing' ? tokens.colors.primary : tokens.colors.riskLow,
                    }}
                  />
                </Box>
              ))}
            </CardContent>
          </Card>
        </motion.div>
      </Box>

      {/* Quick Actions */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }}>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>快捷操作</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 2 }}>
              {[
                { icon: PlusCircle, label: '添加诈骗案例', desc: '新增诈骗案例到案例库', color: tokens.colors.primary, path: '/admin/fraud-cases' },
                { icon: ShieldAlert, label: '添加风险规则', desc: '新增风险识别规则', color: tokens.colors.riskLow, path: '/admin/risk-rules' },
                { icon: FileText, label: '创建情景模拟', desc: '创建新的情景关卡', color: tokens.colors.riskMedium, path: '/admin/scenarios' },
                { icon: Megaphone, label: '发布公告', desc: '发布系统公告通知', color: '#ec4899', path: '/admin/activities' },
                { icon: Download, label: '导出数据', desc: '导出统计数据报表', color: tokens.colors.chart4, path: '' },
                { icon: Settings, label: '系统设置', desc: '系统参数配置', color: tokens.colors.mutedForeground, path: '/admin/settings' },
              ].map((action, i) => {
                const Icon = action.icon;
                return (
                  <motion.div key={i} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <Button
                      variant="outlined"
                      onClick={() => {
                        if (action.path) { navigate(action.path); } else { handleExport(); }
                      }}
                      sx={{
                        justifyContent: 'flex-start', p: 2, height: 'auto', width: '100%',
                        textTransform: 'none', textAlign: 'left', borderRadius: 3,
                        '&:hover': { bgcolor: `${action.color}08`, borderColor: action.color, transform: 'translateY(-1px)' },
                        transition: 'all 0.2s ease',
                      }}
                    >
                      <Stack direction="row" spacing={1.5} alignItems="flex-start">
                        <Box sx={{ width: 36, height: 36, borderRadius: 2.5, background: `linear-gradient(135deg, ${action.color}20, ${action.color}08)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Icon size={18} color={action.color} />
                        </Box>
                        <Box>
                          <Typography variant="body2" fontWeight={600}>{action.label}</Typography>
                          <Typography variant="caption" color="text.secondary">{action.desc}</Typography>
                        </Box>
                      </Stack>
                    </Button>
                  </motion.div>
                );
              })}
            </Box>
          </CardContent>
        </Card>
      </motion.div>

      {/* Toast */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setToast(t => ({ ...t, open: false }))}
          severity={toast.severity}
          variant="filled"
          sx={{ width: '100%', borderRadius: 2 }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
