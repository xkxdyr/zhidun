import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, Trophy, Medal, Award, Zap, Crown, Search, School, LogOut, Building2, Users } from 'lucide-react';
import { useAppStore, CampusInfo } from '../../store/appStore';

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
  const { state, getLeaderboard, getMyCampus, searchCampuses, joinCampus, leaveCampus, getCampusLeaderboard } = useAppStore();
  const [allLeaderboard, setAllLeaderboard] = useState<LeaderboardUser[]>([]);
  const [campusLeaderboard, setCampusLeaderboard] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);

  // 搜索校园
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<CampusInfo[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);

  // campusDataLoaded 用于防止 getMyCampus 在 autoLogin 已恢复 campus 后重复覆盖
  const [campusDataLoaded, setCampusDataLoaded] = useState(false);

  // 当前选中 tab: 'global' | 'campus'
  // 初始化时如果全局 state 已有 myCampus（autoLogin 已完成），直接用 campus tab
  const [tab, setTab] = useState<'global' | 'campus'>(() => {
    return state.myCampus ? 'campus' : 'global';
  });

  // ---- Effect 1: 监听 state.myCampus 变化（autoLogin 异步恢复时触发） ----
  useEffect(() => {
    if (state.myCampus && !campusDataLoaded) {
      setTab('campus');
      setCampusDataLoaded(true);
      // 加载校园排行榜
      getCampusLeaderboard(state.myCampus.id).then(data => {
        const campusUsers = (Array.isArray(data?.leaderboard) ? data.leaderboard : []).map((u: any, i: number) => ({
          rank: i + 1,
          name: u.nickname || u.username || u.name || '用户',
          level: u.level || 1,
          points: u.points || 0,
          avatar: (u.nickname || u.username || '用').charAt(0),
          badgeCount: u.badgeCount || u.badge_count || 0,
          userId: u.user_id || u.id,
        }));
        setCampusLeaderboard(campusUsers);
      }).catch(() => {});
    }
  }, [state.myCampus, campusDataLoaded, getCampusLeaderboard]);

  // ---- Effect 2: 加载全站排行榜 & 补充校园数据 ----
  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      setLoading(true);
      try {
        // 获取全站排行
        const data = await getLeaderboard();
        if (cancelled) return;
        const users = (Array.isArray(data) ? data : []).map((u: any, i: number) => ({
          rank: i + 1,
          name: u.nickname || u.username || u.name || '用户',
          level: u.level || 1,
          points: u.points || 0,
          avatar: (u.nickname || u.username || '用').charAt(0),
          badgeCount: u.badgeCount || u.badge_count || 0,
          userId: u.user_id || u.id,
        }));
        setAllLeaderboard(users);

        // 如果 campus 还没从 autoLogin 恢复，主动请求一次
        if (!state.myCampus) {
          const myCampus = await getMyCampus();
          if (!cancelled && myCampus) {
            setTab('campus');
            setCampusDataLoaded(true);
            const campusData = await getCampusLeaderboard(myCampus.id);
            if (!cancelled) {
              const campusUsers = (Array.isArray(campusData?.leaderboard) ? campusData.leaderboard : []).map((u: any, i: number) => ({
                rank: i + 1,
                name: u.nickname || u.username || u.name || '用户',
                level: u.level || 1,
                points: u.points || 0,
                avatar: (u.nickname || u.username || '用').charAt(0),
                badgeCount: u.badgeCount || u.badge_count || 0,
                userId: u.user_id || u.id,
              }));
              setCampusLeaderboard(campusUsers);
            }
          }
        } else {
          // state.myCampus 已存在：直接加载排行榜
          setCampusDataLoaded(true);
          const campusData = await getCampusLeaderboard(state.myCampus.id);
          if (!cancelled) {
            const campusUsers = (Array.isArray(campusData?.leaderboard) ? campusData.leaderboard : []).map((u: any, i: number) => ({
              rank: i + 1,
              name: u.nickname || u.username || u.name || '用户',
              level: u.level || 1,
              points: u.points || 0,
              avatar: (u.nickname || u.username || '用').charAt(0),
              badgeCount: u.badgeCount || u.badge_count || 0,
              userId: u.user_id || u.id,
            }));
            setCampusLeaderboard(campusUsers);
          }
        }
      } catch (e) {
        console.error('Failed to fetch leaderboard:', e);
      }
      if (!cancelled) setLoading(false);
    }
    fetchData();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const myRank = (list: LeaderboardUser[]) => list.findIndex(u => u.userId === state.userId) + 1;
  const currentList = tab === 'campus' ? campusLeaderboard : allLeaderboard;

  // 搜索校园
  const handleSearch = useCallback(async (kw: string) => {
    setSearchKeyword(kw);
    if (!kw.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const results = await searchCampuses(kw.trim());
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, [searchCampuses]);

  const handleJoinCampus = async (campusId: string) => {
    try {
      await joinCampus(campusId);
      setSearchOpen(false);
      setSearchKeyword('');
      setSearchResults([]);
      // 刷新校园数据（getMyCampus 会更新全局 state）
      const myCampus = await getMyCampus();
      if (myCampus) {
        setCampusDataLoaded(true);
        setTab('campus');
        const campusData = await getCampusLeaderboard(myCampus.id);
        const campusUsers = (Array.isArray(campusData?.leaderboard) ? campusData.leaderboard : []).map((u: any, i: number) => ({
          rank: i + 1,
          name: u.nickname || u.username || u.name || '用户',
          level: u.level || 1,
          points: u.points || 0,
          avatar: (u.nickname || u.username || '用').charAt(0),
          badgeCount: u.badgeCount || u.badge_count || 0,
          userId: u.user_id || u.id,
        }));
        setCampusLeaderboard(campusUsers);
      }
    } catch (e: any) {
      alert(e.message || '加入失败');
    }
  };

  const handleLeaveCampus = async () => {
    if (!confirm('确定要退出当前校园吗？')) return;
    try {
      await leaveCampus();
      setCampusDataLoaded(false);
      setCampusLeaderboard([]);
      setTab('global');
    } catch (e: any) {
      alert(e.message || '退出失败');
    }
  };

  const renderLeaderboardList = (list: LeaderboardUser[]) => (
    <div className="rounded-2xl overflow-hidden border border-border" style={{ background: 'var(--card)' }}>
      {list.map((user, i) => {
        const isMe = user.userId === state.userId;
        const medal = rankMedal[user.rank];
        return (
          <div key={i}
            className="flex items-center gap-3 px-4 md:px-5 py-3.5 transition-all hover:opacity-70"
            style={{
              borderBottom: i < list.length - 1 ? '1px solid var(--border)' : 'none',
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
      {list.length === 0 && (
        <div className="px-4 py-10 text-center text-sm opacity-40" style={{ color: 'var(--muted-foreground)' }}>
          暂无排行数据
        </div>
      )}
    </div>
  );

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

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 p-1 rounded-xl" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
          <button
            onClick={() => setTab('global')}
            className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all"
            style={{
              background: tab === 'global' ? 'var(--card)' : 'transparent',
              color: tab === 'global' ? 'var(--foreground)' : 'var(--muted-foreground)',
              boxShadow: tab === 'global' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            全站排行
          </button>
          <button
            onClick={() => {
              if (state.myCampus) {
                // 已加入校园：直接切换到校园 tab
                setTab('campus');
              } else {
                // 未加入：打开搜索
                setSearchOpen(true);
              }
            }}
            className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-1.5"
            style={{
              background: tab === 'campus' ? 'var(--card)' : 'transparent',
              color: tab === 'campus' ? 'var(--foreground)' : 'var(--muted-foreground)',
              boxShadow: tab === 'campus' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <School size={14} />
            校园排行
          </button>
        </div>

        {/* Campus Section — 直接使用 state.myCampus 作为唯一数据源 */}
        {tab === 'campus' && (
          <>
            {state.myCampus ? (
              /* 已加入校园 */
              <div className="rounded-2xl p-4 overflow-hidden relative" style={{ background: `linear-gradient(135deg, ${state.myCampus.cover_color || '#4F6EF7'}15, ${state.myCampus.cover_color || '#4F6EF7'}08)`, border: `1px solid ${state.myCampus.cover_color || '#4F6EF7'}22` }}>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center shadow-md" style={{ background: state.myCampus.cover_color || '#4F6EF7' }}>
                    <Building2 size={20} color="#fff" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm" style={{ color: 'var(--foreground)' }}>{state.myCampus.name}</div>
                    <div className="flex items-center gap-2 text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      <Users size={12} />
                      <span>{state.myCampus.member_count} 名成员</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setSearchOpen(true)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-80 flex items-center gap-1"
                      style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                    >
                      <Search size={12} /> 切换
                    </button>
                    <button
                      onClick={handleLeaveCampus}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:opacity-80 flex items-center gap-1"
                      style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}
                    >
                      <LogOut size={12} /> 退出
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* 未加入校园 */
              <div className="rounded-2xl p-6 text-center border border-dashed" style={{ borderColor: 'var(--border)' }}>
                <School size={36} style={{ color: 'var(--muted-foreground)', opacity: 0.4, margin: '0 auto' }} />
                <p className="text-sm mt-3 mb-4" style={{ color: 'var(--muted-foreground)' }}>加入校园，查看你在校园内的排名</p>
                <button
                  onClick={() => setSearchOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:scale-[1.02]"
                  style={{ background: 'var(--primary-gradient)' }}
                >
                  <Search size={14} /> 搜索并加入校园
                </button>
              </div>
            )}
          </>
        )}

        {/* My Rank Card — campus 状态也改用 state.myCampus */}
        <div className="rounded-2xl p-5 overflow-hidden relative"
          style={{ background: 'var(--primary-gradient-subtle)', border: '1px solid rgba(79,110,247,0.15)' }}>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-extrabold text-white shadow-lg"
              style={{ background: 'var(--primary-gradient)' }}>{myRank(currentList)}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] uppercase tracking-wider opacity-50 mb-1" style={{ color: 'var(--muted-foreground)' }}>
                {state.myCampus && tab === 'campus' ? '校园排名' : '全站排名'}
              </div>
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
        {loading ? (
          <div className="flex justify-center py-10">
            <div className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: 'var(--primary)', borderTopColor: 'transparent' }} />
          </div>
        ) : (
          renderLeaderboardList(currentList)
        )}
      </div>

      {/* 搜索校园浮层 */}
      {searchOpen && (
        <>
          <div className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm" onClick={() => setSearchOpen(false)} />
          <div className="fixed inset-0 z-[101] flex items-start justify-center pt-[15vh] p-4" onClick={() => setSearchOpen(false)}>
            <div
              className="w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              onClick={e => e.stopPropagation()}
            >
              {/* Search Header */}
              <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl" style={{ background: 'var(--muted)' }}>
                  <Search size={14} style={{ color: 'var(--muted-foreground)' }} />
                  <input
                    type="text"
                    value={searchKeyword}
                    onChange={e => handleSearch(e.target.value)}
                    placeholder="搜索校园名称..."
                    autoFocus
                    className="flex-1 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              {/* Results */}
              <div className="max-h-72 overflow-y-auto">
                {searching ? (
                  <div className="flex justify-center py-6">
                    <div className="w-5 h-5 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: 'var(--primary)', borderTopColor: 'transparent' }} />
                  </div>
                ) : searchResults.length > 0 ? (
                  searchResults.map(campus => (
                    <button
                      key={campus.id}
                      onClick={() => handleJoinCampus(campus.id)}
                      className="w-full flex items-center gap-3 px-5 py-3.5 text-left transition-all hover:opacity-70"
                      style={{ borderBottom: '1px solid var(--border)' }}
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm flex-shrink-0"
                        style={{ background: campus.cover_color || '#4F6EF7' }}>
                        <Building2 size={16} color="#fff" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>{campus.name}</div>
                        <div className="flex items-center gap-2 text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                          <Users size={10} />
                          <span>{campus.member_count} 名成员</span>
                          {campus.description && <span className="truncate">· {campus.description}</span>}
                        </div>
                      </div>
                      <span className="text-xs font-medium flex-shrink-0" style={{ color: 'var(--primary)' }}>加入</span>
                    </button>
                  ))
                ) : searchKeyword ? (
                  <div className="px-5 py-8 text-center text-sm" style={{ color: 'var(--muted-foreground)' }}>
                    <School size={32} style={{ opacity: 0.3, margin: '0 auto 8px' }} />
                    未找到匹配的校园
                  </div>
                ) : (
                  <div className="px-5 py-8 text-center text-sm" style={{ color: 'var(--muted-foreground)' }}>
                    <School size={32} style={{ opacity: 0.3, margin: '0 auto 8px' }} />
                    输入关键词搜索校园
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
