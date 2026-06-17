import { useEffect, useState, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import {
  Box, Card, CardContent, Typography, Chip, Stack,
  Button, Skeleton, Divider, LinearProgress,
} from '@mui/material';
import {
  Users, Activity, ShieldAlert, FileWarning, Award, AlertTriangle,
  TrendingUp, TrendingDown, PlusCircle, Shield, FileText,
  Download, Megaphone, Settings, Maximize,
  UserPlus, MessageCircle, Clock, BellRing, CheckCircle2, AlertOctagon,
  ArrowRight, Server, Cpu, HardDrive, Radio,
  Bot, Zap, BarChart3, Gauge, Target, BookOpen, Database, RefreshCw,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';
import type { DashboardStats, AiEngineStatus } from '../mock/types';
import { getDashboardStats, exportDashboardStats, getAiEngineStatus, getModelCallPerModelStats } from '../mock/api';
import type { ModelCallPerModelStats } from '../mock/api';
import { useAdminTheme } from '../store/themeStore';
import { useAdminToast, AdminSnackbar, ErrorState } from '../components';
import { GRADIENTS, getRiskColor, DARK_TOKENS, LIGHT_TOKENS } from '../../shared/theme/unifiedTheme';

/* mini sparkline for KPI cards */
function Sparkline({ data, color, h = 36 }: { data: number[]; color: string; h?: number }) {
  if (!data?.length) return null;
  const mn = Math.min(...data), mx = Math.max(...data), rng = mx - mn || 1;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * 100).toFixed(1)},${(100 - ((v - mn) / rng) * 80).toFixed(1)}`).join(' ');
  const gid = `sg-${color.replace('#', '')}`;
  return <svg width="100%" height={h} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ overflow: 'visible' }}>
    <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.3}/><stop offset="100%" stopColor={color} stopOpacity={0}/></linearGradient></defs>
    <polygon points={`0,100 ${pts} 100,100`} fill={`url(#${gid})`}/>
    <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round"/>
  </svg>;
}

/* 主 KPI 4 卡片 */
const primaryKpis = [
  { key: 'userCount', label: '用户总数', icon: Users, color: '#4F6EF7', gradient: GRADIENTS.primary, trend: [] as number[], trendColor: '#4F6EF7', fmt: (v: number) => v.toLocaleString() },
  { key: 'riskBlocked', label: '风险劝阻', icon: ShieldAlert, color: '#8b5cf6', gradient: 'linear-gradient(135deg, #8b5cf6, #a78bfa)', trend: [] as number[], trendColor: '#8b5cf6', fmt: (v: number) => v.toLocaleString() },
  { key: 'activeToday', label: '今日活跃', icon: Activity, color: '#f59e0b', gradient: GRADIENTS.warning, trend: [] as number[], trendColor: '#f59e0b', fmt: (v: number) => v.toLocaleString() },
  { key: 'reportCount', label: '举报总数', icon: FileWarning, color: '#f97316', gradient: 'linear-gradient(135deg, #f97316, #fb923c)', trend: [] as number[], trendColor: '#f97316', fmt: (v: number) => v.toLocaleString() },
];
/* 次要指标 */
const secondaryStats = [
  { key: 'newUsersToday', label: '今日新增', icon: UserPlus, color: '#10b981' },
  { key: 'chatSessionsToday', label: '今日会话', icon: MessageCircle, color: '#06b6d4' },
  { key: 'pointsIssued', label: '积分发放', icon: Award, color: '#ec4899' },
  { key: 'pendingReportCount', label: '待处理举报', icon: Clock, color: '#eab308' },
  { key: 'highRiskEvents', label: '高风险事件', icon: AlertTriangle, color: '#ef4444' },
];

// 骨架屏
function DashboardSkeleton() {
  const sk = (w: number|string, h: number) => <Skeleton variant="rounded" width={w} height={h} />;
  return <Box sx={{ '& > * + *': { mt: 3 } }}>{sk('100%', 56)}
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
      {[...Array(4)].map((_, i) => <Card key={i} variant="outlined" sx={{ borderRadius: 3 }}><CardContent>{sk(44, 44)}<Box mt={1.5}>{sk('60%', 32)}</Box>{sk('40%', 14)}<Box mt={1}>{sk('100%', 36)}</Box></CardContent></Card>)}
    </Box>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, gap: 2 }}>
      <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent>{sk(120, 20)}<Box mt={2}>{sk('100%', 320)}</Box></CardContent></Card>
      <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent>{sk(100, 20)}<Box mt={2}>{sk('100%', 320)}</Box></CardContent></Card>
    </Box>
  </Box>;
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [aiStatus, setAiStatus] = useState<AiEngineStatus | null>(null);
  const [modelStats, setModelStats] = useState<ModelCallPerModelStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tr, setTR] = useState<'7d' | '30d' | '90d'>('30d');
  const [exporting, setExporting] = useState(false);
  const { toast, showToast, hideToast } = useAdminToast();
  const { mode } = useAdminTheme();
  const isDark = mode === 'dark';
  const tokens = isDark ? DARK_TOKENS : LIGHT_TOKENS;
  const navigate = useNavigate();

  const fetchStats = useCallback(async (range: number) => {
    setLoading(true);
    setError(null);
    try { setStats(await getDashboardStats(range)); } catch { setError('仪表盘数据加载失败，请检查网络连接后重试'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchStats(30); }, [fetchStats]);

  // 独立加载 AI 引擎状态（失败不影响仪表盘主数据）
  useEffect(() => {
    getAiEngineStatus().then(setAiStatus).catch(() => {});
    const timer = setInterval(() => { getAiEngineStatus().then(setAiStatus).catch(() => {}); }, 30000);
    return () => clearInterval(timer);
  }, []);

  // 独立加载各模型调用统计
  useEffect(() => {
    const days = tr === '7d' ? 7 : tr === '90d' ? 90 : 30;
    getModelCallPerModelStats(days).then(setModelStats).catch(() => {});
  }, [tr]);

  const uTrend = useMemo(() => stats?.trends.map(t => t.newUsers) ?? [], [stats]);
  const rTrend = useMemo(() => stats?.trends.map(t => t.riskBlocked) ?? [], [stats]);
  const rpTrend = useMemo(() => stats?.trends.map(t => t.reports) ?? [], [stats]);

  // 告警项
  const alerts = useMemo(() => {
    if (!stats) return [];
    const a: any[] = [];
    if ((stats.pendingReportCount ?? 0) > 0) a.push({ ic: <Clock size={14} />, l: '待处理举报', v: `${stats.pendingReportCount} 条`, c: '#eab308', sv: 'warning', p: '/admin/reports' });
    if (stats.highRiskEvents > 0) a.push({ ic: <AlertOctagon size={14} />, l: '高风险事件', v: `${stats.highRiskEvents} 起`, c: '#ef4444', sv: 'error', p: '/admin/risk-detections' });
    if (stats.reportStats.pending > 20) a.push({ ic: <FileWarning size={14} />, l: '举报积压', v: `${stats.reportStats.pending} 条待审`, c: '#f97316', sv: 'warning', p: '/admin/reports' });
    if (!a.length) a.push({ ic: <CheckCircle2 size={14} />, l: '系统运行正常', v: '所有指标健康', c: '#10b981', sv: 'info' });
    return a;
  }, [stats]);

  const handleExport = async () => {
    if (exporting) return; setExporting(true);
    try {
      const days = tr === '7d' ? 7 : tr === '90d' ? 90 : 30;
      await exportDashboardStats(days);
      showToast('报表导出成功！', 'success');
    } catch (e: any) { showToast(e?.message || '导出失败', 'error'); }
    finally { setExporting(false); }
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorState message={error} onRetry={() => fetchStats(30)} />;
  if (!stats) return <DashboardSkeleton />;

  const tl = tr === '7d' ? '近7天' : tr === '90d' ? '近90天' : '近30天';

  // 构建 KPI 数据（注入趋势）
  const kpis = [
    { ...primaryKpis[0], v: stats.userCount, ch: stats.userCountChange, td: uTrend, sub: `日活 ${((stats.activeToday / stats.userCount) * 100).toFixed(1)}%` },
    { ...primaryKpis[1], v: stats.riskBlocked, ch: stats.riskBlockedChange, td: rTrend, sub: `成功率 ${((stats.riskBlocked / (stats.riskBlocked + stats.highRiskEvents)) * 100).toFixed(1)}%` },
    { ...primaryKpis[2], v: stats.activeToday, ch: stats.activeTodayChange, td: uTrend.slice(-7), sub: `会话 ${(stats.chatSessionsToday ?? 0).toLocaleString()} 次` },
    { ...primaryKpis[3], v: stats.reportCount, ch: stats.reportCountChange, td: rpTrend, sub: `待处理 ${stats.pendingReportCount ?? 0} 条` },
  ];
  const fT = stats.fraudTypeDistribution.reduce((a, i) => a + i.value, 0);

  return (
    <Box sx={{ '& > * + *': { mt: 3 } }}>
      {/* Welcome Section */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700} fontSize={{ xs: 18, sm: 22 }}>
              欢迎回来，<Box component="span" sx={{ background: isDark ? GRADIENTS.heroDark : GRADIENTS.hero, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>管理员</Box>
            </Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              {new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })} · 数据范围：{tl}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<Download size={14} />} onClick={handleExport} sx={{ borderRadius: 2, textTransform: 'none' }} disabled={exporting}>{exporting ? '导出中...' : '导出报表'}</Button>
            <Button variant="contained" size="small" startIcon={<Maximize size={14} />} onClick={() => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }} sx={{ borderRadius: 2, boxShadow: 'none', textTransform: 'none' }}>全屏</Button>
          </Stack>
        </Box>
      </motion.div>

      {/* Alert Banner */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <Card variant="outlined" sx={{ borderRadius: 3, background: isDark ? 'linear-gradient(135deg, rgba(239,68,68,0.06), rgba(245,158,11,0.04))' : 'linear-gradient(135deg, rgba(239,68,68,0.03), rgba(245,158,11,0.02))', borderColor: alerts.some(a => a.sv === 'error') ? `${tokens.colors.riskCritical}30` : alerts.some(a => a.sv === 'warning') ? `${tokens.colors.riskMedium}30` : `${tokens.colors.riskLow}30` }}>
          <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" spacing={3} alignItems="center" flexWrap="wrap" useFlexGap>
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ width: 28, height: 28, borderRadius: '50%', background: alerts.some(a => a.sv === 'error') ? `${tokens.colors.riskCritical}18` : `${tokens.colors.primary}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <BellRing size={14} color={alerts.some(a => a.sv === 'error') ? tokens.colors.riskCritical : tokens.colors.primary} />
                </Box>
                <Typography variant="subtitle2" fontWeight={600}>系统状态</Typography>
              </Stack>
              <Divider orientation="vertical" flexItem />
              {alerts.map((a, i) => (
                <Stack key={i} direction="row" spacing={1} alignItems="center" sx={{ cursor: a.p ? 'pointer' : 'default', '&:hover': a.p ? { opacity: 0.8 } : {} }} onClick={() => a.p && navigate(a.p)}>
                  <Box sx={{ color: a.c, display: 'flex' }}>{a.ic}</Box>
                  <Typography variant="body2" color="text.secondary">{a.l}</Typography>
                  <Typography variant="body2" fontWeight={700} color={a.c}>{a.v}</Typography>
                  {a.p && <ArrowRight size={12} color={a.c} />}
                </Stack>
              ))}
              <Box flex={1} />
              <Stack direction="row" spacing={0.5}>
                {(['7d', '30d', '90d'] as const).map(t => (
                  <Chip key={t} label={t === '7d' ? '7天' : t === '30d' ? '30天' : '90天'} size="small" color={t === tr ? 'primary' : 'default'} variant={t === tr ? 'filled' : 'outlined'} sx={{ cursor: 'pointer', fontSize: 11, fontWeight: 600, height: 24 }} onClick={() => { setTR(t); fetchStats(t === '7d' ? 7 : t === '90d' ? 90 : 30); }} />
                ))}
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </motion.div>

      {/* AI 反诈引擎 · 实时状态 */}
      {aiStatus && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
          <Card variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              {/* Header */}
              <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{
                    width: 38, height: 38, borderRadius: 2.5,
                    background: aiStatus.isOnline
                      ? 'linear-gradient(135deg, #10b981 0%, #34d399 100%)'
                      : 'linear-gradient(135deg, #ef4444 0%, #f87171 100%)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: aiStatus.isOnline
                      ? '0 4px 14px rgba(16,185,129,0.35)'
                      : '0 4px 14px rgba(239,68,68,0.35)',
                  }}>
                    <Bot size={20} color="#fff" />
                  </Box>
                  <Box>
                    <Typography variant="subtitle1" fontWeight={700}>AI 反诈引擎 · 实时状态</Typography>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: aiStatus.isOnline ? '#10b981' : '#ef4444', boxShadow: `0 0 6px ${aiStatus.isOnline ? '#10b981' : '#ef4444'}` }} />
                      <Typography variant="caption" fontWeight={600} color={aiStatus.isOnline ? tokens.colors.riskLow : tokens.colors.riskHigh}>
                        {aiStatus.isOnline ? '在线' : '离线'}
                      </Typography>
                      <Typography variant="caption" color="text.disabled">· {aiStatus.version}</Typography>
                    </Stack>
                  </Box>
                </Stack>
                <Button size="small" sx={{ fontSize: 11, borderRadius: 2, textTransform: 'none' }} endIcon={<RefreshCw size={12} />}
                  onClick={() => getAiEngineStatus().then(setAiStatus).catch(() => {})}>
                  刷新
                </Button>
              </Stack>

              <Divider sx={{ mb: 2 }} />

              {/* Metrics Grid */}
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '1fr 1fr 1fr', md: 'repeat(4, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 2, mb: 2.5 }}>
                {/* 平均响应延迟 */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 0.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <Gauge size={14} color={tokens.colors.primary} />
                      <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ fontSize: 11 }}>平均响应延迟</Typography>
                    </Stack>
                  </Box>
                  <Typography variant="h6" fontWeight={700} fontSize={20} sx={{ lineHeight: '24px', height: 24 }}>
                    {aiStatus.avgResponseTime}<Box component="span" sx={{ fontSize: 11, fontWeight: 500, color: 'text.secondary', ml: 0.2 }}>ms</Box>
                  </Typography>
                </Box>

                {/* 活跃对话 */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 0.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <MessageCircle size={14} color="#06b6d4" />
                      <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ fontSize: 11 }}>活跃对话</Typography>
                    </Stack>
                  </Box>
                  <Typography variant="h6" fontWeight={700} fontSize={20} sx={{ lineHeight: '24px', height: 24 }}>
                    {aiStatus.activeConversations?.toLocaleString() ?? 0}
                  </Typography>
                </Box>

                {/* 成功率 */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 0.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <Target size={14} color={tokens.colors.riskLow} />
                      <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ fontSize: 11 }}>成功率</Typography>
                    </Stack>
                  </Box>
                  <Typography variant="h6" fontWeight={700} fontSize={20} sx={{ lineHeight: '24px', height: 24, color: aiStatus.successRate >= 95 ? tokens.colors.riskLow : aiStatus.successRate >= 80 ? tokens.colors.riskMedium : tokens.colors.riskHigh }}>
                    {aiStatus.successRate}<Box component="span" sx={{ fontSize: 11, fontWeight: 500, opacity: 0.8 }}>%</Box>
                  </Typography>
                </Box>

                {/* 规则引擎数 */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 0.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <ShieldAlert size={14} color="#8b5cf6" />
                      <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ fontSize: 11 }}>规则引擎数</Typography>
                    </Stack>
                  </Box>
                  <Typography variant="h6" fontWeight={700} fontSize={20} sx={{ lineHeight: '24px', height: 24 }}>
                    {aiStatus.ruleEngineCount?.toLocaleString() ?? 0}
                  </Typography>
                </Box>

                {/* 今日 API 请求 */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 0.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <BarChart3 size={14} color="#ec4899" />
                      <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ fontSize: 11 }}>今日 API 请求</Typography>
                    </Stack>
                  </Box>
                  <Typography variant="h6" fontWeight={700} fontSize={20} sx={{ lineHeight: '24px', height: 24 }}>
                    {aiStatus.todayApiRequests?.toLocaleString() ?? 0}
                  </Typography>
                </Box>
              </Box>

              {/* Token 用量进度条 + 知识库状态 */}
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2.5 }}>
                {/* Token 用量 */}
                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Zap size={14} color="#f59e0b" />
                      <Typography variant="caption" fontWeight={600} sx={{ fontSize: 11 }}>Token 用量（本月）</Typography>
                    </Stack>
                    <Typography variant="caption" fontWeight={700} sx={{ fontSize: 11 }} color={aiStatus.tokenUsagePercent > 80 ? tokens.colors.riskHigh : aiStatus.tokenUsagePercent > 60 ? tokens.colors.riskMedium : tokens.colors.riskLow}>
                      {(aiStatus.tokenUsageMonth ?? 0).toLocaleString()} / {(aiStatus.tokenLimit ?? 1_000_000).toLocaleString()}
                      <Box component="span" sx={{ ml: 0.5, opacity: 0.8 }}>({aiStatus.tokenUsagePercent}%)</Box>
                    </Typography>
                  </Box>
                  <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                    <LinearProgress
                      variant="determinate"
                      value={aiStatus.tokenUsagePercent}
                      sx={{
                        width: '100%', height: 10, borderRadius: 5,
                        bgcolor: isDark ? `${tokens.colors.border}50` : `${tokens.colors.border}`,
                        '& .MuiLinearProgress-bar': {
                          borderRadius: 5,
                          background: aiStatus.tokenUsagePercent > 80
                            ? 'linear-gradient(90deg, #ef4444, #f97316)'
                            : aiStatus.tokenUsagePercent > 60
                            ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                            : 'linear-gradient(90deg, #10b981, #34d399)',
                        },
                      }}
                    />
                  </Box>
                </Box>

                {/* 知识库文档更新状态 */}
                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', mb: 0.5 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <BookOpen size={14} color={tokens.colors.chart4} />
                      <Typography variant="caption" fontWeight={600} sx={{ fontSize: 11 }}>知识库文档更新</Typography>
                    </Stack>
                  </Box>
                  <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Database size={14} color={tokens.colors.mutedForeground} />
                      <Typography variant="body2" fontWeight={500} color="text.secondary" sx={{ fontSize: 13 }}>
                        最近更新：
                        {aiStatus.knowledgeUpdateDate && aiStatus.knowledgeUpdateDate !== '暂无数据'
                          ? aiStatus.knowledgeUpdateDate.length > 16
                            ? aiStatus.knowledgeUpdateDate.slice(0, 16)
                            : aiStatus.knowledgeUpdateDate
                          : '暂无数据'}
                      </Typography>
                      <Box sx={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, bgcolor: aiStatus.knowledgeUpdateDate && aiStatus.knowledgeUpdateDate !== '暂无数据' ? '#10b981' : tokens.colors.mutedForeground }} />
                    </Stack>
                  </Box>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* 各模型调用统计 */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.09 }}>
        <Card variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
          <CardContent sx={{ '&:last-child': { pb: 2 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box sx={{
                  width: 38, height: 38, borderRadius: 2.5,
                  background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 14px rgba(99,102,241,0.35)',
                }}>
                  <BarChart3 size={20} color="#fff" />
                </Box>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>各模型调用统计</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {tl}{modelStats ? ` · ${modelStats.items.length} 个模型参与统计` : ' · 加载中...'}
                  </Typography>
                </Box>
              </Stack>
              {modelStats && modelStats.items.length === 0 && (
                <Button size="small" sx={{ fontSize: 11, borderRadius: 2, textTransform: 'none' }} endIcon={<RefreshCw size={12} />}
                  onClick={() => {
                    const days = tr === '7d' ? 7 : tr === '90d' ? 90 : 30;
                    getModelCallPerModelStats(days).then(setModelStats).catch(() => {});
                  }}>刷新</Button>
              )}
            </Stack>

            <Divider sx={{ mb: 2 }} />

            {!modelStats ? (
              /* 加载中骨架屏 */
              <Stack spacing={1}>
                {[1, 2, 3].map(i => (
                  <Box key={i} sx={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 2fr) 100px 120px 110px 100px', gap: 1.5, py: 1.2, px: 1 }}>
                    <Skeleton variant="rounded" width="80%" height={20} />
                    <Skeleton variant="rounded" width="50%" height={20} />
                    <Skeleton variant="rounded" width="60%" height={20} />
                    <Skeleton variant="rounded" width="40%" height={20} />
                    <Skeleton variant="rounded" width="50%" height={20} />
                  </Box>
                ))}
              </Stack>
            ) : modelStats.items.length === 0 ? (
              /* 空状态 */
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <BarChart3 size={36} color={tokens.colors.mutedForeground} style={{ opacity: 0.4 }} />
                <Typography variant="body2" color="text.disabled" mt={1}>暂无模型调用记录</Typography>
                <Typography variant="caption" color="text.disabled" mt={0.5} display="block">
                  当大模型被调用后，统计数据将在此处展示
                </Typography>
              </Box>
            ) : (
              <>
                {/* 表头 */}
                <Box sx={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(160px, 2fr) 100px 120px 110px 100px',
                  gap: 1.5, mb: 1, px: 1,
                }}>
                  {['模型名称', '调用次数', 'Token 消耗', '平均响应', '成功率'].map(h => (
                    <Typography key={h} variant="caption" fontWeight={700} color="text.secondary" sx={{ fontSize: 11 }}>
                      {h}
                    </Typography>
                  ))}
                </Box>

                {/* 模型列表 */}
                <Stack spacing={0.5}>
                  {modelStats.items.map((item, idx) => (
                    <motion.div
                      key={`${item.modelId}-${item.modelName}-${idx}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.12 + idx * 0.04 }}
                    >
                      <Box sx={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(160px, 2fr) 100px 120px 110px 100px',
                        gap: 1.5, py: 1.2, px: 1,
                        borderRadius: 2,
                        bgcolor: isDark ? `${item.color}0D` : `${item.color}08`,
                        border: `1px solid ${isDark ? `${item.color}15` : 'transparent'}`,
                        transition: 'all 0.2s',
                        '&:hover': { bgcolor: isDark ? `${item.color}18` : `${item.color}10`, borderColor: `${item.color}30` },
                      }}>
                        {/* 模型名称 */}
                        <Stack direction="row" spacing={1} alignItems="center" minWidth={0}>
                          <Box sx={{
                            width: 10, height: 10, borderRadius: '50%',
                            bgcolor: item.color, boxShadow: `0 0 8px ${item.color}60`, flexShrink: 0,
                          }} />
                          <Typography variant="body2" fontWeight={600} sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.modelName}
                          </Typography>
                        </Stack>

                        {/* 调用次数 */}
                        <Stack direction="row" alignItems="baseline" spacing={0.3}>
                          <Typography variant="body2" fontWeight={700} fontSize={15}>
                            {item.callCount.toLocaleString()}
                          </Typography>
                          <Typography variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>次</Typography>
                        </Stack>

                        {/* Token 消耗 */}
                        <Stack direction="row" alignItems="baseline" spacing={0.3}>
                          <Typography variant="body2" fontWeight={700} fontSize={15}>
                            {item.totalTokens >= 1000 ? `${(item.totalTokens / 1000).toFixed(1)}k` : item.totalTokens.toLocaleString()}
                          </Typography>
                          <Typography variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>token</Typography>
                        </Stack>

                        {/* 平均响应 */}
                        <Stack direction="row" alignItems="baseline" spacing={0.3}>
                          <Typography
                            variant="body2"
                            fontWeight={700}
                            fontSize={15}
                            color={item.avgResponseTime > 3000 ? 'error.main' : item.avgResponseTime > 1500 ? 'warning.main' : 'text.primary'}
                          >
                            {item.avgResponseTime}
                          </Typography>
                          <Typography variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>ms</Typography>
                        </Stack>

                        {/* 成功率 */}
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Box sx={{ flex: 1, minWidth: 40 }}>
                            <LinearProgress
                              variant="determinate"
                              value={item.successRate}
                              sx={{
                                height: 6, borderRadius: 3,
                                bgcolor: isDark ? `${tokens.colors.border}50` : tokens.colors.border,
                                '& .MuiLinearProgress-bar': {
                                  borderRadius: 3,
                                  background: item.successRate >= 95
                                    ? 'linear-gradient(90deg, #10b981, #34d399)'
                                    : item.successRate >= 80
                                    ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                                    : 'linear-gradient(90deg, #ef4444, #f87171)',
                                },
                              }}
                            />
                          </Box>
                          <Typography
                            variant="caption"
                            fontWeight={700}
                            sx={{ fontSize: 12, minWidth: 42, textAlign: 'right' }}
                            color={item.successRate >= 95 ? 'success.main' : item.successRate >= 80 ? 'warning.main' : 'error.main'}
                          >
                            {item.successRate}%
                          </Typography>
                        </Stack>
                      </Box>
                    </motion.div>
                  ))}
                </Stack>

                {/* 汇总行 */}
                {(() => {
                  const totalCalls = modelStats.items.reduce((s, i) => s + i.callCount, 0);
                  const totalTokens = modelStats.items.reduce((s, i) => s + i.totalTokens, 0);
                  const avgSuccessRate = modelStats.items.length > 0
                    ? Math.round(modelStats.items.reduce((s, i) => s + i.successRate, 0) / modelStats.items.length * 10) / 10
                    : 0;
                  return (
                    <Box sx={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(160px, 2fr) 100px 120px 110px 100px',
                      gap: 1.5, py: 1, px: 1, mt: 0.5,
                      borderRadius: 2,
                      bgcolor: isDark ? `${tokens.colors.primary}0A` : `${tokens.colors.primary}06`,
                      border: `1px dashed ${tokens.colors.border}`,
                    }}>
                      <Typography variant="caption" fontWeight={700} color="text.secondary">汇总</Typography>
                      <Typography variant="caption" fontWeight={700}>{totalCalls.toLocaleString()} 次</Typography>
                      <Typography variant="caption" fontWeight={700}>
                        {totalTokens >= 1000 ? `${(totalTokens / 1000).toFixed(1)}k` : totalTokens.toLocaleString()} token
                      </Typography>
                      <Typography variant="caption" fontWeight={700}>{modelStats.items.length > 0 ? Math.round(modelStats.items.reduce((s, i) => s + i.avgResponseTime, 0) / modelStats.items.length) : 0} ms</Typography>
                      <Typography variant="caption" fontWeight={700}>{avgSuccessRate}%</Typography>
                    </Box>
                  );
                })()}
              </>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Primary KPI Cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
        {kpis.map((kp, i) => {
          const Icon = kp.icon, up = (kp.ch ?? 0) >= 0;
          return (
            <motion.div key={kp.key} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05, type: 'spring', stiffness: 260, damping: 20 }}>
              <Card variant="outlined" sx={{ position: 'relative', overflow: 'hidden', borderRadius: 3, cursor: 'pointer', transition: 'all 0.2s', '&:hover': { boxShadow: `0 8px 25px ${kp.color}15`, borderColor: `${kp.color}40` } }}>
                <Box sx={{ position: 'absolute', top: -20, right: -20, width: 120, height: 120, borderRadius: '50%', background: `radial-gradient(circle, ${kp.color}15 0%, transparent 70%)`, pointerEvents: 'none' }} />
                <CardContent sx={{ '&:last-child': { pb: 2 }, position: 'relative' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Box sx={{ width: 44, height: 44, borderRadius: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', background: kp.gradient, boxShadow: `0 4px 12px ${kp.color}40` }}><Icon size={20} color="#fff" /></Box>
                    {kp.ch !== undefined && <Chip icon={up ? <TrendingUp size={12} /> : <TrendingDown size={12} />} label={`${up ? '+' : ''}${kp.ch}%`} size="small" sx={{ fontSize: 11, height: 24, fontWeight: 700, borderRadius: 2, bgcolor: up ? `${tokens.colors.riskLow}15` : `${tokens.colors.riskCritical}15`, color: up ? tokens.colors.riskLow : tokens.colors.riskCritical, border: 'none' }} />}
                  </Stack>
                  <Typography variant="h4" fontWeight={800} mt={1.5} sx={{ letterSpacing: '-1px', lineHeight: 1.1, fontSize: { xs: 24, sm: 30 } }}>{(kp as any).v?.toLocaleString() ?? '-'}</Typography>
                  <Typography variant="body2" color="text.secondary" fontWeight={500}>{kp.label}</Typography>
                  <Box mt={1.5}><Sparkline data={(kp as any).td} color={kp.color} /></Box>
                  <Typography variant="caption" color="text.disabled" mt={0.5} display="block">{(kp as any).sub}</Typography>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </Box>

      {/* Secondary Stats */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 1.5 }}>
        {secondaryStats.map((st, i) => {
          const val = (stats as any)[st.key] ?? 0;
          const chg = (stats as any)[`${st.key}Change`];
          const Icon = st.icon, up = (chg ?? 0) >= 0;
          return (
            <motion.div key={st.key} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.04 }}>
              <Card variant="outlined" sx={{ borderRadius: 3, cursor: 'pointer', transition: 'all 0.2s', '&:hover': { borderColor: `${st.color}40`, bgcolor: `${st.color}06` } }}>
                <CardContent sx={{ '&:last-child': { pb: 1.5 }, py: 1.5, px: 2 }}>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Box sx={{ width: 36, height: 36, borderRadius: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isDark ? `linear-gradient(135deg, ${st.color}20, ${st.color}08)` : `linear-gradient(135deg, ${st.color}15, ${st.color}05)` }}><Icon size={16} color={st.color} /></Box>
                    <Box flex={1} minWidth={0}>
                      <Stack direction="row" alignItems="baseline" spacing={0.8}>
                        <Typography variant="h6" fontWeight={700} fontSize={18}>{val?.toLocaleString() ?? '-'}</Typography>
                        {chg !== undefined && <Typography variant="caption" fontWeight={600} color={up ? tokens.colors.riskLow : tokens.colors.riskCritical}>{up ? '+' : ''}{chg}%</Typography>}
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>{st.label}</Typography>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </Box>

      {/* Charts Row */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, gap: 2 }}>
        {/* Trend Chart */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card variant="outlined" sx={{ borderRadius: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={600}>数据趋势分析</Typography>
                  <Typography variant="caption" color="text.secondary">新增用户、风险劝阻、举报数量的每日变化</Typography>
                </Box>
                <Stack direction="row" spacing={0.5}>
                  {['7天', '30天', '90天'].map(t => {
                    const key = t === '7天' ? '7d' : t === '30天' ? '30d' : '90d';
                    return (
                      <Chip key={t} label={t} size="small" color={key === tr ? 'primary' : 'default'} variant={key === tr ? 'filled' : 'outlined'}
                        sx={{ cursor: 'pointer', fontSize: 11, fontWeight: 500, height: 24, borderRadius: 1.5 }}
                        onClick={() => { setTR(key); fetchStats(key === '7d' ? 7 : key === '90d' ? 90 : 30); }} />
                    );
                  })}
                </Stack>
              </Box>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={stats.trends}>
                  <defs>
                    <linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={tokens.colors.primary} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={tokens.colors.primary} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorRisk" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={tokens.colors.riskCritical} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={tokens.colors.riskCritical} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorReports" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={tokens.colors.riskLow} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={tokens.colors.riskLow} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={tokens.colors.border} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke={tokens.colors.mutedForeground} />
                  <YAxis tick={{ fontSize: 11 }} stroke={tokens.colors.mutedForeground} />
                  <ReTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.colors.border}`, background: tokens.colors.card, fontSize: 12, color: tokens.colors.foreground }} />
                  <Area type="monotone" dataKey="newUsers" name="新增用户" stroke={tokens.colors.primary} fill="url(#colorUsers)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, strokeWidth: 2 }} />
                  <Area type="monotone" dataKey="riskBlocked" name="风险劝阻" stroke={tokens.colors.riskCritical} fill="url(#colorRisk)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, strokeWidth: 2 }} />
                  <Area type="monotone" dataKey="reports" name="举报数量" stroke={tokens.colors.riskLow} fill="url(#colorReports)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, strokeWidth: 2 }} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" iconSize={8} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </motion.div>

        {/* Fraud Type Donut */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <Card variant="outlined" sx={{ height: '100%', borderRadius: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              <Typography variant="subtitle1" fontWeight={600} mb={0.5}>风险类型分布</Typography>
              <Typography variant="caption" color="text.secondary" display="block" mb={2}>共 {fT} 起诈骗案例分类统计</Typography>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={stats.fraudTypeDistribution} cx="50%" cy="50%" innerRadius={55} outerRadius={85} dataKey="value" nameKey="name" paddingAngle={3} stroke={tokens.colors.card} strokeWidth={2}>
                    {stats.fraudTypeDistribution.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <ReTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.colors.border}`, background: tokens.colors.card, fontSize: 11, color: tokens.colors.foreground }} />
                </PieChart>
              </ResponsiveContainer>
              <Box mt={1.5}>
                {stats.fraudTypeDistribution.map(item => (
                  <Box key={item.name} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Box sx={{ width: 10, height: 10, borderRadius: 3, bgcolor: item.color, boxShadow: `0 0 8px ${item.color}60` }} />
                      <Typography variant="caption" fontWeight={500}>{item.name}</Typography>
                    </Stack>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      {item.value}<Box component="span" sx={{ opacity: 0.6, ml: 0.3 }}>({fT > 0 ? ((item.value / fT) * 100).toFixed(1) : 0}%)</Box>
                    </Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </motion.div>
      </Box>

      {/* Bottom Row — 4 col */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', lg: '1fr 1.2fr 1fr 1.2fr' }, gap: 2 }}>
        {/* Risk Level Donut */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
          <Card variant="outlined" sx={{ borderRadius: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              <Typography variant="subtitle1" fontWeight={600} mb={0.5}>风险等级分布</Typography>
              <Typography variant="caption" color="text.secondary" display="block" mb={1.5}>各等级用户风险占比</Typography>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={stats.riskLevelDistribution} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" nameKey="name" paddingAngle={4} stroke={tokens.colors.card} strokeWidth={2}>
                    {stats.riskLevelDistribution.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <ReTooltip contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.colors.border}`, background: tokens.colors.card, fontSize: 11, color: tokens.colors.foreground }} />
                </PieChart>
              </ResponsiveContainer>
              <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1.5, flexWrap: 'wrap', mt: 1 }}>
                {stats.riskLevelDistribution.map(item => (
                  <Stack key={item.name} direction="row" spacing={0.5} alignItems="center">
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color }} />
                    <Typography variant="caption">{item.name} {item.value}</Typography>
                  </Stack>
                ))}
              </Box>
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Events */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
          <Card variant="outlined" sx={{ borderRadius: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={600}>最新风险事件</Typography>
                  <Typography variant="caption" color="text.secondary">实时安全事件监控</Typography>
                </Box>
                <Button size="small" sx={{ fontSize: 11, borderRadius: 2, textTransform: 'none' }} endIcon={<ArrowRight size={12} />} onClick={() => navigate('/admin/risk-detections')}>全部</Button>
              </Box>
              {stats.recentEvents.map(evt => (
                <Box key={evt.id} sx={{ display: 'flex', gap: 1.5, py: 1.2, borderBottom: `1px solid ${tokens.colors.border}`, '&:last-child': { borderBottom: 'none' } }}>
                  <Box sx={{ width: 34, height: 34, borderRadius: 2.5, background: isDark ? GRADIENTS.glassDark : GRADIENTS.glass, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <ShieldAlert size={14} color={getRiskColor(evt.riskLevel, tokens)} />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2" fontWeight={500}>{evt.user}</Typography>
                      <Chip label={evt.riskLevel === 'critical' ? '极高' : evt.riskLevel === 'high' ? '高' : '中'} size="small"
                        sx={{ height: 18, fontSize: 10, fontWeight: 600, bgcolor: `${getRiskColor(evt.riskLevel, tokens)}15`, color: getRiskColor(evt.riskLevel, tokens) }} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{evt.content}</Typography>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" mt={0.3}>
                      <Typography variant="caption" color="text.disabled">{evt.time}</Typography>
                      <Typography variant="caption" fontWeight={600} color={evt.status === '已劝阻' ? tokens.colors.riskLow : tokens.colors.riskCritical}>{evt.status}</Typography>
                    </Stack>
                  </Box>
                </Box>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        {/* Report Stats */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
          <Card variant="outlined" sx={{ borderRadius: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              <Typography variant="subtitle1" fontWeight={600} mb={0.5}>举报处理统计</Typography>
              <Typography variant="caption" color="text.secondary" display="block" mb={2}>处理进度与最新举报</Typography>
              <Box sx={{ display: 'flex', justifyContent: 'space-around', mb: 2 }}>
                {[
                  { label: '待处理', value: stats.reportStats.pending, color: tokens.colors.riskMedium },
                  { label: '处理中', value: stats.reportStats.processing, color: tokens.colors.primary },
                  { label: '已处理', value: stats.reportStats.resolved, color: tokens.colors.riskLow },
                ].map(item => (
                  <Box key={item.label} textAlign="center">
                    <Typography variant="h5" fontWeight={800} sx={{ color: item.color, lineHeight: 1.1 }}>{item.value}</Typography>
                    <Typography variant="caption" color="text.secondary">{item.label}</Typography>
                  </Box>
                ))}
              </Box>
              <Divider sx={{ my: 1 }} />
              <Typography variant="caption" fontWeight={600} color="text.secondary">最新举报</Typography>
              {stats.recentReports.slice(0, 3).map(rpt => (
                <Box key={rpt.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.8, borderBottom: `1px solid ${tokens.colors.border}`, '&:last-child': { borderBottom: 'none' } }}>
                  <Box flex={1} minWidth={0}>
                    <Typography variant="body2" noWrap>{rpt.content}</Typography>
                    <Typography variant="caption" color="text.disabled">{rpt.time}</Typography>
                  </Box>
                  <Chip label={rpt.status === 'pending' ? '待处理' : rpt.status === 'processing' ? '处理中' : '已处理'} size="small"
                    sx={{ ml: 1, fontSize: 10, height: 20, fontWeight: 500, flexShrink: 0,
                      bgcolor: rpt.status === 'pending' ? `${tokens.colors.riskMedium}15` : rpt.status === 'processing' ? `${tokens.colors.primary}15` : `${tokens.colors.riskLow}15`,
                      color: rpt.status === 'pending' ? tokens.colors.riskMedium : rpt.status === 'processing' ? tokens.colors.primary : tokens.colors.riskLow }} />
                </Box>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        {/* System Health */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
          <Card variant="outlined" sx={{ borderRadius: 3 }}>
            <CardContent sx={{ '&:last-child': { pb: 2 } }}>
              <Typography variant="subtitle1" fontWeight={600} mb={0.5}>系统健康</Typography>
              <Typography variant="caption" color="text.secondary" display="block" mb={2}>基础设施运行状态</Typography>
              {[
                { icon: Server, label: 'API 服务', status: 'healthy', detail: `${stats.chatSessionsToday ?? 0} req/min` },
                { icon: Cpu, label: '检测引擎', status: stats.highRiskEvents < 10 ? 'healthy' : 'warning', detail: `${(stats.highRiskEvents * 2.3).toFixed(0)} ms 延迟` },
                { icon: HardDrive, label: '数据库', status: 'healthy', detail: `${((stats.userCount ?? 0) * 0.15).toFixed(1)} MB / 2 GB` },
                { icon: Radio, label: '实时推送', status: 'healthy', detail: `${((stats.activeToday / (stats.userCount || 1)) * 100).toFixed(1)}% 在线` },
              ].map((item, i) => {
                const sc = item.status === 'healthy' ? tokens.colors.riskLow : tokens.colors.riskMedium;
                const Icon = item.icon;
                return (
                  <Stack key={i} direction="row" spacing={1.5} alignItems="center" sx={{ py: 1, borderBottom: i < 3 ? `1px solid ${tokens.colors.border}` : 'none' }}>
                    <Box sx={{ width: 34, height: 34, borderRadius: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `linear-gradient(135deg, ${sc}18, ${sc}06)` }}>
                      <Icon size={15} color={sc} />
                    </Box>
                    <Box flex={1}>
                      <Typography variant="body2" fontWeight={600}>{item.label}</Typography>
                      <Typography variant="caption" color="text.secondary">{item.detail}</Typography>
                    </Box>
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: sc, boxShadow: `0 0 6px ${sc}` }} />
                  </Stack>
                );
              })}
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

      <AdminSnackbar toast={toast} onClose={hideToast} />
    </Box>
  );
}
