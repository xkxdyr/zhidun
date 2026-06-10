import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment,
  LinearProgress, Paper, Button, Snackbar, Alert,
} from '@mui/material';
import { Search, Trophy, Award, Star, Shield, BookOpen, Flag, Sprout, Sword, Plus } from 'lucide-react';
import type { BadgeRecord, PaginatedResult } from '../mock/types';
import { getBadgeRecords } from '../mock/api';

const badgeMeta: Record<string, { icon: React.ComponentType<any>; color: string; name: string; desc: string }> = {
  first_chat: { icon: Sprout, color: '#10b981', name: '初识守护', desc: '完成第一次对话' },
  first_scenario: { icon: Sword, color: '#4F6EF7', name: '勇闯难关', desc: '完成第一个情景模拟' },
  all_scenarios: { icon: Trophy, color: '#f59e0b', name: '反诈达人', desc: '完成所有情景模拟' },
  first_report: { icon: Flag, color: '#ef4444', name: '举报先锋', desc: '首次提交举报' },
  knowledge_explorer: { icon: BookOpen, color: '#8b5cf6', name: '知识探索者', desc: '浏览知识库50次' },
  points_100: { icon: Star, color: '#ec4899', name: '积分新星', desc: '累计获得100积分' },
  points_500: { icon: Shield, color: '#06b6d4', name: '反诈卫士', desc: '累计获得500积分' },
  points_1000: { icon: Award, color: '#f97316', name: '守护英雄', desc: '累计获得1000积分' },
};

const badgeIds = Object.keys(badgeMeta);

export default function Badges() {
  const [data, setData] = useState<PaginatedResult<BadgeRecord> | null>(null);
  const [fullData, setFullData] = useState<BadgeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const loadData = () => {
    setLoading(true);
    getBadgeRecords(1, 100).then(res => {
      setData(res);
      setFullData(res.list);
      setLoading(false);
    });
  };

  useEffect(() => { loadData(); }, []);

  const filtered = fullData.filter(item =>
    !searchKeyword || item.username.includes(searchKeyword)
  );
  const total = filtered.length;
  const paged = filtered.slice(page * pageSize, (page + 1) * pageSize);

  if (!data) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><LinearProgress sx={{ width: 200 }} /></Box>;
  }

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
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => showToast('新增勋章功能开发中', 'info')}>新增勋章</Button>
        </Box>

        {/* Badge Gallery */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {badgeIds.map((id, i) => {
            const meta = badgeMeta[id];
            if (!meta) return null;
            const Icon = meta.icon;
            const count = fullData.filter(b => b.badgeId === id).length;
            return (
              <motion.div key={id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card variant="outlined">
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
                      <Box>
                        <Typography variant="body2" fontWeight={700}>{meta.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{meta.desc}</Typography>
                        <Typography variant="caption" color="primary" sx={{ display: 'block', mt: 0.3 }}>
                          {count} 人已获得
                        </Typography>
                      </Box>
                    </Stack>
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
                const meta = badgeMeta[item.badgeId];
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
