import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, TextField, Select, MenuItem, FormControl, InputLabel,
  Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogActions,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TablePagination, Tooltip,
} from '@mui/material';
import {
  BellRing, Send, RefreshCw, Megaphone, User, Trash2,
  CheckCheck, Info, AlertTriangle, AlertCircle, CheckCircle2, Zap,
} from 'lucide-react';
import { api } from '../../shared/services/apiService';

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

const typeOptions = [
  { value: 'info', label: '信息', icon: <Info size={14} />, color: '#4F6EF7' },
  { value: 'warning', label: '警告', icon: <AlertTriangle size={14} />, color: '#f59e0b' },
  { value: 'alert', label: '告警', icon: <AlertCircle size={14} />, color: '#ef4444' },
  { value: 'success', label: '成功', icon: <CheckCircle2 size={14} />, color: '#10b981' },
  { value: 'error', label: '错误', icon: <AlertCircle size={14} />, color: '#ef4444' },
];

export default function Notifications() {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);

  // 发布公告对话框
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [bcTitle, setBcTitle] = useState('');
  const [bcContent, setBcContent] = useState('');
  const [bcType, setBcType] = useState('info');
  const [bcLink, setBcLink] = useState('');

  // 定向发送对话框
  const [sendOpen, setSendOpen] = useState(false);
  const [sendUserId, setSendUserId] = useState('');
  const [sendTitle, setSendTitle] = useState('');
  const [sendContent, setSendContent] = useState('');
  const [sendType, setSendType] = useState('info');
  const [sendSource, setSendSource] = useState('admin');
  const [sendLink, setSendLink] = useState('');

  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({
    open: false, message: '', severity: 'info',
  });

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications', {
        params: { page, page_size: pageSize },
      });
      const data = res.data ?? {};
      setNotifications(data.list ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setNotifications([]);
      setTotal(0);
    }
    setLoading(false);
  }, [page, pageSize]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleBroadcast = async () => {
    if (!bcTitle.trim() || !bcContent.trim()) {
      showToast('请填写标题和内容', 'warning');
      return;
    }
    try {
      await api.post('/notifications/broadcast', {
        title: bcTitle,
        content: bcContent,
        type: bcType,
        link: bcLink,
      });
      showToast('系统公告发布成功', 'success');
      setBroadcastOpen(false);
      setBcTitle(''); setBcContent(''); setBcType('info'); setBcLink('');
      loadNotifications();
    } catch {
      showToast('发布失败，请重试', 'error');
    }
  };

  const handleSendToUser = async () => {
    if (!sendUserId.trim() || !sendTitle.trim() || !sendContent.trim()) {
      showToast('请填写用户ID、标题和内容', 'warning');
      return;
    }
    try {
      await api.post('/notifications/send', {
        user_id: sendUserId,
        title: sendTitle,
        content: sendContent,
        type: sendType,
        source: sendSource,
        link: sendLink,
      });
      showToast('通知发送成功', 'success');
      setSendOpen(false);
      setSendUserId(''); setSendTitle(''); setSendContent('');
      setSendType('info'); setSendSource('admin'); setSendLink('');
      loadNotifications();
    } catch {
      showToast('发送失败，请重试', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/notifications/${id}`);
      showToast('已删除', 'success');
      loadNotifications();
    } catch {
      showToast('删除失败', 'error');
    }
  };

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
      system: '系统', risk: '风险检测', report: '举报',
      activity: '活动', admin: '管理员',
    };
    return map[source] ?? source;
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>通知管理</Typography>
            <Typography variant="body2" color="text.secondary">
              发布系统公告、向用户发送通知、管理通知记录
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<RefreshCw size={14} />} onClick={loadNotifications}>刷新</Button>
            <Button variant="outlined" size="small" startIcon={<User size={14} />} onClick={() => setSendOpen(true)}>
              定向发送
            </Button>
            <Button variant="contained" size="small" startIcon={<Megaphone size={14} />} onClick={() => setBroadcastOpen(true)}>
              发布公告
            </Button>
          </Stack>
        </Box>

        {/* Stats */}
        <Stack direction="row" spacing={2}>
          <Card variant="outlined" sx={{ flex: 1 }}>
            <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
              <Stack direction="row" alignItems="center" spacing={1.5}>
                <Box sx={{ p: 1, borderRadius: 2, bgcolor: 'primary.main', color: '#fff', display: 'flex' }}>
                  <BellRing size={18} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">通知总数</Typography>
                  <Typography variant="h6" fontWeight={700}>{total}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
          <Card variant="outlined" sx={{ flex: 1 }}>
            <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
              <Stack direction="row" alignItems="center" spacing={1.5}>
                <Box sx={{ p: 1, borderRadius: 2, bgcolor: '#f59e0b', color: '#fff', display: 'flex' }}>
                  <Megaphone size={18} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">广播通知</Typography>
                  <Typography variant="h6" fontWeight={700}>
                    {notifications.filter(n => n.userId === 'all').length}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
          <Card variant="outlined" sx={{ flex: 1 }}>
            <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
              <Stack direction="row" alignItems="center" spacing={1.5}>
                <Box sx={{ p: 1, borderRadius: 2, bgcolor: '#10b981', color: '#fff', display: 'flex' }}>
                  <User size={18} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">定向通知</Typography>
                  <Typography variant="h6" fontWeight={700}>
                    {notifications.filter(n => n.userId !== 'all').length}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Stack>

        {/* Table */}
        <Card variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>标题</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>类型</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>来源</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>目标</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>状态</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>创建时间</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="center">操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                      <Box sx={{ width: 24, height: 24, border: '2px solid', borderColor: 'primary.main', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite', mx: 'auto' }} />
                    </TableCell>
                  </TableRow>
                ) : notifications.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.disabled' }}>
                      暂无通知记录
                    </TableCell>
                  </TableRow>
                ) : (
                  notifications.map(n => (
                    <TableRow key={n.id} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={500} noWrap sx={{ maxWidth: 200 }}>
                          {n.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', maxWidth: 200 }}>
                          {n.content}
                        </Typography>
                      </TableCell>
                      <TableCell>{getTypeChip(n.type)}</TableCell>
                      <TableCell>
                        <Chip label={getSourceLabel(n.source)} size="small" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
                      </TableCell>
                      <TableCell>
                        {n.userId === 'all' ? (
                          <Chip label="全体用户" size="small" color="primary" variant="filled" sx={{ height: 22, fontSize: 11 }} />
                        ) : (
                          <Typography variant="body2" fontSize={12} fontFamily="monospace">{n.userId}</Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {n.read ? (
                          <Chip label="已读" size="small" sx={{ height: 22, fontSize: 11 }} variant="outlined" />
                        ) : (
                          <Chip label="未读" size="small" color="warning" sx={{ height: 22, fontSize: 11 }} variant="filled" />
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {n.createdAt ? new Date(n.createdAt).toLocaleString('zh-CN') : '-'}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Tooltip title="删除">
                          <IconButton size="small" onClick={() => handleDelete(n.id)} color="error">
                            <Trash2 size={14} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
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

      {/* Broadcast Dialog */}
      <Dialog open={broadcastOpen} onClose={() => setBroadcastOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Megaphone size={18} /> 发布系统公告
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="公告标题" fullWidth value={bcTitle} onChange={e => setBcTitle(e.target.value)} placeholder="输入公告标题" />
            <TextField label="公告内容" fullWidth multiline rows={4} value={bcContent} onChange={e => setBcContent(e.target.value)} placeholder="输入公告内容" />
            <FormControl fullWidth>
              <InputLabel>通知类型</InputLabel>
              <Select value={bcType} label="通知类型" onChange={e => setBcType(e.target.value)}>
                {typeOptions.map(o => (
                  <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField label="跳转链接（可选）" fullWidth value={bcLink} onChange={e => setBcLink(e.target.value)} placeholder="/chat" />
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="caption" color="text.secondary">
                系统公告将发送给所有用户，发布后即时生效。
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBroadcastOpen(false)}>取消</Button>
          <Button variant="contained" startIcon={<Send size={14} />} onClick={handleBroadcast}>发布公告</Button>
        </DialogActions>
      </Dialog>

      {/* Send to User Dialog */}
      <Dialog open={sendOpen} onClose={() => setSendOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <User size={18} /> 向用户发送通知
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="用户 ID" fullWidth value={sendUserId} onChange={e => setSendUserId(e.target.value)} placeholder="输入目标用户ID" />
            <TextField label="通知标题" fullWidth value={sendTitle} onChange={e => setSendTitle(e.target.value)} placeholder="输入通知标题" />
            <TextField label="通知内容" fullWidth multiline rows={3} value={sendContent} onChange={e => setSendContent(e.target.value)} placeholder="输入通知内容" />
            <Stack direction="row" spacing={2}>
              <FormControl fullWidth>
                <InputLabel>通知类型</InputLabel>
                <Select value={sendType} label="通知类型" onChange={e => setSendType(e.target.value)}>
                  {typeOptions.map(o => (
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
            <TextField label="跳转链接（可选）" fullWidth value={sendLink} onChange={e => setSendLink(e.target.value)} placeholder="/chat" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSendOpen(false)}>取消</Button>
          <Button variant="contained" startIcon={<Send size={14} />} onClick={handleSendToUser}>发送</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={() => setToast(t => ({ ...t, open: false }))} severity={toast.severity} variant="filled" sx={{ width: '100%', borderRadius: 2 }}>
          {toast.message}
        </Alert>
      </Snackbar>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </motion.div>
  );
}
