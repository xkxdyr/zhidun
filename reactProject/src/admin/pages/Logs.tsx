import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  TablePagination, TextField, InputAdornment, Tooltip,
  LinearProgress, Paper, FormControl, InputLabel, Select, MenuItem, Button,
} from '@mui/material';
import { Search, User, Monitor, Clock, Download, Filter } from 'lucide-react';
import type { OperationLog, PaginatedResult } from '../mock/types';
import { getOperationLogs } from '../mock/api';

const actionColors: Record<string, string> = {
  '登录系统': '#10b981',
  '查看用户': '#4F6EF7',
  '编辑案例': '#f59e0b',
  '删除记录': '#ef4444',
  '审核举报': '#8b5cf6',
  '发布公告': '#ec4899',
  '修改设置': '#06b6d4',
  '导出数据': '#6b7280',
  '添加黑名单': '#ef4444',
  '处理风险检测': '#f97316',
};

export default function Logs() {
  const [data, setData] = useState<PaginatedResult<OperationLog> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [filterAction, setFilterAction] = useState('');

  useEffect(() => {
    setLoading(true);
    const filters = filterAction ? { action: filterAction } : undefined;
    getOperationLogs(page + 1, pageSize, filters).then(res => {
      setData(res);
      setLoading(false);
    });
  }, [page, pageSize, filterAction]);

  if (!data) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><LinearProgress sx={{ width: 200 }} /></Box>;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>操作日志</Typography>
            <Typography variant="body2" color="text.secondary">
              记录管理员所有操作行为，支持审计回溯
            </Typography>
          </Box>
          <Button variant="outlined" startIcon={<Download size={16} />}>导出日志</Button>
        </Box>

        {/* Filters */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 2 }, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="搜索操作人、操作对象…"
              sx={{ maxWidth: 300 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search size={16} style={{ color: '#999' }} /></InputAdornment>,
              }}
            />
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>操作类型</InputLabel>
              <Select value={filterAction} label="操作类型" onChange={e => { setFilterAction(e.target.value); setPage(0); }}>
                <MenuItem value="">全部</MenuItem>
                {Object.keys(actionColors).map(a => (
                  <MenuItem key={a} value={a}>{a}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
              共 {data.total} 条记录
            </Typography>
          </CardContent>
        </Card>

        {/* Table */}
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>操作人</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>操作类型</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>操作对象</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>详情</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>IP地址</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>时间</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} align="center"><LinearProgress /></TableCell></TableRow>
              ) : data.list.map(log => {
                const actionColor = actionColors[log.action] || '#4F6EF7';
                return (
                  <TableRow key={log.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <User size={14} stroke={actionColor} />
                        <Typography variant="body2" fontWeight={600}>{log.operatorName}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={log.action}
                        size="small"
                        sx={{
                          height: 22, fontSize: 11, color: actionColor,
                          bgcolor: `${actionColor}15`, fontWeight: 600,
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">{log.target}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 240, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.detail}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Monitor size={12} />
                        <Typography variant="caption" color="text.secondary">{log.ip}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Clock size={12} />
                        <Typography variant="caption" color="text.secondary">{log.createdAt}</Typography>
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
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="每页："
          />
        </TableContainer>
      </Stack>
    </motion.div>
  );
}
