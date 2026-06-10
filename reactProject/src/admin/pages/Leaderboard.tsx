import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, Avatar,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  LinearProgress, Paper, Button, Snackbar, Alert,
} from '@mui/material';
import { Trophy, Medal, Award, Star, Crown, Download, RefreshCw } from 'lucide-react';
import type { LeaderboardEntry } from '../mock/types';
import { getLeaderboard } from '../mock/api';

const topColors = ['#f59e0b', '#94a3b8', '#b45309'];
const topIcons = [Crown, Medal, Award];

export default function Leaderboard() {
  const [data, setData] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' }>({ open: false, message: '', severity: 'info' });

  const showToast = (message: string, severity: 'success' | 'info' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const fetchData = () => {
    setLoading(true);
    getLeaderboard().then(res => {
      setData(res);
      setLoading(false);
    });
  };

  useEffect(() => { fetchData(); }, []);

  const handleExport = () => {
    showToast('排行榜导出中...', 'info');
    setTimeout(() => showToast('排行榜数据导出成功！', 'success'), 1500);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>排行榜管理</Typography>
            <Typography variant="body2" color="text.secondary">
              积分排名、情景完成度、举报贡献等维度排行
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={fetchData}>刷新</Button>
            <Button variant="outlined" startIcon={<Download size={16} />} onClick={handleExport}>导出</Button>
          </Stack>
        </Box>

        {/* Top 3 Podium */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3 }}>
          {data.slice(0, 3).map((item, i) => {
            const Icon = topIcons[i];
            const color = topColors[i];
            return (
              <motion.div key={item.userId} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
                <Card
                  variant="outlined"
                  sx={{
                    textAlign: 'center',
                    bgcolor: i === 0 ? '#fffbeb' : 'background.paper',
                    borderColor: i === 0 ? '#f59e0b' : undefined,
                    borderWidth: i === 0 ? 2 : 1,
                  }}
                >
                  <CardContent sx={{ '&:last-child': { pb: 3 }, pt: 3 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1 }}>
                      <Box sx={{ width: 56, height: 56, borderRadius: '50%', bgcolor: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={28} stroke={color} />
                      </Box>
                    </Box>
                    <Typography variant="h3" fontWeight={800} sx={{ color }}>
                      #{item.rank}
                    </Typography>
                    <Avatar src={item.avatar} sx={{ width: 56, height: 56, mx: 'auto', my: 1.5 }} />
                    <Typography variant="h6" fontWeight={700}>{item.username}</Typography>
                    <Typography variant="body1" fontWeight={700} color="primary" mt={0.5}>
                      {item.points.toLocaleString()} 积分
                    </Typography>
                    <Stack direction="row" spacing={1} justifyContent="center" mt={1}>
                      <Chip label={`Lv.${item.level}`} size="small" color="primary" />
                      <Chip label={`${item.completedScenarios} 情景`} size="small" variant="outlined" />
                      <Chip label={`${item.reports} 举报`} size="small" variant="outlined" />
                    </Stack>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </Box>

        {/* Full Table */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><LinearProgress sx={{ width: 200 }} /></Box>
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>排名</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>用户</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>积分</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>等级</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>完成情景</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>举报次数</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.map(item => (
                  <TableRow
                    key={item.userId}
                    hover
                    sx={{ bgcolor: item.rank <= 3 ? 'warning.lighter' : 'inherit' }}
                  >
                    <TableCell>
                      <Typography variant="body2" fontWeight={700} color={item.rank <= 3 ? 'warning.main' : 'text.secondary'}>
                        #{item.rank}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar src={item.avatar} sx={{ width: 32, height: 32 }} />
                        <Typography variant="body2" fontWeight={600}>{item.username}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={700} color="primary">{item.points.toLocaleString()}</Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={`Lv.${item.level}`} size="small" color="primary" variant="outlined" />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{item.completedScenarios}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{item.reports}</Typography>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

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
