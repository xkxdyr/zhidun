import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, Paper, Tooltip, LinearProgress, TextField,
  InputAdornment, FormControl, InputLabel, Select, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import { Search, Eye, Clock, CheckCircle, XCircle, Filter, AlertTriangle, Globe } from 'lucide-react';
import type { ReportRecord, PaginatedResult } from '../mock/types';
import { getReports, updateReport } from '../mock/api';
import { LoadingState, ErrorState } from '../components';

export default function Reports() {
  const [data, setData] = useState<PaginatedResult<ReportRecord> | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<ReportRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const filters: any = {};
    if (filterStatus) filters.status = filterStatus;
    if (keyword.trim()) filters.keyword = keyword.trim();
    getReports(page, 10, filters).then(res => {
      setData(res);
      setLoading(false);
    }).catch(() => {
      setLoadError('举报数据加载失败，请检查网络连接后重试');
      setLoading(false);
    });
  }, [page, filterStatus, keyword]);

  const handleProcess = async (id: string, status: string) => {
    await updateReport(id, { status: status as any });
    const filters: any = {};
    if (filterStatus) filters.status = filterStatus;
    const res = await getReports(page, 10, filters);
    setData(res);
  };

  const typeConfig = (type: string) => {
    const map: Record<string, { label: string; color: any }> = {
      fraud: { label: '诈骗', color: 'error' },
      phishing: { label: '钓鱼', color: 'warning' },
      spam: { label: '垃圾信息', color: 'info' },
      harassment: { label: '骚扰', color: 'secondary' },
      other: { label: '其他', color: 'default' },
    };
    return map[type] || { label: type, color: 'default' };
  };

  const statusChip = (status: string) => {
    const map: Record<string, { label: string; color: any }> = {
      pending: { label: '待处理', color: 'warning' },
      processing: { label: '处理中', color: 'info' },
      resolved: { label: '已处理', color: 'success' },
      rejected: { label: '已驳回', color: 'error' },
    };
    const m = map[status] || { label: status, color: 'default' };
    return <Chip label={m.label} size="small" color={m.color} sx={{ height: 20, fontSize: 11 }} />;
  };

  if (loading && !data) return <LoadingState variant="circular" text="正在加载举报列表…" />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => setLoading(true)} />;
  if (!data) return null;

  // Stats
  const pendingCount = data.list.filter(r => r.status === 'pending').length;
  const processingCount = data.list.filter(r => r.status === 'processing').length;
  const resolvedCount = data.list.filter(r => r.status === 'resolved').length;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>举报管理</Typography>
            <Typography variant="body2" color="text.secondary">
              可疑链接/内容一键举报入口，URL特征匹配、关键词黑名单初步研判与反馈
            </Typography>
          </Box>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 2 }}>
          {[
            { label: '待处理', value: pendingCount, color: 'warning.main', icon: AlertTriangle },
            { label: '处理中', value: processingCount, color: 'info.main', icon: Clock },
            { label: '已处理', value: resolvedCount, color: 'success.main', icon: CheckCircle },
            { label: '举报总数', value: data.total, color: 'primary.main', icon: Globe },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <Card key={i} variant="outlined">
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
                    <Icon size={16} color={stat.color} />
                  </Stack>
                  <Typography variant="h5" fontWeight={700} color={stat.color} mt={0.5}>{stat.value}</Typography>
                </CardContent>
              </Card>
            );
          })}
        </Box>

        {/* Filter */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField size="small" placeholder="搜索举报内容、链接..."
                value={keyword}
                onChange={e => { setKeyword(e.target.value); setPage(1); }}
                sx={{ flex: 1, maxWidth: 360 }}
                InputProps={{ startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment> }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel>状态</InputLabel>
                <Select value={filterStatus} onChange={e => { setFilterStatus(e.target.value); setPage(1); }} label="状态">
                  <MenuItem value="">全部</MenuItem>
                  <MenuItem value="pending">待处理</MenuItem>
                  <MenuItem value="processing">处理中</MenuItem>
                  <MenuItem value="resolved">已处理</MenuItem>
                  <MenuItem value="rejected">已驳回</MenuItem>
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
                <TableCell>举报人</TableCell>
                <TableCell>类型</TableCell>
                <TableCell>内容</TableCell>
                <TableCell>可疑链接</TableCell>
                <TableCell>时间</TableCell>
                <TableCell>状态</TableCell>
                <TableCell>操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(data.list || []).map(item => {
                const tc = typeConfig(item.type);
                return (
                  <TableRow key={item.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{item.username}</Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={tc.label} size="small" color={tc.color as any} sx={{ height: 20, fontSize: 11 }} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.content}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {item.url ? (
                        <Typography variant="caption" color="error.main" sx={{ fontFamily: 'monospace', fontSize: 10 }}>
                          {item.url}
                        </Typography>
                      ) : item.contact ? (
                        <Typography variant="caption">{item.contact}</Typography>
                      ) : (
                        <Typography variant="caption" color="text.disabled">--</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">{item.createdAt}</Typography>
                    </TableCell>
                    <TableCell>{statusChip(item.status)}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5}>
                        <Tooltip title="查看详情">
                          <IconButton size="small" onClick={() => { setSelected(item); setDetailOpen(true); }}>
                            <Eye size={14} />
                          </IconButton>
                        </Tooltip>
                        {item.status === 'pending' && (
                          <>
                            <Tooltip title="开始处理">
                              <IconButton size="small" color="info" onClick={() => handleProcess(item.id, 'processing')}>
                                <Clock size={14} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="标记完成">
                              <IconButton size="small" color="success" onClick={() => handleProcess(item.id, 'resolved')}>
                                <CheckCircle size={14} />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                        {item.status === 'processing' && (
                          <Tooltip title="标记完成">
                            <IconButton size="small" color="success" onClick={() => handleProcess(item.id, 'resolved')}>
                              <CheckCircle size={14} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Pagination */}
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</Button>
            <Typography variant="body2" color="text.secondary">{page} / {Math.ceil(data.total / data.pageSize)}</Typography>
            <Button size="small" disabled={page >= Math.ceil(data.total / data.pageSize)} onClick={() => setPage(p => p + 1)}>下一页</Button>
          </Stack>
        </Box>

        {/* Detail Dialog */}
        <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="sm" fullWidth>
          {selected && (
            <>
              <DialogTitle>举报详情</DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">举报人</Typography>
                    <Typography variant="body2" fontWeight={600}>{selected.username}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">举报类型</Typography>
                    <Chip label={typeConfig(selected.type).label} size="small" color={typeConfig(selected.type).color as any} />
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">举报内容</Typography>
                    <Paper variant="outlined" sx={{ p: 1.5, mt: 0.5 }}>
                      <Typography variant="body2">{selected.content}</Typography>
                    </Paper>
                  </Box>
                  {selected.url && (
                    <Box>
                      <Typography variant="caption" color="text.secondary">可疑链接</Typography>
                      <Paper variant="outlined" sx={{ p: 1.5, mt: 0.5 }}>
                        <Typography variant="body2" color="error.main" sx={{ fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all' }}>
                          {selected.url}
                        </Typography>
                      </Paper>
                    </Box>
                  )}
                  <Box>
                    <Typography variant="caption" color="text.secondary">举报时间</Typography>
                    <Typography variant="body2">{selected.createdAt}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">处理状态</Typography>
                    <Box mt={0.5}>{statusChip(selected.status)}</Box>
                  </Box>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setDetailOpen(false)}>关闭</Button>
                {selected.status === 'pending' && (
                  <>
                    <Button color="error" variant="outlined" onClick={() => { handleProcess(selected.id, 'rejected'); setDetailOpen(false); }}>驳回</Button>
                    <Button variant="contained" onClick={() => { handleProcess(selected.id, 'processing'); setDetailOpen(false); }}>开始处理</Button>
                  </>
                )}
              </DialogActions>
            </>
          )}
        </Dialog>
      </Stack>
    </motion.div>
  );
}
