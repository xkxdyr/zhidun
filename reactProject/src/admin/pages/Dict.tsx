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

export default function Dict() {
  const [dict, setDict] = useState<DictItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<DictItem | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });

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

  const handleDelete = (item: DictItem) => {
    setSelected(item);
    setDeleteOpen(true);
  };

  const confirmDelete = () => {
    if (!selected) return;
    setDict(dict.filter(d => d.id !== selected.id));
    showToast(`已删除字典项：${selected.label}`, 'success');
    setDeleteOpen(false);
    setSelected(null);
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
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => setAddOpen(true)}>新增字典项</Button>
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
                            <IconButton size="small" sx={{ color: 'warning.main' }} onClick={() => { setSelected(item); setEditOpen(true); }}>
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
                <Select defaultValue="" label="所属分类">
                  {categories.map(cat => (
                    <MenuItem key={cat} value={cat}>{cat}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField label="标签名称" fullWidth size="small" />
              <TextField label="值 (value)" fullWidth size="small" />
              <TextField label="描述" fullWidth size="small" multiline rows={2} />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAddOpen(false)}>取消</Button>
            <Button variant="contained" onClick={() => { showToast('字典项添加成功！', 'success'); setAddOpen(false); }}>
              确认添加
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
                  <TextField label="标签名称" fullWidth size="small" defaultValue={selected.label} />
                  <TextField label="值 (value)" fullWidth size="small" defaultValue={selected.value} />
                  <TextField label="描述" fullWidth size="small" multiline rows={2} defaultValue={selected.description} />
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setEditOpen(false)}>取消</Button>
                <Button variant="contained" onClick={() => { showToast('字典项修改已保存！', 'success'); setEditOpen(false); }}>
                  保存修改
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
            <Button variant="contained" color="error" onClick={confirmDelete}>确认删除</Button>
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
