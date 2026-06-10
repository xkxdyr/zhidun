import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, IconButton,
  Button, TextField, Switch, FormControlLabel, Divider, Select,
  MenuItem, FormControl, InputLabel, Slider, Snackbar, Alert,
} from '@mui/material';
import { Save, Shield, Database, Bell, Lock, Globe, Bot, Zap, Settings as SettingsIcon, RefreshCw } from 'lucide-react';
import type { SystemSetting } from '../mock/types';
import { getSystemSettings, updateSystemSetting } from '../mock/api';
import { useAdminSync } from '../../shared/hooks/useAdminSync';

const catIcons: Record<string, React.ReactNode> = {
  '基础设置': <Globe size={16} />,
  '风险规则': <Shield size={16} />,
  '积分规则': <Database size={16} />,
  '安全设置': <Lock size={16} />,
  '数据管理': <Database size={16} />,
  '通知设置': <Bell size={16} />,
  '系统状态': <Shield size={16} />,
  'AI设置': <Bot size={16} />,
};

export default function Settings() {
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({ open: false, message: '', severity: 'info' });
  const { syncSystemSettings } = useAdminSync();

  const showToast = (message: string, severity: 'success' | 'info' | 'warning' | 'error' = 'info') => {
    setToast({ open: true, message, severity });
  };

  const loadSettings = async () => {
    setLoading(true);
    const res = await getSystemSettings();
    setSettings(res);
    setLoading(false);
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (key: string) => {
    const value = editing[key];
    if (value === undefined) return;
    await updateSystemSetting(key, value);
    await loadSettings();
    setEditing(prev => { const n = { ...prev }; delete n[key]; return n; });
    showToast('设置已保存', 'success');
  };

  const handleSaveAll = async () => {
    const updated = await getSystemSettings();
    setSettings(updated);
    syncSystemSettings(updated);
    showToast('所有设置已保存并同步到客户端', 'success');
  };

  const grouped = settings.reduce((acc, s) => {
    if (!acc[s.category]) acc[s.category] = [];
    acc[s.category].push(s);
    return acc;
  }, {} as Record<string, SystemSetting[]>);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" fontWeight={700}>系统设置</Typography>
            <Typography variant="body2" color="text.secondary">
              全局参数配置、风险阈值、积分规则、通知设置等
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" size="small" startIcon={<RefreshCw size={14} />} onClick={loadSettings}>刷新</Button>
            <Button variant="contained" size="small" startIcon={<Save size={14} />} onClick={handleSaveAll}>
              保存并同步
            </Button>
          </Stack>
        </Box>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <Box sx={{ width: 24, height: 24, border: '2px solid', borderColor: 'primary.main', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          </Box>
        ) : (
          Object.entries(grouped).map(([category, items], ci) => (
            <motion.div
              key={category}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: ci * 0.05 }}
            >
              <Card variant="outlined">
                <CardContent>
                  <Stack direction="row" spacing={1} alignItems="center" mb={2}>
                    <Box sx={{ color: 'primary.main' }}>{catIcons[category] || <Settings />}</Box>
                    <Typography variant="subtitle1" fontWeight={600}>{category}</Typography>
                    <Chip label={`${items.length} 项`} size="small" variant="outlined" sx={{ height: 20, fontSize: 10 }} />
                  </Stack>
                  <Divider sx={{ mb: 2 }} />
                  {items.map(item => (
                    <Box key={item.key} sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="body2" fontWeight={500}>{item.description}</Typography>
                        <Typography variant="caption" color="text.secondary">Key: {item.key}</Typography>
                      </Box>
                      <Stack direction="row" spacing={1} alignItems="center">
                        {item.value === 'true' || item.value === 'false' ? (
                          <Switch
                            checked={editing[item.key] !== undefined ? editing[item.key] === 'true' : item.value === 'true'}
                            onChange={async () => {
                              const newVal = (editing[item.key] !== undefined ? editing[item.key] : item.value) === 'true' ? 'false' : 'true';
                              setEditing(prev => ({ ...prev, [item.key]: newVal }));
                              // Auto save for toggles
                              await updateSystemSetting(item.key, newVal);
                              const res = await getSystemSettings();
                              setSettings(res);
                              setEditing(prev => { const n = { ...prev }; delete n[item.key]; return n; });
                            }}
                            size="small"
                          />
                        ) : (
                          <TextField
                            size="small"
                            value={editing[item.key] !== undefined ? editing[item.key] : item.value}
                            onChange={e => setEditing(prev => ({ ...prev, [item.key]: e.target.value }))}
                            sx={{ width: 200 }}
                          />
                        )}
                        {editing[item.key] !== undefined && item.value !== 'true' && item.value !== 'false' && (
                          <Button
                            size="small"
                            variant="contained"
                            startIcon={<Save size={12} />}
                            onClick={() => handleSave(item.key)}
                          >
                            保存
                          </Button>
                        )}
                      </Stack>
                    </Box>
                  ))}
                </CardContent>
              </Card>
            </motion.div>
          ))
        )}
      </Stack>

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
    </motion.div>
  );
}
