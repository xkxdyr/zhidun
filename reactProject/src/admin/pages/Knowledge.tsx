import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, TextField, InputAdornment, Dialog, DialogTitle,
  DialogContent, DialogActions, FormControl, InputLabel, Select,
  MenuItem, Tabs, Tab, Tooltip, CircularProgress,
} from '@mui/material';
import { Search, Plus, Edit, Eye, BookOpen, Shield, Tag, Clock, Filter, Trash2 } from 'lucide-react';
import { api, endpoints } from '../../shared/services/apiService';

interface KnowledgeItem {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  color: string;
  riskLevel: string;
  description: string;
  characteristics: string[];
  keywords: string[];
  prevention: string[];
  typicalScript: string[];
  legalReference: string;
  hotline: string;
  viewCount: number;
  caseCount: number;
  cases: Array<{ id: string; title: string; summary: string; loss: string }>;
}

const EMPTY_ITEM: KnowledgeItem = {
  id: '', name: '', shortName: '', emoji: '📋', color: '#4F6EF7',
  riskLevel: 'medium', description: '', characteristics: [], keywords: [],
  prevention: [], typicalScript: [], legalReference: '', hotline: '96110',
  viewCount: 0, caseCount: 0, cases: [],
};

const riskLevelOptions = [
  { value: 'critical', label: '极高风险' },
  { value: 'high', label: '高风险' },
  { value: 'medium', label: '中风险' },
];

function riskLabel(level: string) {
  return level === 'critical' ? '极高风险' : level === 'high' ? '高风险' : '中风险';
}
function riskColor(level: string) {
  return level === 'critical' ? 'error' : level === 'high' ? 'warning' : 'info';
}

export default function Knowledge() {
  const [keyword, setKeyword] = useState('');
  const [tabValue, setTabValue] = useState(0);
  const [fraudCases, setFraudCases] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCase, setSelectedCase] = useState<KnowledgeItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Edit/Create dialog
  const [editOpen, setEditOpen] = useState(false);
  const [editMode, setEditMode] = useState<'create' | 'edit'>('create');
  const [editItem, setEditItem] = useState<KnowledgeItem>({ ...EMPTY_ITEM });
  const [editCharText, setEditCharText] = useState('');
  const [editKeyText, setEditKeyText] = useState('');
  const [editPrevText, setEditPrevText] = useState('');
  const [editScriptText, setEditScriptText] = useState('');
  const [saving, setSaving] = useState(false);

  async function fetchData() {
    setLoading(true);
    try {
      const res = await api.get(endpoints.admin.fraudTypes, { params: { page: 1, page_size: 100 } });
      const raw = res.data?.list || res.data?.items || res.data || [];
      const items = raw.map((c: any) => ({
        id: c.id,
        name: c.name,
        shortName: c.shortName || c.short_name || c.name?.substring(0, 4),
        emoji: c.emoji || '📋',
        color: c.color || '#4F6EF7',
        riskLevel: c.riskLevel || c.risk_level || 'medium',
        description: c.description || '',
        characteristics: c.characteristics || [],
        keywords: c.keywords || [],
        prevention: c.prevention || [],
        typicalScript: c.typicalScript || c.typical_script || [],
        legalReference: c.legalReference || c.legal_reference || '',
        hotline: c.hotline || '96110',
        viewCount: c.viewCount || c.view_count || 0,
        caseCount: c.caseCount || c.case_count || 0,
        cases: c.cases || [],
      }));
      setFraudCases(items);
    } catch (e) {
      console.error('Failed to fetch fraud types:', e);
    }
    setLoading(false);
  }

  useEffect(() => { fetchData(); }, []);

  const categories = Array.from(new Set(fraudCases.map(c => c.shortName)));
  const filtered = fraudCases.filter(c => {
    const matchKeyword = c.name.includes(keyword) || c.description.includes(keyword) || c.keywords.some(k => k.includes(keyword));
    if (tabValue === 0) return matchKeyword;
    return matchKeyword && c.shortName === categories[tabValue - 1];
  });

  function openCreate() {
    setEditMode('create');
    setEditItem({ ...EMPTY_ITEM });
    setEditCharText('');
    setEditKeyText('');
    setEditPrevText('');
    setEditScriptText('');
    setEditOpen(true);
  }

  function openEdit(item: KnowledgeItem) {
    setEditMode('edit');
    setEditItem({ ...item });
    setEditCharText((item.characteristics || []).join('\n'));
    setEditKeyText((item.keywords || []).join('\n'));
    setEditPrevText((item.prevention || []).join('\n'));
    setEditScriptText((item.typicalScript || []).join('\n'));
    setEditOpen(true);
    setDetailOpen(false);
  }

  function setEditField(field: keyof KnowledgeItem, value: any) {
    setEditItem(prev => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    if (!editItem.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: editItem.name.trim(),
        short_name: editItem.shortName.trim() || editItem.name.trim().substring(0, 4),
        emoji: editItem.emoji || '📋',
        color: editItem.color || '#4F6EF7',
        risk_level: editItem.riskLevel || 'medium',
        description: editItem.description || '',
        legal_reference: editItem.legalReference || '',
        hotline: editItem.hotline || '96110',
        characteristics: editCharText.split('\n').map(s => s.trim()).filter(Boolean),
        keywords: editKeyText.split('\n').map(s => s.trim()).filter(Boolean),
        prevention: editPrevText.split('\n').map(s => s.trim()).filter(Boolean),
        typical_script: editScriptText.split('\n').map(s => s.trim()).filter(Boolean),
      };
      if (editMode === 'create') {
        await api.post(endpoints.admin.fraudTypes, payload);
      } else {
        await api.put(endpoints.admin.fraudTypeById(editItem.id), payload);
      }
      setEditOpen(false);
      fetchData();
    } catch (e: any) {
      alert(e?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>反诈知识库</Typography>
            <Typography variant="body2" color="text.secondary">
              结构化组织骗局特征、手法、典型案例、防范建议及法律法规
            </Typography>
          </Box>
          <Button variant="contained" startIcon={<Plus size={16} />} onClick={openCreate}>新增知识条目</Button>
        </Box>

        {/* Search & Filter */}
        <Card variant="outlined">
          <CardContent sx={{ '&:last-child': { pb: 2 } }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField
                size="small"
                placeholder="搜索知识内容、关键词、诈骗特征..."
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                sx={{ flex: 1, maxWidth: 480 }}
                InputProps={{
                  startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
                }}
              />
            </Stack>
          </CardContent>
        </Card>

        {/* Category Tabs */}
        <Tabs
          value={tabValue}
          onChange={(_, v) => setTabValue(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ '& .MuiTab-root': { textTransform: 'none', fontSize: 13 } }}
        >
          <Tab label={`全部 (${fraudCases.length})`} />
          {categories.map(cat => (
            <Tab key={cat} label={`${cat} (${fraudCases.filter(f => f.shortName === cat).length})`} />
          ))}
        </Tabs>

        {/* Knowledge Cards */}
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : filtered.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 6 }}>
            <Typography variant="body2" color="text.secondary">暂无知识条目</Typography>
          </Box>
        ) : null}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 2 }}>
          {!loading && filtered.map((item, i) => (
            <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Card variant="outlined" sx={{ '&:hover': { borderColor: 'primary.main', boxShadow: 2 } }}>
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
                    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ cursor: 'pointer' }} onClick={() => { setSelectedCase(item); setDetailOpen(true); }}>
                      <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: `${item.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
                        {item.emoji}
                      </Box>
                      <Box>
                        <Typography variant="subtitle2" fontWeight={600}>{item.name}</Typography>
                        <Chip label={riskLabel(item.riskLevel)} size="small" color={riskColor(item.riskLevel) as any} sx={{ height: 18, fontSize: 10, mt: 0.3 }} />
                      </Box>
                    </Stack>
                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="查看详情">
                        <IconButton size="small" color="primary" onClick={() => { setSelectedCase(item); setDetailOpen(true); }}><Eye size={14} /></IconButton>
                      </Tooltip>
                      <Tooltip title="编辑">
                        <IconButton size="small" onClick={() => openEdit(item)}><Edit size={14} /></IconButton>
                      </Tooltip>
                    </Stack>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', mb: 1.5, cursor: 'pointer' }} onClick={() => { setSelectedCase(item); setDetailOpen(true); }}>
                    {item.description}
                  </Typography>
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" mb={1.5}>
                    {item.keywords.slice(0, 4).map(k => (
                      <Chip key={k} label={k} size="small" variant="outlined" sx={{ fontSize: 10, height: 20, mb: 0.5 }} />
                    ))}
                    {item.keywords.length > 4 && <Chip label={`+${item.keywords.length - 4}`} size="small" sx={{ fontSize: 10, height: 20, mb: 0.5 }} />}
                  </Stack>
                  <Stack direction="row" spacing={2}>
                    <Stack direction="row" spacing={0.5} alignItems="center"><Tag size={11} color="#999" /><Typography variant="caption" color="text.secondary">{item.characteristics?.length || 0} 特征</Typography></Stack>
                    <Stack direction="row" spacing={0.5} alignItems="center"><Shield size={11} color="#999" /><Typography variant="caption" color="text.secondary">{item.prevention?.length || 0} 防范</Typography></Stack>
                    <Stack direction="row" spacing={0.5} alignItems="center"><Clock size={11} color="#999" /><Typography variant="caption" color="text.secondary">{(item.viewCount || 0).toLocaleString()} 浏览</Typography></Stack>
                  </Stack>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </Box>

        {/* Detail Dialog */}
        <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
          {selectedCase && (
            <>
              <DialogTitle>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{ fontSize: 28 }}>{selectedCase.emoji}</Box>
                  <Box>
                    <Typography variant="h6">{selectedCase.name}</Typography>
                    <Chip label={riskLabel(selectedCase.riskLevel)} size="small" color={riskColor(selectedCase.riskLevel) as any} sx={{ height: 18, fontSize: 10, mt: 0.3 }} />
                  </Box>
                </Stack>
              </DialogTitle>
              <DialogContent dividers>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>描述</Typography>
                    <Typography variant="body2">{selectedCase.description}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>典型特征</Typography>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap">
                      {(selectedCase.characteristics || []).map((c, i) => (
                        <Chip key={i} label={c} size="small" variant="outlined" color="primary" />
                      ))}
                    </Stack>
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>常见话术</Typography>
                    {(selectedCase.typicalScript || []).map((s, i) => (
                      <Typography key={i} variant="body2" color="text.secondary" sx={{ pl: 2, py: 0.3, borderLeft: 2, borderColor: 'primary.main', mb: 0.5 }}>"{s}"</Typography>
                    ))}
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>防范建议</Typography>
                    {(selectedCase.prevention || []).map((p, i) => (
                      <Typography key={i} variant="body2" sx={{ '&:before': { content: '"• "', color: 'primary.main' } }}>{p}</Typography>
                    ))}
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>法律法规</Typography>
                    <Typography variant="body2" color="text.secondary">{selectedCase.legalReference}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600} gutterBottom>举报电话</Typography>
                    <Typography variant="body2" color="primary.main" fontWeight={600}>{selectedCase.hotline}</Typography>
                  </Box>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setDetailOpen(false)}>关闭</Button>
                <Button variant="contained" startIcon={<Edit size={14} />} onClick={() => openEdit(selectedCase)}>编辑</Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* Create/Edit Dialog */}
        <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="md" fullWidth>
          <DialogTitle sx={{ fontWeight: 700 }}>{editMode === 'create' ? '新增知识条目' : '编辑知识条目'}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <Stack direction="row" spacing={2}>
                <TextField label="名称" fullWidth required value={editItem.name} onChange={e => setEditField('name', e.target.value)} />
                <TextField label="简称" fullWidth value={editItem.shortName} onChange={e => setEditField('shortName', e.target.value)} placeholder="如：刷单、网恋" />
              </Stack>
              <Stack direction="row" spacing={2}>
                <TextField label="Emoji" sx={{ width: 100 }} value={editItem.emoji} onChange={e => setEditField('emoji', e.target.value)} />
                <TextField label="颜色" sx={{ width: 120 }} value={editItem.color} onChange={e => setEditField('color', e.target.value)} placeholder="#4F6EF7" />
                <FormControl sx={{ minWidth: 140 }}>
                  <InputLabel>风险等级</InputLabel>
                  <Select value={editItem.riskLevel} label="风险等级" onChange={e => setEditField('riskLevel', e.target.value)}>
                    {riskLevelOptions.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Stack>
              <TextField label="描述" fullWidth multiline rows={2} value={editItem.description} onChange={e => setEditField('description', e.target.value)} />
              <TextField label="典型特征（每行一条）" fullWidth multiline rows={3} value={editCharText} onChange={e => setEditCharText(e.target.value)} placeholder="承诺高额返利&#10;要求先垫资&#10;拉人头发展下线" />
              <TextField label="关键词（每行一条）" fullWidth multiline rows={2} value={editKeyText} onChange={e => setEditKeyText(e.target.value)} placeholder="刷单&#10;返利&#10;兼职" />
              <TextField label="常见话术（每行一条）" fullWidth multiline rows={3} value={editScriptText} onChange={e => setEditScriptText(e.target.value)} placeholder="动动手指就能赚钱&#10;先做几单小额任务" />
              <TextField label="防范建议（每行一条）" fullWidth multiline rows={3} value={editPrevText} onChange={e => setEditPrevText(e.target.value)} placeholder="不要相信高回报兼职&#10;不点击陌生链接" />
              <Stack direction="row" spacing={2}>
                <TextField label="法律法规" fullWidth multiline rows={2} value={editItem.legalReference} onChange={e => setEditField('legalReference', e.target.value)} />
                <TextField label="举报电话" sx={{ width: 160 }} value={editItem.hotline} onChange={e => setEditField('hotline', e.target.value)} />
              </Stack>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditOpen(false)}>取消</Button>
            <Button variant="contained" disabled={saving || !editItem.name.trim()} onClick={handleSave}>
              {saving ? '保存中...' : editMode === 'create' ? '创建' : '保存'}
            </Button>
          </DialogActions>
        </Dialog>
      </Stack>
    </motion.div>
  );
}
