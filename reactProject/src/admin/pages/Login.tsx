import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Card, CardContent, TextField, Button, Typography, Alert, CircularProgress, IconButton, InputAdornment } from '@mui/material';
import { ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { useAdminAuth } from '../store/adminAuthStore';

export default function AdminLogin() {
  const { login } = useAdminAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('请输入用户名和密码');
      return;
    }

    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate('/admin');
    } catch (err: any) {
      const msg = err?.message || '登录失败';
      if (msg.includes('无管理员权限')) {
        setError('该账号没有管理员权限');
      } else if (msg.includes('用户名或密码错误') || msg.includes('401')) {
        setError('用户名或密码错误');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        p: 2,
      }}
    >
      <Card sx={{ maxWidth: 420, width: '100%', borderRadius: 3, boxShadow: '0 20px 60px rgba(0,0,0,0.15)' }}>
        <CardContent sx={{ p: 4 }}>
          {/* Logo */}
          <Box sx={{ textAlign: 'center', mb: 3 }}>
            <Box
              sx={{
                width: 56, height: 56, borderRadius: 2, mx: 'auto', mb: 2,
                background: 'linear-gradient(135deg, #4F6EF7, #8b5cf6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <ShieldAlert size={28} color="#fff" />
            </Box>
            <Typography variant="h5" fontWeight={700} gutterBottom>
              智盾反诈
            </Typography>
            <Typography variant="body2" color="text.secondary">
              管理后台登录
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError('')}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit}>
            <TextField
              fullWidth
              label="用户名"
              value={username}
              onChange={e => setUsername(e.target.value)}
              margin="normal"
              autoFocus
              disabled={loading}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
            />
            <TextField
              fullWidth
              label="密码"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              margin="normal"
              disabled={loading}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small">
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading}
              sx={{
                mt: 3, mb: 2, py: 1.5, borderRadius: 2, fontWeight: 600,
                background: 'linear-gradient(135deg, #4F6EF7, #8b5cf6)',
                '&:hover': { background: 'linear-gradient(135deg, #3A52DE, #7c3aed)' },
              }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : '登 录'}
            </Button>
          </form>

          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', textAlign: 'center', mt: 2 }}>
            默认管理员账号: admin / admin
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
