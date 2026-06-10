import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Zap, Trophy, BookOpen, MessageCircle, Flag, Star, RotateCcw, Shield, Target, Lock, Key, Check, X, LogOut, Copy, Phone, Mail, Edit2 } from 'lucide-react';
import { useAppStore, ALL_BADGES } from '../../store/appStore';
import { fetchScenarios, Scenario } from '../../data/scenarios';
import { fetchFraudTypes } from '../../data/knowledgeBase';

function LevelBar({ points }: { points: number }) {
  const levels = [0, 100, 300, 600, 1000, 1500];
  const level = levels.findIndex((v, i) => points < (levels[i + 1] ?? Infinity)) + 1;
  const levelMin = levels[level - 1] ?? 0;
  const levelMax = levels[level] ?? levelMin + 500;
  const pct = Math.min(((points - levelMin) / (levelMax - levelMin)) * 100, 100);
  const levelNames = ['新手', '初级', '进阶', '高级', '专家', '守护英雄'];
  return (
    <div className="rounded-2xl p-4 md:p-5" style={{ background: 'var(--primary-gradient-subtle)', border: '1px solid rgba(79,110,247,0.18)' }}>
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--primary-soft)' }}>
            <Shield size={15} style={{ color: 'var(--primary)' }} />
          </div>
          <div className="font-semibold text-sm" style={{ color: 'var(--primary)' }}>
            Lv.{level} {levelNames[level - 1]}
          </div>
        </div>
        <div className="flex items-center gap-1" style={{ color: 'var(--accent)' }}>
          <Zap size={14} />
          <span className="font-bold text-lg">{points}</span>
          <span className="text-[11px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>积分</span>
        </div>
      </div>
      <div className="w-full rounded-full h-2 mb-1.5" style={{ background: 'var(--muted)' }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: 'var(--primary-gradient)' }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
      <div className="flex justify-between text-[11px]">
        <span style={{ color: 'var(--muted-foreground)' }}>{levelMin} 分</span>
        <span style={{ color: 'var(--muted-foreground)' }}>
          {level < 6 ? `还需 ${levelMax - points} 分升级` : '已达最高级别'}
        </span>
        <span style={{ color: 'var(--muted-foreground)' }}>{levelMax} 分</span>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, value, label, color }: { icon: typeof Zap; value: string | number; label: string; color: string }) {
  return (
    <div className="rounded-2xl p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
      <div className="flex justify-center mb-2">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${color}15` }}>
          <Icon size={16} style={{ color }} />
        </div>
      </div>
      <div className="text-xl font-extrabold leading-tight" style={{ color }}>{value}</div>
      <div className="text-[11px] opacity-60 mt-0.5" style={{ color: 'var(--muted-foreground)' }}>{label}</div>
    </div>
  );
}

export default function Profile() {
  const { state, dispatch, setPassword, logout, updateProfile } = useAppStore();
  const navigate = useNavigate();
  const unlockedBadges = state.badges.filter(b => b.unlockedAt);
  const lockedBadges = ALL_BADGES.filter(b => !unlockedBadges.some(ub => ub.id === b.id));
  const [scenariosCount, setScenariosCount] = useState(0);
  const [fraudTypesCount, setFraudTypesCount] = useState(0);
  const [scenariosList, setScenariosList] = useState<Scenario[]>([]);
  const [copied, setCopied] = useState(false);

  // 手机号/邮箱绑定状态
  const [editingPhone, setEditingPhone] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [contactError, setContactError] = useState('');
  const [contactSaving, setContactSaving] = useState(false);

  useEffect(() => {
    fetchScenarios().then(d => { setScenariosCount(d.length); setScenariosList(d); });
    fetchFraudTypes().then(d => setFraudTypesCount(d.length));
  }, []);

  // 密码设置状态
  const [showSetPwd, setShowSetPwd] = useState(false);
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState(false);
  const [settingPwd, setSettingPwd] = useState(false);

  function handleLogout() {
    logout();
    navigate('/login');
  }

  function copyUsername() {
    navigator.clipboard.writeText(state.username).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function handleSavePhone() {
    setContactError('');
    if (phoneInput && !/^1[3-9]\d{9}$/.test(phoneInput)) {
      setContactError('请输入有效的手机号');
      return;
    }
    setContactSaving(true);
    try {
      await updateProfile({ phone: phoneInput });
      setEditingPhone(false);
      setPhoneInput('');
    } catch (e: any) {
      setContactError(e.message || '保存失败');
    } finally {
      setContactSaving(false);
    }
  }

  async function handleSaveEmail() {
    setContactError('');
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      setContactError('请输入有效的邮箱地址');
      return;
    }
    setContactSaving(true);
    try {
      await updateProfile({ email: emailInput });
      setEditingEmail(false);
      setEmailInput('');
    } catch (e: any) {
      setContactError(e.message || '保存失败');
    } finally {
      setContactSaving(false);
    }
  }

  async function handleSetPassword() {
    setPwdError('');
    if (newPwd.length < 6) {
      setPwdError('密码至少需要6个字符');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('两次输入的密码不一致');
      return;
    }
    setSettingPwd(true);
    try {
      await setPassword(newPwd);
      setPwdSuccess(true);
      setTimeout(() => { setShowSetPwd(false); setPwdSuccess(false); setNewPwd(''); setConfirmPwd(''); }, 2000);
    } catch (e: any) {
      setPwdError(e.message || '设置密码失败');
    } finally {
      setSettingPwd(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto" style={{ background: 'var(--background)' }}>
      {/* Header */}
      <div className="relative overflow-hidden px-4 sm:px-6 md:px-8 pt-5 pb-6" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="absolute inset-0 opacity-15" style={{ background: 'var(--primary-gradient-subtle)' }} />
        <div className="relative max-w-[1200px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-md"
                style={{ background: 'var(--primary-gradient-subtle)', border: '1px solid rgba(79,110,247,0.18)' }}>
                🛡️
              </div>
              <div>
                <h1 className="font-extrabold text-lg sm:text-xl tracking-tight" style={{ color: 'var(--foreground)' }}>
                  我的反诈档案
                </h1>
                <p className="text-xs opacity-50 mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                  记录你的学习旅程与成就
                </p>
              </div>
            </div>
            <button onClick={handleLogout}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium transition-all hover:opacity-70 self-start"
              style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
              <LogOut size={11} /> 退出登录
            </button>
          </div>
          <LevelBar points={state.points} />
        </div>
      </div>

      {/* Content */}
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 md:px-8 py-5 md:py-6 space-y-6">
        {/* Account Info */}
        <div>
          <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--foreground)' }}>账号信息</h2>
          <div className="rounded-2xl p-4 md:p-5" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: state.hasPassword ? 'var(--primary-soft)' : 'rgba(245,158,11,0.1)' }}>
                  <Shield size={16} style={{ color: state.hasPassword ? 'var(--primary)' : '#f59e0b' }} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                      {state.username}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold"
                      style={{
                        background: state.hasPassword ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                        color: state.hasPassword ? '#10b981' : '#f59e0b',
                      }}>
                      {state.hasPassword ? '注册用户' : '游客'}
                    </span>
                  </div>
                  <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                    {state.hasPassword
                      ? '可使用用户名和密码登录系统'
                      : '游客模式，设置密码后成为注册用户'}
                  </div>
                </div>
              </div>
              {state.hasPassword && (
                <button
                  onClick={copyUsername}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-70"
                  style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                >
                  <Copy size={12} /> {copied ? '已复制' : '复制用户名'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Account Info & Set Password */}
        {/* Contact Binding */}
        {state.hasPassword && (
          <div>
            <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--foreground)' }}>联系方式</h2>
            <div className="rounded-2xl p-4 md:p-5 space-y-3" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              {contactError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium" style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)' }}>
                  <X size={14} /> {contactError}
                </div>
              )}
              {/* Phone */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(79,110,247,0.1)' }}>
                    <Phone size={16} style={{ color: 'var(--primary)' }} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                      {state.phone || '未绑定手机号'}
                    </div>
                    <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                      {state.phone ? '已绑定手机号，可用于账号找回' : '绑定手机号可提高账号安全性'}
                    </div>
                  </div>
                </div>
                {editingPhone ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="tel"
                      placeholder="输入手机号"
                      value={phoneInput}
                      onChange={e => setPhoneInput(e.target.value)}
                      className="w-32 px-3 py-1.5 rounded-lg text-xs outline-none border"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                    <button onClick={handleSavePhone} disabled={contactSaving}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50"
                      style={{ background: 'var(--primary)' }}>
                      {contactSaving ? '...' : '保存'}
                    </button>
                    <button onClick={() => { setEditingPhone(false); setPhoneInput(''); setContactError(''); }}
                      className="px-3 py-1.5 rounded-lg text-xs"
                      style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => { setEditingPhone(true); setPhoneInput(state.phone); setContactError(''); }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-70"
                    style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                    <Edit2 size={11} /> {state.phone ? '修改' : '绑定'}
                  </button>
                )}
              </div>
              {/* Email */}
              <div className="flex items-center justify-between" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(16,185,129,0.1)' }}>
                    <Mail size={16} style={{ color: '#10b981' }} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                      {state.email || '未绑定邮箱'}
                    </div>
                    <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                      {state.email ? '已绑定邮箱，可用于账号找回' : '绑定邮箱可接收安全通知'}
                    </div>
                  </div>
                </div>
                {editingEmail ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      placeholder="输入邮箱"
                      value={emailInput}
                      onChange={e => setEmailInput(e.target.value)}
                      className="w-40 px-3 py-1.5 rounded-lg text-xs outline-none border"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                    <button onClick={handleSaveEmail} disabled={contactSaving}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50"
                      style={{ background: 'var(--primary)' }}>
                      {contactSaving ? '...' : '保存'}
                    </button>
                    <button onClick={() => { setEditingEmail(false); setEmailInput(''); setContactError(''); }}
                      className="px-3 py-1.5 rounded-lg text-xs"
                      style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => { setEditingEmail(true); setEmailInput(state.email); setContactError(''); }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-70"
                    style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                    <Edit2 size={11} /> {state.email ? '修改' : '绑定'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {!state.hasPassword && (
          <div>
            <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--foreground)' }}>账号安全</h2>
            <div className="rounded-2xl p-4 md:p-5" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              {!showSetPwd ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(245,158,11,0.15)' }}>
                      <Key size={16} style={{ color: '#f59e0b' }} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>未设置密码</div>
                      <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                        当前以游客模式使用，设置密码后可保存账号
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowSetPwd(true)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium transition-all hover:opacity-80"
                    style={{ background: 'var(--primary)', color: '#fff' }}>
                    <Lock size={12} /> 设置密码
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <Lock size={16} style={{ color: 'var(--primary)' }} />
                    <span className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>设置密码</span>
                  </div>
                  {pwdSuccess && (
                    <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl text-xs font-medium" style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.2)' }}>
                      <Check size={14} /> 密码设置成功！
                    </div>
                  )}
                  {pwdError && (
                    <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl text-xs font-medium" style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)' }}>
                      <X size={14} /> {pwdError}
                    </div>
                  )}
                  <div className="space-y-3">
                    <input
                      type="password"
                      placeholder="新密码（至少6个字符）"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all border"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                    <input
                      type="password"
                      placeholder="确认密码"
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all border"
                      style={{ background: 'var(--background)', borderColor: 'var(--border)', color: 'var(--foreground)' }}
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={handleSetPassword}
                        disabled={settingPwd}
                        className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium transition-all hover:opacity-80 disabled:opacity-50"
                        style={{ background: 'var(--primary)', color: '#fff' }}>
                        {settingPwd ? '设置中...' : '确认设置'}
                      </button>
                      <button
                        onClick={() => { setShowSetPwd(false); setPwdError(''); setNewPwd(''); setConfirmPwd(''); }}
                        className="px-4 py-2.5 rounded-xl text-xs font-medium transition-all hover:opacity-70"
                        style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                        取消
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stats Grid */}
        <div>
          <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--foreground)' }}>学习统计</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard icon={MessageCircle} value={state.chatMessagesCount} label="对话次数" color="var(--primary)" />
            <StatCard icon={Trophy} value={`${state.completedScenarios.length}/${scenariosCount || '-'}`} label="闯关完成" color="var(--accent)" />
            <StatCard icon={BookOpen} value={`${state.knowledgeViewed.length}/${fraudTypesCount || '-'}`} label="知识浏览" color="#10b981" />
            <StatCard icon={Flag} value={state.reportedItems} label="举报次数" color="#ef4444" />
          </div>
        </div>

        {/* Badges */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
              勋章成就 ({unlockedBadges.length}/{ALL_BADGES.length})
            </h2>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium"
              style={{ background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid rgba(79,110,247,0.18)' }}>
              {unlockedBadges.length} 已解锁
            </span>
          </div>

          {/* Unlocked */}
          {unlockedBadges.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-3">
              {unlockedBadges.map((badge, i) => (
                <motion.div key={badge.id}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.04 }}
                  className="rounded-2xl p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  style={{ background: 'var(--primary-gradient-subtle)', border: '1px solid rgba(79,110,247,0.15)' }}>
                  <div className="text-2xl mb-2">{badge.emoji}</div>
                  <div className="text-xs font-semibold mb-1" style={{ color: 'var(--foreground)' }}>{badge.name}</div>
                  <div className="text-[10px] opacity-50 leading-relaxed mb-1" style={{ color: 'var(--muted-foreground)' }}>{badge.description}</div>
                  {badge.unlockedAt && (
                    <div className="text-[10px] font-medium" style={{ color: 'var(--primary)' }}>
                      {new Date(badge.unlockedAt).toLocaleDateString('zh-CN')}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}

          {/* Locked */}
          {lockedBadges.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {lockedBadges.map(badge => (
                <div key={badge.id}
                  className="rounded-2xl p-4 text-center opacity-30 transition-all duration-200 hover:opacity-40"
                  style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <div className="text-2xl mb-2 grayscale">{badge.emoji}</div>
                  <div className="text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>{badge.name}</div>
                  <div className="text-[10px] leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>{badge.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Completed scenarios */}
        {state.completedScenarios.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--foreground)' }}>已完成闯关</h2>
            <div className="space-y-2">
              {state.completedScenarios.map(id => {
                const s = scenariosList.find(sc => sc.id === id);
                if (!s) return null;
                return (
                  <div key={id} className="flex items-center gap-3 px-4 py-3 rounded-2xl transition-all hover:opacity-70"
                    style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                    <span className="text-lg">{s.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold" style={{ color: 'var(--foreground)' }}>{s.title}</div>
                      <div className="text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>+{s.totalPoints}积分</div>
                    </div>
                    <div className="flex items-center gap-1" style={{ color: '#10b981' }}>
                      <Star size={12} />
                      <span className="text-[11px] font-medium">完成</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tips */}
        <div className="rounded-2xl p-4 md:p-5" style={{ background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.2)' }}>
          <h3 className="font-semibold text-sm mb-3 flex items-center gap-1.5" style={{ color: '#8b5cf6' }}>
            <Target size={14} /> 获取更多积分的方式
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              ['与反诈助手对话', '+5积分/次'],
              ['浏览知识库详情', '+10积分/类型'],
              ['完成情景闯关', '+50-200积分'],
              ['提交举报', '+20积分/次'],
            ].map(([action, pts]) => (
              <div key={action} className="flex items-center justify-between px-3 py-2 rounded-xl" style={{ background: 'rgba(139,92,246,0.05)' }}>
                <span className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{action}</span>
                <span className="text-xs font-bold" style={{ color: '#8b5cf6' }}>{pts}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
