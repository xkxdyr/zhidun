import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, Trophy, Medal, Award, Zap, Crown } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

interface LeaderboardUser {
  rank: number;
  name: string;
  level: number;
  points: number;
  avatar: string;
  badgeCount: number;
  userId?: string;
}

const rankMedal: Record<number, { emoji?: string; color: string; bg: string; icon: typeof Trophy }> = {
  1: { color: '#f59e0b', bg: 'linear-gradient(135deg, #f59e0b, #fbbf24)', icon: Crown },
  2: { color: '#94a3b8', bg: 'linear-gradient(135deg, #94a3b8, #cbd5e1)', icon: Medal },
  3: { color: '#d97706', bg: 'linear-gradient(135deg, #d97706, #fbbf24)', icon: Award },
};

export default function Leaderboard() {
  const navigate = useNavigate();
  const { state, getLeaderboard } = useAppStore();
  const [allLeaderboard, setAllLeaderboard] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const data = await getLeaderboard();
        const users = (Array.isArray(data) ? data : []).map((u: any, i: number) => ({
          rank: i + 1,
          name: u.nickname || u.username || u.name || '用户',
          level: u.level || 1,
          points: u.points || 0,
          avatar: (u.nickname || u.username || '用').charAt(0),
          badgeCount: u.badgeCount || u.badge_count || 0,
          userId: u.id || u.user_id,
        }));
        setAllLeaderboard(users);
      } catch (e) {
        console.error('Failed to fetch leaderboard:', e);
      }
      setLoading(false);
    }
    fetchData();
  }, [getLeaderboard]);

  const myRank = allLeaderboard.findIndex(u => u.userId === state.userId) + 1;

  return (
    <div className="min-h-full p-4 md:p-6" style={{ background: 'var(--background)' }}>
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')}
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:opacity-70"
            style={{ border: '1px solid var(--border)' }}>
            <ChevronLeft size={18} style={{ color: 'var(--foreground)' }} />
          </button>
          <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--foreground)' }}>排行榜</h1>
          <Trophy size={20} style={{ color: '#f59e0b' }} />
        </div>

        {/* My Rank Card */}
        <div className="rounded-2xl p-5 overflow-hidden relative"
          style={{ background: 'var(--primary-gradient-subtle)', border: '1px solid rgba(79,110,247,0.15)' }}>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-extrabold text-white shadow-lg"
              style={{ background: 'var(--primary-gradient)' }}>{myRank}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] uppercase tracking-wider opacity-50 mb-1" style={{ color: 'var(--muted-foreground)' }}>我的排名</div>
              <div className="font-bold text-sm mb-1" style={{ color: 'var(--foreground)' }}>{state.nickname}</div>
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1" style={{ color: 'var(--primary)' }}>
                  <Zap size={11} /> Lv.{state.level}
                </span>
                <span className="opacity-40" style={{ color: 'var(--muted-foreground)' }}>{state.points} 积分</span>
                <span className="opacity-40" style={{ color: 'var(--muted-foreground)' }}>{state.badges.filter(b => b.unlockedAt).length} 勋章</span>
              </div>
            </div>
            <Trophy size={30} style={{ color: '#f59e0b' }} />
          </div>
        </div>

        {/* Leaderboard List */}
        <div className="rounded-2xl overflow-hidden border border-border" style={{ background: 'var(--card)' }}>
          {allLeaderboard.map((user, i) => {
            const isMe = user.name === '小智同学';
            const medal = rankMedal[user.rank];
            return (
              <div key={i}
                className="flex items-center gap-3 px-4 md:px-5 py-3.5 transition-all hover:opacity-70"
                style={{
                  borderBottom: i < allLeaderboard.length - 1 ? '1px solid var(--border)' : 'none',
                  background: isMe ? 'rgba(79,110,247,0.04)' : 'transparent',
                }}>
                {/* Rank Number */}
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">
                  {user.rank <= 3 && medal ? (
                    <medal.icon size={18} style={{ color: medal.color }} />
                  ) : (
                    <span style={{ color: 'var(--muted-foreground)' }}>{user.rank}</span>
                  )}
                </div>

                {/* Avatar */}
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-sm flex-shrink-0"
                  style={{
                    background: isMe
                      ? 'var(--primary-gradient)'
                      : user.rank <= 3 && medal
                        ? medal.bg
                        : 'linear-gradient(135deg, #94a3b8, #cbd5e1)',
                  }}>
                  {user.avatar}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold truncate" style={{ color: 'var(--foreground)' }}>{user.name}</span>
                    {isMe && (
                      <span className="px-1.5 py-0 rounded text-[10px] font-bold text-white" style={{ background: 'var(--primary)' }}>我</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                    <span>Lv.{user.level}</span>
                    <span className="w-1 h-1 rounded-full" style={{ background: 'var(--border)' }} />
                    <span>{user.badgeCount}枚勋章</span>
                  </div>
                </div>

                {/* Points */}
                <div className="text-right flex-shrink-0">
                  <div className="text-sm font-extrabold" style={{ color: 'var(--primary)' }}>{user.points.toLocaleString()}</div>
                  <div className="text-[10px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>积分</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
