import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  LinearProgress, Paper, Button,
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, IconButton, Tooltip,
} from '@mui/material';
import { Building2, Plus, Trash2, Edit, Users, School } from 'lucide-react';
import { api, endpoints } from '../../shared/services/apiService';
import { useAdminToast, AdminSnackbar, LoadingState, ErrorState } from '../components';

interface CampusItem {
  id: string;
  name: string;
  description: string;
  cover_color: string;
  created_by: string;
  member_count: number;
  status: string;
  created_at: string;
}

const campusColors = ['#4F6EF7', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

export default function CampusManagement() {
  const [data, setData] = useState<CampusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { toast, showToast, hideToast } = useAdminToast();

  // 新建/编辑对话框
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formColor, setFormColor] = useState('#4F6EF7');
  const [formSaving, setFormSaving] = useState(false);

  // 删除确认
  const [deleteTarget, setDeleteTarget] = useState<CampusItem | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get(endpoints.admin.campuses, { params: { page: 1, page_size: 100 } });
      setData(res.data?.list || []);
    } catch {
      setLoadError('校园数据加载失败，请检查网络连接后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = () => {
    setEditingId(null);
    setFormName('');
    setFormDesc('');
    setFormColor('#4F6EF7');
    setFormOpen(true);
  };

  const handleEdit = (item: CampusItem) => {
    setEditingId(item.id);
    setFormName(item.name);
    setFormDesc(item.description);
    setFormColor(item.cover_color);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      showToast('请输入校园名称', 'error');
      return;
    }
    setFormSaving(true);
    try {
      if (editingId) {
        await api.put(endpoints.admin.campusById(editingId), {
          name: formName.trim(),
          description: formDesc.trim(),
          cover_color: formColor,
        });
        showToast('更新成功', 'success');
      } else {
        await api.post(endpoints.admin.campuses, {
          name: formName.trim(),
          description: formDesc.trim(),
          cover_color: formColor,
        });
        showToast('创建成功', 'success');
      }
      setFormOpen(false);
      await fetchData();
    } catch (e: any) {
      showToast(e.message || '操作失败', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(endpoints.admin.campusById(deleteTarget.id));
      showToast('删除成功', 'success');
      setDeleteTarget(null);
      await fetchData();
    } catch (e: any) {
      showToast(e.message || '删除失败', 'error');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>校园管理</Typography>
            <Typography variant="body2" color="text.secondary">
              创建和管理校园组织，用户可加入校园参与排行榜
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<Plus size={16} />}
            onClick={handleCreate}
            sx={{ borderRadius: 2 }}
          >
            新建校园
          </Button>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }, gap: 2 }}>
          <Card variant="outlined">
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: 'primary.light', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <School size={20} color="#fff" />
              </Box>
              <Box>
                <Typography variant="h5" fontWeight={700}>{data.length}</Typography>
                <Typography variant="caption" color="text.secondary">校园总数</Typography>
              </Box>
            </CardContent>
          </Card>
          <Card variant="outlined">
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: 'success.light', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={20} color="#fff" />
              </Box>
              <Box>
                <Typography variant="h5" fontWeight={700}>{data.reduce((s, c) => s + c.member_count, 0)}</Typography>
                <Typography variant="caption" color="text.secondary">总成员数</Typography>
              </Box>
            </CardContent>
          </Card>
          <Card variant="outlined">
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: 'warning.light', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Building2 size={20} color="#fff" />
              </Box>
              <Box>
                <Typography variant="h5" fontWeight={700}>{data.filter(c => c.status === 'active').length}</Typography>
                <Typography variant="caption" color="text.secondary">活跃校园</Typography>
              </Box>
            </CardContent>
          </Card>
        </Box>

        {/* Table */}
        {loading ? (
          <LoadingState variant="linear" text="正在加载校园列表…" minHeight={120} />
        ) : data.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
            <Typography color="text.secondary">暂无校园数据</Typography>
          </Paper>
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>校园名称</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>描述</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="center">成员数</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="center">状态</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>创建时间</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="center">操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map(item => (
                  <TableRow key={item.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Box
                          sx={{
                            width: 32, height: 32, borderRadius: 1.5,
                            bgcolor: item.cover_color || '#4F6EF7',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}
                        >
                          <Building2 size={14} color="#fff" />
                        </Box>
                        <Typography variant="body2" fontWeight={600}>{item.name}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.description || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        icon={<Users size={12} />}
                        label={item.member_count}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        label={item.status === 'active' ? '活跃' : '已关闭'}
                        size="small"
                        color={item.status === 'active' ? 'success' : 'default'}
                        variant="filled"
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary" fontSize={12}>
                        {item.created_at || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Stack direction="row" spacing={0.5} justifyContent="center">
                        <Tooltip title="编辑">
                          <IconButton size="small" onClick={() => handleEdit(item)}>
                            <Edit size={14} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="删除">
                          <IconButton size="small" color="error" onClick={() => setDeleteTarget(item)}>
                            <Trash2 size={14} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
                {data.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      <Box sx={{ py: 4, textAlign: 'center' }}>
                        <Building2 size={36} style={{ color: '#ccc', marginBottom: 8 }} />
                        <Typography color="text.secondary">暂无校园数据，点击"新建校园"添加</Typography>
                      </Box>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* 新建/编辑对话框 */}
        <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle>{editingId ? '编辑校园' : '新建校园'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ mt: 1 }}>
              <TextField
                label="校园名称"
                value={formName}
                onChange={e => setFormName(e.target.value)}
                fullWidth
                placeholder="例如：北京大学"
                required
              />
              <TextField
                label="描述"
                value={formDesc}
                onChange={e => setFormDesc(e.target.value)}
                fullWidth
                multiline
                rows={2}
                placeholder="例如：北京大学反诈先锋队"
              />
              <Box>
                <Typography variant="body2" color="text.secondary" mb={1}>主题颜色</Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {campusColors.map(c => (
                    <Box
                      key={c}
                      onClick={() => setFormColor(c)}
                      sx={{
                        width: 32, height: 32, borderRadius: 1.5, bgcolor: c,
                        cursor: 'pointer', border: formColor === c ? '3px solid #000' : '3px solid transparent',
                        transition: 'all 0.15s',
                        '&:hover': { transform: 'scale(1.1)' },
                      }}
                    />
                  ))}
                </Stack>
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setFormOpen(false)}>取消</Button>
            <Button variant="contained" onClick={handleSave} disabled={formSaving}>
              {formSaving ? '保存中...' : '保存'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* 删除确认 */}
        <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} PaperProps={{ sx: { borderRadius: 3 } }}>
          <DialogTitle>确认删除</DialogTitle>
          <DialogContent>
            <Typography>
              确定要删除校园「{deleteTarget?.name}」吗？此操作不可撤销，该校园所有成员将被移出。
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDeleteTarget(null)}>取消</Button>
            <Button variant="contained" color="error" onClick={handleDelete}>确认删除</Button>
          </DialogActions>
        </Dialog>

        {loadError && <ErrorState message={loadError} onRetry={fetchData} />}
        <AdminSnackbar toast={toast} onClose={hideToast} />
      </Stack>
    </motion.div>
  );
}
