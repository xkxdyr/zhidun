import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, Shield, Award, Trophy, Star, Lock, Zap, Flame, TrendingUp } from 'lucide-react';
import { useAppStore, ALL_BADGES, BADGE_TIER_MAP } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

interface BadgeWallItem {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  condition: string;
  tier: string;
  color: string;
  unlocked: boolean;
  unlockedAt?: string;
}

// 各等级的配色方案
const tierColors: Record<string, string> = {
  bronze: '#cd7f32',
  silver: '#94a3b8',
  gold: '#f59e0b',
  platinum: '#6366f1',
  legendary: '#dc2626',
};

const tierConfig: Record<string, { label: string; bg: string; border: string; icon: typeof Award }> = {
  bronze: { label: '铜牌', bg: 'rgba(205,127,50,0.08)', border: 'rgba(205,127,50,0.25)', icon: Award },
  silver: { label: '银牌', bg: 'rgba(148,163,184,0.08)', border: 'rgba(148,163,184,0.25)', icon: Shield },
  gold: { label: '金牌', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)', icon: Star },
  platinum: { label: '铂金', bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.25)', icon: Trophy },
  legendary: { label: '传说', bg: 'rgba(220,38,38,0.08)', border: 'rgba(220,38,38,0.25)', icon: Zap },
};

export default function BadgeWall() {
  const navigate = useNavigate();
  const { state } = useAppStore();
  const [badgeWallData, setBadgeWallData] = useState<BadgeWallItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    buildBadgeWall();
  }, [state.userId, state.badges, state.points, state.streakDays]);

  function buildBadgeWall() {
    if (!state.userId) {
      setIsLoading(false);
      return;
    }

    // 尝试从后端获取数据，失败时使用 ALL_BADGES 常量
    async function fetchData() {
      let backendBadges: any[] = [];
      try {
        const res = await api.get(endpoints.user.allBadges);
        if (Array.isArray(res.data) && res.data.length > 0) {
          backendBadges = res.data;
        }
      } catch { /* fallback to ALL_BADGES */ }

      const source = backendBadges.length > 0 ? backendBadges : ALL_BADGES;

      const items: BadgeWallItem[] = source.map((b: any) => {
        const badgeId = b.id || b.badge_id || '';
        const badgeName = b.name || b.badge_name || '';
        // 通过 ID 匹配是否已解锁
        const unlockedBadge = state.badges.find(ub => ub.id === badgeId);
        const isUnlocked = !!unlockedBadge?.unlockedAt;
        const tier = (b.tier || BADGE_TIER_MAP[badgeId]) || 'bronze';

        // 生成条件描述
        let conditionText = b.condition_value || b.conditionValue || '未达成';
        if (isUnlocked) {
          conditionText = '✓ 已获得';
        } else {
          // 为部分类型生成进度提示
          switch (badgeId) {
            case 'knowledge_explorer':
              conditionText = `${conditionText}（已浏览 ${state.knowledgeViewed.length} 种）`;
              break;
            case 'points_100':
            case 'points_500':
            case 'points_1000':
            case 'points_2000':
              conditionText = `${conditionText}（当前 ${state.points} 积分）`;
              break;
            case 'streak_30':
            case 'streak_100':
              conditionText = `${conditionText}（已连续 ${state.streakDays} 天）`;
              break;
            default:
              break;
          }
        }

        return {
          id: badgeId,
          emoji: b.emoji || b.badge_emoji || '🏅',
          name: badgeName,
          desc: b.description || '',
          condition: conditionText,
          tier,
          color: tierColors[tier] || '#4F6EF7',
          unlocked: isUnlocked,
          unlockedAt: unlockedBadge?.unlockedAt,
        };
      });

      setBadgeWallData(items);
      setIsLoading(false);
    }

    fetchData();
  }

  const unlockedCount = badgeWallData.filter(b => b.unlocked).length;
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
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: '已解锁', value: unlockedCount, icon: Award, color: '#4F6EF7' },
            { label: '待解锁', value: lockedCount, icon: Lock, color: '#94a3b8' },
            { label: '总积分', value: state.points, icon: Trophy, color: '#f59e0b' },
            { label: '当前等级', value: `Lv.${state.level}`, icon: Star, color: '#10b981' },
            { label: '连续签到', value: `${state.streakDays}天`, icon: Flame, color: '#f97316' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label}
              className="rounded-2xl p-4 flex items-center gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `${color}15` }}>
                <Icon size={18} style={{ color }} />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold leading-tight truncate" style={{ color: 'var(--foreground)' }}>{value}</div>
                <div className="text-[11px] opacity-50 truncate" style={{ color: 'var(--muted-foreground)' }}>{label}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Tier Filter Legend */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(tierConfig).map(([key, tc]) => {
            const count = badgeWallData.filter(b => b.tier === key).length;
            const unlockedInTier = badgeWallData.filter(b => b.tier === key && b.unlocked).length;
            return (
              <div key={key} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
                style={{ background: tc.bg, border: `1px solid ${tc.border}`, color: 'var(--muted-foreground)' }}>
                <tc.icon size={11} />
                {tc.label}
                <span className="opacity-60">({unlockedInTier}/{count})</span>
              </div>
            );
          })}
        </div>

        {/* Badge Grid */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {badgeWallData.map((badge) => {
              const tc = tierConfig[badge.tier];
              return (
                <div key={badge.id}
                  className={`rounded-2xl p-4 text-center transition-all duration-200 ${
                    badge.unlocked ? 'hover:-translate-y-0.5 hover:shadow-md' : 'opacity-40 hover:opacity-55'
                  }`}
                  style={{
                    background: badge.unlocked ? 'var(--card)' : 'var(--muted)',
                    border: badge.unlocked ? `1px solid ${badge.color}25` : '1px solid var(--border)',
                  }}>
                  {/* Tier badge */}
                  <div className="flex justify-center mb-2">
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium"
                      style={{ background: tc.bg, border: `1px solid ${tc.border}`, color: 'var(--muted-foreground)' }}>
                      <tc.icon size={9} /> {tc.label}
                    </div>
                  </div>

                  {/* Badge Emoji */}
                  <div className="text-4xl mb-2 transition-all duration-300" style={{ filter: badge.unlocked ? 'none' : 'grayscale(1)' }}>
                    {badge.emoji}
                  </div>

                  {/* Info */}
                  <div className="text-sm font-semibold mb-1" style={{ color: badge.unlocked ? 'var(--foreground)' : 'var(--muted-foreground)' }}>
                    {badge.name}
                  </div>
                  <div className="text-[11px] opacity-55 leading-snug mb-2" style={{ color: 'var(--muted-foreground)' }}>
                    {badge.desc}
                  </div>

                  {/* Condition / Status */}
                  <div className="text-[10px] font-medium leading-relaxed" style={{
                    color: badge.unlocked ? badge.color : 'var(--muted-foreground)',
                    background: badge.unlocked ? `${badge.color}10` : 'transparent',
                    padding: '3px 10px',
                    borderRadius: '8px',
                    display: 'inline-block',
                    maxWidth: '100%',
                    wordBreak: 'break-word',
                  }}>
                    {badge.condition}
                  </div>

                  {/* Unlock time */}
                  {badge.unlocked && badge.unlockedAt && (
                    <div className="text-[9px] opacity-40 mt-1.5" style={{ color: 'var(--muted-foreground)' }}>
                      {badge.unlockedAt}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
