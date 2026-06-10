import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment, Tooltip, Button,
  Select, MenuItem, FormControl, InputLabel, LinearProgress, Paper, Snackbar, Alert,
} from '@mui/material';
import { Search, Shield, AlertTriangle, CheckCircle, XCircle, Eye, TrendingUp } from 'lucide-react';
import type { RiskDetectionRecord, PaginatedResult, RiskLevel } from '../mock/types';
import { getRiskDetections, updateRiskDetection } from '../mock/api';

const riskConfig: Record<RiskLevel | string, { color: any; label: string }> = {
  critical: { color: 'error', label: '极高' },
  high: { color: 'warning', label: '高' },
  medium: { color: 'info', label: '中' },
  low: { color: 'success', label: '低' },
  none: { color: 'default', label: '无' },
};

export default function RiskDetections() {
  const [data, setData] = useState<PaginatedResult<RiskDetectionRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [filterLevel, setFilterLevel] = useState('');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as any });

  useEffect(() => {
    setLoading(true);
    const filters = filterLevel ? { riskLevel: filterLevel } : undefined;
    getRiskDetections(page + 1, pageSize, filters).then(res => {
      setData(res);
      setLoading(false);
    });
  }, [page, pageSize, filterLevel]);

  const handleAction = async (id: string, action: string) => {
    await updateRiskDetection(id, { status: 'resolved', action: action as any });
    setSnackbar({ open: true, message: `已对记录执行「${action}」操作`, severity: 'success' });
    const filters = filterLevel ? { riskLevel: filterLevel } : undefined;
    const res = await getRiskDetections(page + 1, pageSize, filters);
    setData(res);
  };

  const statusConfig = (status: string) => {
    switch (status) {
      case 'resolved': return { color: 'success' as any, label: '已处理' };
      case 'blocked': return { color: 'error' as any, label: '已拦截' };
      default: return { color: 'warning' as any, label: '待处理' };
    }
  };

  if (!data) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><LinearProgress sx={{ width: 200 }} /></Box>;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>风险检测记录</Typography>
            <Typography variant="body2" color="text.secondary">
              实时监测用户行为，结合规则引擎进行风险研判与劝阻
            </Typography>
          </Box>
          <Button variant="outlined" startIcon={<TrendingUp size={16} />}>导出报告</Button>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {[
            { label: '检测总数', value: data.total, color: '#4F6EF7', icon: Search },
            { label: '极高风险', value: data.list.filter(r => r.riskLevel === 'critical').length, color: '#dc2626', icon: XCircle },
            { label: '高风险', value: data.list.filter(r => r.riskLevel === 'high').length, color: '#f59e0b', icon: AlertTriangle },
            { label: '已处理', value: data.list.filter(r => r.status === 'resolved').length, color: '#10b981', icon: CheckCircle },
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
          <CardContent sx={{ '&:last-child': { pb: 2 }, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              size="small"
              placeholder="搜索用户、内容…"
              sx={{ maxWidth: 320 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search size={16} style={{ color: '#999' }} /></InputAdornment>,
              }}
            />
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel>风险等级</InputLabel>
              <Select
                value={filterLevel}
                label="风险等级"
                onChange={e => { setFilterLevel(e.target.value); setPage(0); }}
              >
                <MenuItem value="">全部</MenuItem>
                <MenuItem value="critical">极高风险</MenuItem>
                <MenuItem value="high">高风险</MenuItem>
                <MenuItem value="medium">中风险</MenuItem>
                <MenuItem value="low">低风险</MenuItem>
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
                <TableCell sx={{ fontWeight: 600 }}>检测内容</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>风险等级</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>诈骗类型</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>检测时间</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>处理状态</TableCell>
                <TableCell sx={{ fontWeight: 600 }} align="center">操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={7} align="center"><LinearProgress /></TableCell></TableRow>
              ) : data.list.map(item => {
                const rc = riskConfig[item.riskLevel];
                const sc = statusConfig(item.status);
                return (
                  <TableRow key={item.id} hover sx={{ bgcolor: item.riskLevel === 'critical' ? 'error.lighter' : item.riskLevel === 'high' ? 'warning.lighter' : 'inherit' }}>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{item.username}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 260, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.content}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={rc.label} color={rc.color} size="small" sx={{ height: 22, fontSize: 11 }} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{item.fraudTypeName}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{item.detectedAt}</Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={sc.label} color={sc.color} size="small" sx={{ height: 22, fontSize: 11 }} />
                    </TableCell>
                    <TableCell align="center">
                      <Stack direction="row" spacing={0.5} justifyContent="center">
                        {item.status === 'active' && (
                          <>
                            <Tooltip title="拦截"><IconButton size="small" color="error" onClick={() => handleAction(item.id, 'blocked')}><Shield size={14} /></IconButton></Tooltip>
                            <Tooltip title="警告"><IconButton size="small" color="warning" onClick={() => handleAction(item.id, 'warned')}><AlertTriangle size={14} /></IconButton></Tooltip>
                            <Tooltip title="记录"><IconButton size="small" color="success" onClick={() => handleAction(item.id, 'logged')}><CheckCircle size={14} /></IconButton></Tooltip>
                          </>
                        )}
                        <Tooltip title="详情"><IconButton size="small"><Eye size={14} /></IconButton></Tooltip>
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
      </Stack>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar(s => ({ ...s, open: false }))} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={snackbar.severity} variant="filled" sx={{ width: '100%' }}>{snackbar.message}</Alert>
      </Snackbar>
    </motion.div>
  );
}
