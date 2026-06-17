import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, Tabs, Tab, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, FormControl, InputLabel, Select, MenuItem, Snackbar, Alert,
  CircularProgress,
} from '@mui/material';
import { Plus, Edit2, Trash2, Shield, AlertTriangle, Phone, Tag, FileText, Globe, Ban, Database } from 'lucide-react';
import { api, endpoints } from '../../shared/services/apiService';

interface DictItem {
  id: string;
  category: string;
  label: string;
  value: string;
  description: string;
  color?: string;
  sort_order?: number;
}

const categoryIcons: Record<string, React.ComponentType<any>> = {
  '风险等级': Shield,
  '举报类型': AlertTriangle,
  '举报状态': FileText,
  '黑名单类型': Ban,
  '积分类型': Tag,
  '模型状态': Globe,
  '情感标签': Database,
};

const presetCategories = ['风险等级', '举报类型', '举报状态', '黑名单类型', '积分类型', '模型状态', '情感标签'];

export default function Dict() {
  const [dict, setDict] = useState<DictItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<DictItem | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });

  // 新增表单
  const [addCategory, setAddCategory] = useState('');
  const [addLabel, setAddLabel] = useState('');
  const [addValue, setAddValue] = useState('');
  const [addDescription, setAddDescription] = useState('');

  // 编辑表单
  const [editCategory, setEditCategory] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editValue, setEditValue] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const fetchDict = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(endpoints.admin.dict);
      const data = res.data;
      const items = (Array.isArray(data) ? data : []).map((d: any) => ({
        id: d.id,
        category: d.category || '',
        label: d.label || '',
        value: d.value || '',
        description: d.description || '',
        color: d.color || undefined,
        sort_order: d.sort_order ?? 0,
      }));
      setDict(items);
    } catch (e) {
      console.error('Failed to fetch dict:', e);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchDict(); }, [fetchDict]);

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  // ---- 新增 ----
  const openAddDialog = () => {
    setAddCategory('');
    setAddLabel('');
    setAddValue('');
    setAddDescription('');
    setAddOpen(true);
  };

  const handleAdd = async () => {
    if (!addCategory || !addLabel || !addValue) {
      showToast('请填写所属分类、标签名称和值', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(endpoints.admin.dict, {
        category: addCategory,
        label: addLabel,
        value: addValue,
        description: addDescription,
      });
      showToast('字典项添加成功！', 'success');
      setAddOpen(false);
      fetchDict();
    } catch (e: any) {
      showToast(e.message || '添加失败', 'error');
    }
    setSubmitting(false);
  };

  // ---- 编辑 ----
  const openEditDialog = (item: DictItem) => {
    setSelected(item);
    setEditCategory(item.category);
    setEditLabel(item.label);
    setEditValue(item.value);
    setEditDescription(item.description);
    setEditOpen(true);
  };

  const handleEdit = async () => {
    if (!selected || !editCategory || !editLabel || !editValue) {
      showToast('请填写所属分类、标签名称和值', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await api.put(endpoints.admin.dictById(selected.id), {
        category: editCategory,
        label: editLabel,
        value: editValue,
        description: editDescription,
      });
      showToast('字典项修改已保存！', 'success');
      setEditOpen(false);
      setSelected(null);
      fetchDict();
    } catch (e: any) {
      showToast(e.message || '修改失败', 'error');
    }
    setSubmitting(false);
  };

  // ---- 删除 ----
  const handleDelete = (item: DictItem) => {
    setSelected(item);
    setDeleteOpen(true);
  };

  const confirmDelete = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await api.delete(endpoints.admin.dictById(selected.id));
      showToast(`已删除字典项：${selected.label}`, 'success');
      setDeleteOpen(false);
      setSelected(null);
      fetchDict();
    } catch (e: any) {
      showToast(e.message || '删除失败', 'error');
    }
    setSubmitting(false);
  };

  const categories = Array.from(new Set(dict.map(d => d.category)));

  const filtered = activeTab === 0
    ? dict
    : dict.filter(d => d.category === categories[activeTab - 1]);

  const grouped = filtered.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, DictItem[]>);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>数据字典</Typography>
            <Typography variant="body2" color="text.secondary">
              系统枚举值、状态码、分类标签的集中管理
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={openAddDialog}>新增字典项</Button>
        </Box>

        {/* Category Tabs */}
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label={`全部 (${dict.length})`} />
          {categories.map(cat => (
            <Tab key={cat} label={`${cat} (${dict.filter(d => d.category === cat).length})`} />
          ))}
        </Tabs>

        {/* Grouped Cards */}
        <Stack spacing={3}>
          {Object.entries(grouped).map(([category, items], ci) => {
            const CatIcon = categoryIcons[category];
            return (
              <motion.div key={category} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: ci * 0.05 }}>
                <Card variant="outlined">
                  <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                    <Stack direction="row" spacing={1} alignItems="center" mb={2}>
                      {CatIcon && <CatIcon size={16} stroke="#4F6EF7" />}
                      <Typography variant="subtitle1" fontWeight={700}>{category}</Typography>
                      <Chip label={`${items.length} 项`} size="small" />
                    </Stack>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, gap: 1.5 }}>
                      {items.map(item => (
                        <Box
                          key={item.id}
                          sx={{
                            p: 1.5, borderRadius: 1.5,
                            bgcolor: 'grey.50',
                            border: '1px solid',
                            borderColor: 'divider',
                            display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
                          }}
                        >
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Stack direction="row" spacing={1} alignItems="center">
                              {item.color && (
                                <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: item.color, flexShrink: 0 }} />
                              )}
                              <Typography variant="body2" fontWeight={600} noWrap>{item.label}</Typography>
                            </Stack>
                            <Typography variant="caption" color="text.secondary">Value: {item.value}</Typography>
                            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.2 }}>{item.description}</Typography>
                          </Box>
                          <Stack direction="row" spacing={0.5} flexShrink={0}>
                            <IconButton size="small" sx={{ color: 'warning.main' }} onClick={() => openEditDialog(item)}>
                              <Edit2 size={12} />
                            </IconButton>
                            <IconButton size="small" sx={{ color: 'error.main' }} onClick={() => handleDelete(item)}>
                              <Trash2 size={12} />
                            </IconButton>
                          </Stack>
                        </Box>
                      ))}
                    </Box>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </Stack>

        {/* Add Dialog */}
        <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>新增字典项</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <FormControl fullWidth size="small">
                <InputLabel>所属分类</InputLabel>
                <Select value={addCategory} label="所属分类" onChange={e => setAddCategory(e.target.value)}>
                  {presetCategories.map(cat => (
                    <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField label="标签名称" fullWidth size="small" value={addLabel} onChange={e => setAddLabel(e.target.value)} />
              <TextField label="值 (value)" fullWidth size="small" value={addValue} onChange={e => setAddValue(e.target.value)} />
              <TextField label="描述" fullWidth size="small" multiline rows={2} value={addDescription} onChange={e => setAddDescription(e.target.value)} />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddOpen(false)}>取消</Button>
            <Button variant="contained" onClick={handleAdd} disabled={submitting}>
              {submitting ? <CircularProgress size={20} /> : '确认添加'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="xs" fullWidth>
          {selected && (
            <>
              <DialogTitle sx={{ fontWeight: 700 }}>编辑字典项</DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2}>
                  <FormControl fullWidth size="small">
                    <InputLabel>所属分类</InputLabel>
                    <Select value={editCategory} label="所属分类" onChange={e => setEditCategory(e.target.value)}>
                      {presetCategories.map(cat => (
                        <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField label="标签名称" fullWidth size="small" value={editLabel} onChange={e => setEditLabel(e.target.value)} />
                  <TextField label="值 (value)" fullWidth size="small" value={editValue} onChange={e => setEditValue(e.target.value)} />
                  <TextField label="描述" fullWidth size="small" multiline rows={2} value={editDescription} onChange={e => setEditDescription(e.target.value)} />
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setEditOpen(false)}>取消</Button>
                <Button variant="contained" onClick={handleEdit} disabled={submitting}>
                  {submitting ? <CircularProgress size={20} /> : '保存修改'}
                </Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* Delete Confirm Dialog */}
        <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>确认删除</DialogTitle>
          <DialogContent>
            {selected && (
              <Typography variant="body2">
                确定要删除字典项 <strong>"{selected.label}"</strong> 吗？此操作不可恢复。
              </Typography>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteOpen(false)}>取消</Button>
            <Button variant="contained" color="error" onClick={confirmDelete} disabled={submitting}>
              {submitting ? <CircularProgress size={20} /> : '确认删除'}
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
