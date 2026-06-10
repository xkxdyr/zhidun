import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, Shield, Award, Trophy, Star, Lock, Zap } from 'lucide-react';
import { useAppStore, ALL_BADGES } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

interface BadgeWallItem {
  emoji: string;
  name: string;
  desc: string;
  condition: string;
  tier: string;
  color: string;
}

const defaultBadgeWallData: BadgeWallItem[] = [
  { emoji: '🌱', name: '初识守护', desc: '首次使用反诈助手', condition: '完成首次对话', tier: 'bronze', color: '#10b981' },
  { emoji: '⚔️', name: '勇闯难关', desc: '完成第一个情景模拟', condition: '通过刷单返利关卡', tier: 'bronze', color: '#4F6EF7' },
  { emoji: '🚩', name: '举报先锋', desc: '首次举报可疑内容', condition: '提交首次举报', tier: 'silver', color: '#ef4444' },
  { emoji: '📚', name: '知识探索者', desc: '浏览5种以上诈骗类型', condition: '已解锁 0/8 种', tier: 'silver', color: '#8b5cf6' },
  { emoji: '⭐', name: '积分新星', desc: '累计获得100积分', condition: '未达成', tier: 'bronze', color: '#f59e0b' },
  { emoji: '🛡️', name: '反诈卫士', desc: '累计获得500积分', condition: '未达成', tier: 'gold', color: '#f97316' },
  { emoji: '🦸', name: '守护英雄', desc: '累计获得1000积分', condition: '未达成', tier: 'gold', color: '#ec4899' },
  { emoji: '🏆', name: '反诈达人', desc: '完成所有情景模拟', condition: '未达成', tier: 'platinum', color: '#6366f1' },
  { emoji: '🎖️', name: '全勤标兵', desc: '连续30天登录学习', condition: '未达成', tier: 'gold', color: '#84cc16' },
  { emoji: '💎', name: '钻石守护', desc: '累计获得5000积分', condition: '未达成', tier: 'platinum', color: '#6366f1' },
  { emoji: '👑', name: '反诈之王', desc: '排行榜进入前10名', condition: '未达成', tier: 'platinum', color: '#f43f5e' },
  { emoji: '🔥', name: '百日坚持', desc: '连续100天登录学习', condition: '未达成', tier: 'legendary', color: '#dc2626' },
];

const tierConfig: Record<string, { label: string; bg: string; border: string; icon: typeof Award }> = {
  bronze: { label: '铜牌', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', icon: Award },
  silver: { label: '银牌', bg: 'rgba(148,163,184,0.08)', border: 'rgba(148,163,184,0.25)', icon: Shield },
  gold: { label: '金牌', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', icon: Star },
  platinum: { label: '铂金', bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.25)', icon: Trophy },
  legendary: { label: '传说', bg: 'rgba(220,38,38,0.08)', border: 'rgba(220,38,38,0.25)', icon: Zap },
};

export default function BadgeWall() {
  const navigate = useNavigate();
  const { state } = useAppStore();
  const [badgeWallData, setBadgeWallData] = useState<BadgeWallItem[]>(defaultBadgeWallData);

  useEffect(() => {
    async function fetchBadges() {
      if (!state.userId) return;
      try {
        const res = await api.get(endpoints.user.badges(state.userId));
        const data = res.data;
        if (Array.isArray(data) && data.length > 0) {
          const tierMap: Record<string, string> = { points_100: 'bronze', points_500: 'gold', points_1000: 'gold', first_chat: 'bronze', first_scenario: 'bronze', first_report: 'silver', knowledge_explorer: 'silver', all_scenarios: 'platinum' };
          setBadgeWallData(data.map((b: any) => ({
            emoji: b.emoji || b.badge_emoji || '🏅',
            name: b.name || b.badge_name || '',
            desc: b.description || '',
            condition: b.condition || (b.unlocked_at || b.unlockedAt ? '✓ 已获得' : '未达成'),
            tier: b.tier || tierMap[b.id || b.badge_id] || 'bronze',
            color: b.color || '#4F6EF7',
          })));
        }
      } catch { /* use defaults */ }
      try {
        const allRes = await api.get(endpoints.user.allBadges);
        const allData = allRes.data;
        if (Array.isArray(allData) && allData.length > 0) {
          const tierMap: Record<string, string> = { points_100: 'bronze', points_500: 'gold', points_1000: 'gold', first_chat: 'bronze', first_scenario: 'bronze', first_report: 'silver', knowledge_explorer: 'silver', all_scenarios: 'platinum' };
          setBadgeWallData(allData.map((b: any) => {
            const unlocked = state.badges.some(ub => ub.id === (b.id || b.badge_id));
            return {
              emoji: b.emoji || b.badge_emoji || '🏅',
              name: b.name || b.badge_name || '',
              desc: b.description || '',
              condition: unlocked ? '✓ 已获得' : b.condition || '未达成',
              tier: b.tier || tierMap[b.id || b.badge_id] || 'bronze',
              color: b.color || '#4F6EF7',
            };
          }));
        }
      } catch { /* use defaults */ }
    }
    fetchBadges();
  }, [state.userId, state.badges]);

  const unlockedCount = state.badges.filter(b => b.unlockedAt).length;
  const totalCount = badgeWallData.length;
  const lockedCount = totalCount - unlockedCount;

  return (
    <div className="min-h-full p-4 md:p-6" style={{ background: 'var(--background)' }}>
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/')}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:opacity-70"
              style={{ border: '1px solid var(--border)' }}>
              <ChevronLeft size={18} style={{ color: 'var(--foreground)' }} />
            </button>
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--foreground)' }}>勋章墙</h1>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold"
            style={{ background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid rgba(79,110,247,0.18)' }}>
            <Award size={13} /> {unlockedCount}/{totalCount} 已解锁
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: '已解锁', value: unlockedCount, icon: Award, color: '#4F6EF7' },
            { label: '待解锁', value: lockedCount, icon: Lock, color: '#94a3b8' },
            { label: '总积分', value: state.points, icon: Trophy, color: '#f59e0b' },
            { label: '当前等级', value: `Lv.${state.level}`, icon: Star, color: '#10b981' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label}
              className="rounded-2xl p-4 flex items-center gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `${color}15` }}>
                <Icon size={18} style={{ color }} />
              </div>
              <div>
                <div className="text-lg font-extrabold leading-tight" style={{ color: 'var(--foreground)' }}>{value}</div>
                <div className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>{label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Tier Filter Legend */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(tierConfig).map(([key, tc]) => (
            <div key={key} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
              style={{ background: tc.bg, border: `1px solid ${tc.border}`, color: 'var(--muted-foreground)' }}>
              <tc.icon size={11} />
              {tc.label}
            </div>
          ))}
        </div>

        {/* Badge Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {badgeWallData.map((badge) => {
            const tc = tierConfig[badge.tier];
            const unlocked = state.badges.some(b => b.id === badge.name);
            return (
              <div key={badge.name}
                className={`rounded-2xl p-4 text-center transition-all duration-200 ${
                  unlocked ? 'hover:-translate-y-0.5 hover:shadow-md' : 'opacity-35 hover:opacity-45'
                }`}
                style={{
                  background: unlocked ? 'var(--card)' : 'var(--muted)',
                  border: unlocked ? `1px solid ${badge.color}25` : '1px solid var(--border)',
                }}>
                {/* Tier badge */}
                <div className="flex justify-center mb-2">
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium"
                    style={{ background: tc.bg, border: `1px solid ${tc.border}`, color: 'var(--muted-foreground)' }}>
                    <tc.icon size={9} /> {tc.label}
                  </div>
                </div>

                {/* Badge Emoji */}
                <div className="text-3xl mb-2" style={{ filter: unlocked ? 'none' : 'grayscale(1)' }}>
                  {badge.emoji}
                </div>

                {/* Info */}
                <div className="text-sm font-semibold mb-1" style={{ color: unlocked ? 'var(--foreground)' : 'var(--muted-foreground)' }}>
                  {badge.name}
                </div>
                <div className="text-[11px] opacity-50 leading-snug mb-2" style={{ color: 'var(--muted-foreground)' }}>
                  {badge.desc}
                </div>

                {/* Condition */}
                <div className="text-[10px] font-medium" style={{
                  color: unlocked ? badge.color : 'var(--muted-foreground)',
                  background: unlocked ? `${badge.color}10` : 'transparent',
                  padding: '2px 8px',
                  borderRadius: '8px',
                  display: 'inline-block',
                }}>
                  {unlocked ? '✓ 已获得' : badge.condition}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
