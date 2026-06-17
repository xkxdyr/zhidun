import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment,
  LinearProgress, Paper, Button,
  Dialog, DialogTitle, DialogContent, DialogActions,
  IconButton, Tooltip, MenuItem, Select, FormControl, InputLabel,
} from '@mui/material';
import { Search, Trophy, Award, Star, Shield, BookOpen, Flag, Sprout, Sword, Plus, Edit, Trash2, Gift, Users, HeartHandshake, Megaphone } from 'lucide-react';
import type { BadgeRecord, BadgeDefinition, PaginatedResult } from '../mock/types';
import { getBadgeRecords, getBadgeDefinitions, createBadgeDefinition, updateBadgeDefinition, deleteBadgeDefinition, awardBadge } from '../mock/api';
import { useAdminToast, AdminSnackbar, LoadingState, ErrorState } from '../components';

const badgeMeta: Record<string, { icon: React.ComponentType<any>; color: string; name: string; desc: string }> = {
  first_chat: { icon: Sprout, color: '#10b981', name: '初识守护', desc: '完成第一次对话' },
  first_scenario: { icon: Sword, color: '#4F6EF7', name: '勇闯难关', desc: '完成第一个情景模拟' },
  all_scenarios: { icon: Trophy, color: '#f59e0b', name: '反诈达人', desc: '完成所有情景模拟' },
  first_report: { icon: Flag, color: '#ef4444', name: '举报先锋', desc: '首次提交举报' },
  knowledge_explorer: { icon: BookOpen, color: '#8b5cf6', name: '知识探索者', desc: '浏览5种以上诈骗类型' },
  points_100: { icon: Star, color: '#ec4899', name: '积分新星', desc: '累计获得100积分' },
  points_500: { icon: Shield, color: '#06b6d4', name: '反诈卫士', desc: '累计获得500积分' },
  points_1000: { icon: Award, color: '#f97316', name: '守护英雄', desc: '累计获得1000积分' },
  points_2000: { icon: Award, color: '#6366f1', name: '钻石守护', desc: '累计获得2000积分' },
  streak_30: { icon: Award, color: '#84cc16', name: '全勤标兵', desc: '连续30天登录学习' },
  streak_100: { icon: Award, color: '#dc2626', name: '百日坚持', desc: '连续100天登录学习' },
  leaderboard_top10: { icon: Award, color: '#f43f5e', name: '反诈之王', desc: '进入积分排行榜前10名' },
  invite_5: { icon: HeartHandshake, color: '#14b8a6', name: '防诈使者', desc: '成功邀请5位好友' },
  invite_20: { icon: Megaphone, color: '#a855f7', name: '反诈传播大使', desc: '成功邀请20位好友' },
};

const conditionTypes = [
  { value: 'first_chat', label: '首次对话' },
  { value: 'first_scenario', label: '首次情景模拟' },
  { value: 'all_scenarios', label: '完成所有情景模拟' },
  { value: 'first_report', label: '首次举报' },
  { value: 'knowledge_explorer', label: '浏览5种诈骗类型' },
  { value: 'points_100', label: '积分≥100' },
  { value: 'points_500', label: '积分≥500' },
  { value: 'points_1000', label: '积分≥1000' },
  { value: 'points_2000', label: '积分≥2000' },
  { value: 'streak_30', label: '连续签到30天' },
  { value: 'streak_100', label: '连续签到100天' },
  { value: 'leaderboard_top10', label: '排行榜前10' },
  { value: 'invite_5', label: '邀请5位好友' },
  { value: 'invite_20', label: '邀请20位好友' },
];

interface BadgeFormData {
  id: string; name: string; emoji: string; description: string;
  condition_type: string; condition_value: string; sort_order: number;
}

const emptyForm: BadgeFormData = { id: '', name: '', emoji: '', description: '', condition_type: '', condition_value: '', sort_order: 0 };

export default function Badges() {
  const [data, setData] = useState<PaginatedResult<BadgeRecord> | null>(null);
  const [fullData, setFullData] = useState<BadgeRecord[]>([]);
  const [badgeDefs, setBadgeDefs] = useState<BadgeDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const { toast, showToast, hideToast } = useAdminToast();

  // 新增/编辑勋章对话框
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BadgeFormData>({ ...emptyForm });
  const [formSaving, setFormSaving] = useState(false);

  // 手动授予勋章对话框
  const [awardOpen, setAwardOpen] = useState(false);
  const [awardUserId, setAwardUserId] = useState('');
  const [awardBadgeId, setAwardBadgeId] = useState('');
  const [awardLoading, setAwardLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [recordsRes, defsRes] = await Promise.all([
        getBadgeRecords(1, 9999),
        getBadgeDefinitions(),
      ]);
      setData(recordsRes);
      setFullData(recordsRes.list);
      setBadgeDefs(defsRes);
    } catch {
      setLoadError('勋章数据加载失败，请检查后端是否启动');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const filtered = fullData.filter(item =>
    !searchKeyword || item.username.includes(searchKeyword)
  );
  const total = filtered.length;
  const paged = filtered.slice(page * pageSize, (page + 1) * pageSize);

  // 合并动态徽章定义和本地元数据
  const dynamicMeta: Record<string, { icon: React.ComponentType<any>; color: string; name: string; desc: string }> = { ...badgeMeta };
  const badgeIcons: Record<string, React.ComponentType<any>> = {
    sprout: Sprout, sword: Sword, trophy: Trophy, flag: Flag, book_open: BookOpen,
    star: Star, shield: Shield, award: Award, users: Users, heart_handshake: HeartHandshake, megaphone: Megaphone,
  };
  const badgeColors = ['#10b981', '#4F6EF7', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1', '#84cc16', '#dc2626', '#f43f5e', '#14b8a6', '#a855f7'];
  badgeDefs.forEach((def, idx) => {
    if (!dynamicMeta[def.id]) {
      dynamicMeta[def.id] = {
        icon: Award,
        color: badgeColors[idx % badgeColors.length],
        name: def.name,
        desc: def.description,
      };
    }
  });

  const allBadgeIds = Object.keys(dynamicMeta);

  // 勋章卡片点击计数
  const getBadgeCount = (badgeId: string) => fullData.filter(b => b.badgeId === badgeId).length;

  // ========== 新增/编辑表单 ==========
  const openCreateForm = () => {
    setEditingId(null);
    setForm({ ...emptyForm, sort_order: allBadgeIds.length + 1 });
    setFormOpen(true);
  };

  const openEditForm = (badgeId: string) => {
    const def = badgeDefs.find(d => d.id === badgeId);
    if (def) {
      setEditingId(badgeId);
      setForm({ id: def.id, name: def.name, emoji: def.emoji, description: def.description, condition_type: def.conditionType, condition_value: def.conditionValue, sort_order: def.sortOrder });
      setFormOpen(true);
    }
  };

  const handleFormSave = async () => {
    if (!form.id || !form.name || !form.condition_type) {
      showToast('请填写必填字段（ID、名称、条件类型）', 'warning');
      return;
    }
    setFormSaving(true);
    try {
      if (editingId) {
        await updateBadgeDefinition(editingId, {
          name: form.name, emoji: form.emoji, description: form.description,
          condition_type: form.condition_type, condition_value: form.condition_value, sort_order: form.sort_order,
        });
        showToast('勋章已更新', 'success');
      } else {
        await createBadgeDefinition({
          id: form.id, name: form.name, emoji: form.emoji, description: form.description,
          condition_type: form.condition_type, condition_value: form.condition_value, sort_order: form.sort_order,
        });
        showToast('勋章已创建', 'success');
      }
      setFormOpen(false);
      loadData();
    } catch (e: any) {
      showToast(e?.response?.data?.detail || '操作失败', 'error');
    } finally {
      setFormSaving(false);
    }
  };

  const handleDelete = async (badgeId: string) => {
    if (!window.confirm(`确定要删除勋章「${dynamicMeta[badgeId]?.name || badgeId}」吗？相关用户记录也会被删除。`)) return;
    const ok = await deleteBadgeDefinition(badgeId);
    if (ok) {
      showToast('勋章已删除', 'success');
      loadData();
    } else {
      showToast('删除失败', 'error');
    }
  };

  // ========== 手动授予 ==========
  const handleAward = async () => {
    if (!awardUserId || !awardBadgeId) {
      showToast('请选择用户和勋章', 'warning');
      return;
    }
    setAwardLoading(true);
    try {
      await awardBadge(awardUserId, awardBadgeId);
      showToast('勋章授予成功', 'success');
      setAwardOpen(false);
      setAwardUserId('');
      setAwardBadgeId('');
      loadData();
    } catch (e: any) {
      showToast(e?.response?.data?.detail || '授予失败', 'error');
    } finally {
      setAwardLoading(false);
    }
  };

  if (loading && !data) return <LoadingState variant="circular" text="正在加载勋章数据…" />;
  if (loadError) return <ErrorState message={loadError} onRetry={loadData} />;
  if (!data) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>勋章管理</Typography>
            <Typography variant="body2" color="text.secondary">
              游戏化激励元素，鼓励用户参与反诈学习与实践
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<Gift size={16} />} onClick={() => setAwardOpen(true)}>
              手动授予
            </Button>
            <Button variant="contained" startIcon={<Plus size={16} />} onClick={openCreateForm}>
              新增勋章
            </Button>
          </Stack>
        </Box>

        {/* Badge Gallery */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {allBadgeIds.map((id, i) => {
            const meta = dynamicMeta[id];
            if (!meta) return null;
            const Icon = meta.icon;
            const count = getBadgeCount(id);
            const isDynamic = badgeDefs.some(d => d.id === id);
            return (
              <motion.div key={id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card variant="outlined" sx={{ position: 'relative' }}>
                  <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                    <Stack direction="row" spacing={2} alignItems="center">
                      <Box
                        sx={{
                          width: 48, height: 48, borderRadius: 2,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          bgcolor: `${meta.color}18`, color: meta.color,
                        }}
                      >
                        <Icon size={24} />
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={700}>{meta.name}</Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>{meta.desc}</Typography>
                        <Typography variant="caption" color="primary" sx={{ display: 'block', mt: 0.3 }}>
                          {count} 人已获得
                        </Typography>
                      </Box>
                    </Stack>
                    {isDynamic && (
                      <Stack direction="row" spacing={0.5} sx={{ position: 'absolute', top: 4, right: 4 }}>
                        <Tooltip title="编辑">
                          <IconButton size="small" onClick={() => openEditForm(id)}>
                            <Edit size={14} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="删除">
                          <IconButton size="small" color="error" onClick={() => handleDelete(id)}>
                            <Trash2 size={14} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </Box>

        {/* Search */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 2 } }}>
            <TextField
              size="small"
              placeholder="搜索用户…"
              value={searchKeyword}
              onChange={e => { setSearchKeyword(e.target.value); setPage(0); }}
              sx={{ maxWidth: 280 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search size={16} style={{ color: '#999' }} /></InputAdornment>,
              }}
            />
          </CardContent>
        </Card>

        {/* Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>用户</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>勋章</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>描述</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>获得时间</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={4} align="center"><LinearProgress /></TableCell></TableRow>
              ) : paged.map(item => {
                const meta = dynamicMeta[item.badgeId];
                const Icon = meta?.icon || Award;
                const color = meta?.color || '#4F6EF7';
                return (
                  <TableRow key={item.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{item.username}</Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        icon={<Icon size={14} />}
                        label={item.badgeName}
                        size="small"
                        sx={{ color, borderColor: color, height: 24 }}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{meta?.desc || ''}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{item.unlockedAt}</Typography>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination
            component="div"
            count={total}
            page={page}
            onPageChange={(_, p) => setPage(p)}
            rowsPerPage={pageSize}
            onRowsPerPageChange={e => { setPageSize(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[5, 10, 25]}
            labelRowsPerPage="每页："
          />
        </TableContainer>

        {/* 新增/编辑勋章对话框 */}
        <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>{editingId ? '编辑勋章' : '新增勋章'}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField label="勋章ID" size="small" value={form.id} disabled={!!editingId}
                onChange={e => setForm({ ...form, id: e.target.value })}
                helperText="唯一标识，如 invite_10，创建后不可修改" />
              <TextField label="勋章名称" size="small" value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })} />
              <TextField label="Emoji图标" size="small" value={form.emoji}
                onChange={e => setForm({ ...form, emoji: e.target.value })}
                helperText="如 🌟 🎖️ 🔥 👑" />
              <TextField label="描述" size="small" value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })} />
              <FormControl size="small">
                <InputLabel>条件类型</InputLabel>
                <Select value={form.condition_type} label="条件类型"
                  onChange={e => setForm({ ...form, condition_type: e.target.value })}>
                  {conditionTypes.map(ct => (
                    <MenuItem key={ct.value} value={ct.value}>{ct.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField label="条件说明" size="small" value={form.condition_value}
                onChange={e => setForm({ ...form, condition_value: e.target.value })}
                helperText="如「累计获得500积分」「成功邀请5位好友」" />
              <TextField label="排序" type="number" size="small" value={form.sort_order}
                onChange={e => setForm({ ...form, sort_order: parseInt(e.target.value) || 0 })} />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFormOpen(false)}>取消</Button>
            <Button variant="contained" onClick={handleFormSave} disabled={formSaving}>
              {formSaving ? '保存中…' : '保存'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* 手动授予勋章对话框 */}
        <Dialog open={awardOpen} onClose={() => setAwardOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>手动授予勋章</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <TextField label="用户ID" size="small" value={awardUserId}
                onChange={e => setAwardUserId(e.target.value)}
                helperText="输入用户的唯一ID" />
              <FormControl size="small">
                <InputLabel>选择勋章</InputLabel>
                <Select value={awardBadgeId} label="选择勋章"
                  onChange={e => setAwardBadgeId(e.target.value)}>
                  {allBadgeIds.map(bid => (
                    <MenuItem key={bid} value={bid}>
                      {dynamicMeta[bid]?.emoji || ''} {dynamicMeta[bid]?.name || bid}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAwardOpen(false)}>取消</Button>
            <Button variant="contained" onClick={handleAward} disabled={awardLoading}>
              {awardLoading ? '授予中…' : '确认授予'}
            </Button>
          </DialogActions>
        </Dialog>

        <AdminSnackbar toast={toast} onClose={hideToast} />
      </Stack>
    </motion.div>
  );
}
