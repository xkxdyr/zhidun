import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment, Tooltip, Button,
  Avatar, LinearProgress, Paper, Dialog, DialogTitle, DialogContent, DialogActions,
  Select, MenuItem, FormControl, InputLabel,
} from '@mui/material';
import { Eye, MessageSquare, AlertTriangle, Shield, Clock, Search, Image, Mic, FileText, Download } from 'lucide-react';
import type { ChatSession, PaginatedResult, ChatMessageRecord } from '../mock/types';
import { getChatSessions, getChatSessionStats, getChatSessionMessages, exportChatSessions } from '../mock/api';
import type { ChatSessionStats } from '../mock/api';
import { useAdminToast, AdminSnackbar, LoadingState, ErrorState } from '../components';

export default function ChatManagement() {
  const [data, setData] = useState<PaginatedResult<ChatSession> | null>(null);
  const [stats, setStats] = useState<ChatSessionStats>({ totalSessions: 0, todaySessions: 0, highRiskToday: 0, deterred: 0 });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [filterRisk, setFilterRisk] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<ChatSession | null>(null);
  const [detailMessages, setDetailMessages] = useState<ChatMessageRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { toast, showToast, hideToast } = useAdminToast();

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const filters: Record<string, any> = {};
    if (filterRisk) filters.riskLevel = filterRisk;
    if (searchKeyword) filters.keyword = searchKeyword;
    getChatSessions(page + 1, pageSize, filters).then(res => {
      setData(res);
      setLoading(false);
    }).catch(() => {
      setLoadError('对话列表加载失败，请检查网络连接后重试');
      setLoading(false);
    });
  }, [page, pageSize, filterRisk, searchKeyword]);

  useEffect(() => {
    getChatSessionStats().then(s => setStats(s));
  }, []);

  const handleOpenDetail = async (session: ChatSession) => {
    setSelectedSession(session);
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailMessages([]);
    try {
      const msgs = await getChatSessionMessages(session.id);
      setDetailMessages(msgs);
    } catch {
      setDetailMessages([]);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const filters: { keyword?: string; riskLevel?: string } = {};
      if (searchKeyword) filters.keyword = searchKeyword;
      if (filterRisk) filters.riskLevel = filterRisk;
      await exportChatSessions(filters);
      showToast('对话数据导出成功', 'success');
    } catch (e: any) {
      showToast(e?.message || '导出失败，请重试', 'error');
    } finally {
      setExporting(false);
    }
  };

  if (loading && !data) return <LoadingState variant="circular" text="正在加载对话列表…" />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => setLoading(true)} />;
  if (!data) return null;

  const riskColor = (level: string) => {
    const map: Record<string, any> = { critical: 'error', high: 'warning', medium: 'info', low: 'success', none: 'default' };
    return map[level] || 'default';
  };

  const msgTypeIcon = (type: string) => {
    if (type === 'image') return <Image size={12} />;
    if (type === 'voice') return <Mic size={12} />;
    return <FileText size={12} />;
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>智能对话管理</Typography>
            <Typography variant="body2" color="text.secondary">
              多轮智能对话形式普及反诈知识，支持文字、图片、语音多模态交互
            </Typography>
          </Box>
          <Button variant="outlined" startIcon={<Download size={16} />} onClick={handleExport} disabled={exporting}>{exporting ? '导出中...' : '导出对话'}</Button>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {[
            { label: '总会话数', value: stats.totalSessions.toLocaleString(), icon: MessageSquare, color: '#4F6EF7', sub: data ? `共 ${data.total} 条记录` : '' },
            { label: '今日会话', value: stats.todaySessions.toLocaleString(), icon: Clock, color: '#10b981', sub: '实时统计' },
            { label: '高风险会话', value: stats.highRiskToday.toLocaleString(), icon: AlertTriangle, color: '#ef4444', sub: '今日高/极高风险' },
            { label: '已劝阻成功', value: stats.deterred.toLocaleString(), icon: Shield, color: '#8b5cf6', sub: '已结束的风险会话' },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <Card key={i} variant="outlined">
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
                    <Icon size={16} stroke={stat.color} />
                  </Stack>
                  <Typography variant="h5" fontWeight={700} mt={0.5} sx={{ color: stat.color }}>{stat.value}</Typography>
                  <Typography variant="caption" color="text.secondary">{stat.sub}</Typography>
                </CardContent>
              </Card>
            );
          })}
        </Box>

        {/* Filters */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 2 }, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="搜索用户、消息内容…"
              value={searchKeyword}
              onChange={e => { setSearchKeyword(e.target.value); setPage(0); }}
              sx={{ maxWidth: 320 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search size={16} style={{ color: '#999' }} /></InputAdornment>,
              }}
            />
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel>风险等级</InputLabel>
              <Select value={filterRisk} label="风险等级" onChange={e => { setFilterRisk(e.target.value); setPage(0); }}>
                <MenuItem value="">全部</MenuItem>
                <MenuItem value="critical">极高风险</MenuItem>
                <MenuItem value="high">高风险</MenuItem>
                <MenuItem value="medium">中风险</MenuItem>
                <MenuItem value="low">低风险</MenuItem>
              </Select>
            </FormControl>
            <Stack direction="row" spacing={1} sx={{ ml: 'auto' }}>
              <Chip label={`文字 ${data.list.filter(s => s.msgTypes?.includes('text') || (!s.msgTypes?.length && s.messageCount > 0)).length}`} size="small" variant="outlined" />
              <Chip label={`图片 ${data.list.filter(s => s.msgTypes?.includes('image')).length}`} size="small" variant="outlined" />
              <Chip label={`语音 ${data.list.filter(s => s.msgTypes?.includes('voice')).length}`} size="small" variant="outlined" />
            </Stack>
          </CardContent>
        </Card>

        {/* Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>用户</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>消息类型</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>最新消息</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>消息数</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>风险等级</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>开始时间</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>状态</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} align="center"><LinearProgress /></TableCell></TableRow>
              ) : (data.list || []).map(session => (
                <TableRow
                  key={session.id}
                  hover
                  sx={{ bgcolor: session.riskLevel === 'critical' ? 'error.lighter' : session.riskLevel === 'high' ? 'warning.lighter' : 'inherit' }}
                >
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Avatar src={session.avatar} sx={{ width: 32, height: 32 }} />
                      <Box>
                        <Typography variant="body2" fontWeight={600}>{session.username}</Typography>
                        <Typography variant="caption" color="text.secondary">ID: {session.userId}</Typography>
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      {session.msgTypes?.map((t, idx) => (
                        <Chip
                          key={idx}
                          icon={msgTypeIcon(t)}
                          label={t === 'image' ? '图片' : t === 'voice' ? '语音' : '文字'}
                          size="small"
                          variant="outlined"
                          sx={{ height: 20, fontSize: 10 }}
                        />
                      )) || (
                        <Chip icon={<FileText size={12} />} label="文字" size="small" variant="outlined" sx={{ height: 20, fontSize: 10 }} />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {session.lastMessage}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={session.messageCount} size="small" sx={{ height: 22, fontSize: 11 }} />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={session.riskLevel === 'critical' ? '极高' : session.riskLevel === 'high' ? '高' : session.riskLevel === 'medium' ? '中' : '低'}
                      size="small"
                      color={riskColor(session.riskLevel)}
                      sx={{ height: 22, fontSize: 11 }}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary">{session.startedAt}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={session.endedAt ? '已结束' : '进行中'}
                      size="small"
                      color={session.endedAt ? 'default' : 'success'}
                      variant={session.endedAt ? 'outlined' : 'filled'}
                      sx={{ height: 22, fontSize: 11 }}
                    />
                  </TableCell>
                  <TableCell>
                    <Tooltip title="查看详情">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenDetail(session)}
                      >
                        <Eye size={14} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            component="div"
            count={data.total}
            page={page}
            onPageChange={(_, p) => setPage(p)}
            rowsPerPage={pageSize}
            onRowsPerPageChange={e => { setPageSize(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[5, 10, 25]}
            labelRowsPerPage="每页："
          />
        </TableContainer>
      </Stack>

      {/* Detail Dialog */}
      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <Avatar src={selectedSession?.avatar} sx={{ width: 36, height: 36 }} />
            <Box>
              <Typography variant="h6">{selectedSession?.username ?? ''} 的对话</Typography>
              <Typography variant="caption" color="text.secondary">{selectedSession?.startedAt} ~ {selectedSession?.endedAt || '进行中'}</Typography>
            </Box>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><LinearProgress sx={{ width: 200 }} /></Box>
          ) : (
            <Stack spacing={2}>
              {detailMessages.map((msg, idx) => (
                <Box
                  key={msg.id || idx}
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    maxWidth: '80%',
                    alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    bgcolor: msg.role === 'user' ? 'primary.light' : 'grey.100',
                    color: msg.role === 'user' ? 'white' : 'text.primary',
                  }}
                >
                  <Typography variant="body2">
                    {msg.type === 'image' ? `📷 ${msg.text || '图片消息'}` : msg.type === 'voice' ? `🎙 ${msg.text || '语音消息'}` : msg.text}
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.7, display: 'block', mt: 0.5 }}>{msg.createdAt || ''}</Typography>
                </Box>
              ))}
              {!detailLoading && detailMessages.length === 0 && (
                <Typography variant="body2" color="text.secondary" textAlign="center">暂无消息记录</Typography>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(false)}>关闭</Button>
        </DialogActions>
      </Dialog>

      {/* 导出 Toast */}
      <AdminSnackbar toast={toast} onClose={hideToast} />
    </motion.div>

  );
}
