import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Paper, Tooltip, LinearProgress, TextField,
  InputAdornment, FormControl, InputLabel, Select, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions, Snackbar, Alert,
} from '@mui/material';
import { Search, Plus, Trash2, Globe, Phone, User, AlertTriangle, RefreshCw } from 'lucide-react';
import type { BlacklistRecord, PaginatedResult } from '../mock/types';
import { getBlacklists, deleteBlacklist, addBlacklist } from '../mock/api';
import { useAdminSync } from '../../shared/hooks/useAdminSync';

export default function Blacklist() {
  const [data, setData] = useState<PaginatedResult<BlacklistRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filterType, setFilterType] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [formValue, setFormValue] = useState('');
  const [formType, setFormType] = useState<'url' | 'phone' | 'account'>('url');
  const [formReason, setFormReason] = useState('');
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });
  const { syncBlacklists } = useAdminSync();

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const loadData = async () => {
    setLoading(true);
    const filters: Record<string, any> = {};
    if (filterType) filters.type = filterType;
    if (searchKeyword) filters.keyword = searchKeyword;
    const res = await getBlacklists(page, 10, filters);
    setData(res);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [page, filterType]);

  const handleDelete = async (id: string) => {
    await deleteBlacklist(id);
    showToast('黑名单已删除', 'success');
    await loadData();
  };

  const handleAddBlacklist = async () => {
    if (!formValue.trim()) { showToast('请输入黑名单内容', 'warning'); return; }
    if (!formReason.trim()) { showToast('请输入添加原因', 'warning'); return; }
    await addBlacklist({
      type: formType,
      value: formValue.trim(),
      reason: formReason.trim(),
      source: 'admin',
      status: 'active',
    });
    // 同步到客户端
    syncBlacklists([{
      id: `bl-sync-${Date.now()}`,
      type: formType,
      value: formValue.trim(),
      reason: formReason.trim(),
      createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
    }]);
    showToast(`已添加并同步黑名单: ${formValue}`, 'success');
    setAddOpen(false);
    await loadData();
  };

  const typeChip = (type: string) => {
    const map: Record<string, { icon: React.ReactNode; label: string; color: any }> = {
      url: { icon: <Globe size={12} />, label: '网址', color: 'primary' },
      phone: { icon: <Phone size={12} />, label: '手机号', color: 'warning' },
      account: { icon: <User size={12} />, label: '账号', color: 'error' },
    };
    const m = map[type] || { icon: <AlertTriangle size={12} />, label: type, color: 'default' as any };
    return <Chip icon={m.icon} label={m.label} size="small" color={m.color} sx={{ height: 22, fontSize: 11 }} />;
  };

  if (loading || !data) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <LinearProgress sx={{ width: 200 }} />
      </Box>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>黑名单管理</Typography>
            <Typography variant="body2" color="text.secondary">
              URL特征匹配、关键词黑名单规则进行初步研判与反馈
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<RefreshCw size={14} />} onClick={loadData}>刷新</Button>
            <Button
              variant="contained"
              startIcon={<Plus size={16} />}
              onClick={() => { setFormValue(''); setFormType('url'); setFormReason(''); setAddOpen(true); }}
            >
              添加黑名单
            </Button>
          </Stack>
        </Box>

        {/* Filter */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField size="small" placeholder="搜索黑名单内容..."
                value={searchKeyword}
                onChange={e => { setSearchKeyword(e.target.value); setPage(1); }}
                sx={{ flex: 1, maxWidth: 360 }}
                InputProps={{ startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment> }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>类型</InputLabel>
                <Select value={filterType} onChange={e => { setFilterType(e.target.value); setPage(1); }} label="类型">
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="url">网址</MenuItem>
                  <MenuItem value="phone">手机号</MenuItem>
                  <MenuItem value="account">账号</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          </CardContent>
        </Card>

        {/* Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>类型</TableCell>
                <TableCell>黑名单内容</TableCell>
                <TableCell>原因</TableCell>
                <TableCell>来源</TableCell>
                <TableCell>命中次数</TableCell>
                <TableCell>状态</TableCell>
                <TableCell>添加时间</TableCell>
                <TableCell>操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.list.map(item => (
                <TableRow key={item.id} hover>
                  <TableCell>{typeChip(item.type)}</TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', fontSize: 11 }}>
                      {item.value}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary">{item.reason}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption">{item.source}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700} color="error.main">{item.hitCount}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={item.status === 'active' ? '生效' : item.status === 'blocked' ? '已拦截' : '停用'}
                      size="small"
                      color={item.status === 'active' ? 'success' : item.status === 'blocked' ? 'error' : 'default'}
                      sx={{ height: 20, fontSize: 10 }}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary">{item.createdAt}</Typography>
                  </TableCell>
                  <TableCell>
                    <Tooltip title="删除">
                      <IconButton size="small" color="error" onClick={() => handleDelete(item.id)}>
                        <Trash2 size={14} />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</Button>
            <Typography variant="body2" color="text.secondary">{page} / {Math.ceil(data.total / data.pageSize)}</Typography>
            <Button size="small" disabled={page >= Math.ceil(data.total / data.pageSize)} onClick={() => setPage(p => p + 1)}>下一页</Button>
          </Stack>
        </Box>

        {/* Add Dialog */}
        <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>添加黑名单</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <FormControl fullWidth size="small">
                <InputLabel>类型</InputLabel>
                <Select value={formType} label="类型" onChange={e => setFormType(e.target.value)}>
                  <MenuItem value="url">网址</MenuItem>
                  <MenuItem value="phone">手机号</MenuItem>
                  <MenuItem value="account">账号</MenuItem>
                </Select>
              </FormControl>
              <TextField
                label="黑名单内容"
                fullWidth
                size="small"
                value={formValue}
                onChange={e => setFormValue(e.target.value)}
              />
              <TextField
                label="原因"
                fullWidth
                size="small"
                value={formReason}
                onChange={e => setFormReason(e.target.value)}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddOpen(false)}>取消</Button>
            <Button
              variant="contained"
              onClick={handleAddBlacklist}
            >
              确认添加并同步
            </Button>
          </DialogActions>
        </Dialog>

        <Snackbar
          open={toast.open}
          autoHideDuration={3000}
          onClose={() => setToast(t => ({ ...t, open: false }))}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        >
          <Alert onClose={() => setToast(t => ({ ...t, open: false }))} severity={toast.severity} variant="filled" sx={{ width: '100%' }}>
            {toast.message}
          </Alert>
        </Snackbar>
      </Stack>
    </motion.div>
  );
}
