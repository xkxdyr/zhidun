import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import {
  MessageCircle, BookOpen, Gamepad2, Flag, Shield,
  ChevronRight, Zap, Bot, Flame, CheckCircle2, Circle,
  Send, ExternalLink, AlertTriangle, ShieldCheck,
  Trophy, ChevronLeft, Eye, Target, Star, Sparkles,
  Link as LinkIcon, FileWarning, TrendingUp,
  CalendarCheck, Gift,
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

interface FraudTypeItem {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  color: string;
  bgColor: string;
  riskLevel: string;
  description: string;
  characteristics: string[];
  typicalScript: string[];
  redFlags: string[];
  prevention: string[];
  legalReference: string;
  hotline: string;
  cases: Array<{ id: string; title: string; summary: string; loss: string }>;
  keywords: string[];
  responseTemplates: string[];
}

interface ScenarioItem {
  id: string;
  title: string;
  fraudTypeId: string;
  emoji: string;
  difficulty: string;
  description: string;
  totalPoints: number;
  estimatedMinutes: number;
  completionMessage: string;
  steps: any[];
  playCount?: number;
  completeCount?: number;
  avgScore?: number;
}

const defaultDailyTasks = [
  { id: 1, label: '学习1个反诈知识', points: 20, done: false },
  { id: 2, label: '完成1次风险检测', points: 30, done: false },
  { id: 3, label: '参与1次情景模拟', points: 50, done: false },
];

function riskColor(risk: string): string {
  switch (risk) {
    case 'danger': return '#ef4444';
    case 'warning': return '#f59e0b';
    case 'safe': return '#10b981';
    default: return '#6b7280';
  }
}

function riskLabel(risk: string): string {
  switch (risk) {
    case 'danger': return '高风险';
    case 'warning': return '中风险';
    case 'safe': return '安全';
    default: return '未知';
  }
}

type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

export default function Home() {
  const navigate = useNavigate();
  const { state, refreshProfile, checkIn, getCheckinStatus } = useAppStore();
  const [chatInput, setChatInput] = useState('');
  const [detectInput, setDetectInput] = useState('');
  const [activeDetectTab, setActiveDetectTab] = useState('link');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [enableSandbox, setEnableSandbox] = useState(true);
  const [sandboxResult, setSandboxResult] = useState<any>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'bot'; text: string; risk?: RiskLevel }>>([
    { role: 'bot', text: '你好！我是**智盾反诈助手** 🤖\n\n有什么可以帮你解决的反诈问题？\n或者你可以描述遇到的可疑情况——**"该不该相信？"** **"如何识别虚假信息？"**' },
  ]);
  const [detectionResults, setDetectionResults] = useState<Array<{ url: string; type: string; time: string; risk: 'danger' | 'warning' | 'safe' }>>([]);
  const [fraudTypes, setFraudTypes] = useState<FraudTypeItem[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioItem[]>([]);
  const [dailyTasks, setDailyTasks] = useState(defaultDailyTasks);
  const [detectionHistory, setDetectionHistory] = useState<Array<{ url: string; type: string; time: string; risk: 'danger' | 'warning' | 'safe' }>>([]);

  useEffect(() => {
    async function fetchKnowledge() {
      try {
        const res = await api.get(endpoints.knowledge.fraudTypes);
        const data = res.data;
        const items = Array.isArray(data) ? data : [];
        setFraudTypes(items.map((ft: any) => ({
          id: ft.id,
          name: ft.name,
          shortName: ft.shortName || ft.short_name || ft.name?.substring(0, 4),
          emoji: ft.emoji || '📋',
          color: ft.color || '#4F6EF7',
          bgColor: ft.bgColor || ft.color ? `${ft.color}18` : 'rgba(79,110,247,0.1)',
          riskLevel: ft.riskLevel || ft.risk_level || 'medium',
          description: ft.description || '',
          characteristics: ft.characteristics || [],
          typicalScript: ft.typicalScript || ft.typical_script || [],
          redFlags: ft.redFlags || ft.red_flags || [],
          prevention: ft.prevention || [],
          legalReference: ft.legalReference || ft.legal_reference || '',
          hotline: ft.hotline || '96110',
          cases: ft.cases || [],
          keywords: ft.keywords || [],
          responseTemplates: ft.responseTemplates || ft.response_templates || [],
        })));
      } catch { /* fallback */ }
      try {
        const res = await api.get(endpoints.knowledge.scenarios);
        const data = res.data;
        const items = Array.isArray(data) ? data : [];
        setScenarios(items.map((s: any) => ({
          id: s.id,
          title: s.title,
          fraudTypeId: s.fraudTypeId || s.fraud_type_id || '',
          emoji: s.emoji || '🎮',
          difficulty: s.difficulty || 'easy',
          description: s.description || '',
          totalPoints: s.totalPoints || s.total_points || 100,
          estimatedMinutes: s.estimatedMinutes || s.estimated_minutes || 5,
          completionMessage: s.completionMessage || s.completion_message || '',
          steps: s.steps || [],
          playCount: s.playCount || s.play_count || 0,
          completeCount: s.completeCount || s.complete_count || 0,
          avgScore: s.avgScore || s.avg_score || 0,
        })));
      } catch { /* fallback */ }
      // 获取用户 dashboard
      if (state.userId) {
        try {
          const dashRes = await api.get(endpoints.user.dashboard(state.userId));
          const ud = dashRes.data;
          if (ud) {
            // 更新任务完成状态
            if (ud.dailyTasks || ud.daily_tasks) {
              const tasks = ud.dailyTasks || ud.daily_tasks || [];
              if (tasks.length > 0) {
                setDailyTasks(tasks.map((t: any) => ({
                  id: t.id || 0,
                  label: t.label || t.name || '',
                  points: t.points || 0,
                  done: !!t.done || !!t.completed,
                })));
              }
            }
            // 更新检测历史
            if (ud.detectionHistory || ud.detection_history) {
              const hist = ud.detectionHistory || ud.detection_history || [];
              if (hist.length > 0) {
                setDetectionHistory(hist.map((h: any) => ({
                  url: h.url || h.content || '',
                  type: h.type || '检测',
                  time: h.time || h.created_at || '',
                  risk: h.risk || h.risk_level || 'safe',
                })));
                setDetectionResults(hist.slice(0, 3).map((h: any) => ({
                  url: h.url || h.content || '',
                  type: h.type || '检测',
                  time: h.time || h.created_at || '',
                  risk: h.risk || h.risk_level || 'safe',
                })));
              }
            }
          }
        } catch { /* ignore */ }
      }
    }
    fetchKnowledge();
  }, [state.userId]);

  // 签到：加载签到状态
  useEffect(() => {
    if (state.userId) {
      getCheckinStatus();
    }
  }, [state.userId]);

  const handleChatSend = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text) return;
    setChatInput('');

    if (state.userId) {
      try {
        const res = await api.post(endpoints.interaction.chat(state.userId), {
          message: text, type: 'text', session_id: null,
        });
        const msg = res.data?.message;
        if (msg) {
          setChatMessages(prev => [...prev, { role: 'bot', text: msg.text, risk: msg.risk_level }]);
        }
        await refreshProfile();
      } catch {
        setChatMessages(prev => [...prev, { role: 'bot', text: '当前无法连接服务器，请稍后重试。', risk: 'none' }]);
      }
    } else {
      setChatMessages(prev => [...prev, { role: 'bot', text: '请先登录后再使用对话功能。', risk: 'none' }]);
    }
  };

  const handleDetect = async () => {
    // 文本输入检测
    if ((activeDetectTab === 'link' || activeDetectTab === 'content') && !detectInput.trim()) {
      return;
    }
    // 文件上传检测
    if ((activeDetectTab === 'image' || activeDetectTab === 'file') && !selectedFile) {
      return;
    }
    
    setIsDetecting(true);
    setSandboxResult(null);
    
    try {
      let result: any = null;
      const input = detectInput.trim();
      
      // 根据当前 Tab 调用不同的检测 API
      if (activeDetectTab === 'link') {
        const res = await api.post(endpoints.detect.link, { url: input, sandbox: enableSandbox });
        result = res.data;
        if (result.sandbox) {
          setSandboxResult(result.sandbox);
        }
      } else if (activeDetectTab === 'content') {
        const res = await api.post(endpoints.detect.content, { content: input });
        result = res.data;
      } else if (activeDetectTab === 'image' && selectedFile) {
        // 图片上传
        const formData = new FormData();
        formData.append('file', selectedFile);
        const res = await fetch('/api/detect/image', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
          body: formData,
        });
        const json = await res.json();
        result = json.data;
      } else if (activeDetectTab === 'file' && selectedFile) {
        // 文件上传
        const formData = new FormData();
        formData.append('file', selectedFile);
        const res = await fetch('/api/detect/file', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
          body: formData,
        });
        const json = await res.json();
        result = json.data;
      }
      
      // 映射风险等级
      const riskMap: Record<string, 'danger' | 'warning' | 'safe'> = {
        critical: 'danger',
        dangerous: 'danger',
        high: 'danger',
        medium: 'warning',
        suspicious: 'warning',
        low: 'safe',
        safe: 'safe',
      };
      
      const riskLevel = riskMap[result.risk_level] || 'safe';
      
      const displayText = activeDetectTab === 'image' || activeDetectTab === 'file'
        ? selectedFile?.name || '文件'
        : input;
      
      const newRecord = {
        url: displayText,
        type: result.risk_score >= 60 ? '高风险内容' : result.risk_score >= 30 ? '可疑内容' : '安全内容',
        time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        risk: riskLevel,
      };
      
      setDetectionResults(prev => [newRecord, ...prev]);
      setDetectInput('');
      setSelectedFile(null);
      
      // 如果是链接且登录，同时提交举报
      if (state.userId && activeDetectTab === 'link') {
        try {
          await api.post(endpoints.interaction.report(state.userId), {
            type: 'fraud', content: input, url: input,
          });
          await refreshProfile();
        } catch { /* 忽略举报错误 */ }
      }
    } catch (error: any) {
      console.error('检测失败:', error);
      // 降级到简单逻辑
      const isUrl = /^https?:\/\//i.test(detectInput);
      const riskLevel = isUrl ? ('warning' as const) : ('safe' as const);
      const newRecord = {
        url: detectInput.trim() || selectedFile?.name || '检测项',
        type: riskLevel === 'safe' ? '安全内容' : '可疑内容',
        time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        risk: riskLevel,
      };
      setDetectionResults(prev => [newRecord, ...prev]);
      setDetectInput('');
      setSelectedFile(null);
    } finally {
      setIsDetecting(false);
    }
  };

  const handleCheckin = async () => {
    if (checkingIn) return;
    setCheckingIn(true);
    try {
      await checkIn();
    } finally {
      setCheckingIn(false);
    }
  };

  const streakDays = state.streakDays;
  const weekDays = ['一', '二', '三', '四', '五', '六', '日'];
  const unlockedCount = state.badges.filter(b => b.unlockedAt).length;
  const todayPoints = 65;
  const checkinStatus = state.checkinStatus;
  const isTodayCheckedIn = checkinStatus?.checked_in ?? false;

  return (
    <div className="min-h-full" style={{ background: 'var(--background)' }}>
      {/* ===== HERO BANNER ===== */}
      <div className="relative overflow-hidden px-4 sm:px-6 md:px-8 pt-5 pb-6 md:pt-7 md:pb-8">
        {/* Background gradient */}
        <div className="absolute inset-0 opacity-25" style={{ background: 'var(--primary-gradient)' }} />
        <div className="absolute top-0 right-0 w-72 h-72 rounded-full blur-3xl opacity-25" style={{ background: 'var(--primary)' }} />
        <div className="absolute bottom-0 left-0 w-48 h-48 rounded-full blur-3xl opacity-10" style={{ background: 'var(--primary)' }} />

        <div className="relative max-w-[1440px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            {/* Welcome + Stats */}
            <div>
              <div className="flex items-center gap-2 mb-1 text-white/90">
                <ShieldCheck size={16} />
                <span className="text-xs font-medium uppercase tracking-wider">智盾反诈平台</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white mb-1 tracking-tight">
                你好，小智同学 👋
              </h1>
              <p className="text-sm text-white/75 max-w-md">
                保持警惕，守护安全。今日已为你拦截 <strong className="text-white">12</strong> 次风险。
              </p>
            </div>

            {/* Quick Stats Pills */}
            <div className="flex gap-2 sm:gap-3 self-start sm:self-auto">
              {[
                { icon: Zap, value: state.points, label: '积分', color: '#f59e0b' },
                { icon: Trophy, value: unlockedCount, label: '勋章', color: '#8b5cf6' },
                { icon: Flame, value: streakDays, label: '连续天', color: '#f97316' },
              ].map(s => (
                <div
                  key={s.label}
                  className="flex flex-col items-center px-3 sm:px-4 py-2.5 rounded-2xl backdrop-blur-md text-center min-w-[72px]"
                  style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.15)' }}
                >
                  <s.icon size={15} style={{ color: s.color }} />
                  <span className="text-lg font-extrabold text-white leading-tight mt-0.5">{s.value}</span>
                  <span className="text-[11px] text-white/70">{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ===== CONTENT GRID ===== */}
      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 pb-16 lg:pb-8 space-y-5 -mt-2">

        {/* Row: User Card + Streak + Tasks + Risk Status */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {/* User Level Card */}
          <div
            className="col-span-2 md:col-span-1 rounded-2xl p-4 md:p-5 flex flex-col items-center text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-bold text-white mb-3 shadow-md"
              style={{ background: 'var(--primary-gradient)' }}>
              小
            </div>
            <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>小智同学</div>
            <div className="flex items-center gap-1.5 mt-1 mb-3">
              <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold text-white" style={{ background: 'var(--primary)' }}>
                Lv.{state.level}
              </span>
              <span className="text-[11px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>反诈达人</span>
            </div>
            {/* Level progress */}
            <div className="w-full mb-3">
              <div className="flex justify-between text-[11px] mb-1">
                <span style={{ color: 'var(--muted-foreground)' }}>{state.points}</span>
                <span style={{ color: 'var(--muted-foreground)' }}>4000</span>
              </div>
              <div className="w-full h-1.5 rounded-full" style={{ background: 'var(--muted)' }}>
                <div className="h-full rounded-full transition-all duration-500" style={{
                  width: `${Math.min((state.points / 4000) * 100, 100)}%`,
                  background: 'var(--primary-gradient)',
                }} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 w-full pt-3 border-t border-border text-center">
              <div>
                <div className="text-base font-bold" style={{ color: 'var(--primary)' }}>{state.points}</div>
                <div className="text-[10px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>积分</div>
              </div>
              <div>
                <div className="text-base font-bold" style={{ color: 'var(--primary)' }}>{unlockedCount}</div>
                <div className="text-[10px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>勋章</div>
              </div>
              <div>
                <div className="text-base font-bold" style={{ color: 'var(--primary)' }}>{state.completedScenarios.length}</div>
                <div className="text-[10px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>闯关</div>
              </div>
            </div>
          </div>

          {/* Streak Card */}
          <div
            className="rounded-2xl p-4 md:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg relative overflow-hidden"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <div className="text-[11px] font-medium opacity-60 mb-2" style={{ color: 'var(--muted-foreground)' }}>
              连续学习天数
            </div>
            <div className="flex items-end gap-2 mb-2">
              <Flame size={22} style={{ color: '#f97316' }} />
              <span className="text-3xl font-extrabold leading-none" style={{ color: '#f97316' }}>
                {streakDays}
              </span>
              <span className="text-xs opacity-60 mb-0.5" style={{ color: 'var(--muted-foreground)' }}>天</span>
            </div>
            <p className="text-[11px] opacity-50 mb-3" style={{ color: 'var(--muted-foreground)' }}>
              {streakDays >= 100
                ? '已达成百日坚持！最强守护者！'
                : streakDays >= 30
                  ? '已达成全勤标兵！继续坚持！'
                  : `坚持就是胜利，明天可获 +${Math.min(5 + (streakDays + 1) * 2, 30)} 积分`}
            </p>

            {/* Check-in Button */}
            {isTodayCheckedIn ? (
              <div className="flex items-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold mb-3 transition-all"
                style={{
                  background: 'rgba(16,185,129,0.1)',
                  color: '#10b981',
                  border: '1px solid rgba(16,185,129,0.2)',
                }}>
                <CalendarCheck size={16} />
                <span>今日已签到</span>
                {checkinStatus?.today_points && checkinStatus.today_points > 0 && (
                  <span className="ml-auto flex items-center gap-1">
                    <Gift size={13} />
                    <span>+{checkinStatus.today_points}</span>
                  </span>
                )}
              </div>
            ) : (
              <button
                onClick={handleCheckin}
                disabled={checkingIn}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white mb-3 transition-all hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)' }}>
                <CalendarCheck size={16} />
                {checkingIn ? '签到中...' : '立即签到'}
              </button>
            )}

            {/* Week visualization */}
            <div className="flex gap-1">
              {weekDays.map((day, i) => {
                const todayIdx = (new Date().getDay() + 6) % 7; // Mon=0 ... Sun=6
                const isChecked = i <= (streakDays - 1) % 7 && streakDays > 0;
                const isToday = i === todayIdx;
                return (
                <div key={day} className="flex-1 flex flex-col items-center gap-1 py-1 rounded-lg text-center relative"
                  style={{
                    background: isChecked ? 'var(--primary-soft)' : 'transparent',
                    border: isToday
                      ? '2px solid #f97316'
                      : isChecked
                        ? '1px solid rgba(79,110,247,0.18)'
                        : '1px solid var(--border)',
                  }}>
                  <span className="text-[10px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>{day}</span>
                  {isChecked
                    ? <CheckCircle2 size={10} fill="var(--primary)" style={{ color: '#fff' }} />
                    : <Circle size={10} style={{ color: 'var(--border)' }} />}
                </div>
                );
              })}
            </div>
          </div>

          {/* Today Tasks */}
          <div
            className="rounded-2xl p-4 md:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="text-[11px] font-medium opacity-60" style={{ color: 'var(--muted-foreground)' }}>
                今日任务
              </div>
              <button onClick={() => navigate('/tasks')} className="flex items-center gap-0.5 text-[11px] font-medium" style={{ color: 'var(--primary)' }}>
                全部 <ChevronRight size={11} />
              </button>
            </div>
            <div className="space-y-2.5">
              {dailyTasks.map(task => (
                <div key={task.id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {task.done
                      ? <CheckCircle2 size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                      : <Circle size={14} style={{ color: 'var(--border)', flexShrink: 0 }} />}
                    <span className="text-xs truncate" style={{ color: task.done ? 'var(--muted-foreground)' : 'var(--foreground)' }}>
                      {task.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md flex-shrink-0" style={{
                    color: task.done ? 'var(--muted-foreground)' : '#10b981',
                    background: task.done ? 'transparent' : 'rgba(16,185,129,0.1)',
                  }}>+{task.points}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-border">
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--muted-foreground)' }}>今日获取</span>
                <span className="font-bold" style={{ color: '#10b981' }}>+{todayPoints}</span>
              </div>
            </div>
          </div>

          {/* Risk Guard Status */}
          <div
            className="rounded-2xl p-4 md:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <div className="text-[11px] font-medium opacity-60 mb-2" style={{ color: 'var(--muted-foreground)' }}>
              风险守护
            </div>
            <div className="flex gap-3">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'rgba(16,185,129,0.1)' }}>
                <ShieldCheck size={26} style={{ color: '#10b981' }} />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm mb-1" style={{ color: '#10b981' }}>当前安全</div>
                <div className="text-[11px] opacity-60 leading-relaxed mb-2" style={{ color: 'var(--muted-foreground)' }}>
                  已拦截风险 12 次
                </div>
                <button onClick={() => navigate('/report')} className="flex items-center gap-0.5 text-[11px] font-medium" style={{ color: 'var(--primary)' }}>
                  防护记录 <ChevronRight size={10} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Row: Chat + Detection */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Smart Chat Panel */}
          <div className="rounded-2xl flex flex-col overflow-hidden transition-all duration-200 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)', minHeight: 400 }}>
            {/* Chat Header */}
            <div className="flex items-center justify-between px-4 md:px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'var(--primary-gradient)' }}>
                  <Bot size={14} style={{ color: '#fff' }} />
                </div>
                <div>
                  <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>智能对话助手</div>
                  <div className="text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>实时在线 · 秒级响应</div>
                </div>
              </div>
              <button onClick={() => navigate('/chat')} className="text-[11px] font-medium flex items-center gap-0.5 px-2 py-1 rounded-lg hover:opacity-70" style={{ color: 'var(--primary)' }}>
                全屏对话 <ChevronRight size={12} />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ minHeight: 220 }}>
              {chatMessages.map((msg, idx) => (
                <div key={idx} className="flex gap-2.5">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                    style={{ background: 'var(--primary-gradient)' }}>
                    <Bot size={13} style={{ color: '#fff' }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm leading-relaxed" style={{ color: 'var(--foreground)' }}
                      dangerouslySetInnerHTML={{
                        __html: msg.text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>'),
                      }} />
                    {msg.risk && msg.risk !== 'none' && (
                      <div className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full text-[11px] font-medium"
                        style={{
                          color: msg.risk === 'critical' || msg.risk === 'high' ? '#ef4444' : msg.risk === 'medium' ? '#f59e0b' : '#10b981',
                          background: msg.risk === 'critical' || msg.risk === 'high' ? 'rgba(239,68,68,0.1)' : msg.risk === 'medium' ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)',
                        }}>
                        <AlertTriangle size={10} />
                        风险提示：{msg.risk === 'critical' ? '极高风险' : msg.risk === 'high' ? '高风险' : msg.risk === 'medium' ? '中等风险' : '低风险'}
                      </div>
                    )}
                    {idx === chatMessages.length - 1 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button onClick={() => handleChatSend('有人可以帮我解疑？')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all hover:opacity-80 text-white"
                          style={{ background: 'var(--primary)' }}>
                          有人可以帮我解疑？
                        </button>
                        <button onClick={() => handleChatSend('先停小骗保平安，可以吗？')}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all hover:opacity-70"
                          style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                          先停小骗保平安，可以吗？
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Input */}
            <div className="flex items-center gap-2 px-4 py-3 border-t border-border">
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleChatSend()}
                placeholder="输入你想咨询的反诈问题..."
                className="flex-1 bg-transparent outline-none text-sm px-3 py-2 rounded-xl"
                style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}
              />
              <button onClick={() => navigate('/chat')} className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                <Eye size={14} style={{ color: 'var(--muted-foreground)' }} />
              </button>
              <button onClick={handleChatSend} className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--primary)' }}>
                <Send size={14} style={{ color: '#fff' }} />
              </button>
            </div>
          </div>

          {/* Risk Detection Panel */}
          <div className="rounded-2xl flex flex-col overflow-hidden transition-all duration-200 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)', minHeight: 400 }}>
            <div className="flex items-center justify-between px-4 md:px-5 py-3 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.1)' }}>
                  <FileWarning size={14} style={{ color: '#ef4444' }} />
                </div>
                <div>
                  <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>风险检测</div>
                  <div className="text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>检测可疑链接和内容</div>
                </div>
              </div>
              <button onClick={() => navigate('/report')} className="text-[11px] font-medium flex items-center gap-0.5 px-2 py-1 rounded-lg hover:opacity-70" style={{ color: 'var(--primary)' }}>
                更多功能 <ChevronRight size={12} />
              </button>
            </div>

            <div className="p-4 flex-1 flex flex-col">
              {/* Tabs */}
              <div className="flex gap-1 p-1 rounded-xl mb-4" style={{ background: 'var(--muted)' }}>
                {[
                  { key: 'link', icon: LinkIcon, label: '链接检测' },
                  { key: 'content', icon: FileWarning, label: '内容检测' },
                  { key: 'image', icon: Eye, label: '图片检测' },
                  { key: 'file', icon: FileWarning, label: '文件检测' },
                ].map(({ key, icon: Icon, label }) => (
                  <button key={key} onClick={() => setActiveDetectTab(key)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-medium transition-all"
                    style={activeDetectTab === key
                      ? { background: 'var(--card)', color: 'var(--primary)', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }
                      : { color: 'var(--muted-foreground)' }}>
                    <Icon size={12} /> {label}
                  </button>
                ))}
              </div>

              {/* Input */}
              <div className="mb-3">
                {(activeDetectTab === 'link' || activeDetectTab === 'content') ? (
                  <>
                    <input
                      value={detectInput}
                      onChange={e => setDetectInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleDetect()}
                      placeholder={activeDetectTab === 'link' ? '输入可疑链接进行检测...' : '输入待检测内容...'}
                      className="w-full bg-transparent outline-none text-sm px-4 py-3 rounded-xl"
                      style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }} />
                    <div className="flex items-center gap-2 mt-2">
                      <LinkIcon size={11} style={{ color: 'var(--muted-foreground)' }} />
                      <span className="text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                        示例: https://example.com/bc
                      </span>
                    </div>
                    {activeDetectTab === 'link' && (
                      <div className="flex items-center gap-2 mt-2 px-1">
                        <input
                          type="checkbox"
                          checked={enableSandbox}
                          onChange={e => setEnableSandbox(e.target.checked)}
                          className="w-4 h-4 rounded"
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span className="text-[11px]" style={{ color: 'var(--foreground)' }}>
                          启用沙箱访问测试（更严谨，但稍慢）
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <label className="w-full flex flex-col items-center justify-center px-4 py-6 rounded-xl cursor-pointer transition-all hover:opacity-80"
                      style={{ background: 'var(--muted)', border: '2px dashed var(--border)' }}>
                      <input
                        type="file"
                        accept={activeDetectTab === 'image' ? 'image/*' : '*'}
                        onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      {selectedFile ? (
                        <>
                          <FileWarning size={20} style={{ color: 'var(--primary)' }} />
                          <span className="text-xs mt-2 font-medium" style={{ color: 'var(--foreground)' }}>
                            {selectedFile.name}
                          </span>
                          <span className="text-[10px] mt-1 opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                            {(selectedFile.size / 1024).toFixed(1)} KB
                          </span>
                        </>
                      ) : (
                        <>
                          <Eye size={20} style={{ color: 'var(--muted-foreground)' }} />
                          <span className="text-xs mt-2" style={{ color: 'var(--muted-foreground)' }}>
                            点击选择{activeDetectTab === 'image' ? '图片' : '文件'}
                          </span>
                          <span className="text-[10px] mt-1 opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                            支持 {activeDetectTab === 'image' ? 'JPG、PNG、GIF 等格式' : 'TXT、PDF、DOCX 等格式'}
                          </span>
                        </>
                      )}
                    </label>
                  </>
                )}
              </div>

              {/* Detect Button */}
              <button onClick={handleDetect}
                disabled={isDetecting}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white mb-4 transition-all hover:shadow-lg hover:scale-[1.01] disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'var(--primary-gradient)' }}>
                {isDetecting ? '检测中...' : '立即检测'}
              </button>

              {/* Sandbox Result */}
              {sandboxResult && (
                <div className="mb-3 p-3 rounded-xl text-xs" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <div className="font-semibold mb-2 flex items-center gap-2" style={{ color: 'var(--foreground)' }}>
                    <Shield size={14} />
                    沙箱访问报告
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="opacity-60">访问状态:</span>
                      <span className={sandboxResult.accessible ? 'text-green-600' : 'text-red-600'}>
                        {sandboxResult.accessible ? '✓ 可访问' : '✗ 无法访问'}
                      </span>
                      {sandboxResult.status_code > 0 && <span className="opacity-60">({sandboxResult.status_code})</span>}
                    </div>
                    {sandboxResult.response_time_ms > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="opacity-60">响应时间:</span>
                        <span>{sandboxResult.response_time_ms}ms</span>
                      </div>
                    )}
                    {sandboxResult.redirect_count > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="opacity-60">重定向:</span>
                        <span className="text-orange-600">{sandboxResult.redirect_count} 次</span>
                      </div>
                    )}
                    {sandboxResult.https !== undefined && (
                      <div className="flex items-center gap-2">
                        <span className="opacity-60">加密:</span>
                        <span className={sandboxResult.https ? 'text-green-600' : 'text-orange-600'}>
                          {sandboxResult.https ? 'HTTPS ✓' : 'HTTP (不安全)'}
                        </span>
                      </div>
                    )}
                    {sandboxResult.page_title && (
                      <div className="flex items-start gap-2">
                        <span className="opacity-60 flex-shrink-0">页面标题:</span>
                        <span className="flex-1 truncate">{sandboxResult.page_title}</span>
                      </div>
                    )}
                    {sandboxResult.sandbox_warnings && sandboxResult.sandbox_warnings.length > 0 && (
                      <div className="mt-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                        <div className="font-medium mb-1 opacity-80">⚠️ 发现告警:</div>
                        {sandboxResult.sandbox_warnings.map((w: string, i: number) => (
                          <div key={i} className="text-[10px] opacity-70 leading-relaxed">{w}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* History */}
              <div className="flex-1 min-h-0">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--foreground)' }}>检测记录</span>
                  <span className="text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>最近3条</span>
                </div>
                <div className="space-y-1.5">
                  {detectionResults.slice(0, 3).map((record, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2.5 rounded-xl transition-all hover:opacity-70"
                      style={{ background: 'var(--muted)' }}>
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <ExternalLink size={12} style={{ color: 'var(--muted-foreground)', flexShrink: 0 }} />
                        <span className="truncate text-xs" style={{ color: 'var(--foreground)' }}>{record.url}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md font-medium" style={{
                          color: riskColor(record.risk),
                          background: `${riskColor(record.risk)}14`,
                        }}>{riskLabel(record.risk)}</span>
                        <span className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>{record.time}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row: Knowledge Base + Scenario */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Knowledge Base */}
          <div className="rounded-2xl p-4 md:p-5 transition-all duration-200 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>反诈知识库</div>
                <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>7种常见诈骗类型</div>
              </div>
              <button onClick={() => navigate('/knowledge')} className="text-[11px] font-medium flex items-center gap-0.5 hover:opacity-70" style={{ color: 'var(--primary)' }}>
                全部 <ChevronRight size={12} />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-3">
              {fraudTypes.slice(0, 8).map(ft => (
                <button key={ft.id} onClick={() => navigate(`/knowledge?type=${ft.id}`)}
                  className="flex flex-col items-center gap-2 p-3 rounded-2xl transition-all duration-200 hover:scale-[1.03] hover:shadow-md"
                  style={{ background: ft.bgColor, border: `1px solid ${ft.color}20` }}>
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center text-lg"
                    style={{ background: `${ft.color}18` }}>{ft.emoji}</div>
                  <span className="text-[11px] font-medium text-center leading-tight" style={{ color: 'var(--foreground)' }}>
                    {ft.shortName}
                  </span>
                </button>
              ))}
            </div>
            <button onClick={() => navigate('/knowledge')}
              className="w-full mt-3 py-2.5 rounded-xl text-xs font-medium transition-all hover:opacity-70"
              style={{ border: '1.5px dashed var(--border)', color: 'var(--muted-foreground)' }}>
              查看全部 7 种诈骗类型 →
            </button>
          </div>

          {/* Scenario Simulation */}
          <div className="rounded-2xl p-4 md:p-5 transition-all duration-200 hover:shadow-lg"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>情景模拟闯关</div>
                <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>在实践中提升识骗能力</div>
              </div>
              <button onClick={() => navigate('/scenarios')} className="text-[11px] font-medium flex items-center gap-0.5 hover:opacity-70" style={{ color: 'var(--primary)' }}>
                全部场景 <ChevronRight size={12} />
              </button>
            </div>

            {/* Featured */}
            <div className="rounded-xl p-4 mb-3 relative overflow-hidden" style={{
              background: 'var(--primary-gradient-subtle)',
              border: '1px solid rgba(79,110,247,0.15)',
            }}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-semibold mb-2" style={{ background: 'rgba(79,110,247,0.15)', color: 'var(--primary)' }}>
                    推荐 · 新手
                  </span>
                  <div className="font-semibold text-sm mb-1" style={{ color: 'var(--foreground)' }}>刷单返利陷阱</div>
                  <p className="text-[11px] opacity-60 mb-2 leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>
                    模拟刷单场景，提高识骗能力
                  </p>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3].map(s => <Star key={s} size={11} fill="#f59e0b" style={{ color: '#f59e0b' }} />)}
                    <Star size={11} style={{ color: 'var(--border)' }} />
                    <Star size={11} style={{ color: 'var(--border)' }} />
                    <span className="ml-1 text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>难度 ★</span>
                  </div>
                </div>
                <button onClick={() => navigate('/scenarios')}
                  className="px-3 py-2 rounded-xl text-[11px] font-semibold text-white transition-all hover:shadow-lg hover:scale-105 flex-shrink-0"
                  style={{ background: 'var(--primary-gradient)' }}>
                  开始挑战
                </button>
              </div>
            </div>

            {/* Scenario list */}
            <div className="space-y-2">
              {[
                { title: '假警察来电', difficulty: '★★★', tag: '中等' },
                { title: '虚假投资理财', difficulty: '★★★★', tag: '困难' },
              ].map((s, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2.5 rounded-xl transition-all hover:opacity-70"
                  style={{ background: 'var(--muted)' }}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs"
                      style={{ background: i === 0 ? 'rgba(245,158,11,0.1)' : 'rgba(239,68,68,0.1)', color: i === 0 ? '#f59e0b' : '#ef4444' }}>
                      {Gamepad2 && <Gamepad2 size={13} />}
                    </div>
                    <div>
                      <div className="text-xs font-medium" style={{ color: 'var(--foreground)' }}>{s.title}</div>
                      <div className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>{s.difficulty}</div>
                    </div>
                  </div>
                  <button onClick={() => navigate('/scenarios')}
                    className="text-[10px] font-medium px-2 py-1 rounded-lg transition-all hover:opacity-70"
                    style={{ color: 'var(--primary)', background: 'var(--primary-soft)' }}>
                    挑战
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom: Quick Navigate Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4">
          {[
            { to: '/leaderboard', icon: Trophy, label: '排行榜', desc: '学习排名', color: '#f59e0b' },
            { to: '/badges', icon: Target, label: '勋章墙', desc: `${unlockedCount}/8 已解锁`, color: '#8b5cf6' },
            { to: '/tasks', icon: CheckCircle2, label: '任务中心', desc: '赚取积分', color: '#10b981' },
            { to: '/data', icon: TrendingUp, label: '数据中心', desc: '防护统计', color: '#6366f1' },
          ].map(item => (
            <button key={item.to} onClick={() => navigate(item.to)}
              className="rounded-2xl p-4 flex items-center gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `${item.color}14` }}>
                <item.icon size={19} style={{ color: item.color }} />
              </div>
              <div className="text-left min-w-0">
                <div className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{item.label}</div>
                <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>{item.desc}</div>
              </div>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
