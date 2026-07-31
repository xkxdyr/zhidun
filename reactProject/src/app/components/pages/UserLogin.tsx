import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Shield, Eye, EyeOff, LogIn, UserPlus, User, Gift } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

export default function UserLogin() {
  const { login, register, guestLogin, state, setSafeMode } = useAppStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const inviteRef = (searchParams.get('ref') || '').trim();
  const fromInvite = searchParams.get('from') === 'invite';

  const [mode, setMode] = useState<'login' | 'register'>(fromInvite ? 'register' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [refCode, setRefCode] = useState(inviteRef);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (fromInvite) {
      setMode('register');
      if (inviteRef) setRefCode(inviteRef);
    }
  }, [inviteRef, fromInvite]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('请输入用户名和密码');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError('密码至少需要6个字符');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password, nickname.trim() || undefined, refCode.trim() || undefined);
      }
      navigate('/');
    } catch (err: any) {
      const msg = err?.message || '操作失败';
      if (msg.includes('用户名或密码错误') || msg.includes('401')) {
        setError('用户名或密码错误');
      } else if (msg.includes('已存在')) {
        setError('用户名已被注册');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGuestLogin() {
    setError('');
    setLoading(true);
    try {
      await guestLogin(refCode.trim() || undefined);
      navigate('/');
    } catch (err: any) {
      setError(err?.message || '游客登录失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: 'var(--background)' }}
    >
      <div className="w-full max-w-[400px]">
        {/* 安全模式全局状态 */}
        <div
          className={`mb-4 px-4 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-medium transition-all ${
            state.safeMode ? 'opacity-100' : 'opacity-40'
          }`}
          style={{
            background: state.safeMode ? 'rgba(59,130,246,0.12)' : 'var(--muted)',
            border: state.safeMode ? '1px solid rgba(59,130,246,0.3)' : '1px solid var(--border)',
            color: state.safeMode ? '#60a5fa' : 'var(--muted-foreground)',
          }}
          onClick={() => setSafeMode(!state.safeMode)}
          role="button"
          tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && setSafeMode(!state.safeMode)}
        >
          <Shield size={16} strokeWidth={state.safeMode ? 2.5 : 1.5} />
          <span className="flex-1">
            {state.safeMode ? '安全模式已开启 — 系统正在监控使用环境' : '安全模式已关闭'}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-md" style={{
            background: state.safeMode ? 'rgba(59,130,246,0.2)' : 'var(--background)',
          }}>
            {state.safeMode ? 'ON' : 'OFF'}
          </span>
        </div>

        {/* Logo */}
        <div className="text-center mb-8">
          <div
            className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center shadow-lg"
            style={{ background: 'var(--primary-gradient)' }}
          >
            <Shield size={28} style={{ color: '#fff' }} />
          </div>
          <h1 className="text-xl font-bold" style={{ color: 'var(--foreground)' }}>智盾反诈</h1>
          <p className="text-xs mt-1 opacity-50" style={{ color: 'var(--muted-foreground)' }}>
            智能反诈对话系统
          </p>
        </div>

        {/* 邀请提示 */}
        {inviteRef && fromInvite && (
          <div
            className="mb-4 px-4 py-3 rounded-xl flex items-center gap-3"
            style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}
          >
            <Gift size={20} className="text-amber-500 flex-shrink-0" />
            <div className="text-xs">
              <p className="font-semibold" style={{ color: '#b45309' }}>好友邀请你加入智盾反诈</p>
              <p style={{ color: '#92400e' }}>注册后双方各获得 <strong>30 积分</strong> 奖励！</p>
            </div>
          </div>
        )}

        {/* Card */}
        <div
          className="rounded-2xl p-5 md:p-6"
          style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
        >
          {/* Tab Switch */}
          <div
            className="flex rounded-xl p-1 mb-5"
            style={{ background: 'var(--muted)' }}
          >
            <button
              onClick={() => { setMode('login'); setError(''); }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all"
              style={{
                background: mode === 'login' ? 'var(--primary)' : 'transparent',
                color: mode === 'login' ? '#fff' : 'var(--muted-foreground)',
              }}
            >
              <LogIn size={14} /> 登录
            </button>
            <button
              onClick={() => { setMode('register'); setError(''); }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all"
              style={{
                background: mode === 'register' ? 'var(--primary)' : 'transparent',
                color: mode === 'register' ? '#fff' : 'var(--muted-foreground)',
              }}
            >
              <UserPlus size={14} /> 注册
            </button>
          </div>

          {/* Error */}
          {error && (
            <div
              className="flex items-center gap-2 mb-4 px-3 py-2 rounded-xl text-xs font-medium"
              style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)' }}
            >
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--muted-foreground)' }}>
                用户名
              </label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="输入用户名"
                disabled={loading}
                className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all border"
                style={{
                  background: 'var(--background)',
                  borderColor: 'var(--border)',
                  color: 'var(--foreground)',
                }}
              />
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--muted-foreground)' }}>
                    昵称（可选）
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={e => setNickname(e.target.value)}
                    placeholder="给自己取个名字"
                    disabled={loading}
                    className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all border"
                    style={{
                      background: 'var(--background)',
                      borderColor: 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--muted-foreground)' }}>
                    邀请码（可选）
                  </label>
                  <input
                    type="text"
                    value={refCode}
                    onChange={e => setRefCode(e.target.value)}
                    placeholder="输入好友的邀请码"
                    disabled={loading || !!inviteRef}
                    className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all border font-mono tracking-wider"
                    style={{
                      background: inviteRef ? 'var(--muted)' : 'var(--background)',
                      borderColor: inviteRef ? 'var(--primary)' : 'var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                  {inviteRef && (
                    <p className="text-[10px] mt-1" style={{ color: 'var(--primary)' }}>
                      已自动填入好友的邀请码 ✓
                    </p>
                  )}
                </div>
              </>
            )}

            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--muted-foreground)' }}>
                密码
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? '至少6个字符' : '输入密码'}
                  disabled={loading}
                  className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all border pr-10"
                  style={{
                    background: 'var(--background)',
                    borderColor: 'var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-80"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-50"
              style={{ background: 'var(--primary-gradient)' }}
            >
              {loading ? '请稍候...' : mode === 'login' ? '登 录' : '注 册'}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
            <span className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>或者</span>
            <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
          </div>

          {/* Guest Login */}
          <button
            onClick={handleGuestLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all hover:opacity-80 disabled:opacity-50"
            style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
          >
            <User size={16} /> 游客模式进入
          </button>
          <p className="text-[10px] text-center mt-2 opacity-40" style={{ color: 'var(--muted-foreground)' }}>
            游客模式数据仅保存在本地，设置密码后可保留账号
          </p>
        </div>
      </div>
    </div>
  );
}
