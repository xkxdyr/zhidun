import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment, Tooltip, Button,
  Avatar, LinearProgress, Paper, FormControl, InputLabel, Select, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions, Snackbar, Alert,
} from '@mui/material';
import { Search, Eye, Edit2, Ban, UserCheck, Users, Award, Shield, UserPlus, Phone, Mail } from 'lucide-react';
import type { AdminUser, PaginatedResult } from '../mock/types';
import { getAdminUsers } from '../mock/api';
import { api, endpoints } from '../../shared/services/apiService';

const roleConfig: Record<string, { label: string; color: any }> = {
  super_admin: { label: '超级管理员', color: 'error' },
  admin: { label: '管理员', color: 'primary' },
  user: { label: '普通用户', color: 'info' },
  guest: { label: '游客', color: 'default' },
};

/** 根据角色和是否设密码获取显示配置 */
function getUserRoleDisplay(user: AdminUser) {
  if (user.role === 'super_admin' || user.role === 'admin') {
    return roleConfig[user.role];
  }
  // role=user 但没设密码 → 游客
  return user.hasPassword ? roleConfig.user : roleConfig.guest;
}

export default function UserManagement() {
  const [data, setData] = useState<PaginatedResult<AdminUser> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [filterRole, setFilterRole] = useState('');
  const [filterGuest, setFilterGuest] = useState('');  // '' | 'guest' | 'user'
  const [searchKeyword, setSearchKeyword] = useState('');

  // Stats from API
  const [stats, setStats] = useState({ total: 0, today: 0, active: 0, banned: 0, guest: 0, registered: 0 });

  // Dialog states
  const [detailOpen, setDetailOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const filters: Record<string, any> = {};
      if (filterRole) filters.role = filterRole;
      if (searchKeyword.trim()) filters.keyword = searchKeyword.trim();
      if (filterGuest === 'guest') filters.is_guest = 'true';
      else if (filterGuest === 'user') filters.is_guest = 'false';
      const res = await getAdminUsers(page + 1, pageSize, Object.keys(filters).length ? filters : undefined);
      setData(res);
    } catch {
      showToast('获取用户列表失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filterRole, filterGuest, searchKeyword]);

  // Fetch stats: use users API total + separate count queries
  useEffect(() => {
    async function loadStats() {
      try {
        // Total users
        const allRes = await getAdminUsers(1, 1);
        const total = allRes.total;
        // Banned users
        const bannedRes = await getAdminUsers(1, 1, { status: 'banned' });
        const banned = bannedRes.total;
        // Guest users (no password)
        const guestRes = await getAdminUsers(1, 1, { is_guest: 'true' });
        const guest = guestRes.total;
        // Registered users (has password, role=user)
        const regRes = await getAdminUsers(1, 1, { is_guest: 'false' });
        const registered = regRes.total;
        // Today active (from dashboard)
        let today = 0;
        try {
          const dashRes = await api.get(endpoints.admin.dashboard);
          today = dashRes.data?.active_today ?? 0;
        } catch {}
        setStats({ total, today, active: total - banned, banned, guest, registered });
      } catch {
        // fallback: stats from current data
        if (data) setStats(prev => ({ ...prev, total: data.total }));
      }
    }
    loadStats();
  }, [data?.total]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Edit save
  async function handleSaveEdit() {
    if (!selected) return;
    setSaving(true);
    try {
      await api.put(`${endpoints.admin.users}/${selected.id}`, {
        nickname: editName,
        role: editRole,
        phone: editPhone,
        email: editEmail,
      });
      showToast('用户信息已保存', 'success');
      setEditOpen(false);
      fetchData();
    } catch (e: any) {
      showToast(e?.message || '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  // Ban / unban
  async function handleToggleStatus(user: AdminUser) {
    const newStatus = user.status === 'active' ? 'banned' : 'active';
    const label = newStatus === 'banned' ? '禁用' : '启用';
    try {
      await api.put(endpoints.admin.userStatus(user.id), { status: newStatus });
      showToast(`用户 ${user.nickname} 已${label}`, 'warning');
      fetchData();
    } catch (e: any) {
      showToast(e?.message || `${label}失败`, 'error');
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
            <Typography variant="h5" fontWeight={700}>用户管理</Typography>
            <Typography variant="body2" color="text.secondary">
              管理所有用户账号、角色权限及状态
            </Typography>
          </Box>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {[
            { label: '总用户数', value: stats.total.toLocaleString(), icon: Users, color: '#4F6EF7' },
            { label: '注册用户', value: stats.registered.toLocaleString(), icon: UserCheck, color: '#10b981' },
            { label: '游客用户', value: stats.guest.toLocaleString(), icon: Award, color: '#f59e0b' },
            { label: '封禁用户', value: stats.banned.toLocaleString(), icon: Shield, color: '#ef4444' },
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

        {/* Filters */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 2 }, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="搜索用户名、昵称…"
              value={searchKeyword}
              onChange={e => { setSearchKeyword(e.target.value); setPage(0); }}
              sx={{ maxWidth: 320 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search size={16} style={{ color: '#999' }} /></InputAdornment>,
              }}
            />
            <FormControl size="small" sx={{ minWidth: 130 }}>
              <InputLabel>角色</InputLabel>
              <Select value={filterRole} label="角色" onChange={e => { setFilterRole(e.target.value); setPage(0); }}>
                <MenuItem value="">全部</MenuItem>
                <MenuItem value="super_admin">超级管理员</MenuItem>
                <MenuItem value="admin">管理员</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 130 }}>
              <InputLabel>用户类型</InputLabel>
              <Select value={filterGuest} label="用户类型" onChange={e => { setFilterGuest(e.target.value); setPage(0); }}>
                <MenuItem value="">全部</MenuItem>
                <MenuItem value="user">注册用户</MenuItem>
                <MenuItem value="guest">游客</MenuItem>
              </Select>
            </FormControl>
          </CardContent>
        </Card>

        {/* Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>用户</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>角色</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>手机号</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>邮箱</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>状态</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>注册时间</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>最后登录</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={8} align="center"><LinearProgress /></TableCell></TableRow>
              ) : data.list.length === 0 ? (
                <TableRow><TableCell colSpan={8} align="center"><Typography variant="body2" color="text.secondary" py={4}>暂无数据</Typography></TableCell></TableRow>
              ) : data.list.map(user => {
                const rc = getUserRoleDisplay(user);
                return (
                  <TableRow key={user.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar src={user.avatar} sx={{ width: 36, height: 36 }} />
                        <Box>
                          <Typography variant="body2" fontWeight={600}>{user.nickname || '-'}</Typography>
                          <Typography variant="caption" color="text.secondary">@{user.username}</Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip label={rc.label} color={rc.color} size="small" sx={{ height: 22, fontSize: 11 }} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{user.phone || '-'}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 160, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user.email || '-'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={user.status === 'active' ? '正常' : user.status === 'inactive' ? '停用' : '封禁'}
                        size="small"
                        color={user.status === 'active' ? 'success' : user.status === 'inactive' ? 'default' : 'error'}
                        sx={{ height: 22, fontSize: 11 }}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{user.createdAt || '-'}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{user.lastLoginAt || '-'}</Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5}>
                        <Tooltip title="查看">
                          <IconButton size="small" onClick={() => { setSelected(user); setDetailOpen(true); }}>
                            <Eye size={14} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="编辑">
                          <IconButton size="small" color="warning" onClick={() => {
                            setSelected(user);
                            setEditName(user.nickname || '');
                            setEditRole(user.role);
                            setEditPhone(user.phone || '');
                            setEditEmail(user.email || '');
                            setEditOpen(true);
                          }}>
                            <Edit2 size={14} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={user.status === 'active' ? '禁用' : '启用'}>
                          <IconButton size="small" color={user.status === 'active' ? 'error' : 'success'} onClick={() => handleToggleStatus(user)}>
                            <Ban size={14} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination
            component="div"
            count={data.total}
            page={page}
            onPageChange={(_, p) => setPage(p)}
            rowsPerPage={pageSize}
            onRowsPerPageChange={e => { setPageSize(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[5, 10, 25]}
            labelRowsPerPage="每页："
          />
        </TableContainer>

        {/* Detail Dialog */}
        <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="xs" fullWidth>
          {selected && (
            <>
              <DialogTitle sx={{ fontWeight: 700 }}>用户详情</DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2} alignItems="center">
                  <Avatar src={selected.avatar} sx={{ width: 80, height: 80 }} />
                  <Typography variant="h6" fontWeight={700}>{selected.nickname || '-'}</Typography>
                  <Typography variant="body2" color="text.secondary">@{selected.username}</Typography>
                  <Box sx={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">角色</Typography>
                      <Chip label={getUserRoleDisplay(selected).label} size="small" color={getUserRoleDisplay(selected).color} />
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">状态</Typography>
                      <Chip
                        label={selected.status === 'active' ? '正常' : selected.status === 'inactive' ? '停用' : '封禁'}
                        size="small"
                        color={selected.status === 'active' ? 'success' : selected.status === 'inactive' ? 'default' : 'error'}
                      />
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">手机号</Typography>
                      <Typography variant="body2">{selected.phone || '未绑定'}</Typography>
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 1.5, textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">邮箱</Typography>
                      <Typography variant="caption">{selected.email || '未绑定'}</Typography>
                    </Paper>
                  </Box>
                  <Box sx={{ width: '100%' }}>
                    <Typography variant="caption" color="text.secondary">注册时间</Typography>
                    <Typography variant="body2">{selected.createdAt || '-'}</Typography>
                  </Box>
                  <Box sx={{ width: '100%' }}>
                    <Typography variant="caption" color="text.secondary">最后登录</Typography>
                    <Typography variant="body2">{selected.lastLoginAt || '-'}</Typography>
                  </Box>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setDetailOpen(false)}>关闭</Button>
                <Button variant="contained" onClick={() => {
                  setDetailOpen(false);
                  setEditName(selected.nickname || '');
                  setEditRole(selected.role);
                  setEditPhone(selected.phone || '');
                  setEditEmail(selected.email || '');
                  setEditOpen(true);
                }}>编辑</Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>编辑用户</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <TextField
                label="昵称"
                fullWidth
                value={editName}
                onChange={e => setEditName(e.target.value)}
              />
              <FormControl fullWidth>
                <InputLabel>角色</InputLabel>
                <Select value={editRole} label="角色" onChange={e => setEditRole(e.target.value)}>
                  <MenuItem value="super_admin">超级管理员</MenuItem>
                  <MenuItem value="admin">管理员</MenuItem>
                  <MenuItem value="user">普通用户</MenuItem>
                </Select>
              </FormControl>
              <TextField
                label="手机号"
                fullWidth
                value={editPhone}
                onChange={e => setEditPhone(e.target.value)}
                placeholder="输入手机号"
                InputProps={{ startAdornment: <InputAdornment position="start"><Phone size={14} /></InputAdornment> }}
              />
              <TextField
                label="邮箱"
                fullWidth
                value={editEmail}
                onChange={e => setEditEmail(e.target.value)}
                placeholder="输入邮箱"
                InputProps={{ startAdornment: <InputAdornment position="start"><Mail size={14} /></InputAdornment> }}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditOpen(false)}>取消</Button>
            <Button variant="contained" disabled={saving} onClick={handleSaveEdit}>
              {saving ? '保存中...' : '保存'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Toast */}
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
