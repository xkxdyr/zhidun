import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment, Tooltip, Button,
  LinearProgress, Paper, Dialog, DialogTitle, DialogContent,
  DialogActions, FormControl, InputLabel, Select, MenuItem, Snackbar, Alert,
} from '@mui/material';
import { Search, Plus, Eye, Edit2, Trash2, Shield, AlertTriangle, TrendingUp } from 'lucide-react';
import type { PaginatedResult } from '../mock/types';
import { getFraudCases, createFraudCase, updateFraudCase, deleteFraudCase } from '../mock/api';
import { api, endpoints } from '../../shared/services/apiService';

interface FraudCaseItem {
  id: string;
  fraudTypeId: string;
  title: string;
  summary: string;
  loss: string;
  createdAt: string;
  fraudTypeName?: string;
}

interface FraudTypeOption {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
}

const EMPTY_CASE: Omit<FraudCaseItem, 'id' | 'createdAt' | 'fraudTypeName'> = {
  fraudTypeId: '', title: '', summary: '', loss: '',
};

export default function FraudCases() {
  const [data, setData] = useState<PaginatedResult<FraudCaseItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [filterType, setFilterType] = useState('');
  const [fraudTypes, setFraudTypes] = useState<FraudTypeOption[]>([]);

  // Dialog
  const [detailOpen, setDetailOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editMode, setEditMode] = useState<'create' | 'edit'>('create');
  const [selected, setSelected] = useState<FraudCaseItem | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_CASE);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'info' }>({ open: false, message: '', severity: 'info' });

  // Load fraud types for dropdown
  useEffect(() => {
    api.get(endpoints.admin.fraudTypes, { params: { page: 1, page_size: 100 } }).then(res => {
      const raw = res.data?.list || res.data?.items || res.data || [];
      setFraudTypes(raw.map((t: any) => ({
        id: t.id, name: t.name, shortName: t.shortName || t.short_name, emoji: t.emoji || '📋',
      })));
    }).catch(() => {});
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const filters: Record<string, any> = {};
      if (keyword.trim()) filters.keyword = keyword.trim();
      if (filterType) filters.fraud_type_id = filterType;
      const res = await getFraudCases(page + 1, pageSize, Object.keys(filters).length ? filters : undefined);
      // Enrich with fraud type name
      const enriched = {
        ...res,
        list: res.list.map((c: any) => {
          const ft = fraudTypes.find(t => t.id === (c.fraudTypeId || c.fraud_type_id));
          return {
            id: c.id,
            fraudTypeId: c.fraudTypeId || c.fraud_type_id || '',
            title: c.title,
            summary: c.summary,
            loss: c.loss,
            createdAt: c.createdAt || c.created_at || '',
            fraudTypeName: ft?.name || c.fraud_type_id || '',
          };
        }),
      };
      setData(enriched);
    } catch {
      setToast({ open: true, message: '获取案例列表失败', severity: 'error' });
    }
    setLoading(false);
  }, [page, pageSize, keyword, filterType, fraudTypes]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function getTypeName(fraudTypeId: string) {
    return fraudTypes.find(t => t.id === fraudTypeId)?.name || fraudTypeId;
  }

  function openCreate() {
    setEditMode('create');
    setEditForm({ ...EMPTY_CASE });
    setEditOpen(true);
  }

  function openEdit(item: FraudCaseItem) {
    setEditMode('edit');
    setSelected(item);
    setEditForm({ fraudTypeId: item.fraudTypeId, title: item.title, summary: item.summary, loss: item.loss });
    setEditOpen(true);
  }

  async function handleSave() {
    if (!editForm.title.trim()) return;
    setSaving(true);
    try {
      if (editMode === 'create') {
        await createFraudCase({
          fraud_type_id: editForm.fraudTypeId,
          title: editForm.title.trim(),
          summary: editForm.summary,
          loss: editForm.loss,
        });
        setToast({ open: true, message: '案例创建成功', severity: 'success' });
      } else if (selected) {
        await updateFraudCase(selected.id, {
          fraud_type_id: editForm.fraudTypeId,
          title: editForm.title.trim(),
          summary: editForm.summary,
          loss: editForm.loss,
        });
        setToast({ open: true, message: '案例更新成功', severity: 'success' });
      }
      setEditOpen(false);
      fetchData();
    } catch (e: any) {
      setToast({ open: true, message: e?.message || '保存失败', severity: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: FraudCaseItem) {
    if (!window.confirm(`确定删除案例「${item.title}」？`)) return;
    try {
      await deleteFraudCase(item.id);
      setToast({ open: true, message: '案例已删除', severity: 'info' });
      fetchData();
    } catch (e: any) {
      setToast({ open: true, message: e?.message || '删除失败', severity: 'error' });
    }
  }

  if (!data) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><LinearProgress sx={{ width: 200 }} /></Box>;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>诈骗案例库</Typography>
            <Typography variant="body2" color="text.secondary">
              管理各类真实诈骗案例，记录案情摘要与损失金额
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={openCreate}>新增案例</Button>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)' }, gap: 2 }}>
          {[
            { label: '案例总数', value: data.total, icon: Shield, color: '#4F6EF7' },
            { label: '涉及诈骗类型', value: new Set(data.list.map(c => c.fraudTypeId)).size, icon: AlertTriangle, color: '#ef4444' },
            { label: '当前页案例', value: data.list.length, icon: TrendingUp, color: '#10b981' },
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
                </CardContent>
              </Card>
            );
          })}
        </Box>

        {/* Search & Filter */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 2 }, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              size="small" placeholder="搜索案例标题、摘要…"
              value={keyword} onChange={e => { setKeyword(e.target.value); setPage(0); }}
              sx={{ maxWidth: 320 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search size={16} style={{ color: '#999' }} /></InputAdornment> }}
            />
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>诈骗类型</InputLabel>
              <Select value={filterType} label="诈骗类型" onChange={e => { setFilterType(e.target.value); setPage(0); }}>
                <MenuItem value="">全部类型</MenuItem>
                {fraudTypes.map(ft => (
                  <MenuItem key={ft.id} value={ft.id}>{ft.emoji} {ft.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </CardContent>
        </Card>

        {/* Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>案例标题</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>诈骗类型</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>摘要</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>损失金额</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>录入时间</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} align="center"><LinearProgress /></TableCell></TableRow>
              ) : data.list.length === 0 ? (
                <TableRow><TableCell colSpan={6} align="center"><Typography variant="body2" color="text.secondary" py={3}>暂无案例</Typography></TableCell></TableRow>
              ) : data.list.map(item => (
                <TableRow key={item.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{item.title}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={getTypeName(item.fraudTypeId)} size="small" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 300, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.summary}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip label={item.loss || '未知'} size="small" color="error" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" color="text.secondary">{item.createdAt || '-'}</Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="查看"><IconButton size="small" onClick={() => { setSelected(item); setDetailOpen(true); }}><Eye size={14} /></IconButton></Tooltip>
                      <Tooltip title="编辑"><IconButton size="small" onClick={() => openEdit(item)}><Edit2 size={14} /></IconButton></Tooltip>
                      <Tooltip title="删除"><IconButton size="small" color="error" onClick={() => handleDelete(item)}><Trash2 size={14} /></IconButton></Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            component="div" count={data.total} page={page}
            onPageChange={(_, p) => setPage(p)} rowsPerPage={pageSize}
            onRowsPerPageChange={e => { setPageSize(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[5, 10, 25]} labelRowsPerPage="每页："
          />
        </TableContainer>

        {/* Detail Dialog */}
        <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="sm" fullWidth>
          {selected && (
            <>
              <DialogTitle sx={{ fontWeight: 700 }}>案例详情</DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">案例标题</Typography>
                    <Typography variant="h6">{selected.title}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">诈骗类型</Typography>
                    <Chip label={getTypeName(selected.fraudTypeId)} size="small" color="primary" sx={{ mt: 0.5 }} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">案情摘要</Typography>
                    <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{selected.summary}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">损失金额</Typography>
                    <Typography variant="body2" fontWeight={600} color="error">{selected.loss || '未知'}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">录入时间</Typography>
                    <Typography variant="body2">{selected.createdAt || '-'}</Typography>
                  </Box>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setDetailOpen(false)}>关闭</Button>
                <Button variant="contained" startIcon={<Edit2 size={14} />} onClick={() => { setDetailOpen(false); openEdit(selected); }}>编辑</Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* Create/Edit Dialog */}
        <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>{editMode === 'create' ? '新增案例' : '编辑案例'}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <FormControl fullWidth>
                <InputLabel>诈骗类型</InputLabel>
                <Select value={editForm.fraudTypeId} label="诈骗类型" onChange={e => setEditForm(prev => ({ ...prev, fraudTypeId: e.target.value }))}>
                  <MenuItem value="">请选择</MenuItem>
                  {fraudTypes.map(ft => (
                    <MenuItem key={ft.id} value={ft.id}>{ft.emoji} {ft.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField label="案例标题" fullWidth required value={editForm.title} onChange={e => setEditForm(prev => ({ ...prev, title: e.target.value }))} placeholder="如：大学生刷单被骗3万元" />
              <TextField label="案情摘要" fullWidth multiline rows={4} value={editForm.summary} onChange={e => setEditForm(prev => ({ ...prev, summary: e.target.value }))} placeholder="描述案件经过…" />
              <TextField label="损失金额" fullWidth value={editForm.loss} onChange={e => setEditForm(prev => ({ ...prev, loss: e.target.value }))} placeholder="如：3万余元" />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditOpen(false)}>取消</Button>
            <Button variant="contained" disabled={saving || !editForm.title.trim()} onClick={handleSave}>
              {saving ? '保存中...' : editMode === 'create' ? '创建' : '保存'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Toast */}
        <Snackbar open={toast.open} autoHideDuration={3000} onClose={() => setToast(t => ({ ...t, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
          <Alert onClose={() => setToast(t => ({ ...t, open: false }))} severity={toast.severity} variant="filled" sx={{ width: '100%' }}>{toast.message}</Alert>
        </Snackbar>
      </Stack>
    </motion.div>
  );
}
