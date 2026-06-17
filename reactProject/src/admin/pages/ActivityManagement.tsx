import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, FormControl, InputLabel, Select, MenuItem,
  Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Paper, Tooltip,
  InputAdornment, Alert, AlertTitle, Grid,
} from '@mui/material';
import {
  Search, Plus, Edit, Trash2, Eye, CalendarDays,
  Users, Gift, Timer, Star, Megaphone, MapPin,
  Monitor, Trophy, Ticket, ArrowUpRight,
} from 'lucide-react';
import type { ActivityRecord, ActivityStatus, ActivityType, PaginatedResult } from '../mock/types';
import { getActivities, createActivity, updateActivity, deleteActivity } from '../mock/api';
import { LoadingState, ErrorState } from '../components';

const typeConfig: Record<ActivityType, { icon: React.ReactNode; label: string; color: any }> = {
  online: { icon: <Monitor size={12} />, label: '线上活动', color: 'primary' },
  offline: { icon: <MapPin size={12} />, label: '线下活动', color: 'warning' },
  reward: { icon: <Gift size={12} />, label: '奖励活动', color: 'success' },
  campaign: { icon: <Megaphone size={12} />, label: '专项宣传', color: 'error' },
};

const statusConfig: Record<ActivityStatus, { label: string; color: any }> = {
  draft: { label: '草稿', color: 'default' },
  upcoming: { label: '即将开始', color: 'info' },
  active: { label: '进行中', color: 'success' },
  ended: { label: '已结束', color: 'default' },
  cancelled: { label: '已取消', color: 'error' },
};

interface ActivityFormData {
  name: string;
  type: ActivityType;
  status: ActivityStatus;
  description: string;
  coverColor: string;
  startTime: string;
  endTime: string;
  rewardPoints: number;
  maxParticipants: number;
  rules: string;
  targetAudience: string;
  featured: boolean;
}

const defaultForm: ActivityFormData = {
  name: '',
  type: 'online',
  status: 'draft',
  description: '',
  coverColor: '#4F6EF7',
  startTime: '',
  endTime: '',
  rewardPoints: 0,
  maxParticipants: 0,
  rules: '',
  targetAudience: '全体用户',
  featured: false,
};

export default function ActivityManagement() {
  const [data, setData] = useState<PaginatedResult<ActivityRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');

  // Dialog states
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selected, setSelected] = useState<ActivityRecord | null>(null);
  const [formData, setFormData] = useState<ActivityFormData>(defaultForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const filters: Record<string, any> = {};
    if (filterType) filters.type = filterType;
    if (filterStatus) filters.status = filterStatus;
    if (searchKeyword.trim()) filters.keyword = searchKeyword.trim();
    try {
      const res = await getActivities(page, 10, filters);
      setData(res);
    } catch {
      setLoadError('活动数据加载失败，请检查网络连接后重试');
    }
    setLoading(false);
  }, [page, filterType, filterStatus, searchKeyword]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ========== Dialog Handlers ==========

  const openCreateDialog = () => {
    setFormData(defaultForm);
    setFormErrors({});
    setCreateOpen(true);
  };

  const openEditDialog = (item: ActivityRecord) => {
    setSelected(item);
    setFormData({
      name: item.name,
      type: item.type,
      status: item.status,
      description: item.description,
      coverColor: item.coverColor,
      startTime: item.startTime,
      endTime: item.endTime,
      rewardPoints: item.rewardPoints,
      maxParticipants: item.maxParticipants,
      rules: (item.rules || []).join('\n'),
      targetAudience: item.targetAudience,
      featured: item.featured,
    });
    setFormErrors({});
    setEditOpen(true);
  };

  const openDetailDialog = (item: ActivityRecord) => {
    setSelected(item);
    setDetailOpen(true);
  };

  const openDeleteDialog = (item: ActivityRecord) => {
    setSelected(item);
    setDeleteOpen(true);
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.name.trim()) errors.name = '活动名称不能为空';
    if (!formData.description.trim()) errors.description = '活动描述不能为空';
    if (!formData.startTime) errors.startTime = '开始时间不能为空';
    if (!formData.endTime) errors.endTime = '结束时间不能为空';
    if (formData.startTime && formData.endTime && formData.startTime >= formData.endTime) {
      errors.endTime = '结束时间必须晚于开始时间';
    }
    if (formData.rewardPoints < 0) errors.rewardPoints = '积分不能为负数';
    if (!formData.rules.trim()) errors.rules = '活动规则不能为空';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreate = async () => {
    if (!validateForm()) return;
    setSubmitting(true);
    await createActivity({
      name: formData.name,
      type: formData.type,
      status: formData.status,
      description: formData.description,
      coverColor: formData.coverColor,
      startTime: formData.startTime,
      endTime: formData.endTime,
      rewardPoints: formData.rewardPoints,
      maxParticipants: formData.maxParticipants,
      rules: formData.rules.split('\n').filter(r => r.trim()),
      targetAudience: formData.targetAudience,
      createdBy: '管理员',
      featured: formData.featured,
    });
    setSubmitting(false);
    setCreateOpen(false);
    loadData();
  };

  const handleEdit = async () => {
    if (!validateForm() || !selected) return;
    setSubmitting(true);
    await updateActivity(selected.id, {
      name: formData.name,
      type: formData.type,
      status: formData.status,
      description: formData.description,
      coverColor: formData.coverColor,
      startTime: formData.startTime,
      endTime: formData.endTime,
      rewardPoints: formData.rewardPoints,
      maxParticipants: formData.maxParticipants,
      rules: formData.rules.split('\n').filter(r => r.trim()),
      targetAudience: formData.targetAudience,
      featured: formData.featured,
    });
    setSubmitting(false);
    setEditOpen(false);
    setSelected(null);
    loadData();
  };

  const handleDelete = async () => {
    if (!selected) return;
    await deleteActivity(selected.id);
    setDeleteOpen(false);
    setSelected(null);
    loadData();
  };

  const renderForm = () => (
    <Stack spacing={2.5}>
      <TextField
        label="活动名称"
        fullWidth
        value={formData.name}
        onChange={e => setFormData(f => ({ ...f, name: e.target.value }))}
        error={!!formErrors.name}
        helperText={formErrors.name}
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormControl fullWidth>
            <InputLabel>活动类型</InputLabel>
            <Select
              value={formData.type}
              label="活动类型"
              onChange={e => setFormData(f => ({ ...f, type: e.target.value as ActivityType }))}
            >
              <MenuItem value="online">线上活动</MenuItem>
              <MenuItem value="offline">线下活动</MenuItem>
              <MenuItem value="reward">奖励活动</MenuItem>
              <MenuItem value="campaign">专项宣传</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormControl fullWidth>
            <InputLabel>活动状态</InputLabel>
            <Select
              value={formData.status}
              label="活动状态"
              onChange={e => setFormData(f => ({ ...f, status: e.target.value as ActivityStatus }))}
            >
              <MenuItem value="draft">草稿</MenuItem>
              <MenuItem value="upcoming">即将开始</MenuItem>
              <MenuItem value="active">进行中</MenuItem>
              <MenuItem value="ended">已结束</MenuItem>
              <MenuItem value="cancelled">已取消</MenuItem>
            </Select>
          </FormControl>
        </Grid>
      </Grid>
      <TextField
        label="活动描述"
        fullWidth
        multiline
        rows={3}
        value={formData.description}
        onChange={e => setFormData(f => ({ ...f, description: e.target.value }))}
        error={!!formErrors.description}
        helperText={formErrors.description}
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="开始时间"
            type="datetime-local"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={formData.startTime}
            onChange={e => setFormData(f => ({ ...f, startTime: e.target.value }))}
            error={!!formErrors.startTime}
            helperText={formErrors.startTime}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="结束时间"
            type="datetime-local"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={formData.endTime}
            onChange={e => setFormData(f => ({ ...f, endTime: e.target.value }))}
            error={!!formErrors.endTime}
            helperText={formErrors.endTime}
          />
        </Grid>
      </Grid>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="奖励积分"
            type="number"
            fullWidth
            value={formData.rewardPoints}
            onChange={e => setFormData(f => ({ ...f, rewardPoints: Math.max(0, Number(e.target.value)) }))}
            error={!!formErrors.rewardPoints}
            helperText={formErrors.rewardPoints}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="参与上限(0不限)"
            type="number"
            fullWidth
            value={formData.maxParticipants}
            onChange={e => setFormData(f => ({ ...f, maxParticipants: Math.max(0, Number(e.target.value)) }))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="目标受众"
            fullWidth
            value={formData.targetAudience}
            onChange={e => setFormData(f => ({ ...f, targetAudience: e.target.value }))}
          />
        </Grid>
      </Grid>
      <TextField
        label="活动规则(每行一条)"
        fullWidth
        multiline
        rows={4}
        value={formData.rules}
        onChange={e => setFormData(f => ({ ...f, rules: e.target.value }))}
        error={!!formErrors.rules}
        helperText={formErrors.rules || '每行输入一条规则'}
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="主题色"
            type="color"
            fullWidth
            value={formData.coverColor}
            onChange={e => setFormData(f => ({ ...f, coverColor: e.target.value }))}
            sx={{ '& input': { height: 40 } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormControl fullWidth>
            <InputLabel>是否精选</InputLabel>
            <Select
              value={formData.featured ? 'true' : 'false'}
              label="是否精选"
              onChange={e => setFormData(f => ({ ...f, featured: e.target.value === 'true' }))}
            >
              <MenuItem value="true">是</MenuItem>
              <MenuItem value="false">否</MenuItem>
            </Select>
          </FormControl>
        </Grid>
      </Grid>
    </Stack>
  );

  // ========== Stats calc ==========
  const stats = data ? {
    total: data.total,
    active: data.list.filter(i => i.status === 'active').length,
    participants: data.list.reduce((s, i) => s + i.currentParticipants, 0),
    upcoming: data.list.filter(i => i.status === 'upcoming').length,
  } : null;

  if (loading && !data) return <LoadingState variant="circular" text="正在加载活动列表…" />;
  if (loadError) return <ErrorState message={loadError} onRetry={loadData} />;
  if (!data) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>活动管理</Typography>
            <Typography variant="body2" color="text.secondary">
              管理平台活动的创建、编辑、上下线，支持线上线下多种活动类型
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<Plus size={16} />}
            onClick={openCreateDialog}
          >
            创建活动
          </Button>
        </Box>

        {/* Stats Cards */}
        {stats && (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
            {[
              { label: '活动总数', value: stats.total, icon: CalendarDays, color: '#4F6EF7' },
              { label: '进行中', value: stats.active, icon: Timer, color: '#10b981' },
              { label: '总参与人次', value: stats.participants.toLocaleString(), icon: Users, color: '#f59e0b' },
              { label: '即将开始', value: stats.upcoming, icon: Star, color: '#8b5cf6' },
            ].map((s, i) => {
              const Icon = s.icon;
              return (
                <Card key={i} variant="outlined">
                  <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography variant="caption" color="text.secondary">{s.label}</Typography>
                      <Icon size={16} color={s.color} />
                    </Stack>
                    <Typography variant="h5" fontWeight={700} mt={0.5}>{s.value}</Typography>
                  </CardContent>
                </Card>
              );
            })}
          </Box>
        )}

        {/* Filters */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 1.5 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
              <TextField
                size="small"
                placeholder="搜索活动名称..."
                value={searchKeyword}
                onChange={e => { setSearchKeyword(e.target.value); setPage(1); }}
                sx={{ flex: 1, maxWidth: 320 }}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
                }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>类型</InputLabel>
                <Select
                  value={filterType}
                  onChange={e => { setFilterType(e.target.value); setPage(1); }}
                  label="类型"
                >
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="online">线上活动</MenuItem>
                  <MenuItem value="offline">线下活动</MenuItem>
                  <MenuItem value="reward">奖励活动</MenuItem>
                  <MenuItem value="campaign">专项宣传</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>状态</InputLabel>
                <Select
                  value={filterStatus}
                  onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
                  label="状态"
                >
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="draft">草稿</MenuItem>
                  <MenuItem value="upcoming">即将开始</MenuItem>
                  <MenuItem value="active">进行中</MenuItem>
                  <MenuItem value="ended">已结束</MenuItem>
                  <MenuItem value="cancelled">已取消</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          </CardContent>
        </Card>

        {/* Activity Cards Grid */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 2 }}>
          {data?.list.map((item, i) => {
            const tCfg = typeConfig[item.type];
            const sCfg = statusConfig[item.status];
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Card
                  variant="outlined"
                  sx={{
                    '&:hover': { borderColor: 'primary.main', boxShadow: 2 },
                    height: '100%', display: 'flex', flexDirection: 'column',
                  }}
                >
                  {/* Cover */}
                  <Box
                    sx={{
                      height: 100, bgcolor: item.coverColor,
                      display: 'flex', alignItems: 'flex-end', p: 2,
                      position: 'relative', overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        position: 'absolute', top: -20, right: -20,
                        width: 100, height: 100, borderRadius: '50%',
                        bgcolor: 'rgba(255,255,255,0.15)',
                      }}
                    />
                    <Box
                      sx={{
                        position: 'absolute', top: 10, right: -10,
                        width: 60, height: 60, borderRadius: '50%',
                        bgcolor: 'rgba(255,255,255,0.1)',
                      }}
                    />
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ position: 'relative', zIndex: 1 }}>
                      <Typography variant="h6" fontWeight={700} color="#fff">
                        {item.name}
                      </Typography>
                      {item.featured && (
                        <Chip
                          icon={<Star size={10} />}
                          label="精选"
                          size="small"
                          sx={{ height: 20, fontSize: 10, bgcolor: 'rgba(255,255,255,0.3)', color: '#fff', fontWeight: 600 }}
                        />
                      )}
                    </Stack>
                  </Box>

                  <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <Stack direction="row" spacing={0.5} mb={1}>
                      <Chip
                        icon={tCfg.icon}
                        label={tCfg.label}
                        size="small"
                        color={tCfg.color}
                        sx={{ height: 22, fontSize: 11 }}
                      />
                      <Chip
                        label={sCfg.label}
                        size="small"
                        color={sCfg.color}
                        variant="outlined"
                        sx={{ height: 22, fontSize: 11 }}
                      />
                    </Stack>

                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, flex: 1 }}>
                      {item.description.length > 80 ? item.description.slice(0, 80) + '...' : item.description}
                    </Typography>

                    <Stack spacing={0.8} mb={1.5}>
                      <Stack direction="row" spacing={3}>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <CalendarDays size={12} color="#999" />
                          <Typography variant="caption" color="text.secondary">
                            {item.startTime} ~ {item.endTime}
                          </Typography>
                        </Stack>
                      </Stack>
                      <Stack direction="row" spacing={3}>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Gift size={12} color="#f59e0b" />
                          <Typography variant="caption" fontWeight={600}>
                            {item.rewardPoints} 积分
                          </Typography>
                        </Stack>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Users size={12} color="#4F6EF7" />
                          <Typography variant="caption" color="text.secondary">
                            {item.currentParticipants.toLocaleString()}
                            {item.maxParticipants > 0 ? ` / ${item.maxParticipants.toLocaleString()}` : ' 人参与'}
                          </Typography>
                        </Stack>
                      </Stack>
                    </Stack>

                    {/* Actions */}
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end" sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 1 }}>
                      <Tooltip title="查看详情">
                        <IconButton size="small" onClick={() => openDetailDialog(item)}>
                          <Eye size={14} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="编辑">
                        <IconButton size="small" onClick={() => openEditDialog(item)}>
                          <Edit size={14} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="删除">
                        <IconButton size="small" color="error" onClick={() => openDeleteDialog(item)}>
                          <Trash2 size={14} />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </Box>

        {/* Pagination */}
        {data && (
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Button size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</Button>
              <Typography variant="body2" color="text.secondary">{page} / {Math.ceil(data.total / 10)}</Typography>
              <Button size="small" disabled={page >= Math.ceil(data.total / 10)} onClick={() => setPage(p => p + 1)}>下一页</Button>
            </Stack>
          </Box>
        )}

        {/* ==================== DIALOGS ==================== */}

        {/* Create Dialog */}
        <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="md" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>
            创建新活动
            <Typography variant="caption" display="block" color="text.secondary" fontWeight={400}>
              填写活动信息后点击保存
            </Typography>
          </DialogTitle>
          <DialogContent dividers>
            {renderForm()}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setCreateOpen(false)} disabled={submitting}>取消</Button>
            <Button
              variant="contained"
              startIcon={submitting ? undefined : <Plus size={14} />}
              onClick={handleCreate}
              disabled={submitting}
            >
              {submitting ? '创建中...' : '创建活动'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={editOpen} onClose={() => { setEditOpen(false); setSelected(null); }} maxWidth="md" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>
            编辑活动
            <Typography variant="caption" display="block" color="text.secondary" fontWeight={400}>
              修改活动信息
            </Typography>
          </DialogTitle>
          <DialogContent dividers>
            {renderForm()}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => { setEditOpen(false); setSelected(null); }} disabled={submitting}>取消</Button>
            <Button
              variant="contained"
              onClick={handleEdit}
              disabled={submitting}
            >
              {submitting ? '保存中...' : '保存修改'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Detail Dialog */}
        <Dialog open={detailOpen} onClose={() => { setDetailOpen(false); setSelected(null); }} maxWidth="md" fullWidth>
          {selected && (
            <>
              <DialogTitle>
                <Stack direction="row" spacing={2} alignItems="center">
                  <Box sx={{ width: 48, height: 48, borderRadius: 2, bgcolor: selected.coverColor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {selected.type === 'online' ? <Monitor size={20} color="#fff" /> :
                     selected.type === 'offline' ? <MapPin size={20} color="#fff" /> :
                     selected.type === 'reward' ? <Gift size={20} color="#fff" /> :
                     <Megaphone size={20} color="#fff" />}
                  </Box>
                  <Box>
                    <Typography variant="h6">{selected.name}</Typography>
                    <Stack direction="row" spacing={0.5}>
                      <Chip
                        icon={typeConfig[selected.type].icon}
                        label={typeConfig[selected.type].label}
                        size="small"
                        color={typeConfig[selected.type].color}
                        sx={{ height: 20, fontSize: 10 }}
                      />
                      <Chip
                        label={statusConfig[selected.status].label}
                        size="small"
                        color={statusConfig[selected.status].color}
                        variant="outlined"
                        sx={{ height: 20, fontSize: 10 }}
                      />
                      {selected.featured && (
                        <Chip
                          icon={<Star size={10} />}
                          label="精选"
                          size="small"
                          sx={{ height: 20, fontSize: 10, bgcolor: '#f59e0b', color: '#fff' }}
                        />
                      )}
                    </Stack>
                  </Box>
                </Stack>
              </DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2.5}>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>活动描述</Typography>
                    <Typography variant="body2" color="text.secondary">{selected.description}</Typography>
                  </Box>

                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center" mb={0.5}>
                        <CalendarDays size={14} color="#4F6EF7" />
                        <Typography variant="caption" color="text.secondary">开始时间</Typography>
                      </Stack>
                      <Typography variant="body2" fontWeight={600}>{selected.startTime}</Typography>
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center" mb={0.5}>
                        <Timer size={14} color="#ef4444" />
                        <Typography variant="caption" color="text.secondary">结束时间</Typography>
                      </Stack>
                      <Typography variant="body2" fontWeight={600}>{selected.endTime}</Typography>
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center" mb={0.5}>
                        <Ticket size={14} color="#f59e0b" />
                        <Typography variant="caption" color="text.secondary">奖励积分</Typography>
                      </Stack>
                      <Typography variant="body2" fontWeight={600} color="warning.main">{selected.rewardPoints}</Typography>
                    </Paper>
                  </Box>

                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2 }}>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Stack direction="row" spacing={0.5} alignItems="center" mb={1}>
                        <Users size={14} color="#4F6EF7" />
                        <Typography variant="subtitle2" fontWeight={600}>参与情况</Typography>
                      </Stack>
                      <Typography variant="body2">
                        当前参与: <strong>{selected.currentParticipants.toLocaleString()}</strong>
                        {selected.maxParticipants > 0 && ` (上限: ${selected.maxParticipants.toLocaleString()})`}
                      </Typography>
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Stack direction="row" spacing={0.5} alignItems="center" mb={1}>
                        <ArrowUpRight size={14} color="#10b981" />
                        <Typography variant="subtitle2" fontWeight={600}>目标受众</Typography>
                      </Stack>
                      <Typography variant="body2">{selected.targetAudience}</Typography>
                    </Paper>
                  </Box>

                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>活动规则</Typography>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                      <Stack spacing={0.5}>
                        {selected.rules.map((rule, idx) => (
                          <Stack key={idx} direction="row" spacing={1} alignItems="flex-start">
                            <Typography variant="body2" color="primary.main" fontWeight={700} sx={{ minWidth: 20 }}>
                              {idx + 1}.
                            </Typography>
                            <Typography variant="body2">{rule}</Typography>
                          </Stack>
                        ))}
                      </Stack>
                    </Paper>
                  </Box>

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
                    <Typography variant="caption" color="text.secondary">创建人: {selected.createdBy}</Typography>
                    <Typography variant="caption" color="text.secondary">创建时间: {selected.createdAt}</Typography>
                    <Typography variant="caption" color="text.secondary">更新时间: {selected.updatedAt}</Typography>
                  </Box>
                </Stack>
              </DialogContent>
              <DialogActions sx={{ px: 3, py: 1.5 }}>
                <Button onClick={() => { setDetailOpen(false); setSelected(null); }}>关闭</Button>
                <Button
                  variant="contained"
                  onClick={() => { setDetailOpen(false); openEditDialog(selected); }}
                >
                  编辑活动
                </Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* Delete Confirm Dialog */}
        <Dialog open={deleteOpen} onClose={() => { setDeleteOpen(false); setSelected(null); }} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>确认删除</DialogTitle>
          <DialogContent>
            <Alert severity="warning" sx={{ mb: 2 }}>
              <AlertTitle>警告</AlertTitle>
              此操作不可恢复！删除后将无法找回活动数据。
            </Alert>
            {selected && (
              <Typography variant="body2">
                确定要删除活动 <strong>"{selected.name}"</strong> 吗？
              </Typography>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => { setDeleteOpen(false); setSelected(null); }}>取消</Button>
            <Button variant="contained" color="error" onClick={handleDelete}>
              确认删除
            </Button>
          </DialogActions>
        </Dialog>
      </Stack>
    </motion.div>
  );
}
