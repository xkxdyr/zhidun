import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment, Tooltip,
  LinearProgress, Paper, Avatar,
} from '@mui/material';
import { Search, TrendingUp, TrendingDown, Gift, MinusCircle, Award, Star, Shield, Zap } from 'lucide-react';
import type { PointsRecord, PaginatedResult } from '../mock/types';
import { getPointsRecords } from '../mock/api';

const levelConfig = [
  { level: 1, name: '新手', min: 0, max: 99, icon: Zap, color: '#6b7280', bg: '#f3f4f6' },
  { level: 2, name: '积分新星', min: 100, max: 299, icon: Star, color: '#10b981', bg: '#ecfdf5' },
  { level: 3, name: '中级用户', min: 300, max: 599, icon: Award, color: '#4F6EF7', bg: '#eef1fb' },
  { level: 4, name: '高级用户', min: 600, max: 999, icon: Shield, color: '#8b5cf6', bg: '#f5f3ff' },
  { level: 5, name: '反诈卫士', min: 1000, max: 1499, icon: Shield, color: '#f59e0b', bg: '#fffbeb' },
  { level: 6, name: '守护英雄', min: 1500, max: Infinity, icon: Award, color: '#ef4444', bg: '#fef2f2' },
];

const typeIcons: Record<string, React.ComponentType<any>> = {
  earn: TrendingUp, bonus: Gift, spend: TrendingDown, penalty: MinusCircle,
};

const typeColors: Record<string, string> = {
  earn: '#10b981', bonus: '#f59e0b', spend: '#ef4444', penalty: '#6b7280',
};

export default function Points() {
  const [data, setData] = useState<PaginatedResult<PointsRecord> | null>(null);
  const [fullData, setFullData] = useState<PointsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [searchKeyword, setSearchKeyword] = useState('');

  const loadData = () => {
    setLoading(true);
    getPointsRecords(1, 100).then(res => {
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

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h5" fontWeight={700}>积分与等级</Typography>
          <Typography variant="body2" color="text.secondary">
            积分获得、消费记录及等级规则管理
          </Typography>
        </Box>

        {/* Level Rules */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(3, 1fr)', md: 'repeat(6, 1fr)' }, gap: 2 }}>
          {levelConfig.map((lv, i) => {
            const Icon = lv.icon;
            return (
              <motion.div key={lv.level} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }}>
                <Card variant="outlined" sx={{ textAlign: 'center', bgcolor: lv.bg }}>
                  <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                    <Icon size={24} stroke={lv.color} />
                    <Typography variant="h6" fontWeight={800} sx={{ color: lv.color }}>Lv.{lv.level}</Typography>
                    <Typography variant="body2" fontWeight={600}>{lv.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {lv.min}~{lv.max === Infinity ? '∞' : lv.max - 1} 分
                    </Typography>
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
              placeholder="搜索用户名…"
              value={searchKeyword}
              onChange={e => { setSearchKeyword(e.target.value); setPage(0); }}
              sx={{ maxWidth: 300 }}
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
                <TableCell sx={{ fontWeight: 600 }}>变动类型</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>积分变动</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>说明</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>时间</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} align="center"><LinearProgress /></TableCell></TableRow>
              ) : paged.map(item => {
                const Icon = typeIcons[item.type] || Award;
                const color = typeColors[item.type] || '#4F6EF7';
                return (
                  <TableRow key={item.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{item.username}</Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        icon={<Icon size={12} />}
                        label={item.type === 'earn' ? '获得' : item.type === 'bonus' ? '奖励' : item.type === 'spend' ? '消费' : '扣除'}
                        size="small"
                        sx={{ height: 24, fontSize: 11, color, borderColor: color }}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={700} sx={{ color: item.amount >= 0 ? '#10b981' : '#ef4444' }}>
                        {item.amount >= 0 ? '+' : ''}{item.amount}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">{item.description}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{item.createdAt}</Typography>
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
      </Stack>
    </motion.div>
  );
}
