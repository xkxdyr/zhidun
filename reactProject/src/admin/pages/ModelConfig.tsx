import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Chip, IconButton, Tooltip,
  Button, Tabs, Tab, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Select, MenuItem, FormControl, InputLabel, OutlinedInput, Checkbox, ListItemText, Slider,
  Switch, FormControlLabel, Stack, LinearProgress, Alert, Paper,
  Pagination,
} from '@mui/material';
import {
  Bot, Plus, Edit, Trash2, Zap, CheckCircle, XCircle,
  Clock, Activity, MessageSquare, Play, RefreshCw, AlertTriangle,
  Settings, Brain, FileText, TestTube, Sparkles,
} from 'lucide-react';
import type { ModelConfig, PromptTemplate, ModelCallLog } from '../mock/types';
import {
  getModelConfigs, createModelConfig, updateModelConfig, testModelConnection, disconnectModelConfig,
  testModelConfigConnection, getModelCallLogs,
  getPromptTemplates, createPromptTemplate, updatePromptTemplate, deletePromptTemplate, generatePromptTemplate, initializePromptTemplates,
  getModelCallStats, deleteModelConfig,
} from '../mock/api';
import type { ModelCallStats } from '../mock/api';

// 各提供商的默认配置和格式提示
const providerDefaults: Record<string, { endpoint: string; modelExamples: string; desc: string }> = {
  openai: {
    endpoint: 'https://api.openai.com/v1/chat/completions',
    modelExamples: 'gpt-4o, gpt-4-turbo, gpt-3.5-turbo',
    desc: 'OpenAI 兼容格式，Endpoint 以 /v1/chat/completions 结尾',
  },
  anthropic: {
    endpoint: 'https://api.anthropic.com/v1/messages',
    modelExamples: 'claude-3-5-sonnet-20241022, claude-3-opus-20240229',
    desc: 'Anthropic Messages API，Endpoint 以 /v1/messages 结尾',
  },
  qwen: {
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    modelExamples: 'qwen-plus, qwen-max, qwen-turbo',
    desc: '阿里云通义千问，兼容 OpenAI 格式',
  },
  glm: {
    endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    modelExamples: 'glm-4-plus, glm-4-flash',
    desc: '智谱 GLM，兼容 OpenAI 格式',
  },
  deepseek: {
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    modelExamples: 'deepseek-chat, deepseek-reasoner',
    desc: 'DeepSeek，兼容 OpenAI 格式',
  },
  hunyuan: {
    endpoint: 'https://api.hunyuan.cloud.tencent.com/v1/chat/completions',
    modelExamples: 'hunyuan-lite, hunyuan-pro, hunyuan-turbo',
    desc: '腾讯混元，兼容 OpenAI 格式',
  },
  ollama: {
    endpoint: 'http://localhost:11434/v1/chat/completions',
    modelExamples: 'qwen2.5:7b, deepseek-r1:8b, llama3.2:3b',
    desc: 'Ollama 本地模型，无需 API Key，Endpoint 以 /v1/chat/completions 结尾',
  },
};

// Mock model configs
export default function ModelConfigPage() {
  const [tabValue, setTabValue] = useState(0);
  const [configs, setConfigs] = useState<ModelConfig[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [logs, setLogs] = useState<ModelCallLog[]>([]);
  const [logsPage, setLogsPage] = useState(1);
  const [logsTotal, setLogsTotal] = useState(0);
  const logsPageSize = 10;
  const [callStats, setCallStats] = useState<ModelCallStats>({ todayCalls: 0, avgResponseTime: 0 });
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [editConfig, setEditConfig] = useState<ModelConfig | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTemplate, setEditTemplate] = useState<PromptTemplate | null>(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);

  // 表单受控状态
  const [formName, setFormName] = useState('');
  const [formProvider, setFormProvider] = useState('openai');
  const [formModelName, setFormModelName] = useState('');
  const [formApiEndpoint, setFormApiEndpoint] = useState('');
  const [formApiKey, setFormApiKey] = useState('');
  const [formTemperature, setFormTemperature] = useState(0.7);
  const [formMaxTokens, setFormMaxTokens] = useState(4096);
  const [formIsDefault, setFormIsDefault] = useState(false);
  const [formSupportsVision, setFormSupportsVision] = useState(false);
  const [formSupportsAudio, setFormSupportsAudio] = useState(false);
  const [formApplicableScenarios, setFormApplicableScenarios] = useState<string[]>([]);
  const [formWeight, setFormWeight] = useState(100);
  const [formAutoAdjust, setFormAutoAdjust] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ status: string; message: string; responseTime?: number } | null>(null);

  // 模板表单受控状态
  const [tplFormName, setTplFormName] = useState('');
  const [tplFormScenario, setTplFormScenario] = useState('反诈劝阻');
  const [tplFormDesc, setTplFormDesc] = useState('');
  const [tplFormSystemPrompt, setTplFormSystemPrompt] = useState('');
  const [tplFormTemperature, setTplFormTemperature] = useState(0.7);
  const [tplFormMaxTokens, setTplFormMaxTokens] = useState(2048);

  // AI 生成 Prompt 状态
  const [generateModelId, setGenerateModelId] = useState('');
  const [generateRequirement, setGenerateRequirement] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');
  const [generateSuccessMsg, setGenerateSuccessMsg] = useState('');

  // 一键初始化状态
  const [initDialogOpen, setInitDialogOpen] = useState(false);
  const [initModelIds, setInitModelIds] = useState<string[]>([]);
  const [initializing, setInitializing] = useState(false);
  const [initResults, setInitResults] = useState<Array<{ scenario: string; name?: string; status: string; error?: string; responseTime?: number; modelUsed?: string }> | null>(null);

  const resetForm = (cfg: ModelConfig | null) => {
    setFormName(cfg?.name || '');
    setFormProvider(cfg?.provider || 'openai');
    setFormModelName(cfg?.modelName || '');
    setFormApiEndpoint(cfg?.apiEndpoint || '');
    setFormApiKey(cfg?.apiKey || '');
    setFormTemperature(cfg?.temperature || 0.7);
    setFormMaxTokens(cfg?.maxTokens || 4096);
    setFormIsDefault(cfg?.isDefault || false);
    setFormSupportsVision(cfg?.supportsVision || false);
    setFormSupportsAudio(cfg?.supportsAudio || false);
    setFormApplicableScenarios(cfg?.applicableScenarios || []);
    setFormWeight(cfg?.weight ?? 100);
    setFormAutoAdjust(cfg?.autoAdjust || false);
  };

  const openDialog = (cfg: ModelConfig | null) => {
    setEditConfig(cfg);
    resetForm(cfg);
    setTestResult(null);
    setDialogOpen(true);
  };

  const handleTestConnection = async () => {
    if (!formApiEndpoint.trim()) return;
    if (!formApiKey.trim() && formProvider !== 'ollama') return;
    setTestingConnection(true);
    setTestResult(null);
    try {
      const result = await testModelConfigConnection({
        api_endpoint: formApiEndpoint.trim(),
        api_key: formApiKey.trim(),
        model_name: formModelName.trim(),
        provider: formProvider,
        supports_vision: formSupportsVision,
        supports_audio: formSupportsAudio,
      });
      setTestResult(result);
    } catch {
      setTestResult({ status: 'error', message: '测试失败，请检查网络或参数' });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    const payload = {
      name: formName,
      provider: formProvider,
      model_name: formModelName,
      api_endpoint: formApiEndpoint,
      api_key: formApiKey,
      temperature: formTemperature,
      max_tokens: formMaxTokens,
      is_default: formIsDefault,
      supports_vision: formSupportsVision,
      supports_audio: formSupportsAudio,
      applicable_scenarios: formApplicableScenarios,
      weight: formWeight,
      auto_adjust: formAutoAdjust,
    };
    try {
      if (editConfig) {
        await updateModelConfig(editConfig.id, payload as any);
      } else {
        await createModelConfig(payload as any);
      }
      // 刷新列表
      const newConfigs = await getModelConfigs();
      setConfigs(newConfigs);
    } catch {
      // fallback
    } finally {
      setSaving(false);
      setDialogOpen(false);
    }
  };

  // 日志分页加载
  const fetchLogs = async (page: number) => {
    try {
      const result = await getModelCallLogs(page, logsPageSize);
      setLogs(result.list);
      setLogsTotal(result.total);
      setLogsPage(result.page);
    } catch { /* ignore */ }
  };

  const handleRefreshLogs = () => {
    fetchLogs(logsPage);
    // 同时刷新调用统计
    getModelCallStats().then(s => setCallStats(s)).catch(() => {});
  };

  const handleLogsPageChange = (_: any, page: number) => {
    fetchLogs(page);
  };

  useEffect(() => {
    Promise.all([
      getModelConfigs(),
      getPromptTemplates(),
      getModelCallLogs(1, logsPageSize),
      getModelCallStats(),
    ]).then(([c, t, l, s]) => {
      setConfigs(c);
      setTemplates(t);
      setLogs(l.list);
      setLogsTotal(l.total);
      setLogsPage(l.page);
      setCallStats(s);
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, []);

  const handleTest = async (id: string) => {
    setTestingId(id);
    const result = await testModelConnection(id);
    setConfigs(prev => prev.map(c => c.id === id ? { ...c, status: result.status, lastTestAt: result.lastTestAt, responseTime: result.responseTime } : c));
    setTestingId(null);
  };

  const handleDisconnect = async (id: string) => {
    await disconnectModelConfig(id);
    setConfigs(prev => prev.map(c => c.id === id ? { ...c, status: 'disconnected' as ModelConfig['status'], responseTime: 0 } : c));
  };

  const handlePromptDelete = (id: string) => {
    setDeletingId(id);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    const success = await deleteModelConfig(deletingId);
    if (success) {
      setConfigs(prev => prev.filter(c => c.id !== deletingId));
    }
    setDeleting(false);
    setDeleteConfirmOpen(false);
    setDeletingId(null);
  };

  // 模板表单重置
  const resetTplForm = (tpl: PromptTemplate | null) => {
    setTplFormName(tpl?.name || '');
    setTplFormScenario(tpl?.scenario || '反诈劝阻');
    setTplFormDesc(tpl?.description || '');
    setTplFormSystemPrompt(tpl?.systemPrompt || '');
    setTplFormTemperature(tpl?.temperature || 0.7);
    setTplFormMaxTokens(tpl?.maxTokens || 2048);
    setGenerateModelId('');
    setGenerateRequirement('');
    setGenerateError('');
    setGenerateSuccessMsg('');
    setInitModelIds([]);
    setInitResults(null);
  };

  const handleGeneratePrompt = async () => {
    if (!generateModelId.trim()) {
      setGenerateError('请先选择一个模型');
      return;
    }
    if (!generateRequirement.trim()) {
      setGenerateError('请输入需求描述');
      return;
    }
    setGenerating(true);
    setGenerateError('');
    setGenerateSuccessMsg('');
    try {
      const result = await generatePromptTemplate({
        model_config_id: generateModelId,
        scenario: tplFormScenario,
        requirement: generateRequirement,
      });
      if (result.success && result.data) {
        setTplFormName(result.data.name);
        setTplFormDesc(result.data.description);
        setTplFormSystemPrompt(result.data.systemPrompt);
        setTplFormTemperature(result.data.temperature);
        setTplFormMaxTokens(result.data.maxTokens);
        setGenerateSuccessMsg(`生成成功 (${result.data.responseTime}ms)`);
      } else {
        setGenerateError(result.message || '生成失败');
      }
    } catch {
      setGenerateError('生成失败，请检查网络');
    } finally {
      setGenerating(false);
    }
  };

  const [savingTemplate, setSavingTemplate] = useState(false);

  const handleSaveTemplate = async () => {
    if (!tplFormName.trim()) return;
    setSavingTemplate(true);
    const payload = {
      name: tplFormName.trim(),
      scenario: tplFormScenario,
      description: tplFormDesc.trim(),
      system_prompt: tplFormSystemPrompt,
      temperature: tplFormTemperature,
      max_tokens: tplFormMaxTokens,
    };
    try {
      if (editTemplate) {
        await updatePromptTemplate(editTemplate.id, payload as any);
      } else {
        await createPromptTemplate(payload);
      }
      const newTemplates = await getPromptTemplates();
      setTemplates(newTemplates);
    } catch { /* ignore */ }
    setSavingTemplate(false);
    setTemplateDialogOpen(false);
  };

  const handleDeleteTemplate = async (id: string) => {
    await deletePromptTemplate(id);
    setTemplates(prev => prev.filter(t => t.id !== id));
  };

  const handleInitTemplates = async () => {
    if (initModelIds.length === 0) return;
    setInitializing(true);
    setInitResults(null);
    try {
      const result = await initializePromptTemplates({ model_config_ids: initModelIds });
      if (result.success && result.data) {
        setInitResults(result.data.items);
        // 刷新模板列表
        const newTemplates = await getPromptTemplates();
        setTemplates(newTemplates);
      } else {
        setInitResults([{ scenario: '全部', status: 'failed', error: result.message || '初始化失败' }]);
      }
    } catch {
      setInitResults([{ scenario: '全部', status: 'failed', error: '网络异常' }]);
    } finally {
      setInitializing(false);
    }
  };

  const providerLabel = (p: string) => {
    const map: Record<string, string> = {
      openai: 'OpenAI', anthropic: 'Anthropic', ollama: 'Ollama', qwen: '通义千问', glm: '智谱GLM',
      deepseek: 'DeepSeek', hunyuan: '腾讯混元', custom: '自定义',
    };
    return map[p] || p;
  };

  const statusChip = (status: string) => {
    switch (status) {
      case 'connected': return <Chip size="small" label="已连接" color="success" icon={<CheckCircle size={12} />} />;
      case 'disconnected': return <Chip size="small" label="未连接" color="default" icon={<XCircle size={12} />} />;
      case 'error': return <Chip size="small" label="异常" color="error" icon={<AlertTriangle size={12} />} />;
      default: return null;
    }
  };

  const renderConfigTab = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="h6">大模型配置</Typography>
        <Button
          variant="contained"
          startIcon={<Plus size={16} />}
          onClick={() => openDialog(null)}
        >
          添加模型
        </Button>
      </Box>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>模型名称</TableCell>
              <TableCell>提供商</TableCell>
              <TableCell>模型标识</TableCell>
              <TableCell>能力</TableCell>
              <TableCell>适用场景</TableCell>
              <TableCell>状态</TableCell>
              <TableCell>权重</TableCell>
              <TableCell>响应时间</TableCell>
              <TableCell>操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {configs.map(cfg => (
              <TableRow key={cfg.id} hover>
                <TableCell>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Bot size={14} />
                    <Typography variant="body2" fontWeight={600}>{cfg.name}</Typography>
                    {cfg.isDefault && <Chip size="small" label="默认" color="primary" variant="outlined" sx={{ height: 18, fontSize: 10 }} />}
                  </Stack>
                </TableCell>
                <TableCell>
                  <Chip size="small" label={providerLabel(cfg.provider)} variant="outlined" />
                </TableCell>
                <TableCell>
                  <Typography variant="caption" sx={{ fontFamily: 'monospace', bgcolor: 'action.hover', px: 1, py: 0.5, borderRadius: 1 }}>
                    {cfg.provider}/{cfg.modelName}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    {cfg.supportsVision ? <Chip size="small" label="图片" color="info" icon={<CheckCircle size={10} />} /> : null}
                    {cfg.supportsAudio ? <Chip size="small" label="语音" color="secondary" icon={<CheckCircle size={10} />} /> : null}
                    {!cfg.supportsVision && !cfg.supportsAudio ? <Typography variant="caption" color="text.disabled">纯文本</Typography> : null}
                  </Stack>
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} flexWrap="wrap">
                    {cfg.applicableScenarios && cfg.applicableScenarios.length > 0
                      ? cfg.applicableScenarios.slice(0, 3).map(s => <Chip key={s} size="small" label={s} variant="outlined" />)
                      : <Chip size="small" label="全部场景" color="default" variant="outlined" />
                    }
                    {cfg.applicableScenarios && cfg.applicableScenarios.length > 3 && (
                      <Chip size="small" label={`+${cfg.applicableScenarios.length - 3}`} variant="outlined" />
                    )}
                  </Stack>
                </TableCell>
                <TableCell>{statusChip(cfg.status)}</TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <Typography variant="caption" fontWeight={600}>{cfg.weight ?? 100}</Typography>
                    {cfg.autoAdjust && (
                      <Chip size="small" label="自动" color="info" variant="outlined" sx={{ height: 18, fontSize: 10 }} />
                    )}
                  </Stack>
                </TableCell>
                <TableCell>
                  {cfg.responseTime ? (
                    <Typography variant="caption" color="text.secondary">
                      {cfg.responseTime}ms
                    </Typography>
                  ) : (
                    <Typography variant="caption" color="text.disabled">--</Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    <Tooltip title="测试连接">
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => handleTest(cfg.id)}
                        disabled={testingId === cfg.id}
                      >
                        {testingId === cfg.id ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
                      </IconButton>
                    </Tooltip>
                    {cfg.status === 'connected' && (
                      <Tooltip title="断开连接">
                        <IconButton size="small" color="warning" onClick={() => handleDisconnect(cfg.id)}>
                          <XCircle size={14} />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="编辑">
                      <IconButton size="small" onClick={() => openDialog(cfg)}>
                        <Edit size={14} />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="删除">
                      <IconButton size="small" color="error" onClick={() => handlePromptDelete(cfg.id)}>
                        <Trash2 size={14} />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Config Edit Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <Bot size={18} />
            <span>{editConfig ? '编辑模型配置' : '添加模型配置'}</span>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="配置名称" value={formName} onChange={e => setFormName(e.target.value)} size="small" fullWidth />
            <FormControl size="small" fullWidth>
              <InputLabel>提供商</InputLabel>
              <Select value={formProvider} onChange={e => {
                const p = e.target.value;
                setFormProvider(p);
                // 自动填充Endpoint和模型提示
                if (providerDefaults[p]) {
                  setFormApiEndpoint(providerDefaults[p].endpoint);
                } else {
                  setFormApiEndpoint('');
                }
              }} label="提供商">
                <MenuItem value="openai">OpenAI</MenuItem>
                <MenuItem value="anthropic">Anthropic</MenuItem>
                <MenuItem value="ollama">Ollama（本地）</MenuItem>
                <MenuItem value="qwen">通义千问</MenuItem>
                <MenuItem value="glm">智谱GLM</MenuItem>
                <MenuItem value="deepseek">DeepSeek</MenuItem>
                <MenuItem value="hunyuan">腾讯混元</MenuItem>
                <MenuItem value="custom">自定义</MenuItem>
              </Select>
            </FormControl>
            {/* 提供商格式说明 */}
            {providerDefaults[formProvider] && (
              <Alert severity="info" variant="outlined" sx={{ py: 0 }}>
                <Typography variant="caption">
                  {providerDefaults[formProvider].desc}
                </Typography>
              </Alert>
            )}
            <TextField label="模型标识" value={formModelName} onChange={e => setFormModelName(e.target.value)} size="small" fullWidth
              placeholder={providerDefaults[formProvider]?.modelExamples || '如: gpt-4o'}
              helperText={`示例: ${providerDefaults[formProvider]?.modelExamples || '如: gpt-4o, deepseek-chat'}`} />
            <TextField label="API Endpoint" value={formApiEndpoint} onChange={e => setFormApiEndpoint(e.target.value)} size="small" fullWidth
              placeholder={providerDefaults[formProvider]?.endpoint || 'https://api.example.com/v1/chat/completions'} />
            <TextField label="API Key" value={formApiKey} onChange={e => setFormApiKey(e.target.value)} size="small" fullWidth type="password" />
            <Box>
              <Typography variant="caption" color="text.secondary">Temperature: {formTemperature}</Typography>
              <Slider value={formTemperature} onChange={(_, v) => setFormTemperature(v as number)} min={0} max={2} step={0.1} size="small" />
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">最大 Token: {formMaxTokens}</Typography>
              <Slider value={formMaxTokens} onChange={(_, v) => setFormMaxTokens(v as number)} min={512} max={32768} step={256} size="small" />
            </Box>
            <Stack direction="row" spacing={2}>
              <FormControlLabel
                control={<Switch checked={formSupportsVision} onChange={(_, v) => setFormSupportsVision(v)} />}
                label="支持图片"
              />
              <FormControlLabel
                control={<Switch checked={formSupportsAudio} onChange={(_, v) => setFormSupportsAudio(v)} />}
                label="支持语音"
              />
            </Stack>
            <FormControl size="small" fullWidth>
              <InputLabel>适用场景</InputLabel>
              <Select
                multiple
                value={formApplicableScenarios}
                onChange={e => setFormApplicableScenarios(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                input={<OutlinedInput label="适用场景" />}
                renderValue={(selected) => (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {(selected as string[]).map((v) => (
                      <Chip key={v} label={v} size="small" />
                    ))}
                  </Box>
                )}
              >
                {['反诈劝阻', '知识问答', '风险研判', '情景模拟', '举报处理', '情感分析'].map(s => (
                  <MenuItem key={s} value={s}>
                    <Checkbox checked={formApplicableScenarios.includes(s)} />
                    <ListItemText primary={s} />
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            {/* 权重设置 */}
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Stack spacing={1}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="caption" fontWeight={600}>模型权重</Typography>
                  <Typography variant="caption" color="text.secondary">
                    当前权重: <strong>{formWeight}</strong> (范围 0-1000)
                  </Typography>
                </Stack>
                <Slider
                  value={formWeight}
                  onChange={(_, v) => setFormWeight(v as number)}
                  min={0}
                  max={1000}
                  step={10}
                  size="small"
                  valueLabelDisplay="auto"
                />
                <Typography variant="caption" color="text.secondary">
                  权重越高，被选中的概率越大。设为 0 表示停用该模型。多个模型按权重比例随机分配请求。
                </Typography>
                <FormControlLabel
                  control={<Switch checked={formAutoAdjust} onChange={(_, v) => setFormAutoAdjust(v)} />}
                  label="自动调整权重（根据成功率和响应速度动态调整）"
                />
              </Stack>
            </Paper>

            <FormControlLabel
              control={<Switch checked={formIsDefault} onChange={(_, v) => setFormIsDefault(v)} />}
              label="设为默认模型（兜底）"
            />
            {/* 测试连接 */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Button
                variant="outlined"
                size="small"
                startIcon={testingConnection ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
                onClick={handleTestConnection}
                disabled={testingConnection || !formApiEndpoint.trim() || (!formApiKey.trim() && formProvider !== 'ollama')}
              >
                {testingConnection ? '测试中...' : '测试连接'}
              </Button>
              {testResult && (
                <Chip
                  size="small"
                  icon={testResult.status === 'connected' ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
                  label={`${testResult.status === 'connected' ? '连接成功' : '连接失败'}${testResult.responseTime != null ? ` (${testResult.responseTime}ms)` : ''}`}
                  color={testResult.status === 'connected' ? 'success' : 'error'}
                  variant="outlined"
                />
              )}
            </Box>
            {testResult && testResult.status !== 'connected' && (
              <Typography variant="caption" color="error.main">{testResult.message}</Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>取消</Button>
          <Button variant="contained" onClick={handleSaveConfig} disabled={saving || !formName.trim()}>
            {saving ? '保存中...' : '保存'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <AlertTriangle size={18} color="#ef4444" />
            <span>确认删除</span>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            确定要删除该模型配置吗？此操作不可撤销，删除后该模型的调用日志将保留但无法再使用该模型。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteConfirmOpen(false)} disabled={deleting}>取消</Button>
          <Button variant="contained" color="error" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? '删除中...' : '确认删除'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );

  const renderPromptTab = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="h6">Prompt 模板管理</Typography>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            color="secondary"
            startIcon={<Sparkles size={16} />}
            onClick={() => { setInitModelIds([]); setInitResults(null); setInitDialogOpen(true); }}
          >
            初始化模板
          </Button>
          <Button
            variant="contained"
            startIcon={<Plus size={16} />}
            onClick={() => { setEditTemplate(null); resetTplForm(null); setTemplateDialogOpen(true); }}
          >
            新增模板
          </Button>
        </Stack>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 2 }}>
        {templates.map(tpl => (
          <motion.div
            key={tpl.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card variant="outlined">
              <CardContent>
                <Stack spacing={1.5}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Stack direction="row" spacing={1} alignItems="center">
                      <MessageSquare size={16} />
                      <Typography variant="subtitle2">{tpl.name}</Typography>
                    </Stack>
                    <Chip size="small" label={tpl.scenario} variant="outlined" color={tpl.status === 'active' ? 'success' : 'default'} />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">{tpl.description}</Typography>
                  <Box sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 1, maxHeight: 100, overflow: 'auto' }}>
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', fontSize: 11, whiteSpace: 'pre-wrap' }}>
                      {tpl.systemPrompt}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={2}>
                    <Typography variant="caption" color="text.secondary">
                      温度: {tpl.temperature}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      MaxToken: {tpl.maxTokens}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      使用: {tpl.useCount}次
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                    <IconButton size="small" onClick={() => { setEditTemplate(tpl); resetTplForm(tpl); setTemplateDialogOpen(true); }}>
                      <Edit size={14} />
                    </IconButton>
                    <IconButton size="small" color="error" onClick={() => handleDeleteTemplate(tpl.id)}><Trash2 size={14} /></IconButton>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </Box>

      {/* Template Edit Dialog */}
      <Dialog open={templateDialogOpen} onClose={() => setTemplateDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <FileText size={18} />
            <span>{editTemplate ? '编辑Prompt模板' : '新增Prompt模板'}</span>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="模板名称" value={tplFormName} onChange={e => setTplFormName(e.target.value)} size="small" fullWidth />
            <FormControl size="small" fullWidth>
              <InputLabel>应用场景</InputLabel>
              <Select value={tplFormScenario} onChange={e => setTplFormScenario(e.target.value)} label="应用场景">
                <MenuItem value="反诈劝阻">反诈劝阻</MenuItem>
                <MenuItem value="知识问答">知识问答</MenuItem>
                <MenuItem value="风险研判">风险研判</MenuItem>
                <MenuItem value="情景模拟">情景模拟</MenuItem>
                <MenuItem value="举报处理">举报处理</MenuItem>
                <MenuItem value="情感分析">情感分析</MenuItem>
              </Select>
            </FormControl>
            <TextField label="描述" value={tplFormDesc} onChange={e => setTplFormDesc(e.target.value)} size="small" fullWidth />
            <TextField
              label="System Prompt"
              value={tplFormSystemPrompt}
              onChange={e => setTplFormSystemPrompt(e.target.value)}
              multiline
              rows={8}
              size="small"
              fullWidth
              sx={{ '& textarea': { fontFamily: 'monospace', fontSize: 12 } }}
              helperText="使用 {变量名} 作为动态替换占位符，如 {user_input}、{fraud_type}、{risk_level}"
            />
            <Stack direction="row" spacing={2}>
              <Box flex={1}>
                <Typography variant="caption">Temperature: {tplFormTemperature}</Typography>
                <Slider value={tplFormTemperature} onChange={(_, v) => setTplFormTemperature(v as number)} min={0} max={2} step={0.1} size="small" />
              </Box>
              <Box flex={1}>
                <Typography variant="caption">Max Tokens: {tplFormMaxTokens}</Typography>
                <Slider value={tplFormMaxTokens} onChange={(_, v) => setTplFormMaxTokens(v as number)} min={128} max={8192} step={128} size="small" />
              </Box>
            </Stack>

            {/* AI 生成 Prompt 区域 */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Sparkles size={16} color="#6366f1" />
                  <Typography variant="subtitle2" fontWeight={600}>AI 生成 Prompt 模板</Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  选择已配置的大模型，描述你的需求，AI 将自动生成 System Prompt 并填入表单
                </Typography>
                <FormControl size="small" fullWidth>
                  <InputLabel>选择生成模型</InputLabel>
                  <Select
                    value={generateModelId}
                    onChange={e => { setGenerateModelId(e.target.value); setGenerateError(''); }}
                    label="选择生成模型"
                  >
                    {configs.filter(c => c.status === 'connected').map(c => (
                      <MenuItem key={c.id} value={c.id}>{c.name} ({c.provider}/{c.modelName})</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  label="需求描述"
                  value={generateRequirement}
                  onChange={e => setGenerateRequirement(e.target.value)}
                  size="small"
                  fullWidth
                  multiline
                  rows={2}
                  placeholder="例如：需要一段劝阻刷单诈骗的话术，语气要温和但有说服力…"
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={generating ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    onClick={handleGeneratePrompt}
                    disabled={generating || !generateModelId || !generateRequirement.trim()}
                  >
                    {generating ? '生成中...' : '开始生成'}
                  </Button>
                  {generateError && <Typography variant="caption" color="error.main">{generateError}</Typography>}
                  {generateSuccessMsg && <Chip size="small" label={generateSuccessMsg} color="success" variant="outlined" />}
                </Box>
              </Stack>
            </Paper>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTemplateDialogOpen(false)} disabled={savingTemplate}>取消</Button>
          <Button variant="contained" onClick={handleSaveTemplate} disabled={savingTemplate || !tplFormName.trim()}>
            {savingTemplate ? '保存中...' : '保存'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 一键初始化 Prompt 模板 Dialog */}
      <Dialog open={initDialogOpen} onClose={() => !initializing && setInitDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <Sparkles size={18} color="#6366f1" />
            <span>一键初始化 Prompt 模板</span>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              选择一个或多个已连接的大模型，系统将并行调用它们为 6 个业务场景生成 Prompt 模板。多模型可加速生成。
            </Typography>

            <FormControl size="small" fullWidth disabled={initializing}>
              <InputLabel>选择生成模型（可多选）</InputLabel>
              <Select
                multiple
                value={initModelIds}
                onChange={e => setInitModelIds(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                input={<OutlinedInput label="选择生成模型（可多选）" />}
                renderValue={(selected) => (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {(selected as string[]).map((id) => {
                      const cfg = configs.find(c => c.id === id);
                      return <Chip key={id} size="small" label={cfg ? `${cfg.name}` : id} />;
                    })}
                  </Box>
                )}
              >
                {configs.filter(c => c.status === 'connected').map(c => (
                  <MenuItem key={c.id} value={c.id}>
                    <Checkbox checked={initModelIds.includes(c.id)} />
                    <ListItemText primary={c.name} secondary={`${c.provider}/${c.modelName}`} />
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* 进度 / 结果展示 */}
            {initializing && (
              <Box sx={{ textAlign: 'center', py: 2 }}>
                <RefreshCw size={28} className="animate-spin" color="#6366f1" />
                <Typography variant="body2" sx={{ mt: 1 }}>
                  正在使用 {initModelIds.length} 个模型并行生成 6 个场景的模板...
                </Typography>
                <LinearProgress sx={{ mt: 1 }} />
              </Box>
            )}

            {initResults && !initializing && (
              <Paper variant="outlined" sx={{ p: 1.5, maxHeight: 280, overflow: 'auto' }}>
                <Stack spacing={0.5}>
                  {initResults.map((r, i) => (
                    <Stack key={i} direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                      <Stack direction="row" spacing={1} alignItems="center">
                        {r.status === 'generated' ? (
                          <CheckCircle size={14} color="#2e7d32" />
                        ) : r.status === 'skipped' ? (
                          <CheckCircle size={14} color="#9e9e9e" />
                        ) : (
                          <AlertTriangle size={14} color="#d32f2f" />
                        )}
                        <Typography variant="caption">{r.scenario}</Typography>
                      </Stack>
                      <Typography
                        variant="caption"
                        color={r.status === 'generated' ? 'success.main' : r.status === 'skipped' ? 'text.disabled' : 'error.main'}
                      >
                        {r.status === 'generated'
                          ? `${r.name} · ${r.modelUsed || ''} (${r.responseTime}ms)`
                          : r.status === 'skipped'
                            ? '已有模板，跳过'
                            : (r.error || '失败')}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Paper>
            )}

            {initResults && !initializing && (
              <Alert severity={
                initResults.filter(r => r.status === 'failed').length > 0 ? 'warning' : 'success'
              } variant="outlined" sx={{ py: 0 }}>
                生成 {initResults.filter(r => r.status === 'generated').length} 个，
                跳过 {initResults.filter(r => r.status === 'skipped').length} 个（已有模板），
                失败 {initResults.filter(r => r.status === 'failed').length} 个，列表已自动刷新
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInitDialogOpen(false)} disabled={initializing}>
            {initResults ? '关闭' : '取消'}
          </Button>
          <Button
            variant="contained"
            startIcon={initializing ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
            onClick={handleInitTemplates}
            disabled={initializing || initModelIds.length === 0}
          >
            {initializing ? '生成中...' : '开始初始化'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );

  const renderLogsTab = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="h6">模型调用日志</Typography>
        <Button variant="outlined" size="small" startIcon={<RefreshCw size={14} />} onClick={handleRefreshLogs}>刷新</Button>
      </Box>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>时间</TableCell>
              <TableCell>模型</TableCell>
              <TableCell>场景</TableCell>
              <TableCell>请求预览</TableCell>
              <TableCell>Token消耗</TableCell>
              <TableCell>响应时间</TableCell>
              <TableCell>状态</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {logs.map(log => (
              <TableRow key={log.id} hover>
                <TableCell>
                  <Typography variant="caption" color="text.secondary">{log.createdAt}</Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="caption" fontWeight={600}>{log.modelName}</Typography>
                </TableCell>
                <TableCell>
                  <Chip size="small" label={log.scenario} variant="outlined" />
                </TableCell>
                <TableCell>
                  <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.inputPreview}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="caption">{log.tokensUsed}</Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="caption" color={log.responseTime > 3000 ? 'error.main' : 'text.secondary'}>
                    {log.responseTime}ms
                  </Typography>
                </TableCell>
                <TableCell>
                  {log.success ? (
                    <Chip size="small" label="成功" color="success" />
                  ) : (
                    <Chip size="small" label="失败" color="error" />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
        <Pagination
          count={Math.max(1, Math.ceil(logsTotal / logsPageSize))}
          page={logsPage}
          onChange={handleLogsPageChange}
          size="small"
        />
      </Box>
    </Box>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Stats */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 2 }}>
          {[
            { label: '已配置模型', value: configs.filter(c => c.status === 'connected').length, total: configs.length, icon: Bot, color: 'primary.main' },
            { label: 'Prompt模板', value: templates.filter(t => t.status === 'active').length, total: templates.length, icon: FileText, color: 'secondary.main' },
            { label: '今日调用', value: (callStats.todayCalls ?? 0).toLocaleString(), icon: Activity, color: 'success.main' },
            { label: '平均响应', value: `${callStats.avgResponseTime ?? 0}ms`, icon: Clock, color: 'warning.main' },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <Card key={i} variant="outlined">
                <CardContent sx={{ '&:last-child': { pb: 2 } }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
                    <Icon size={16} color={stat.color} />
                  </Stack>
                  <Typography variant="h5" fontWeight={700} mt={0.5}>
                    {stat.value}
                    {stat.total !== undefined && (
                      <Typography component="span" variant="caption" color="text.secondary" ml={0.5}>
                        / {stat.total}
                      </Typography>
                    )}
                  </Typography>
                </CardContent>
              </Card>
            );
          })}
        </Box>

        {/* Tabs */}
        <Card variant="outlined">
          <Tabs
            value={tabValue}
            onChange={(_, v) => setTabValue(v)}
            sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
          >
            <Tab icon={<Bot size={16} />} iconPosition="start" label="模型配置" />
            <Tab icon={<FileText size={16} />} iconPosition="start" label="Prompt 模板" />
            <Tab icon={<Activity size={16} />} iconPosition="start" label="调用日志" />
          </Tabs>
          <CardContent>
            {tabValue === 0 && renderConfigTab()}
            {tabValue === 1 && renderPromptTab()}
            {tabValue === 2 && renderLogsTab()}
          </CardContent>
        </Card>
      </Stack>
    </motion.div>
  );
}
