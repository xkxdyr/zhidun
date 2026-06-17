import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Typography, Stack, IconButton,
  Button, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Paper, Tooltip, LinearProgress, TextField,
  FormControl, InputLabel, Select, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import { Plus, Trash2, RefreshCw } from 'lucide-react';
import type { BlacklistRecord, PaginatedResult } from '../mock/types';
import { getBlacklists, deleteBlacklist, addBlacklist } from '../mock/api';
import { useAdminSync } from '../../shared/hooks/useAdminSync';
import { useAdminToast, AdminSnackbar, SearchBar, StatusChip } from '../components';
import type { SearchFilter } from '../components';

const SEARCH_FILTERS: SearchFilter[] = [
  { key: 'type', label: '类型', options: [
    { value: 'url', label: '网址' },
    { value: 'phone', label: '手机号' },
    { value: 'account', label: '账号' },
  ]},
];

export default function Blacklist() {
  const [data, setData] = useState<PaginatedResult<BlacklistRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [filterType, setFilterType] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [formValue, setFormValue] = useState('');
  const [formType, setFormType] = useState<'url' | 'phone' | 'account'>('url');
  const [formReason, setFormReason] = useState('');
  const { toast, showToast, hideToast } = useAdminToast();
  const { syncBlacklists } = useAdminSync();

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

  const typeChipIcon = (type: string) => {
    const map: Record<string, string> = {
      url: '网址', phone: '手机号', account: '账号',
    };
    return map[type] || type;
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
        <SearchBar
          placeholder="搜索黑名单内容..."
          searchValue={searchKeyword}
          onSearchChange={(v) => { setSearchKeyword(v); setPage(1); }}
          filters={SEARCH_FILTERS}
          filterValues={{ type: filterType }}
          onFilterChange={(key, value) => { if (key === 'type') setFilterType(value); setPage(1); }}
        />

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
              {(data.list || []).map(item => (
                <TableRow key={item.id} hover>
                  <TableCell><StatusChip status={item.type} customLabel={typeChipIcon(item.type)} /></TableCell>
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
                    <StatusChip status={item.status} />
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

        <AdminSnackbar toast={toast} onClose={hideToast} />
      </Stack>
    </motion.div>
  );
}
