import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, FormControl, InputLabel, Select, MenuItem, Tooltip,
  LinearProgress, Stepper, Step, StepLabel, Paper, Snackbar, Alert, Grid,
  Accordion, AccordionSummary, AccordionDetails, Fab, Divider,
} from '@mui/material';
import { Plus, Edit, Eye, Trash2, Play, Star, Clock, Users, Sword, Trophy,
  ChevronDown, ChevronRight, CheckCircle2, XCircle, ArrowUp, ArrowDown } from 'lucide-react';
import { api } from '../../shared/services/apiService';

// ==================== Types ====================
interface ScenarioChoice {
  id?: string;
  choice_label: string;
  text: string;
  is_correct: boolean;
  feedback: string;
  points: number;
}

interface ScenarioStep {
  id?: string;
  step_order: number;
  narrative: string;
  scammer_message: string;
  question: string;
  choices: ScenarioChoice[];
}

interface ScenarioRecord {
  id: string;
  title: string;
  fraud_type_id: string;
  fraud_type_name?: string;
  emoji: string;
  difficulty: 'easy' | 'medium' | 'hard';
  description: string;
  total_points: number;
  estimated_minutes: number;
  completion_message: string;
  step_count?: number;
  play_count: number;
  complete_count: number;
  avg_score: number;
  status: string;
  steps?: ScenarioStep[];
  created_at: string;
  updated_at: string;
}

interface FraudTypeOption {
  id: string;
  name: string;
  emoji: string;
}

const EMPTY_STEP: ScenarioStep = {
  step_order: 1, narrative: '', scammer_message: '', question: '',
  choices: [
    { choice_label: 'A', text: '', is_correct: false, feedback: '', points: 0 },
    { choice_label: 'B', text: '', is_correct: true, feedback: '', points: 10 },
    { choice_label: 'C', text: '', is_correct: false, feedback: '', points: 0 },
  ],
};

export default function Scenarios() {
  const [data, setData] = useState<ScenarioRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ScenarioRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [fraudTypes, setFraudTypes] = useState<FraudTypeOption[]>([]);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });

  // Form state
  const [form, setForm] = useState<Partial<ScenarioRecord>>({});
  const [formSteps, setFormSteps] = useState<ScenarioStep[]>([]);

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/scenarios', { params: { page, page_size: pageSize } });
      const d = res.data ?? {};
      setData(d.list ?? []);
      setTotal(d.total ?? 0);
    } catch {
      setData([]);
    }
    setLoading(false);
  }, [page, pageSize]);

  const loadFraudTypes = useCallback(async () => {
    try {
      const res = await api.get('/admin/fraud-types', { params: { page: 1, page_size: 100 } });
      const d = res.data ?? {};
      const list = d.list ?? d ?? [];
      setFraudTypes(list.map((ft: any) => ({ id: ft.id, name: ft.name, emoji: ft.emoji || '' })));
    } catch {}
  }, []);

  useEffect(() => { loadData(); loadFraudTypes(); }, [loadData, loadFraudTypes]);

  const diffConfig = (d: string) => {
    switch (d) {
      case 'easy': return { label: '简单', color: 'success' as const };
      case 'medium': return { label: '中等', color: 'warning' as const };
      case 'hard': return { label: '困难', color: 'error' as const };
      default: return { label: d, color: 'default' as const };
    }
  };

  const openCreate = () => {
    setIsEdit(false);
    setForm({ title: '', fraud_type_id: '', emoji: '🎭', difficulty: 'medium', description: '',
              total_points: 100, estimated_minutes: 5, completion_message: '', status: 'active' });
    setFormSteps([{ ...EMPTY_STEP, step_order: 1 }]);
    setFormOpen(true);
  };

  const openEdit = async (item: ScenarioRecord) => {
    setIsEdit(true);
    // 获取完整数据（含步骤）
    try {
      const res = await api.get(`/admin/scenarios/${item.id}`);
      const detail = res.data ?? {};
      setForm({
        id: detail.id, title: detail.title, fraud_type_id: detail.fraud_type_id,
        emoji: detail.emoji || '🎭', difficulty: detail.difficulty || 'medium',
        description: detail.description || '', total_points: detail.total_points ?? 100,
        estimated_minutes: detail.estimated_minutes ?? 5,
        completion_message: detail.completion_message || '', status: detail.status || 'active',
      });
      const steps = detail.steps ?? [];
      setFormSteps(steps.length > 0 ? steps : [{ ...EMPTY_STEP, step_order: 1 }]);
    } catch {
      setForm(item);
      setFormSteps([{ ...EMPTY_STEP, step_order: 1 }]);
    }
    setFormOpen(true);
  };

  const openDetail = async (item: ScenarioRecord) => {
    try {
      const res = await api.get(`/admin/scenarios/${item.id}`);
      setSelected(res.data ?? item);
    } catch {
      setSelected(item);
    }
    setDetailOpen(true);
  };

  const handleSave = async () => {
    if (!form.title?.trim()) { showToast('请输入情景标题', 'warning'); return; }
    try {
      const payload = { ...form, steps: formSteps };
      if (isEdit && form.id) {
        await api.put(`/admin/scenarios/${form.id}`, payload);
        showToast('情景模拟修改已保存', 'success');
      } else {
        await api.post('/admin/scenarios', payload);
        showToast('情景模拟创建成功', 'success');
      }
      setFormOpen(false);
      loadData();
    } catch (err: any) {
      const msg = err?.message || err?.data?.message || '操作失败，请重试';
      console.error('Scenario save error:', err);
      showToast(msg, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此情景模拟？删除后不可恢复。')) return;
    try {
      await api.delete(`/admin/scenarios/${id}`);
      showToast('已删除', 'success');
      loadData();
    } catch {
      showToast('删除失败', 'error');
    }
  };

  // Step management
  const addStep = () => {
    setFormSteps(prev => [...prev, { ...EMPTY_STEP, step_order: prev.length + 1 }]);
  };
  const removeStep = (idx: number) => {
    setFormSteps(prev => prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, step_order: i + 1 })));
  };
  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= formSteps.length) return;
    setFormSteps(prev => {
      const arr = [...prev];
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return arr.map((s, i) => ({ ...s, step_order: i + 1 }));
    });
  };
  const updateStep = (idx: number, field: keyof ScenarioStep, value: any) => {
    setFormSteps(prev => prev.map((s, i) => i === idx ? { ...s, [field]: value } : s));
  };
  const updateChoice = (stepIdx: number, choiceIdx: number, field: keyof ScenarioChoice, value: any) => {
    setFormSteps(prev => prev.map((s, i) => {
      if (i !== stepIdx) return s;
      const choices = s.choices.map((c, ci) => ci === choiceIdx ? { ...c, [field]: value } : c);
      return { ...s, choices };
    }));
  };
  const addChoice = (stepIdx: number) => {
    setFormSteps(prev => prev.map((s, i) => {
      if (i !== stepIdx) return s;
      const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
      const nextLabel = labels[s.choices.length] || String.fromCharCode(65 + s.choices.length);
      return { ...s, choices: [...s.choices, { choice_label: nextLabel, text: '', is_correct: false, feedback: '', points: 0 }] };
    }));
  };
  const removeChoice = (stepIdx: number, choiceIdx: number) => {
    setFormSteps(prev => prev.map((s, i) => {
      if (i !== stepIdx) return s;
      return { ...s, choices: s.choices.filter((_, ci) => ci !== choiceIdx) };
    }));
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <LinearProgress sx={{ width: 200 }} />
      </Box>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>情景模拟管理</Typography>
            <Typography variant="body2" color="text.secondary">
              典型骗局情景模拟模块，支持多步骤对话交互，融入游戏化闯关体验
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={openCreate}>创建情景</Button>
        </Box>

        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 2 }}>
          {[
            { label: '情景总数', value: total, icon: Sword, color: '#4F6EF7' },
            { label: '总参与次数', value: data.reduce((s, i) => s + (i.play_count || 0), 0).toLocaleString(), icon: Play, color: '#10b981' },
            { label: '总完成次数', value: data.reduce((s, i) => s + (i.complete_count || 0), 0).toLocaleString(), icon: Trophy, color: '#f59e0b' },
            { label: '总奖励积分', value: data.reduce((s, i) => s + (i.total_points || 0), 0).toLocaleString(), icon: Star, color: '#ec4899' },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <Card key={i} variant="outlined">
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
                    <Icon size={16} color={stat.color} />
                  </Stack>
                  <Typography variant="h5" fontWeight={700} mt={0.5}>{stat.value}</Typography>
                </CardContent>
              </Card>
            );
          })}
        </Box>

        {/* Scenario Cards */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 2 }}>
          {data.map((item, i) => {
            const diff = diffConfig(item.difficulty);
            const completeRate = item.play_count > 0 ? Math.round((item.complete_count / item.play_count) * 100) : 0;
            return (
              <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                <Card variant="outlined" sx={{ '&:hover': { borderColor: 'primary.main', boxShadow: 2 }, cursor: 'pointer' }}
                  onClick={() => openDetail(item)}>
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Box sx={{ width: 48, height: 48, borderRadius: 2, bgcolor: '#eef1fb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26 }}>
                          {item.emoji}
                        </Box>
                        <Box>
                          <Typography variant="subtitle2" fontWeight={600}>{item.title}</Typography>
                          <Stack direction="row" spacing={0.5} mt={0.3}>
                            <Chip label={diff.label} size="small" color={diff.color} sx={{ height: 18, fontSize: 10 }} />
                            <Chip label={item.fraud_type_name || '未知类型'} size="small" variant="outlined" sx={{ height: 18, fontSize: 10 }} />
                          </Stack>
                        </Box>
                      </Stack>
                      <Stack direction="row" spacing={0.5}>
                        <Tooltip title="查看"><IconButton size="small" onClick={e => { e.stopPropagation(); openDetail(item); }}><Eye size={14} /></IconButton></Tooltip>
                        <Tooltip title="编辑"><IconButton size="small" onClick={e => { e.stopPropagation(); openEdit(item); }}><Edit size={14} /></IconButton></Tooltip>
                        <Tooltip title="删除"><IconButton size="small" color="error" onClick={e => { e.stopPropagation(); handleDelete(item.id); }}><Trash2 size={14} /></IconButton></Tooltip>
                      </Stack>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{item.description}</Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1, mb: 1.5 }}>
                      <Box sx={{ p: 1, borderRadius: 1, bgcolor: 'action.hover', textAlign: 'center' }}>
                        <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center">
                          <Play size={11} color="#4F6EF7" />
                          <Typography variant="body2" fontWeight={700} color="primary.main">{(item.play_count || 0).toLocaleString()}</Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">参与</Typography>
                      </Box>
                      <Box sx={{ p: 1, borderRadius: 1, bgcolor: 'action.hover', textAlign: 'center' }}>
                        <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center">
                          <Users size={11} color="#10b981" />
                          <Typography variant="body2" fontWeight={700} color="success.main">{completeRate}%</Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">完成率</Typography>
                      </Box>
                      <Box sx={{ p: 1, borderRadius: 1, bgcolor: 'action.hover', textAlign: 'center' }}>
                        <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center">
                          <Star size={11} color="#f59e0b" />
                          <Typography variant="body2" fontWeight={700} color="warning.main">{item.avg_score ?? 0}</Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">均分</Typography>
                      </Box>
                    </Box>
                    <Stack direction="row" spacing={2}>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Clock size={11} />
                        <Typography variant="caption" color="text.secondary">{item.estimated_minutes || 0}分钟</Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary">{item.step_count ?? 0} 步骤</Typography>
                      <Typography variant="caption" color="text.secondary">{item.total_points || 0} 积分</Typography>
                    </Stack>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </Box>

        {/* Pagination */}
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button size="small" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</Button>
            <Typography variant="body2" color="text.secondary">{page} / {Math.max(1, Math.ceil(total / pageSize))}</Typography>
            <Button size="small" disabled={page >= Math.ceil(total / pageSize)} onClick={() => setPage(p => p + 1)}>下一页</Button>
          </Stack>
        </Box>

        {/* Detail Dialog */}
        <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
          {selected && (
            <>
              <DialogTitle>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{ fontSize: 30 }}>{selected.emoji}</Box>
                  <Box>
                    <Typography variant="h6">{selected.title}</Typography>
                    <Chip label={selected.fraud_type_name || '未知类型'} size="small" variant="outlined" sx={{ height: 18, fontSize: 10 }} />
                  </Box>
                </Stack>
              </DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2}>
                  <Typography variant="body2">{selected.description}</Typography>
                  {selected.completion_message && (
                    <Paper variant="outlined" sx={{ p: 2, bgcolor: 'success.50' }}>
                      <Typography variant="caption" color="text.secondary">完成提示</Typography>
                      <Typography variant="body2">{selected.completion_message}</Typography>
                    </Paper>
                  )}
                  {/* Steps preview */}
                  {(selected.steps && selected.steps.length > 0) ? (
                    <Box>
                      <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                        步骤详情 ({selected.steps.length} 步)
                      </Typography>
                      {selected.steps.map((step, si) => (
                        <Accordion key={step.id || si} defaultExpanded={si === 0} sx={{ mb: 0.5 }}>
                          <AccordionSummary expandIcon={<ChevronDown size={16} />}>
                            <Stack direction="row" spacing={1} alignItems="center">
                              <Chip label={`第${step.step_order}步`} size="small" color="primary" sx={{ height: 20, fontSize: 10 }} />
                              <Typography variant="body2" fontWeight={500} noWrap sx={{ maxWidth: 400 }}>
                                {step.narrative || step.scammer_message || '(未设置)'}
                              </Typography>
                            </Stack>
                          </AccordionSummary>
                          <AccordionDetails>
                            <Stack spacing={1}>
                              {step.narrative && <Typography variant="body2"><strong>旁白：</strong>{step.narrative}</Typography>}
                              {step.scammer_message && <Typography variant="body2" color="error"><strong>骗子话术：</strong>{step.scammer_message}</Typography>}
                              {step.question && <Typography variant="body2"><strong>问题：</strong>{step.question}</Typography>}
                              {step.choices && step.choices.length > 0 && (
                                <Box sx={{ mt: 1 }}>
                                  <Typography variant="caption" color="text.secondary">选项：</Typography>
                                  {step.choices.map((c, ci) => (
                                    <Paper key={ci} variant="outlined" sx={{ p: 1, mb: 0.5, display: 'flex', alignItems: 'center', gap: 1,
                                      bgcolor: c.is_correct ? 'rgba(16,185,129,0.06)' : 'transparent' }}>
                                      <Chip label={c.choice_label} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 700 }} />
                                      <Typography variant="body2" sx={{ flex: 1 }}>{c.text}</Typography>
                                      {c.is_correct ? <CheckCircle2 size={14} color="#10b981" /> : <XCircle size={14} color="#999" />}
                                      <Typography variant="caption" color="text.secondary">{c.points}分</Typography>
                                    </Paper>
                                  ))}
                                </Box>
                              )}
                            </Stack>
                          </AccordionDetails>
                        </Accordion>
                      ))}
                    </Box>
                  ) : (
                    <Box>
                      <Typography variant="subtitle2" fontWeight={600} gutterBottom>情景步数预览</Typography>
                      <Stepper activeStep={-1} alternativeLabel>
                        {Array.from({ length: selected.step_count || 0 }, (_, i) => (
                          <Step key={i}><StepLabel>第{i + 1}步</StepLabel></Step>
                        ))}
                      </Stepper>
                    </Box>
                  )}
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 2 }}>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Typography variant="h6" color="primary.main">{(selected.play_count || 0).toLocaleString()}</Typography>
                      <Typography variant="caption">参与次数</Typography>
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Typography variant="h6" color="success.main">{(selected.complete_count || 0).toLocaleString()}</Typography>
                      <Typography variant="caption">完成次数</Typography>
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 2, textAlign: 'center' }}>
                      <Typography variant="h6" color="warning.main">{selected.avg_score ?? 0}</Typography>
                      <Typography variant="caption">平均得分</Typography>
                    </Paper>
                  </Box>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setDetailOpen(false)}>关闭</Button>
                <Button variant="contained" onClick={() => { setDetailOpen(false); openEdit(selected); }}>编辑情景</Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* Create/Edit Dialog */}
        <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="lg" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>{isEdit ? '编辑情景模拟' : '创建情景模拟'}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2.5}>
              {/* Basic info */}
              <Typography variant="subtitle2" color="primary">基本信息</Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 8 }}>
                  <TextField label="情景标题" fullWidth size="small" value={form.title || ''} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <TextField label="Emoji" fullWidth size="small" value={form.emoji || ''} onChange={e => setForm(f => ({ ...f, emoji: e.target.value }))} />
                </Grid>
              </Grid>
              <Grid container spacing={2}>
                <Grid size={{ xs: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>诈骗类型</InputLabel>
                    <Select value={form.fraud_type_id || ''} label="诈骗类型" onChange={e => setForm(f => ({ ...f, fraud_type_id: e.target.value }))}>
                      {fraudTypes.map(ft => <MenuItem key={ft.id} value={ft.id}>{ft.emoji} {ft.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>难度</InputLabel>
                    <Select value={form.difficulty || 'medium'} label="难度" onChange={e => setForm(f => ({ ...f, difficulty: e.target.value as any }))}>
                      <MenuItem value="easy">简单</MenuItem>
                      <MenuItem value="medium">中等</MenuItem>
                      <MenuItem value="hard">困难</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid size={{ xs: 4 }}>
                  <FormControl fullWidth size="small">
                    <InputLabel>状态</InputLabel>
                    <Select value={form.status || 'active'} label="状态" onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                      <MenuItem value="active">启用</MenuItem>
                      <MenuItem value="draft">草稿</MenuItem>
                      <MenuItem value="disabled">禁用</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
              <TextField label="情景描述" fullWidth multiline rows={2} size="small" value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
              <TextField label="完成提示语" fullWidth multiline rows={2} size="small" value={form.completion_message || ''} onChange={e => setForm(f => ({ ...f, completion_message: e.target.value }))} placeholder="用户完成情景后显示的提示信息" />
              <Grid container spacing={2}>
                <Grid size={{ xs: 6 }}>
                  <TextField label="奖励积分" type="number" fullWidth size="small" value={form.total_points ?? 100} onChange={e => setForm(f => ({ ...f, total_points: Number(e.target.value) }))} />
                </Grid>
                <Grid size={{ xs: 6 }}>
                  <TextField label="预计时间(分钟)" type="number" fullWidth size="small" value={form.estimated_minutes ?? 5} onChange={e => setForm(f => ({ ...f, estimated_minutes: Number(e.target.value) }))} />
                </Grid>
              </Grid>

              <Divider />
              {/* Steps */}
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="subtitle2" color="primary">步骤与选项 ({formSteps.length} 步)</Typography>
                <Button size="small" variant="outlined" startIcon={<Plus size={14} />} onClick={addStep}>添加步骤</Button>
              </Stack>

              {formSteps.map((step, sIdx) => (
                <Paper key={sIdx} variant="outlined" sx={{ p: 2 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip label={`第 ${step.step_order} 步`} size="small" color="primary" sx={{ height: 22, fontSize: 11, fontWeight: 700 }} />
                    </Stack>
                    <Stack direction="row" spacing={0.5}>
                      <IconButton size="small" disabled={sIdx === 0} onClick={() => moveStep(sIdx, -1)}><ArrowUp size={14} /></IconButton>
                      <IconButton size="small" disabled={sIdx === formSteps.length - 1} onClick={() => moveStep(sIdx, 1)}><ArrowDown size={14} /></IconButton>
                      <IconButton size="small" color="error" disabled={formSteps.length <= 1} onClick={() => removeStep(sIdx)}><Trash2 size={14} /></IconButton>
                    </Stack>
                  </Stack>
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12 }}>
                      <TextField label="旁白/场景描述" fullWidth size="small" multiline rows={1}
                        value={step.narrative} onChange={e => updateStep(sIdx, 'narrative', e.target.value)}
                        placeholder="描述当前情景背景，例如：你收到一条短信..." />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                      <TextField label="骗子话术" fullWidth size="small" multiline rows={1}
                        value={step.scammer_message} onChange={e => updateStep(sIdx, 'scammer_message', e.target.value)}
                        placeholder="骗子发送的消息，例如：恭喜你中奖了！请点击链接领取..." />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                      <TextField label="问题" fullWidth size="small"
                        value={step.question} onChange={e => updateStep(sIdx, 'question', e.target.value)}
                        placeholder="需要用户回答的问题，例如：你应该怎么做？" />
                    </Grid>
                  </Grid>

                  {/* Choices */}
                  <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, mb: 0.5, display: 'block' }}>选项</Typography>
                  {step.choices.map((choice, cIdx) => (
                    <Paper key={cIdx} variant="outlined" sx={{ p: 1, mb: 0.5, display: 'flex', alignItems: 'center', gap: 1,
                      bgcolor: choice.is_correct ? 'rgba(16,185,129,0.04)' : 'transparent' }}>
                      <Chip label={choice.choice_label} size="small" sx={{ height: 20, fontSize: 10, fontWeight: 700, minWidth: 24 }} />
                      <TextField size="small" placeholder="选项文本" value={choice.text} onChange={e => updateChoice(sIdx, cIdx, 'text', e.target.value)}
                        sx={{ flex: 1, '& .MuiInputBase-input': { fontSize: 12, py: 0.5 } }} />
                      <Tooltip title={choice.is_correct ? '正确答案' : '设为正确'}>
                        <IconButton size="small" onClick={() => updateChoice(sIdx, cIdx, 'is_correct', !choice.is_correct)}
                          sx={{ color: choice.is_correct ? '#10b981' : '#999' }}>
                          {choice.is_correct ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                        </IconButton>
                      </Tooltip>
                      <TextField size="small" placeholder="反馈" value={choice.feedback} onChange={e => updateChoice(sIdx, cIdx, 'feedback', e.target.value)}
                        sx={{ width: 140, '& .MuiInputBase-input': { fontSize: 11, py: 0.5 } }} />
                      <TextField size="small" type="number" label="分" value={choice.points} onChange={e => updateChoice(sIdx, cIdx, 'points', Number(e.target.value))}
                        sx={{ width: 70, '& .MuiInputBase-input': { fontSize: 11, py: 0.5 } }} />
                      <IconButton size="small" color="error" disabled={step.choices.length <= 2} onClick={() => removeChoice(sIdx, cIdx)}>
                        <Trash2 size={12} />
                      </IconButton>
                    </Paper>
                  ))}
                  <Button size="small" sx={{ mt: 0.5 }} startIcon={<Plus size={12} />} onClick={() => addChoice(sIdx)}>添加选项</Button>
                </Paper>
              ))}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFormOpen(false)}>取消</Button>
            <Button variant="contained" onClick={handleSave}>{isEdit ? '保存修改' : '创建'}</Button>
          </DialogActions>
        </Dialog>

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
      </Stack>
    </motion.div>
  );
}
