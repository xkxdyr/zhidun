import { useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Tabs, Tab, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Chip, Button, Stack,
  IconButton, Tooltip, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Select, MenuItem, FormControl, InputLabel, FormGroup,
  FormControlLabel, Switch, Slider, Alert, Paper, LinearProgress, Divider,
  TablePagination, Snackbar,
} from '@mui/material';
import {
  Brain, Play, Pause, Plus, Eye, CheckCircle, XCircle, Search,
  RefreshCw, History, Shield, AlertTriangle, Database, FileText,
  GitBranch, ArrowLeft, Filter, Zap, Rocket, Layers, BarChart3,
} from 'lucide-react';
import type {
  SelfLearnTask, SelfLearnReviewItem, SelfLearnMaterial,
  SelfLearnGenerateType, SelfLearnReviewStatus,
} from '../mock/types';
import {
  getSelfLearnTasks, getSelfLearnReviews, getSelfLearnMaterials,
  updateSelfLearnTask, createSelfLearnTask, reviewSelfLearnItem,
  getModelConfigs, rollbackMaterial, startSelfLearnTask, stopSelfLearnTask,
} from '../mock/api';
import type { ModelConfig } from '../mock/types';

const generateTypeLabels: Record<SelfLearnGenerateType, { label: string; icon: React.ReactNode; color: string }> = {
  fraud_case: { label: '诈骗案例', icon: <Shield size={14} />, color: '#4F6EF7' },
  script: { label: '反诈话术', icon: <FileText size={14} />, color: '#10b981' },
  risk_rule: { label: '风险规则', icon: <AlertTriangle size={14} />, color: '#f59e0b' },
  knowledge: { label: '知识条目', icon: <Database size={14} />, color: '#8b5cf6' },
};

const statusChips: Record<string, { label: string; color: any }> = {
  idle: { label: '待启动', color: 'default' },
  running: { label: '运行中', color: 'info' },
  paused: { label: '已暂停', color: 'warning' },
  completed: { label: '已完成', color: 'success' },
};

const reviewStatusChips: Record<SelfLearnReviewStatus, { label: string; color: any }> = {
  pending: { label: '待审核', color: 'warning' },
  approved: { label: '已通过', color: 'success' },
  rejected: { label: '已驳回', color: 'error' },
  modified: { label: '已修改', color: 'info' },
};

const contaminationColor: Record<string, any> = {
  low: 'success',
  medium: 'warning',
  high: 'error',
};

type TabKey = 'tasks' | 'reviews' | 'materials';

export default function SelfLearning() {
  const [tabKey, setTabKey] = useState<TabKey>('tasks');
  const [tasks, setTasks] = useState<SelfLearnTask[]>([]);
  const [reviews, setReviews] = useState<SelfLearnReviewItem[]>([]);
  const [materials, setMaterials] = useState<SelfLearnMaterial[]>([]);
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // review pagination
  const [revPage, setRevPage] = useState(0);
  const [revRows, setRevRows] = useState(10);
  const [revTotal, setRevTotal] = useState(0);
  const [revStatusFilter, setRevStatusFilter] = useState<SelfLearnReviewStatus | ''>('');

  // material pagination
  const [matPage, setMatPage] = useState(0);
  const [matRows, setMatRows] = useState(10);
  const [matTotal, setMatTotal] = useState(0);
  const [matTypeFilter, setMatTypeFilter] = useState<SelfLearnGenerateType | ''>('');

  // dialogs
  const [taskDialog, setTaskDialog] = useState(false);
  const [reviewDialog, setReviewDialog] = useState(false);
  const [detailDialog, setDetailDialog] = useState(false);
  const [editTask, setEditTask] = useState<SelfLearnTask | null>(null);
  const [selectedReview, setSelectedReview] = useState<SelfLearnReviewItem | null>(null);
  const [selectedMaterial, setSelectedMaterial] = useState<SelfLearnMaterial | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [snackbar, setSnackbar] = useState('');

  // new task form
  const [newTask, setNewTask] = useState({
    name: '', modelId: '', sourceTypes: ['fraud_case'] as SelfLearnGenerateType[],
    generationCount: 30, temperature: 0.7, topP: 0.9, version: 'v1.0',
    sourceFilter: 'high',
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [t, m] = await Promise.all([getSelfLearnTasks(), getModelConfigs()]);
    setTasks(t);
    setModels(m);
    // 获取待审核数量
    try {
      const pendingRes = await getSelfLearnReviews(1, 1, { status: 'pending' });
      setPendingCount(pendingRes.total);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  const fetchReviews = useCallback(async (page = 0, pageSize = 10, status: SelfLearnReviewStatus | '' = '') => {
    const filters: Record<string, any> = {};
    if (status) filters.status = status;
    const r = await getSelfLearnReviews(page + 1, pageSize, filters);
    setReviews(r.list);
    setRevTotal(r.total);
  }, []);

  const fetchMaterials = useCallback(async (page = 0, pageSize = 10, type: SelfLearnGenerateType | '' = '') => {
    const filters: Record<string, any> = {};
    if (type) filters.type = type;
    const r = await getSelfLearnMaterials(page + 1, pageSize, filters);
    setMaterials(r.list);
    setMatTotal(r.total);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { if (tabKey === 'reviews') fetchReviews(); }, [tabKey, fetchReviews]);
  useEffect(() => { if (tabKey === 'materials') fetchMaterials(); }, [tabKey, fetchMaterials]);

  const handleTaskAction = async (task: SelfLearnTask, action: string) => {
    let updated: SelfLearnTask | undefined;
    if (action === 'start') updated = await startSelfLearnTask(task.id);
    else if (action === 'stop') updated = await stopSelfLearnTask(task.id);
    else if (action === 'toggle') updated = await updateSelfLearnTask(task.id, { enabled: !task.enabled });
    if (updated) {
      setTasks(prev => prev.map(t => t.id === updated!.id ? updated! : t));
      setSnackbar(action === 'start' ? '学习任务已启动' : action === 'stop' ? '已暂停任务' : '开关状态已更新');
    }
  };

  const handleCreateTask = async () => {
    if (!newTask.name || !newTask.modelId) return;
    const task = await createSelfLearnTask({
      name: newTask.name,
      modelId: newTask.modelId,
      modelName: models.find(m => m.id === newTask.modelId)?.name || '',
      sourceTypes: newTask.sourceTypes,
      sourceFilter: newTask.sourceFilter,
      generationCount: newTask.generationCount,
      temperature: newTask.temperature,
      topP: newTask.topP,
      status: 'idle',
      enabled: true,
      version: newTask.version,
    });
    setTasks(prev => [task, ...prev]);
    setTaskDialog(false);
    setNewTask({ name: '', modelId: '', sourceTypes: ['fraud_case'], generationCount: 30, temperature: 0.7, topP: 0.9, version: 'v1.0', sourceFilter: 'high' });
    setSnackbar('学习任务创建成功');
  };

  const handleReview = async (status: SelfLearnReviewStatus) => {
    if (!selectedReview) return;
    const updated = await reviewSelfLearnItem(selectedReview.id, status, reviewComment);
    if (updated) {
      setReviews(prev => prev.map(r => r.id === updated.id ? updated : r));
      setSnackbar(status === 'approved' ? '已通过审核，加入素材库' : '已驳回');
    }
    setReviewDialog(false);
    setReviewComment('');
  };

  const handleRollback = async (material: SelfLearnMaterial) => {
    const rv = material.rollbackVersion || material.version;
    await rollbackMaterial(material.id, rv);
    setMaterials(prev => prev.map(m => m.id === material.id ? { ...m, isActive: false, rollbackVersion: rv } : m));
    setSnackbar(`素材已回退至版本 ${rv}`);
  };

  const renderTasks = () => (
    <Stack spacing={2}>
      {/* Stats */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 2 }}>
        {[
          { label: '学习任务', value: tasks.length, icon: Brain, color: '#4F6EF7' },
          { label: '运行中', value: tasks.filter(t => t.status === 'running').length, icon: Play, color: '#10b981' },
          { label: '已生成数据', value: tasks.reduce((s, t) => s + t.totalGenerated, 0), icon: Layers, color: '#8b5cf6' },
          { label: '已入库', value: tasks.reduce((s, t) => s + t.totalApproved, 0), icon: Database, color: '#f59e0b' },
          { label: '驳回率', value: `${tasks.reduce((s, t) => s + t.totalRejected, 0) > 0 ? Math.round(tasks.reduce((s, t) => s + t.totalRejected, 0) / Math.max(1, tasks.reduce((s, t) => s + t.totalGenerated, 0)) * 100) : 0}%`, icon: BarChart3, color: '#ef4444' },
        ].map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">{s.label}</Typography>
                  <Box sx={{ color: s.color }}>{<s.icon size={16} />}</Box>
                </Stack>
                <Typography variant="h5" fontWeight={700} mt={0.5}>{s.value}</Typography>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </Box>

      {/* Actions */}
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h6" fontWeight={600}>学习任务列表</Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={fetchData} size="small">刷新</Button>
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => { setEditTask(null); setTaskDialog(true); }} size="small">
            新建任务
          </Button>
        </Stack>
      </Stack>

      {/* Task Table */}
      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: 'action.hover' }}>
              {['任务名称', '模型', '版本', '来源类型', '生成/审核/入库', '状态', '启用', '操作'].map(h => (
                <TableCell key={h} sx={{ fontWeight: 600, fontSize: 12 }}>{h}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {tasks.map(task => (
              <TableRow key={task.id} hover>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Brain size={14} style={{ color: '#4F6EF7' }} />
                    <Typography variant="body2" fontWeight={600}>{task.name}</Typography>
                  </Stack>
                </TableCell>
                <TableCell>
                  <Chip label={task.modelName} size="small" variant="outlined" sx={{ fontSize: 11 }} />
                </TableCell>
                <TableCell>
                  <Chip label={task.version} size="small" color="primary" variant="outlined" sx={{ fontFamily: 'monospace', fontSize: 11 }} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    {task.sourceTypes.map(t => (
                      <Chip key={t} label={generateTypeLabels[t].label} size="small" sx={{ fontSize: 10, height: 20 }} />
                    ))}
                  </Stack>
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <Chip label={`${task.totalGenerated}`} size="small" sx={{ fontSize: 10, height: 20, bgcolor: '#e8eaf6' }} />
                    <Typography variant="caption" color="text.secondary">/</Typography>
                    <Chip label={`${task.totalReviewed}`} size="small" sx={{ fontSize: 10, height: 20, bgcolor: '#fff3e0' }} />
                    <Typography variant="caption" color="text.secondary">/</Typography>
                    <Chip label={`${task.totalApproved}`} size="small" color="success" sx={{ fontSize: 10, height: 20 }} />
                  </Stack>
                </TableCell>
                <TableCell>
                  <Chip label={statusChips[task.status].label} size="small" color={statusChips[task.status].color} />
                </TableCell>
                <TableCell>
                  <Switch size="small" checked={task.enabled} onChange={() => handleTaskAction(task, 'toggle')} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    {task.status === 'idle' && (
                      <Tooltip title="启动任务"><IconButton size="small" color="success" onClick={() => handleTaskAction(task, 'start')}><Play size={14} /></IconButton></Tooltip>
                    )}
                    {task.status === 'running' && (
                      <Tooltip title="暂停任务"><IconButton size="small" color="warning" onClick={() => handleTaskAction(task, 'stop')}><Pause size={14} /></IconButton></Tooltip>
                    )}
                    <Tooltip title="查看详情"><IconButton size="small" onClick={() => { setEditTask(task); setTaskDialog(true); }}><Eye size={14} /></IconButton></Tooltip>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );

  const renderReviews = () => (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h6" fontWeight={600}>审核队列</Typography>
        <Stack direction="row" spacing={1}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>审核状态</InputLabel>
            <Select value={revStatusFilter} label="审核状态" onChange={e => {
              const v = e.target.value as SelfLearnReviewStatus | '';
              setRevStatusFilter(v);
              setRevPage(0);
              fetchReviews(0, revRows, v);
            }}>
              <MenuItem value="">全部</MenuItem>
              <MenuItem value="pending">待审核</MenuItem>
              <MenuItem value="approved">已通过</MenuItem>
              <MenuItem value="rejected">已驳回</MenuItem>
            </Select>
          </FormControl>
          <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={() => fetchReviews(revPage, revRows, revStatusFilter)} size="small">刷新</Button>
        </Stack>
      </Stack>

      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: 'action.hover' }}>
              {['ID', '来源任务', '版本', '生成类型', 'AI评分', '污染风险', '状态', '操作'].map(h => (
                <TableCell key={h} sx={{ fontWeight: 600, fontSize: 12 }}>{h}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {reviews.map(item => (
              <TableRow key={item.id} hover>
                <TableCell>
                  <Typography variant="caption" fontFamily="monospace" color="text.secondary">{item.id}</Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" fontWeight={500}>{item.taskName}</Typography>
                  <Typography variant="caption" color="text.secondary">{item.sourceNames.slice(0, 2).join(', ')}</Typography>
                </TableCell>
                <TableCell>
                  <Chip label={item.version} size="small" color="primary" variant="outlined" sx={{ fontFamily: 'monospace' }} />
                </TableCell>
                <TableCell>
                  <Chip
                    icon={generateTypeLabels[item.generatedType].icon}
                    label={generateTypeLabels[item.generatedType].label}
                    size="small" variant="outlined"
                    sx={{ borderColor: generateTypeLabels[item.generatedType].color, color: generateTypeLabels[item.generatedType].color }}
                  />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <LinearProgress variant="determinate" value={item.aiScore} sx={{ width: 60, height: 6, borderRadius: 3 }} />
                    <Typography variant="caption" fontWeight={600}>{item.aiScore}分</Typography>
                  </Stack>
                </TableCell>
                <TableCell>
                  <Chip label={{ low: '低', medium: '中', high: '高' }[item.contaminationRisk]} size="small" color={contaminationColor[item.contaminationRisk]} />
                </TableCell>
                <TableCell>
                  <Chip label={reviewStatusChips[item.status].label} size="small" color={reviewStatusChips[item.status].color} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    <Tooltip title="详情"><IconButton size="small" onClick={() => { setSelectedReview(item); setDetailDialog(true); }}><Eye size={14} /></IconButton></Tooltip>
                    {item.status === 'pending' && (
                      <>
                        <Tooltip title="通过"><IconButton size="small" color="success" onClick={() => { setSelectedReview(item); setReviewComment('AI评估合理，同意入库'); setReviewDialog(true); }}><CheckCircle size={14} /></IconButton></Tooltip>
                        <Tooltip title="驳回"><IconButton size="small" color="error" onClick={() => { setSelectedReview(item); setReviewComment('数据存在重复，不予通过'); setReviewDialog(true); }}><XCircle size={14} /></IconButton></Tooltip>
                      </>
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination component="div" count={revTotal} page={revPage} onPageChange={(_, p) => { setRevPage(p); fetchReviews(p, revRows, revStatusFilter); }} rowsPerPage={revRows} onRowsPerPageChange={e => { const v = parseInt(e.target.value, 10); setRevRows(v); setRevPage(0); fetchReviews(0, v, revStatusFilter); }} labelRowsPerPage="每页:" />
    </Stack>
  );

  const renderMaterials = () => (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h6" fontWeight={600}>素材库（AI生成入库）</Typography>
        <Stack direction="row" spacing={1}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>素材类型</InputLabel>
            <Select value={matTypeFilter} label="素材类型" onChange={e => {
              const v = e.target.value as SelfLearnGenerateType | '';
              setMatTypeFilter(v);
              setMatPage(0);
              fetchMaterials(0, matRows, v);
            }}>
              <MenuItem value="">全部</MenuItem>
              <MenuItem value="fraud_case">诈骗案例</MenuItem>
              <MenuItem value="script">反诈话术</MenuItem>
              <MenuItem value="risk_rule">风险规则</MenuItem>
              <MenuItem value="knowledge">知识条目</MenuItem>
            </Select>
          </FormControl>
          <Button variant="outlined" startIcon={<RefreshCw size={16} />} onClick={() => fetchMaterials(matPage, matRows, matTypeFilter)} size="small">刷新</Button>
        </Stack>
      </Stack>

      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: 'action.hover' }}>
              {['素材ID', '类型', '版本', '来源任务', '合并至', '合并时间', '状态', '操作'].map(h => (
                <TableCell key={h} sx={{ fontWeight: 600, fontSize: 12 }}>{h}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {materials.map(mat => (
              <TableRow key={mat.id} hover sx={{ opacity: mat.isActive ? 1 : 0.5 }}>
                <TableCell>
                  <Typography variant="caption" fontFamily="monospace" color="text.secondary">{mat.id}</Typography>
                </TableCell>
                <TableCell>
                  <Chip label={generateTypeLabels[mat.type].label} size="small" sx={{ bgcolor: generateTypeLabels[mat.type].color, color: '#fff', fontSize: 11 }} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <Chip label={mat.sourceVersion} size="small" color="primary" variant="outlined" sx={{ fontFamily: 'monospace' }} />
                    {mat.rollbackVersion && <Chip label={`↩${mat.rollbackVersion}`} size="small" color="warning" variant="outlined" sx={{ fontSize: 10 }} />}
                  </Stack>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" fontWeight={500}>{mat.sourceTaskName}</Typography>
                </TableCell>
                <TableCell>
                  <Chip label={mat.mergedTo} size="small" variant="outlined" sx={{ fontFamily: 'monospace', fontSize: 10 }} />
                </TableCell>
                <TableCell>
                  <Typography variant="caption" color="text.secondary">{mat.mergedAt}</Typography>
                </TableCell>
                <TableCell>
                  <Chip label={mat.isActive ? '生效中' : '已回退'} size="small" color={mat.isActive ? 'success' : 'default'} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    <Tooltip title="查看详情"><IconButton size="small" onClick={() => { setSelectedMaterial(mat); setDetailDialog(true); }}><Eye size={14} /></IconButton></Tooltip>
                    {mat.isActive && (
                      <Tooltip title="回退版本"><IconButton size="small" color="warning" onClick={() => handleRollback(mat)}><History size={14} /></IconButton></Tooltip>
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination component="div" count={matTotal} page={matPage} onPageChange={(_, p) => { setMatPage(p); fetchMaterials(p, matRows, matTypeFilter); }} rowsPerPage={matRows} onRowsPerPageChange={e => { const v = parseInt(e.target.value, 10); setMatRows(v); setMatPage(0); fetchMaterials(0, v, matTypeFilter); }} labelRowsPerPage="每页:" />
    </Stack>
  );

  const renderTaskDialog = () => (
    <Dialog open={taskDialog} onClose={() => setTaskDialog(false)} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Stack direction="row" spacing={1} alignItems="center">
          <Brain size={18} />
          <span>{editTask ? '任务详情' : '新建学习任务'}</span>
        </Stack>
      </DialogTitle>
      <DialogContent>
        {editTask ? (
          <Stack spacing={2} mt={1}>
            <TextField label="任务名称" value={editTask.name} fullWidth InputProps={{ readOnly: true }} />
            <TextField label="模型" value={editTask.modelName} fullWidth InputProps={{ readOnly: true }} />
            <TextField label="版本" value={editTask.version} fullWidth InputProps={{ readOnly: true }} />
            <Stack direction="row" spacing={2}>
              <Box flex={1}><TextField label="已生成" value={editTask.totalGenerated} fullWidth InputProps={{ readOnly: true }} /></Box>
              <Box flex={1}><TextField label="已审核" value={editTask.totalReviewed} fullWidth InputProps={{ readOnly: true }} /></Box>
              <Box flex={1}><TextField label="已入库" value={editTask.totalApproved} fullWidth InputProps={{ readOnly: true }} /></Box>
            </Stack>
            <TextField label="创建时间" value={editTask.createdAt} fullWidth InputProps={{ readOnly: true }} />
          </Stack>
        ) : (
          <Stack spacing={2} mt={1}>
            <TextField label="任务名称" value={newTask.name} onChange={e => setNewTask(p => ({ ...p, name: e.target.value }))} placeholder="例如：诈骗案例扩展学习" fullWidth />
            <FormControl fullWidth>
              <InputLabel>选择模型</InputLabel>
              <Select value={newTask.modelId} label="选择模型" onChange={e => setNewTask(p => ({ ...p, modelId: e.target.value }))}>
                {models.filter(m => m.status === 'connected').map(m => (
                  <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl fullWidth>
              <InputLabel>来源数据类型</InputLabel>
              <Select multiple value={newTask.sourceTypes} label="来源数据类型" onChange={e => setNewTask(p => ({ ...p, sourceTypes: e.target.value as SelfLearnGenerateType[] }))}>
                <MenuItem value="fraud_case">诈骗案例</MenuItem>
                <MenuItem value="script">反诈话术</MenuItem>
                <MenuItem value="risk_rule">风险规则</MenuItem>
                <MenuItem value="knowledge">知识条目</MenuItem>
              </Select>
            </FormControl>
            <TextField label="版本号" value={newTask.version} onChange={e => setNewTask(p => ({ ...p, version: e.target.value }))} placeholder="v1.0" fullWidth />
            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary">生成数量: {newTask.generationCount}</Typography>
              <Slider value={newTask.generationCount} onChange={(_, v) => setNewTask(p => ({ ...p, generationCount: v as number }))} min={5} max={100} step={5} marks={[{ value: 5, label: '5' }, { value: 50, label: '50' }, { value: 100, label: '100' }]} />
            </Stack>
            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary">温度 (创造性): {newTask.temperature.toFixed(1)}</Typography>
              <Slider value={newTask.temperature} onChange={(_, v) => setNewTask(p => ({ ...p, temperature: v as number }))} min={0.1} max={1.5} step={0.1} />
            </Stack>
            <Alert severity="info" icon={false} sx={{ fontSize: 12 }}>
              <Typography variant="caption">开启后，AI模型将基于原始样本数据自动生成新的内容，并进入审核队列。审核通过后标记版本入库，确保数据可回溯、降低污染风险。</Typography>
            </Alert>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setTaskDialog(false)}>关闭</Button>
        {!editTask && <Button variant="contained" startIcon={<Zap size={16} />} onClick={handleCreateTask}>创建任务</Button>}
      </DialogActions>
    </Dialog>
  );

  const renderDetailDialog = () => {
    const item = selectedReview || (selectedMaterial && {
      taskName: selectedMaterial.sourceTaskName,
      version: selectedMaterial.sourceVersion,
      generatedType: selectedMaterial.type,
      generatedData: selectedMaterial.content,
      aiScore: 0,
      aiEvaluation: '已入库素材',
      contaminationRisk: 'low',
      riskReason: '',
      sourceNames: [selectedMaterial.sourceTaskName],
    });

    if (!item) return null;

    return (
      <Dialog open={detailDialog} onClose={() => { setDetailDialog(false); setSelectedReview(null); setSelectedMaterial(null); }} maxWidth="md" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <Eye size={18} />
            <span>{selectedReview ? '审核详情' : '素材详情'}</span>
            {selectedReview && (
              <Chip label={reviewStatusChips[selectedReview.status].label} size="small" color={reviewStatusChips[selectedReview.status].color} />
            )}
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            {selectedReview && (
              <>
                <Stack direction="row" spacing={2}>
                  <Box flex={1}>
                    <Typography variant="caption" color="text.secondary">来源任务</Typography>
                    <Typography variant="body2" fontWeight={600}>{selectedReview.taskName}</Typography>
                  </Box>
                  <Box flex={1}>
                    <Typography variant="caption" color="text.secondary">版本</Typography>
                    <Chip label={selectedReview.version} size="small" color="primary" variant="outlined" sx={{ fontFamily: 'monospace' }} />
                  </Box>
                  <Box flex={1}>
                    <Typography variant="caption" color="text.secondary">AI评分</Typography>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <LinearProgress variant="determinate" value={selectedReview.aiScore} sx={{ width: 80, height: 6, borderRadius: 3 }} />
                      <Typography variant="body2" fontWeight={700}>{selectedReview.aiScore}分</Typography>
                    </Stack>
                  </Box>
                </Stack>
                <TextField label="AI评估意见" value={selectedReview.aiEvaluation} multiline rows={2} fullWidth InputProps={{ readOnly: true }} />
                <Stack direction="row" spacing={2}>
                  <Box flex={1}>
                    <Typography variant="caption" color="text.secondary">污染风险</Typography>
                    <Chip label={{ low: '低风险', medium: '中风险', high: '高风险' }[selectedReview.contaminationRisk]} size="small" color={contaminationColor[selectedReview.contaminationRisk]} />
                  </Box>
                  <Box flex={1}>
                    <Typography variant="caption" color="text.secondary">风险原因</Typography>
                    <Typography variant="body2">{selectedReview.riskReason}</Typography>
                  </Box>
                </Stack>
                <Divider />
                <Typography variant="caption" color="text.secondary" fontWeight={600}>原始样本来源</Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap">
                  {selectedReview.sourceNames.map((n, i) => (
                    <Chip key={i} label={n} size="small" variant="outlined" sx={{ fontSize: 11 }} />
                  ))}
                </Stack>
              </>
            )}
            <Divider />
            <Typography variant="caption" color="text.secondary" fontWeight={600}>生成数据内容</Typography>
            <Paper variant="outlined" sx={{ p: 2, bgcolor: 'action.hover', maxHeight: 300, overflow: 'auto' }}>
              <pre style={{ margin: 0, fontSize: 12, fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
                {JSON.stringify(item.generatedData, null, 2)}
              </pre>
            </Paper>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setDetailDialog(false); setSelectedReview(null); setSelectedMaterial(null); }}>关闭</Button>
          {selectedReview?.status === 'pending' && (
            <>
              <Button color="error" variant="outlined" startIcon={<XCircle size={16} />} onClick={() => {
                setDetailDialog(false);
                setReviewComment('审核不合格');
                setReviewDialog(true);
              }}>驳回</Button>
              <Button color="success" variant="contained" startIcon={<CheckCircle size={16} />} onClick={() => {
                setDetailDialog(false);
                setReviewComment('审核通过，入库');
                setReviewDialog(true);
              }}>通过</Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    );
  };

  const renderReviewDialog = () => (
    <Dialog open={reviewDialog} onClose={() => setReviewDialog(false)} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Stack direction="row" spacing={1} alignItems="center">
          <GitBranch size={18} />
          <span>审核决策</span>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <Alert severity="info" sx={{ fontSize: 12 }}>
            {selectedReview && (
              <Typography variant="caption">
                正在审核 <b>{selectedReview.taskName}</b> 生成的 <b>{generateTypeLabels[selectedReview.generatedType].label}</b> 类数据，
                AI评分 <b>{selectedReview.aiScore}分</b>，污染风险等级为 <b>{{ low: '低', medium: '中', high: '高' }[selectedReview.contaminationRisk]}</b>
              </Typography>
            )}
          </Alert>
          <TextField label="审核意见" value={reviewComment} onChange={e => setReviewComment(e.target.value)} multiline rows={3} placeholder="输入审核意见..." fullWidth />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReviewDialog(false)}>取消</Button>
        <Button color="error" variant="outlined" startIcon={<XCircle size={16} />} onClick={() => handleReview('rejected')}>驳回</Button>
        <Button color="success" variant="contained" startIcon={<CheckCircle size={16} />} onClick={() => handleReview('approved')}>通过入库</Button>
      </DialogActions>
    </Dialog>
  );

  return (
    <Box>
      {/* Header */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 32, height: 32, borderRadius: 1.5, bgcolor: '#ede9fe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Brain size={18} color="#7c3aed" />
          </Box>
          <Typography variant="h5" fontWeight={700}>自我学习</Typography>
          <Chip label="AI 驱动" size="small" color="secondary" variant="outlined" sx={{ fontSize: 10, height: 20 }} />
        </Stack>
        <Alert severity="info" sx={{ py: 0, fontSize: 12 }} icon={<Brain size={14} />}>
          基于原样本生成新数据 → AI审核评估 → 人工审核 → 标记版本入库 → 可回溯
        </Alert>
      </Stack>

      {/* Tabs */}
      <Tabs value={tabKey} onChange={(_, v) => setTabKey(v)} sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tab icon={<Brain size={16} />} iconPosition="start" label="学习任务" value="tasks" />
        <Tab icon={<Search size={16} />} iconPosition="start" label={
          <Stack direction="row" spacing={0.5} alignItems="center">
            <span>审核队列</span>
            {(() => { return pendingCount > 0 ? <Chip label={pendingCount} size="small" color="error" sx={{ height: 18, fontSize: 10, minWidth: 20 }} /> : null; })()}
          </Stack>
        } value="reviews" />
        <Tab icon={<Database size={16} />} iconPosition="start" label="素材库" value="materials" />
      </Tabs>

      {tabKey === 'tasks' && renderTasks()}
      {tabKey === 'reviews' && renderReviews()}
      {tabKey === 'materials' && renderMaterials()}

      {/* Dialogs */}
      {renderTaskDialog()}
      {renderReviewDialog()}
      {renderDetailDialog()}

      {/* Snackbar */}
      <Snackbar
        open={!!snackbar}
        autoHideDuration={3000}
        onClose={() => setSnackbar('')}
        message={snackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}
