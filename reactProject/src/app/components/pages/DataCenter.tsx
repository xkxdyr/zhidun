import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ChevronLeft, TrendingUp, TrendingDown, BarChart3, Users, Activity, Shield, Zap, Eye, AlertTriangle, CheckCircle2, Radio, Server } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

export default function DataCenter() {
  const navigate = useNavigate();
  const { state } = useAppStore();
  const [statsCards, setStatsCards] = useState([
    { label: '总用户数', value: '-', change: '+0%', up: true, icon: Users, color: 'var(--primary)', bg: 'var(--primary-soft)' },
    { label: '今日活跃', value: '-', change: '+0%', up: true, icon: Activity, color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
    { label: '风险拦截', value: '-', change: '+0%', up: false, icon: Shield, color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    { label: '知识浏览', value: '-', change: '+0%', up: true, icon: Eye, color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  ]);
  const [fraudStats, setFraudStats] = useState<Array<{ type: string; count: number; percent: number; color: string }>>([]);
  const [recentActivity, setRecentActivity] = useState<Array<{ time: string; action: string; type: string }>>([]);
  const [serviceStatus] = useState([
    { label: '聊天引擎', status: 'online' as const },
    { label: '检测引擎', status: 'online' as const },
    { label: '数据同步', status: 'online' as const },
  ]);

  useEffect(() => {
    async function fetchData() {
      // 先用用户 dashboard 获取个人统计
      if (state.userId) {
        try {
          const dashRes = await api.get(endpoints.user.dashboard(state.userId));
          const ud = dashRes.data;
          const stats = ud?.stats || {};
          const user = ud?.user || {};
          setStatsCards([
            { label: '我的积分', value: (user.points || state.points || 0).toLocaleString(), change: '+0%', up: true, icon: Users, color: 'var(--primary)', bg: 'var(--primary-soft)' },
            { label: '对话次数', value: (stats.chat_count || 0).toLocaleString(), change: '+0%', up: true, icon: Activity, color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
            { label: '举报次数', value: (stats.report_count || 0).toLocaleString(), change: '+0%', up: false, icon: Shield, color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
            { label: '知识浏览', value: (stats.knowledge_viewed || 0).toLocaleString(), change: '+0%', up: true, icon: Eye, color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
          ]);
          // 闯关完成率
          const completedScenarios = stats.completed_scenarios || 0;
          const totalScenarios = stats.total_scenarios || 1;
          // 尝试获取诈骗类型分布
          try {
            const ftRes = await api.get(endpoints.knowledge.fraudTypes);
            const ftData = ftRes.data;
            if (Array.isArray(ftData) && ftData.length > 0) {
              const colors = ['#f59e0b', '#10b981', '#ef4444', '#f97316', '#6366f1', '#8b5cf6'];
              const total = ftData.reduce((s: number, f: any) => s + (f.case_count || f.caseCount || 0), 0) || 1;
              setFraudStats(ftData.map((f: any, i: number) => ({
                type: f.short_name || f.shortName || f.name || '其他',
                count: f.case_count || f.caseCount || 0,
                percent: Math.round(((f.case_count || f.caseCount || 0) / total) * 100),
                color: colors[i % colors.length],
              })));
            }
          } catch { /* ignore */ }
        } catch { /* fallback */ }
      }
    }
    fetchData();
  }, [state.userId, state.points]);

  return (
    <div className="min-h-full p-4 md:p-6" style={{ background: 'var(--background)' }}>
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')}
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:opacity-70"
            style={{ border: '1px solid var(--border)' }}>
            <ChevronLeft size={18} style={{ color: 'var(--foreground)' }} />
          </button>
          <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--foreground)' }}>数据中心</h1>
          <BarChart3 size={18} style={{ color: 'var(--primary)' }} />
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {statsCards.map(stat => (
            <div key={stat.label}
              className="rounded-2xl p-4 md:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between mb-3">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: stat.bg }}>
                  <stat.icon size={20} style={{ color: stat.color }} />
                </div>
                <div className="flex items-center gap-0.5 text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    color: stat.up ? '#10b981' : '#ef4444',
                    background: stat.up ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)',
                  }}>
                  {stat.up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  {stat.change}
                </div>
              </div>
              <div className="text-2xl font-extrabold mb-1" style={{ color: 'var(--foreground)' }}>{stat.value}</div>
              <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>{stat.label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Fraud Type Distribution */}
          <div className="rounded-2xl p-4 md:p-5 border border-border transition-all hover:shadow-lg"
            style={{ background: 'var(--card)' }}>
            <h3 className="text-sm font-semibold mb-4" style={{ color: 'var(--foreground)' }}>诈骗类型分布</h3>
            <div className="space-y-3">
              {fraudStats.map(item => (
                <div key={item.type}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium" style={{ color: 'var(--foreground)' }}>{item.type}</span>
                    <span className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--muted)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: item.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${item.percent}%` }}
                      transition={{ duration: 0.8, delay: 0.2 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="rounded-2xl p-4 md:p-5 border border-border transition-all hover:shadow-lg"
            style={{ background: 'var(--card)' }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>最近动态</h3>
              <div className="flex items-center gap-1">
                <Radio size={12} style={{ color: '#10b981' }} />
                <span className="text-[10px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>实时</span>
              </div>
            </div>
            <div className="space-y-3">
              {recentActivity.map((item, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                    style={{
                      background: item.type === 'success' ? 'rgba(16,185,129,0.1)'
                        : item.type === 'warning' ? 'rgba(245,158,11,0.1)'
                          : 'var(--primary-soft)',
                    }}>
                    {item.type === 'success'
                      ? <CheckCircle2 size={13} style={{ color: '#10b981' }} />
                      : item.type === 'warning'
                        ? <AlertTriangle size={13} style={{ color: '#f59e0b' }} />
                        : <Activity size={13} style={{ color: 'var(--primary)' }} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--foreground)' }}>{item.action}</p>
                    <span className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>{item.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* System Health */}
        <div className="rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-border"
          style={{ background: 'var(--card)' }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(16,185,129,0.1)' }}>
              <Shield size={18} style={{ color: '#10b981' }} />
            </div>
            <div>
              <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>系统运行状态正常</div>
              <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>所有服务正常运行 · 最后更新：刚刚</div>
            </div>
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            {serviceStatus.map(s => (
              <div key={s.label} className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full shadow-sm" style={{ background: '#10b981' }} />
                <span className="text-xs opacity-50" style={{ color: 'var(--muted-foreground)' }}>{s.label}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium"
              style={{ background: 'rgba(16,185,129,0.08)', color: '#10b981', border: '1px solid rgba(16,185,129,0.2)' }}>
              <Server size={10} /> 99.9% 在线率
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
