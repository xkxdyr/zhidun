import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, TextField, Select, MenuItem, FormControl, InputLabel,
  Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogActions,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TablePagination, Tooltip, Checkbox, InputAdornment,
} from '@mui/material';
import {
  BellRing, Send, RefreshCw, Megaphone, User, Trash2,
  CheckCheck, Info, AlertTriangle, AlertCircle, CheckCircle2, Zap,
  Search, X, Filter, Eye, MailCheck, Mail, CalendarDays,
  ExternalLink, Tag, Radio, Clock, Trash,
} from 'lucide-react';
import { api, endpoints } from '../../shared/services/apiService';

interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  content: string;
  type: string;
  source: string;
  link: string;
  read: number;
  createdAt: string;
}

interface NotificationStats {
  total: number;
  broadcast: number;
  directed: number;
  read: number;
  unread: number;
  today: number;
  typeCounts: Record<string, number>;
}

const typeOptions = [
  { value: '', label: '全部类型' },
  { value: 'info', label: '信息', icon: <Info size={14} />, color: '#4F6EF7' },
  { value: 'warning', label: '警告', icon: <AlertTriangle size={14} />, color: '#f59e0b' },
  { value: 'alert', label: '告警', icon: <AlertCircle size={14} />, color: '#ef4444' },
  { value: 'success', label: '成功', icon: <CheckCircle2 size={14} />, color: '#10b981' },
  { value: 'error', label: '错误', icon: <AlertCircle size={14} />, color: '#ef4444' },
];

const sourceOptions = [
  { value: '', label: '全部来源' },
  { value: 'system', label: '系统通知' },
  { value: 'risk', label: '风险检测' },
  { value: 'report', label: '举报反馈' },
  { value: 'activity', label: '活动通知' },
  { value: 'admin', label: '管理员' },
];

const readOptions = [
  { value: -1, label: '全部状态' },
  { value: 0, label: '未读' },
  { value: 1, label: '已读' },
];

export default function Notifications() {
  // Data
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [stats, setStats] = useState<NotificationStats>({
    total: 0, broadcast: 0, directed: 0, read: 0, unread: 0, today: 0, typeCounts: {},
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterType, setFilterType] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterRead, setFilterRead] = useState(-1);
  const [filterKeyword, setFilterKeyword] = useState('');
  const [hasActiveFilters, setHasActiveFilters] = useState(false);

  // Selection
  const [selected, setSelected] = useState<string[]>([]);

  // Dialogs
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<NotificationRecord | null>(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [bcTitle, setBcTitle] = useState('');
  const [bcContent, setBcContent] = useState('');
  const [bcType, setBcType] = useState('info');
  const [bcLink, setBcLink] = useState('');
  const [sendOpen, setSendOpen] = useState(false);
  const [sendUserId, setSendUserId] = useState('');
  const [sendTitle, setSendTitle] = useState('');
  const [sendContent, setSendContent] = useState('');
  const [sendType, setSendType] = useState('info');
  const [sendSource, setSendSource] = useState('admin');
  const [sendLink, setSendLink] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);

  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({
    open: false, message: '', severity: 'info',
  });

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  // Update active filters flag
  useEffect(() => {
    setHasActiveFilters(!!filterType || !!filterSource || filterRead >= 0 || !!filterKeyword);
  }, [filterType, filterSource, filterRead, filterKeyword]);

  // Load notifications
  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (filterType) params.type = filterType;
      if (filterSource) params.source = filterSource;
      if (filterRead >= 0) params.read = filterRead;
      if (filterKeyword.trim()) params.keyword = filterKeyword.trim();

      const res = await api.get<{ list: NotificationRecord[]; total: number }>(
        endpoints.admin.notifications, { params },
      );
      const data = res.data ?? {};
      setNotifications(data.list ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setNotifications([]);
      setTotal(0);
    }
    setLoading(false);
  }, [page, pageSize, filterType, filterSource, filterRead, filterKeyword]);

  // Load stats
  const loadStats = useCallback(async () => {
    try {
      const res = await api.get<NotificationStats>(endpoints.admin.notificationStats);
      if (res.data) setStats(res.data);
    } catch {}
  }, []);

  useEffect(() => {
    loadNotifications();
    loadStats();
  }, [loadNotifications, loadStats]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
    setSelected([]);
  }, [filterType, filterSource, filterRead, filterKeyword]);

  // Broadcast
  const handleBroadcast = async () => {
    if (!bcTitle.trim() || !bcContent.trim()) {
      showToast('请填写标题和内容', 'warning');
      return;
    }
    try {
      await api.post('/notifications/broadcast', {
        title: bcTitle, content: bcContent, type: bcType, link: bcLink,
      });
      showToast('系统公告发布成功', 'success');
      setBroadcastOpen(false);
      setBcTitle(''); setBcContent(''); setBcType('info'); setBcLink('');
      // 重置筛选条件，确保新公告出现在列表中（会触发分页回到第1页再自动加载）
      setFilterType('');
      setFilterSource('');
      setFilterRead(-1);
      setFilterKeyword('');
      loadStats();
    } catch {
      showToast('发布失败，请重试', 'error');
    }
  };

  // Send to user
  const handleSendToUser = async () => {
    if (!sendUserId.trim() || !sendTitle.trim() || !sendContent.trim()) {
      showToast('请填写用户ID、标题和内容', 'warning');
      return;
    }
    try {
      await api.post('/notifications/send', {
        user_id: sendUserId, title: sendTitle, content: sendContent,
        type: sendType, source: sendSource, link: sendLink,
      });
      showToast('通知发送成功', 'success');
      setSendOpen(false);
      setSendUserId(''); setSendTitle(''); setSendContent('');
      setSendType('info'); setSendSource('admin'); setSendLink('');
      // 重置筛选条件，确保新通知出现在列表中（会触发分页回到第1页再自动加载）
      setFilterType('');
      setFilterSource('');
      setFilterRead(-1);
      setFilterKeyword('');
      loadStats();
    } catch {
      showToast('发送失败，请重试', 'error');
    }
  };

  // Delete single
  const handleDeleteConfirm = (id: string) => {
    setDeleteTarget(id);
    setDeleteConfirmOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/notifications/${deleteTarget}`);
      showToast('已删除', 'success');
      setDeleteConfirmOpen(false);
      setDeleteTarget(null);
      setSelected(prev => prev.filter(id => id !== deleteTarget));
      loadNotifications();
      loadStats();
    } catch {
      showToast('删除失败', 'error');
    }
  };

  // Batch delete
  const handleBatchDelete = async () => {
    try {
      await api.post(endpoints.admin.notificationBatchDelete, { ids: selected });
      showToast(`已删除 ${selected.length} 条通知`, 'success');
      setBatchDeleteOpen(false);
      setSelected([]);
      loadNotifications();
      loadStats();
    } catch {
      showToast('批量删除失败', 'error');
    }
  };

  // Toggle select all
  const handleSelectAll = (checked: boolean) => {
    setSelected(checked ? notifications.map(n => n.id) : []);
  };

  const handleSelectOne = (id: string) => {
    setSelected(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id],
    );
  };

  // Detail
  const openDetail = (item: NotificationRecord) => {
    setDetailItem(item);
    setDetailOpen(true);
  };

  // Reset filters
  const resetFilters = () => {
    setFilterType('');
    setFilterSource('');
    setFilterRead(-1);
    setFilterKeyword('');
  };

  // Helpers
  const getTypeChip = (type: string) => {
    const opt = typeOptions.find(o => o.value === type);
    return (
      <Chip
        icon={opt?.icon}
        label={opt?.label ?? type}
        size="small"
        sx={{ height: 22, fontSize: 11, fontWeight: 600 }}
        style={{ color: opt?.color ?? '#666', borderColor: opt?.color ?? '#666' }}
        variant="outlined"
      />
    );
  };

  const getSourceLabel = (source: string) => {
    const map: Record<string, string> = {
      system: '系统通知', risk: '风险检测', report: '举报反馈',
      activity: '活动通知', admin: '管理员',
    };
    return map[source] ?? source;
  };

  const formatTime = (t: string) => {
    try {
      return new Date(t).toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      });
    } catch { return t; }
  };

  const typeLabelMap: Record<string, string> = {
    info: '信息', warning: '警告', error: '错误', success: '成功', alert: '紧急',
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>通知管理</Typography>
            <Typography variant="body2" color="text.secondary">
              发布系统公告、向用户发送通知、管理通知记录
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<RefreshCw size={14} />}
              onClick={() => { loadNotifications(); loadStats(); }}>
              刷新
            </Button>
            <Button variant="outlined" size="small" startIcon={<User size={14} />}
              onClick={() => setSendOpen(true)}>
              定向发送
            </Button>
            <Button variant="contained" size="small" startIcon={<Megaphone size={14} />}
              onClick={() => setBroadcastOpen(true)}>
              发布公告
            </Button>
          </Stack>
        </Box>

        {/* Stats */}
        <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
          {[
            { label: '通知总数', value: stats.total, icon: <BellRing size={18} />, bg: 'primary.main' },
            { label: '今日新增', value: stats.today, icon: <CalendarDays size={18} />, bg: '#8b5cf6' },
            { label: '广播通知', value: stats.broadcast, icon: <Megaphone size={18} />, bg: '#f59e0b' },
            { label: '定向通知', value: stats.directed, icon: <User size={18} />, bg: '#10b981' },
            { label: '未读', value: stats.unread, icon: <Mail size={18} />, bg: '#ef4444' },
            { label: '已读', value: stats.read, icon: <MailCheck size={18} />, bg: '#6366f1' },
          ].map(({ label, value, icon, bg }) => (
            <Card key={label} variant="outlined" sx={{ flex: '1 1 140px', minWidth: 140 }}>
              <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
                <Stack direction="row" alignItems="center" spacing={1.5}>
                  <Box sx={{ p: 1, borderRadius: 2, bgcolor: bg, color: '#fff', display: 'flex' }}>
                    {icon}
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                    <Typography variant="h6" fontWeight={700}>{value}</Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>

        {/* Filter bar */}
        <Card variant="outlined">
          <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
              <Filter size={16} style={{ opacity: 0.5 }} />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>通知类型</InputLabel>
                <Select
                  value={filterType} label="通知类型"
                  onChange={e => setFilterType(e.target.value)}
                >
                  {typeOptions.map(o => (
                    <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>来源</InputLabel>
                <Select
                  value={filterSource} label="来源"
                  onChange={e => setFilterSource(e.target.value)}
                >
                  {sourceOptions.map(o => (
                    <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 100 }}>
                <InputLabel>状态</InputLabel>
                <Select
                  value={filterRead} label="状态"
                  onChange={e => setFilterRead(Number(e.target.value))}
                >
                  {readOptions.map(o => (
                    <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                size="small"
                placeholder="搜索标题/内容..."
                value={filterKeyword}
                onChange={e => setFilterKeyword(e.target.value)}
                sx={{ minWidth: 200 }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start"><Search size={15} /></InputAdornment>
                  ),
                  endAdornment: filterKeyword ? (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setFilterKeyword('')}><X size={14} /></IconButton>
                    </InputAdornment>
                  ) : undefined,
                }}
              />
              {hasActiveFilters && (
                <Button size="small" onClick={resetFilters} startIcon={<X size={14} />} color="inherit">
                  重置
                </Button>
              )}
            </Stack>
          </CardContent>
        </Card>

        {/* Batch actions bar */}
        {selected.length > 0 && (
          <Card variant="outlined" sx={{ bgcolor: 'action.hover' }}>
            <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="body2" fontWeight={500}>
                  已选择 {selected.length} 项
                </Typography>
                <Button
                  size="small" color="error" variant="contained"
                  startIcon={<Trash size={14} />}
                  onClick={() => setBatchDeleteOpen(true)}
                >
                  批量删除
                </Button>
                <Button size="small" onClick={() => setSelected([])}>
                  取消选择
                </Button>
              </Stack>
            </CardContent>
          </Card>
        )}

        {/* Table */}
        <Card variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" sx={{ fontWeight: 600 }}>
                    <Checkbox
                      size="small"
                      indeterminate={selected.length > 0 && selected.length < notifications.length}
                      checked={notifications.length > 0 && selected.length === notifications.length}
                      onChange={(_, c) => handleSelectAll(c)}
                    />
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>标题/内容</TableCell>
                  <TableCell sx={{ fontWeight: 600, width: 100 }}>类型</TableCell>
                  <TableCell sx={{ fontWeight: 600, width: 90 }}>来源</TableCell>
                  <TableCell sx={{ fontWeight: 600, width: 110 }}>目标</TableCell>
                  <TableCell sx={{ fontWeight: 600, width: 70 }}>状态</TableCell>
                  <TableCell sx={{ fontWeight: 600, width: 140 }}>创建时间</TableCell>
                  <TableCell sx={{ fontWeight: 600, width: 80 }} align="center">操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 6 }}>
                      <Box sx={{
                        width: 24, height: 24, border: '2px solid', borderColor: 'primary.main',
                        borderTopColor: 'transparent', borderRadius: '50%',
                        animation: 'spin 1s linear infinite', mx: 'auto',
                      }} />
                    </TableCell>
                  </TableRow>
                ) : notifications.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 6, color: 'text.disabled' }}>
                      <Stack alignItems="center" spacing={1}>
                        <BellRing size={32} opacity={0.3} />
                        <Typography variant="body2">
                          {hasActiveFilters ? '未找到匹配的通知' : '暂无通知记录'}
                        </Typography>
                        {hasActiveFilters && (
                          <Button size="small" onClick={resetFilters}>清除筛选条件</Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ) : (
                  notifications.map(n => {
                    const isSelected = selected.includes(n.id);
                    return (
                      <TableRow
                        key={n.id}
                        hover
                        selected={isSelected}
                        sx={{ cursor: 'pointer' }}
                        onClick={() => openDetail(n)}
                      >
                        <TableCell padding="checkbox" onClick={e => e.stopPropagation()}>
                          <Checkbox
                            size="small"
                            checked={isSelected}
                            onChange={() => handleSelectOne(n.id)}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={500} noWrap sx={{ maxWidth: 260 }}>
                            {n.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', maxWidth: 260 }}>
                            {n.content || '-'}
                          </Typography>
                        </TableCell>
                        <TableCell>{getTypeChip(n.type)}</TableCell>
                        <TableCell>
                          <Chip label={getSourceLabel(n.source)} size="small" variant="outlined"
                            sx={{ height: 22, fontSize: 11 }} />
                        </TableCell>
                        <TableCell>
                          {n.userId === 'all' ? (
                            <Chip label="全体用户" size="small" color="primary" variant="filled"
                              sx={{ height: 22, fontSize: 11 }} />
                          ) : (
                            <Typography variant="body2" fontSize={12} fontFamily="monospace">{n.userId}</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {n.read ? (
                            <Chip label="已读" size="small" sx={{ height: 22, fontSize: 11, color: 'text.secondary' }} variant="outlined" />
                          ) : (
                            <Chip label="未读" size="small" color="warning"
                              sx={{ height: 22, fontSize: 11 }} variant="filled" />
                          )}
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.secondary">
                            {n.createdAt ? formatTime(n.createdAt) : '-'}
                          </Typography>
                        </TableCell>
                        <TableCell align="center" onClick={e => e.stopPropagation()}>
                          <Stack direction="row" spacing={0.5} justifyContent="center">
                            <Tooltip title="查看详情">
                              <IconButton size="small" onClick={() => openDetail(n)}>
                                <Eye size={14} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="删除">
                              <IconButton size="small" onClick={() => handleDeleteConfirm(n.id)} color="error">
                                <Trash2 size={14} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={total}
            page={page - 1}
            onPageChange={(_, p) => setPage(p + 1)}
            rowsPerPage={pageSize}
            onRowsPerPageChange={e => { setPageSize(parseInt(e.target.value, 10)); setPage(1); }}
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="每页条数"
          />
        </Card>
      </Stack>

      {/* ==================== Detail Dialog ==================== */}
      <Dialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        maxWidth="sm" fullWidth
        PaperProps={{ sx: { borderRadius: 3 } }}
      >
        {detailItem && (
          <>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
              <Box sx={{ mt: 0.2 }}>{getTypeChip(detailItem.type)}</Box>
              <Typography variant="h6" sx={{ flex: 1, fontSize: 16, fontWeight: 600 }}>
                {detailItem.title}
              </Typography>
              <IconButton size="small" onClick={() => setDetailOpen(false)}><X size={18} /></IconButton>
            </DialogTitle>
            <DialogContent dividers>
              {/* Metadata */}
              <Stack spacing={2} sx={{ mb: 2 }}>
                <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <Tag size={13} opacity={0.5} />
                    <Typography variant="caption" color="text.secondary">
                      {typeLabelMap[detailItem.type] || detailItem.type}
                    </Typography>
                  </Stack>
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <Radio size={13} opacity={0.5} />
                    <Typography variant="caption" color="text.secondary">
                      {getSourceLabel(detailItem.source)}
                    </Typography>
                  </Stack>
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <Clock size={13} opacity={0.5} />
                    <Typography variant="caption" color="text.secondary">
                      {formatTime(detailItem.createdAt)}
                    </Typography>
                  </Stack>
                </Stack>

                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {detailItem.userId === 'all' ? (
                    <Chip icon={<Megaphone size={14} />} label="全体广播" color="primary" size="small" />
                  ) : (
                    <Chip icon={<User size={14} />} label={`目标用户: ${detailItem.userId}`} variant="outlined" size="small" />
                  )}
                  <Chip
                    icon={detailItem.read ? <MailCheck size={14} /> : <Mail size={14} />}
                    label={detailItem.read ? '已读' : '未读'}
                    color={detailItem.read ? 'default' : 'warning'}
                    size="small"
                    variant={detailItem.read ? 'outlined' : 'filled'}
                  />
                  {detailItem.link && (
                    <Chip icon={<ExternalLink size={14} />} label={detailItem.link} variant="outlined" size="small"
                      sx={{ maxWidth: 300, '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' } }} />
                  )}
                </Box>
              </Stack>

              {/* Full content */}
              <Typography
                variant="body1"
                sx={{
                  whiteSpace: 'pre-wrap', lineHeight: 1.8,
                  color: 'text.primary', minHeight: 60,
                  p: 2, borderRadius: 2, bgcolor: 'action.hover',
                }}
              >
                {detailItem.content || '(无内容)'}
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button
                onClick={() => { setDetailOpen(false); handleDeleteConfirm(detailItem.id); }}
                color="error" size="small" startIcon={<Trash2 size={14} />}
              >
                删除
              </Button>
              <Box sx={{ flex: 1 }} />
              {detailItem.link && (
                <Button
                  variant="contained" size="small"
                  startIcon={<ExternalLink size={14} />}
                  sx={{ borderRadius: 2 }}
                  onClick={() => {
                    const link = detailItem.link;
                    setDetailOpen(false);
                    if (link.startsWith('/')) {
                      window.open(link, '_self');
                    } else {
                      window.open(link, '_blank');
                    }
                  }}
                >
                  跳转链接
                </Button>
              )}
              <Button onClick={() => setDetailOpen(false)} size="small" sx={{ borderRadius: 2 }}>
                关闭
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* ==================== Broadcast Dialog ==================== */}
      <Dialog open={broadcastOpen} onClose={() => setBroadcastOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Megaphone size={18} /> 发布系统公告
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="公告标题" fullWidth value={bcTitle}
              onChange={e => setBcTitle(e.target.value)} placeholder="输入公告标题" />
            <TextField label="公告内容" fullWidth multiline rows={4} value={bcContent}
              onChange={e => setBcContent(e.target.value)} placeholder="输入公告内容" />
            <FormControl fullWidth>
              <InputLabel>通知类型</InputLabel>
              <Select value={bcType} label="通知类型" onChange={e => setBcType(e.target.value)}>
                {typeOptions.filter(o => o.value).map(o => (
                  <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField label="跳转链接（可选）" fullWidth value={bcLink}
              onChange={e => setBcLink(e.target.value)} placeholder="/chat" />
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="caption" color="text.secondary">
                系统公告将发送给所有用户，发布后即时生效。
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBroadcastOpen(false)}>取消</Button>
          <Button variant="contained" startIcon={<Send size={14} />} onClick={handleBroadcast}>
            发布公告
          </Button>
        </DialogActions>
      </Dialog>

      {/* ==================== Send to User Dialog ==================== */}
      <Dialog open={sendOpen} onClose={() => setSendOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <User size={18} /> 向用户发送通知
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="用户 ID" fullWidth value={sendUserId}
              onChange={e => setSendUserId(e.target.value)} placeholder="输入目标用户ID" />
            <TextField label="通知标题" fullWidth value={sendTitle}
              onChange={e => setSendTitle(e.target.value)} placeholder="输入通知标题" />
            <TextField label="通知内容" fullWidth multiline rows={3} value={sendContent}
              onChange={e => setSendContent(e.target.value)} placeholder="输入通知内容" />
            <Stack direction="row" spacing={2}>
              <FormControl fullWidth>
                <InputLabel>通知类型</InputLabel>
                <Select value={sendType} label="通知类型" onChange={e => setSendType(e.target.value)}>
                  {typeOptions.filter(o => o.value).map(o => (
                    <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth>
                <InputLabel>来源</InputLabel>
                <Select value={sendSource} label="来源" onChange={e => setSendSource(e.target.value)}>
                  <MenuItem value="admin">管理员</MenuItem>
                  <MenuItem value="system">系统</MenuItem>
                  <MenuItem value="risk">风险检测</MenuItem>
                  <MenuItem value="activity">活动</MenuItem>
                </Select>
              </FormControl>
            </Stack>
            <TextField label="跳转链接（可选）" fullWidth value={sendLink}
              onChange={e => setSendLink(e.target.value)} placeholder="/chat" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSendOpen(false)}>取消</Button>
          <Button variant="contained" startIcon={<Send size={14} />} onClick={handleSendToUser}>
            发送
          </Button>
        </DialogActions>
      </Dialog>

      {/* ==================== Delete Confirm Dialog ==================== */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AlertTriangle size={18} color="#ef4444" /> 确认删除
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            确定要删除此通知吗？此操作不可撤销。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)}>取消</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>
            确认删除
          </Button>
        </DialogActions>
      </Dialog>

      {/* ==================== Batch Delete Confirm Dialog ==================== */}
      <Dialog open={batchDeleteOpen} onClose={() => setBatchDeleteOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AlertTriangle size={18} color="#ef4444" /> 批量删除确认
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            确定要删除选中的 {selected.length} 条通知吗？此操作不可撤销。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBatchDeleteOpen(false)}>取消</Button>
          <Button variant="contained" color="error" onClick={handleBatchDelete}>
            确认删除
          </Button>
        </DialogActions>
      </Dialog>

      {/* ==================== Toast ==================== */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={() => setToast(t => ({ ...t, open: false }))}
          severity={toast.severity} variant="filled"
          sx={{ width: '100%', borderRadius: 2 }}>
          {toast.message}
        </Alert>
      </Snackbar>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </motion.div>
  );
}
