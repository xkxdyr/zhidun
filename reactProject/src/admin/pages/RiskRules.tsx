import { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, TextField, InputAdornment, Table, TableHead, TableBody,
  TableRow, TableCell, TableContainer, Paper, Switch, Tooltip,
  Dialog, DialogTitle, DialogContent, DialogActions, FormControl,
  InputLabel, Select, MenuItem, Slider, Snackbar, Alert, CircularProgress,
} from '@mui/material';
import {
  Plus, Edit, Trash2, Search, ShieldAlert, Zap, Filter, RefreshCw, CloudUpload,
} from 'lucide-react';
import { useAdminSync } from '../../shared/hooks/useAdminSync';
import { api, endpoints } from '../../shared/services/apiService';

interface RiskRule {
  id: string;
  name: string;
  pattern: string;
  level: 'low' | 'medium' | 'high' | 'critical';
  fraudType: string;
  intentType: 'keyword' | 'pattern' | 'context';
  status: 'active' | 'inactive';
  hitCount: number;
  precision: number;
  createdAt: string;
}

export default function RiskRules() {
  const [rules, setRules] = useState<RiskRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [editRule, setEditRule] = useState<RiskRule | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });
  const { syncRiskRules } = useAdminSync();

  const fetchRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(endpoints.admin.riskRules, { params: { page: 1, page_size: 100 } });
      const data = res.data;
      const list = data?.list || data?.items || data || [];
      const mapped = list.map((r: any) => ({
        id: r.id,
        name: r.name || '',
        pattern: r.pattern || '',
        level: r.level || 'medium',
        fraudType: r.fraudType || r.fraud_type || '通用',
        intentType: r.intentType || r.intent_type || 'keyword',
        status: r.status || 'active',
        hitCount: r.hitCount || r.hit_count || 0,
        precision: r.precision || 0,
        createdAt: r.createdAt || r.created_at || '',
      }));
      setRules(mapped);
    } catch (e) {
      console.error('Failed to fetch risk rules:', e);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchRules(); }, [fetchRules]);

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const handleSyncRules = () => {
    const activeRules = rules.filter(r => r.status === 'active');
    syncRiskRules(activeRules.map(r => ({
      id: r.id,
      name: r.name,
      pattern: r.pattern,
      riskLevel: r.level,
      description: `${r.fraudType} - ${r.intentType}`,
      enabled: r.status === 'active',
      createdAt: r.createdAt,
      updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
    })));
    showToast(`已同步 ${activeRules.length} 条启用的风险规则到客户端`, 'success');
  };

  const toggleStatus = async (id: string) => {
    const rule = rules.find(r => r.id === id);
    if (!rule) return;
    const newStatus = rule.status === 'active' ? 'inactive' : 'active';
    try {
      await api.put(`${endpoints.admin.riskRules}/${id}`, { status: newStatus });
      setRules(prev => prev.map(r => r.id === id ? { ...r, status: newStatus } : r));
      showToast(`规则已${newStatus === 'active' ? '启用' : '禁用'}`, 'success');
    } catch {
      showToast('操作失败', 'error');
    }
  };

  let filtered = rules.filter(r => {
    if (keyword && !r.name.includes(keyword) && !r.pattern.includes(keyword)) return false;
    if (levelFilter && r.level !== levelFilter) return false;
    return true;
  });

  const levelChip = (level: string) => {
    const map: Record<string, { color: any; label: string }> = {
      critical: { color: 'error', label: '极高' },
      high: { color: 'warning', label: '高' },
      medium: { color: 'info', label: '中' },
      low: { color: 'success', label: '低' },
    };
    const m = map[level] || map.medium;
    return <Chip label={m.label} size="small" color={m.color} sx={{ height: 20, fontSize: 11 }} />;
  };

  const intentChip = (intent: string) => {
    const map: Record<string, string> = {
      keyword: '关键词匹配',
      pattern: '正则模式',
      context: '上下文识别',
    };
    return <Chip label={map[intent] || intent} size="small" variant="outlined" sx={{ fontSize: 10, height: 20 }} />;
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>风险规则引擎</Typography>
            <Typography variant="body2" color="text.secondary">
              依据关键词、句式、上下文识别用户意图并匹配知识内容，支持新增骗局快速接入
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<CloudUpload size={14} />} onClick={handleSyncRules}>
              同步到客户端
            </Button>
            <Button variant="contained" startIcon={<Plus size={16} />}
              onClick={() => { setEditRule(null); setDialogOpen(true); }}>
              新增规则
            </Button>
          </Stack>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 2 }}>
          {[
            { label: '规则总数', value: rules.length, color: 'primary.main' },
            { label: '启用中', value: rules.filter(r => r.status === 'active').length, color: 'success.main' },
            { label: '极高风险', value: rules.filter(r => r.level === 'critical').length, color: 'error.main' },
            { label: '总命中次数', value: rules.reduce((s, r) => s + r.hitCount, 0).toLocaleString(), color: 'warning.main' },
          ].map(stat => (
            <Card key={stat.label} variant="outlined">
              <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
                <Typography variant="h5" fontWeight={700} color={stat.color}>{stat.value}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        {/* Filter */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField size="small" placeholder="搜索规则名称、匹配模式..."
                value={keyword} onChange={e => setKeyword(e.target.value)}
                sx={{ flex: 1, maxWidth: 360 }}
                InputProps={{ startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment> }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>风险等级</InputLabel>
                <Select value={levelFilter} onChange={e => setLevelFilter(e.target.value)} label="风险等级">
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="critical">极高风险</MenuItem>
                  <MenuItem value="high">高风险</MenuItem>
                  <MenuItem value="medium">中风险</MenuItem>
                  <MenuItem value="low">低风险</MenuItem>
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
                <TableCell>规则名称</TableCell>
                <TableCell>匹配模式</TableCell>
                <TableCell>意图识别</TableCell>
                <TableCell>风险等级</TableCell>
                <TableCell>关联类型</TableCell>
                <TableCell>命中次数</TableCell>
                <TableCell>准确率</TableCell>
                <TableCell>状态</TableCell>
                <TableCell>操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filtered.map(rule => (
                <TableRow key={rule.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{rule.name}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', bgcolor: 'action.hover', px: 1, py: 0.5, borderRadius: 1, fontSize: 10 }}>
                      {rule.pattern}
                    </Typography>
                  </TableCell>
                  <TableCell>{intentChip(rule.intentType)}</TableCell>
                  <TableCell>{levelChip(rule.level)}</TableCell>
                  <TableCell>
                    <Chip label={rule.fraudType} size="small" variant="outlined" sx={{ fontSize: 10, height: 20 }} />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{rule.hitCount.toLocaleString()}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={`${rule.precision}%`}
                      size="small"
                      color={rule.precision >= 90 ? 'success' : rule.precision >= 80 ? 'warning' : 'error'}
                      sx={{ height: 20, fontSize: 11 }}
                    />
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={rule.status === 'active'}
                      onChange={() => toggleStatus(rule.id)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="编辑"><IconButton size="small" onClick={() => { setEditRule(rule); setDialogOpen(true); }}><Edit size={14} /></IconButton></Tooltip>
                      <Tooltip title="删除"><IconButton size="small" color="error"><Trash2 size={14} /></IconButton></Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Edit Dialog */}
        <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>
            <Stack direction="row" spacing={1} alignItems="center">
              <ShieldAlert size={18} />
              {editRule ? '编辑风险规则' : '新增风险规则'}
            </Stack>
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2} mt={1}>
              <TextField label="规则名称" defaultValue={editRule?.name} size="small" fullWidth />
              <TextField label="匹配模式" defaultValue={editRule?.pattern} size="small" fullWidth
                helperText="支持正则表达式，多个模式用 | 分隔" />
              <FormControl size="small" fullWidth>
                <InputLabel>意图识别类型</InputLabel>
                <Select defaultValue={editRule?.intentType || 'keyword'} label="意图识别类型">
                  <MenuItem value="keyword">关键词匹配</MenuItem>
                  <MenuItem value="pattern">正则模式</MenuItem>
                  <MenuItem value="context">上下文识别</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>风险等级</InputLabel>
                <Select defaultValue={editRule?.level || 'medium'} label="风险等级">
                  <MenuItem value="critical">极高风险</MenuItem>
                  <MenuItem value="high">高风险</MenuItem>
                  <MenuItem value="medium">中风险</MenuItem>
                  <MenuItem value="low">低风险</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>关联诈骗类型</InputLabel>
                <Select defaultValue={editRule?.fraudType || '通用'} label="关联诈骗类型">
                  <MenuItem value="通用">通用</MenuItem>
                  <MenuItem value="刷单返利">刷单返利</MenuItem>
                  <MenuItem value="冒充公检法">冒充公检法</MenuItem>
                  <MenuItem value="虚假投资">虚假投资</MenuItem>
                  <MenuItem value="校园贷">校园贷</MenuItem>
                  <MenuItem value="网恋交友">网恋交友</MenuItem>
                  <MenuItem value="电信诈骗">电信诈骗</MenuItem>
                  <MenuItem value="游戏交易">游戏交易</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialogOpen(false)}>取消</Button>
            <Button variant="contained" onClick={() => setDialogOpen(false)}>保存</Button>
          </DialogActions>
        </Dialog>
      </Stack>

      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={() => setToast(t => ({ ...t, open: false }))} severity={toast.severity} variant="filled" sx={{ width: '100%', borderRadius: 2 }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </motion.div>
  );
}
