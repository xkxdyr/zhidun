import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, CheckCircle2, Circle, Zap, Target, BookOpen, MessageCircle, RotateCcw } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

interface TaskItem {
  id: number;
  title: string;
  desc: string;
  icon: typeof BookOpen;
  points: number;
  category: 'daily' | 'weekly' | 'special';
  done: boolean;
}

const defaultTaskList: TaskItem[] = [
  { id: 1, title: '学习1个反诈知识', desc: '浏览知识库中任意一种诈骗类型的详细内容', icon: BookOpen, points: 20, category: 'daily', done: false },
  { id: 2, title: '完成1次风险检测', desc: '在风险检测面板中输入链接或内容进行检测', icon: Target, points: 30, category: 'daily', done: false },
  { id: 3, title: '参与1次情景模拟', desc: '完成任意一个情景模拟关卡并获得评分', icon: Target, points: 50, category: 'daily', done: false },
  { id: 4, title: '与AI助手对话3次', desc: '在智能对话中发送至少3条消息获得回复', icon: MessageCircle, points: 15, category: 'daily', done: false },
  { id: 5, title: '完成5天连续学习', desc: '连续5天登录并完成至少1项学习任务', icon: Zap, points: 100, category: 'weekly', done: false },
  { id: 6, title: '举报1条可疑信息', desc: '使用一键举报功能提交可疑链接或内容', icon: Target, points: 40, category: 'daily', done: false },
  { id: 7, title: '解锁3个新勋章', desc: '通过完成任务累计解锁3个新勋章', icon: Target, points: 80, category: 'weekly', done: false },
  { id: 8, title: '邀请1位好友加入', desc: '分享邀请链接，好友注册后双方均获奖励', icon: MessageCircle, points: 60, category: 'special', done: false },
];

export default function Tasks() {
  const navigate = useNavigate();
  const { state, refreshProfile } = useAppStore();
  const [tasks, setTasks] = useState<TaskItem[]>(defaultTaskList);

  useEffect(() => {
    async function fetchTasks() {
      if (!state.userId) return;
      try {
        const dashRes = await api.get(endpoints.user.dashboard(state.userId));
        const ud = dashRes.data;
        const apiTasks = ud?.tasks || ud?.dailyTasks || ud?.daily_tasks;
        if (Array.isArray(apiTasks) && apiTasks.length > 0) {
          const iconMap: Record<string, typeof BookOpen> = { knowledge: BookOpen, detect: Target, scenario: Target, chat: MessageCircle, weekly: Zap, report: Target, badge: Target, invite: MessageCircle };
          const mapped = apiTasks.map((t: any, i: number) => ({
            id: t.id || i + 1,
            title: t.title || t.label || t.name || '',
            desc: t.desc || t.description || '',
            icon: iconMap[t.type || ''] || (t.category === 'weekly' ? Zap : t.category === 'special' ? MessageCircle : Target),
            points: t.points || 0,
            category: t.category || 'daily',
            done: !!t.done || !!t.completed,
          }));
          setTasks(mapped);
        }
      } catch { /* use defaults */ }
    }
    fetchTasks();
  }, [state.userId]);

  const toggleTask = async (id: number) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    if (!task.done && state.userId) {
      try {
        await api.post(`/scenario/complete/${state.userId}`, {
          scenario_id: `task_${id}`,
          points: task.points,
        });
        await refreshProfile();
      } catch {
        // 离线兜底
      }
    }

    setTasks(prev => prev.map(t => t.id === id ? { ...t, done: !t.done } : t));
  };

  const totalPoints = tasks.reduce((sum, t) => sum + (t.done ? t.points : 0), 0);
  const maxPoints = tasks.reduce((sum, t) => sum + t.points, 0);
  const completedCount = tasks.filter(t => t.done).length;
  const progressPct = maxPoints > 0 ? (totalPoints / maxPoints) * 100 : 0;

  const categories = [
    { key: 'daily', label: '每日任务', icon: CheckCircle2, color: '#10b981' },
    { key: 'weekly', label: '每周挑战', icon: Zap, color: '#f59e0b' },
    { key: 'special', label: '特别任务', icon: Target, color: '#8b5cf6' },
  ];

  return (
    <div className="min-h-full p-4 md:p-6" style={{ background: 'var(--background)' }}>
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/')}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:opacity-70"
              style={{ border: '1px solid var(--border)' }}>
              <ChevronLeft size={18} style={{ color: 'var(--foreground)' }} />
            </button>
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--foreground)' }}>任务中心</h1>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold"
            style={{ background: 'rgba(16,185,129,0.08)', color: '#10b981', border: '1px solid rgba(16,185,129,0.2)' }}>
            <CheckCircle2 size={13} /> {completedCount}/{tasks.length} 已完成
          </div>
        </div>

        {/* Progress Card */}
        <div className="rounded-2xl p-5 border border-border relative overflow-hidden" style={{ background: 'var(--card)' }}>
          <div className="absolute top-0 left-0 right-0 h-full opacity-[0.06]" style={{
            background: 'var(--primary-gradient)',
          }} />
          <div className="relative">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>总进度</div>
                <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>完成任务获得积分</div>
              </div>
              <span className="text-lg font-extrabold" style={{ color: 'var(--primary)' }}>
                {totalPoints}<span className="text-sm opacity-50">/{maxPoints}</span>
              </span>
            </div>
            <div className="w-full h-3 rounded-full overflow-hidden" style={{ background: 'var(--muted)' }}>
              <div className="h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%`, background: 'var(--primary-gradient)' }} />
            </div>
            <div className="flex justify-between mt-1.5">
              <span className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>
                {Math.round(progressPct)}% 完成
              </span>
              <span className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>
                剩余 {tasks.filter(t => !t.done).length} 个待完成
              </span>
            </div>
          </div>
        </div>

        {/* Task Categories */}
        {categories.map(({ key, label, icon: CatIcon, color }) => {
          const catTasks = tasks.filter(t => t.category === key);
          if (catTasks.length === 0) return null;
          const catDone = catTasks.filter(t => t.done).length;
          return (
            <div key={key}>
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${color}12` }}>
                  <CatIcon size={14} style={{ color }} />
                </div>
                <h2 className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{label}</h2>
                <span className="text-[11px] ml-auto opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                  {catDone}/{catTasks.length}
                </span>
              </div>
              <div className="rounded-2xl overflow-hidden border border-border" style={{ background: 'var(--card)' }}>
                {catTasks.map((task, i) => (
                  <div key={task.id} className={`flex items-center gap-4 px-4 md:px-5 py-3.5 transition-all hover:opacity-70 ${i < catTasks.length - 1 ? '' : ''}`}
                    style={{ borderBottom: i < catTasks.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <button onClick={() => toggleTask(task.id)} className="flex-shrink-0 transition-transform hover:scale-110">
                      {task.done
                        ? <CheckCircle2 size={20} style={{ color: '#10b981' }} />
                        : <Circle size={20} style={{ color: 'var(--border)' }} />}
                    </button>
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: `${color}10` }}>
                        <task.icon size={16} style={{ color }} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold" style={{ color: task.done ? 'var(--muted-foreground)' : 'var(--foreground)' }}>
                          {task.title}
                        </div>
                        <div className="text-[11px] opacity-50 mt-0.5" style={{ color: 'var(--muted-foreground)' }}>{task.desc}</div>
                      </div>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0"
                      style={{
                        color: task.done ? 'var(--muted-foreground)' : '#10b981',
                        background: task.done ? 'var(--muted)' : 'rgba(16,185,129,0.1)',
                      }}>
                      +{task.points}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
