import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, FormControl, InputLabel, Select, MenuItem,
  Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, TablePagination, Tooltip, InputAdornment, LinearProgress,
  Tab, Tabs,
} from '@mui/material';
import {
  Gift, Plus, Edit, Trash2, Search, Package, Ticket,
  RefreshCw, Zap, ShoppingBag,
} from 'lucide-react';
import { api, endpoints } from '../../shared/services/apiService';

interface PrizeData {
  id: string;
  name: string;
  description: string;
  emoji: string;
  image: string;
  points_required: number;
  stock: number;
  exchanged_count: number;
  category: string;
  status: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface ExchangeRecordData {
  id: string;
  user_id: string;
  username: string;
  prize_id: string;
  prize_name: string;
  prize_emoji: string;
  points_spent: number;
  status: string;
  created_at: string;
  processed_at: string;
}

const categoryConfig: Record<string, { label: string; icon: React.ReactNode; color: any }> = {
  physical: { label: '实物', icon: <Package size={12} />, color: 'warning' },
  virtual: { label: '虚拟', icon: <Ticket size={12} />, color: 'secondary' },
  voucher: { label: '兑换券', icon: <Gift size={12} />, color: 'success' },
  other: { label: '其他', icon: <ShoppingBag size={12} />, color: 'default' },
};

const exchangeStatusConfig: Record<string, { label: string; color: any }> = {
  completed: { label: '已完成', color: 'success' },
  cancelled: { label: '已取消', color: 'default' },
};

const defaultForm = {
  name: '',
  description: '',
  emoji: '🎁',
  image: '',
  points_required: 100,
  stock: 0,
  category: 'other',
  status: 'active',
  sort_order: 0,
};

export default function Prizes() {
  const [tab, setTab] = useState(0);

  // Prizes state
  const [prizes, setPrizes] = useState<PrizeData[]>([]);
  const [prizeTotal, setPrizeTotal] = useState(0);
  const [prizePage, setPrizePage] = useState(1);
  const [prizeLoading, setPrizeLoading] = useState(true);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Exchange records state
  const [records, setRecords] = useState<ExchangeRecordData[]>([]);
  const [recordTotal, setRecordTotal] = useState(0);
  const [recordPage, setRecordPage] = useState(1);
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordKeyword, setRecordKeyword] = useState('');
  const [recordStatusFilter, setRecordStatusFilter] = useState('');

  // Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(defaultForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PrizeData | null>(null);

  const [recordEditOpen, setRecordEditOpen] = useState(false);
  const [editRecordId, setEditRecordId] = useState('');
  const [editRecordStatus, setEditRecordStatus] = useState('');

  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'info' }>({
    open: false, message: '', severity: 'info',
  });

  const showToast = (message: string, severity: 'success' | 'error' | 'info' = 'info') => {
    setToast({ open: true, message, severity });
  };

  // Load prizes
  const loadPrizes = useCallback(async () => {
    setPrizeLoading(true);
    try {
      const params: Record<string, any> = { page: prizePage, page_size: 10 };
      if (searchKeyword.trim()) params.keyword = searchKeyword.trim();
      if (filterCategory) params.category = filterCategory;
      if (filterStatus) params.status = filterStatus;
      const res = await api.get(endpoints.admin.prizes, { params });
      const data = res.data;
      setPrizes(data?.list || []);
      setPrizeTotal(data?.total || 0);
    } catch (e: any) {
      showToast(e.message || '加载失败', 'error');
    }
    setPrizeLoading(false);
  }, [prizePage, searchKeyword, filterCategory, filterStatus]);

  useEffect(() => {
    if (tab === 0) loadPrizes();
  }, [loadPrizes]);

  // Load exchange records
  const loadRecords = useCallback(async () => {
    setRecordLoading(true);
    try {
      const params: Record<string, any> = { page: recordPage, page_size: 10 };
      if (recordKeyword.trim()) params.keyword = recordKeyword.trim();
      if (recordStatusFilter) params.status = recordStatusFilter;
      const res = await api.get(endpoints.admin.exchangeRecords, { params });
      const data = res.data;
      setRecords(data?.list || []);
      setRecordTotal(data?.total || 0);
    } catch (e: any) {
      showToast(e.message || '加载失败', 'error');
    }
    setRecordLoading(false);
  }, [recordPage, recordKeyword, recordStatusFilter]);

  useEffect(() => {
    if (tab === 1) loadRecords();
  }, [loadRecords]);

  // Open create/edit dialog
  const openCreate = () => {
    setEditingId(null);
    setFormData(defaultForm);
    setDialogOpen(true);
  };

  const openEdit = (prize: PrizeData) => {
    setEditingId(prize.id);
    setFormData({
      name: prize.name,
      description: prize.description,
      emoji: prize.emoji,
      image: prize.image,
      points_required: prize.points_required,
      stock: prize.stock,
      category: prize.category,
      status: prize.status,
      sort_order: prize.sort_order,
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      showToast('请输入奖品名称', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await api.put(endpoints.admin.prizeById(editingId), formData);
        showToast('更新成功', 'success');
      } else {
        await api.post(endpoints.admin.prizes, formData);
        showToast('创建成功', 'success');
      }
      setDialogOpen(false);
      loadPrizes();
    } catch (e: any) {
      showToast(e.message || '操作失败', 'error');
    }
    setSubmitting(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(endpoints.admin.prizeById(deleteTarget.id));
      showToast('已删除', 'success');
      setDeleteOpen(false);
      setDeleteTarget(null);
      loadPrizes();
    } catch (e: any) {
      showToast(e.message || '删除失败', 'error');
    }
  };

  const handleRecordStatus = async () => {
    try {
      await api.put(endpoints.admin.exchangeRecordById(editRecordId), { status: editRecordStatus });
      showToast('更新成功', 'success');
      setRecordEditOpen(false);
      loadRecords();
    } catch (e: any) {
      showToast(e.message || '操作失败', 'error');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>积分商城管理</Typography>
            <Typography variant="body2" color="text.secondary">
              管理奖品信息和用户兑换记录
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<Plus size={16} />}
            onClick={openCreate}
            sx={{ borderRadius: 2 }}
          >
            新增奖品
          </Button>
        </Box>

        {/* Tabs */}
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab label={`奖品列表 (${prizeTotal})`} />
          <Tab label={`兑换记录 (${recordTotal})`} />
        </Tabs>

        {/* === Prizes Tab === */}
        {tab === 0 && (
          <>
            {/* Filters */}
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                size="small"
                placeholder="搜索奖品名称..."
                value={searchKeyword}
                onChange={e => { setSearchKeyword(e.target.value); setPrizePage(1); }}
                sx={{ minWidth: 200 }}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment>,
                }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>分类</InputLabel>
                <Select
                  value={filterCategory}
                  label="分类"
                  onChange={e => { setFilterCategory(e.target.value); setPrizePage(1); }}
                >
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="physical">实物</MenuItem>
                  <MenuItem value="virtual">虚拟</MenuItem>
                  <MenuItem value="voucher">兑换券</MenuItem>
                  <MenuItem value="other">其他</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>状态</InputLabel>
                <Select
                  value={filterStatus}
                  label="状态"
                  onChange={e => { setFilterStatus(e.target.value); setPrizePage(1); }}
                >
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="active">上架</MenuItem>
                  <MenuItem value="inactive">下架</MenuItem>
                </Select>
              </FormControl>
              <Button
                size="small"
                variant="outlined"
                startIcon={<RefreshCw size={14} />}
                onClick={loadPrizes}
              >
                刷新
              </Button>
            </Box>

            {/* Table */}
            <TableContainer component={Card} sx={{ borderRadius: 3 }}>
              {prizeLoading ? (
                <Box sx={{ p: 4 }}><LinearProgress /></Box>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>图标</TableCell>
                      <TableCell>奖品名称</TableCell>
                      <TableCell>分类</TableCell>
                      <TableCell>所需积分</TableCell>
                      <TableCell>库存</TableCell>
                      <TableCell>已兑换</TableCell>
                      <TableCell>状态</TableCell>
                      <TableCell>排序</TableCell>
                      <TableCell align="right">操作</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {prizes.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                          <Typography variant="body2" color="text.secondary">暂无奖品数据</Typography>
                        </TableCell>
                      </TableRow>
                    ) : prizes.map((p) => {
                      const cat = categoryConfig[p.category] || categoryConfig.other;
                      return (
                        <TableRow key={p.id} hover>
                          <TableCell>
                            <Typography fontSize={24}>{p.emoji || '🎁'}</Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={500}>{p.name}</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {p.description}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              icon={cat.icon}
                              label={cat.label}
                              size="small"
                              color={cat.color as any}
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Zap size={14} color="#f59e0b" />
                              <Typography variant="body2" fontWeight={600} color="#f59e0b">
                                {p.points_required}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">
                              {p.stock === 0 ? '无限' : Math.max(0, p.stock - p.exchanged_count)}
                              {p.stock > 0 && <Typography component="span" variant="caption" color="text.secondary"> / {p.stock}</Typography>}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{p.exchanged_count}</Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={p.status === 'active' ? '上架' : '下架'}
                              size="small"
                              color={p.status === 'active' ? 'success' : 'default'}
                              variant="filled"
                              sx={{ fontSize: 11, height: 22 }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{p.sort_order}</Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Tooltip title="编辑">
                              <IconButton size="small" onClick={() => openEdit(p)}>
                                <Edit size={15} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="删除">
                              <IconButton size="small" color="error" onClick={() => {
                                setDeleteTarget(p);
                                setDeleteOpen(true);
                              }}>
                                <Trash2 size={15} />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
              <TablePagination
                component="div"
                count={prizeTotal}
                page={prizePage - 1}
                onPageChange={(_, p) => setPrizePage(p + 1)}
                rowsPerPage={10}
                rowsPerPageOptions={[10]}
                labelRowsPerPage="每页"
              />
            </TableContainer>
          </>
        )}

        {/* === Exchange Records Tab === */}
        {tab === 1 && (
          <>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                size="small"
                placeholder="搜索奖品名称..."
                value={recordKeyword}
                onChange={e => { setRecordKeyword(e.target.value); setRecordPage(1); }}
                sx={{ minWidth: 200 }}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment>,
                }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>状态</InputLabel>
                <Select
                  value={recordStatusFilter}
                  label="状态"
                  onChange={e => { setRecordStatusFilter(e.target.value); setRecordPage(1); }}
                >
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="completed">已完成</MenuItem>
                  <MenuItem value="cancelled">已取消</MenuItem>
                </Select>
              </FormControl>
              <Button
                size="small"
                variant="outlined"
                startIcon={<RefreshCw size={14} />}
                onClick={loadRecords}
              >
                刷新
              </Button>
            </Box>

            <TableContainer component={Card} sx={{ borderRadius: 3 }}>
              {recordLoading ? (
                <Box sx={{ p: 4 }}><LinearProgress /></Box>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>用户</TableCell>
                      <TableCell>奖品</TableCell>
                      <TableCell>花费积分</TableCell>
                      <TableCell>状态</TableCell>
                      <TableCell>兑换时间</TableCell>
                      <TableCell align="right">操作</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {records.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                          <Typography variant="body2" color="text.secondary">暂无兑换记录</Typography>
                        </TableCell>
                      </TableRow>
                    ) : records.map((r) => {
                      const st = exchangeStatusConfig[r.status] || { label: r.status, color: 'default' as any };
                      return (
                        <TableRow key={r.id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={500}>{r.username || '未知用户'}</Typography>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography fontSize={18}>{r.prize_emoji || '🎁'}</Typography>
                              <Typography variant="body2">{r.prize_name}</Typography>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Zap size={14} color="#f59e0b" />
                              <Typography variant="body2" fontWeight={600} color="#f59e0b">
                                {r.points_spent}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={st.label}
                              size="small"
                              color={st.color}
                              variant="filled"
                              sx={{ fontSize: 11, height: 22 }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" color="text.secondary" fontSize={12}>
                              {(() => {
                                try { return new Date(r.created_at).toLocaleString('zh-CN'); } catch { return r.created_at; }
                              })()}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => {
                                setEditRecordId(r.id);
                                setEditRecordStatus(r.status);
                                setRecordEditOpen(true);
                              }}
                              startIcon={<Edit size={13} />}
                              sx={{ fontSize: 11 }}
                            >
                              状态
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
              <TablePagination
                component="div"
                count={recordTotal}
                page={recordPage - 1}
                onPageChange={(_, p) => setRecordPage(p + 1)}
                rowsPerPage={10}
                rowsPerPageOptions={[10]}
                labelRowsPerPage="每页"
              />
            </TableContainer>
          </>
        )}

        {/* ========== Create/Edit Dialog ========== */}
        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle>
            {editingId ? '编辑奖品' : '新增奖品'}
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField
                  label="图标 Emoji"
                  value={formData.emoji}
                  onChange={e => setFormData({ ...formData, emoji: e.target.value })}
                  sx={{ width: 120 }}
                  size="small"
                />
                <TextField
                  label="奖品名称"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  fullWidth
                  size="small"
                  required
                />
              </Box>
              <TextField
                label="描述"
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                multiline
                rows={2}
                size="small"
              />
              <TextField
                label="图片URL"
                value={formData.image}
                onChange={e => setFormData({ ...formData, image: e.target.value })}
                size="small"
                placeholder="可选，奖品图片链接"
              />
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField
                  label="所需积分"
                  type="number"
                  value={formData.points_required}
                  onChange={e => setFormData({ ...formData, points_required: Math.max(1, Number(e.target.value)) })}
                  size="small"
                  sx={{ flex: 1 }}
                />
                <TextField
                  label="库存 (0=无限)"
                  type="number"
                  value={formData.stock}
                  onChange={e => setFormData({ ...formData, stock: Math.max(0, Number(e.target.value)) })}
                  size="small"
                  sx={{ flex: 1 }}
                />
                <TextField
                  label="排序"
                  type="number"
                  value={formData.sort_order}
                  onChange={e => setFormData({ ...formData, sort_order: Number(e.target.value) })}
                  size="small"
                  sx={{ flex: 1 }}
                />
              </Box>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <FormControl size="small" sx={{ flex: 1 }}>
                  <InputLabel>分类</InputLabel>
                  <Select
                    value={formData.category}
                    label="分类"
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                  >
                    <MenuItem value="physical">实物</MenuItem>
                    <MenuItem value="virtual">虚拟</MenuItem>
                    <MenuItem value="voucher">兑换券</MenuItem>
                    <MenuItem value="other">其他</MenuItem>
                  </Select>
                </FormControl>
                <FormControl size="small" sx={{ flex: 1 }}>
                  <InputLabel>状态</InputLabel>
                  <Select
                    value={formData.status}
                    label="状态"
                    onChange={e => setFormData({ ...formData, status: e.target.value })}
                  >
                    <MenuItem value="active">上架</MenuItem>
                    <MenuItem value="inactive">下架</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setDialogOpen(false)} sx={{ borderRadius: 2 }}>取消</Button>
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={submitting}
              sx={{ borderRadius: 2 }}
            >
              {submitting ? '提交中...' : editingId ? '保存' : '创建'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* ========== Delete Confirm Dialog ========== */}
        <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle>确认删除</DialogTitle>
          <DialogContent>
            <Typography variant="body1">
              确定要删除奖品「{deleteTarget?.name}」吗？此操作不可撤销。
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setDeleteOpen(false)} sx={{ borderRadius: 2 }}>取消</Button>
            <Button variant="contained" color="error" onClick={handleDelete} sx={{ borderRadius: 2 }}>
              确认删除
            </Button>
          </DialogActions>
        </Dialog>

        {/* ========== Edit Record Status Dialog ========== */}
        <Dialog open={recordEditOpen} onClose={() => setRecordEditOpen(false)} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle>修改兑换状态</DialogTitle>
          <DialogContent>
            <FormControl size="small" fullWidth sx={{ mt: 1 }}>
              <InputLabel>状态</InputLabel>
              <Select
                value={editRecordStatus}
                label="状态"
                onChange={e => setEditRecordStatus(e.target.value)}
              >
                <MenuItem value="completed">已完成</MenuItem>
                <MenuItem value="cancelled">已取消</MenuItem>
              </Select>
            </FormControl>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setRecordEditOpen(false)} sx={{ borderRadius: 2 }}>取消</Button>
            <Button variant="contained" onClick={handleRecordStatus} sx={{ borderRadius: 2 }}>
              保存
            </Button>
          </DialogActions>
        </Dialog>

        {/* Toast (simple) */}
        {toast.open && (
          <Box
            sx={{
              position: 'fixed', top: 80, right: 24, zIndex: 9999,
              bgcolor: toast.severity === 'success' ? 'success.main' : toast.severity === 'error' ? 'error.main' : 'info.main',
              color: '#fff', px: 3, py: 1.5, borderRadius: 2, boxShadow: 8,
            }}
            onClick={() => setToast({ ...toast, open: false })}
          >
            <Typography variant="body2" fontWeight={500}>{toast.message}</Typography>
          </Box>
        )}
      </Stack>
    </motion.div>
  );
}
