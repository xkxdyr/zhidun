import { useState, useEffect, useCallback } from 'react';
import { Outlet, NavLink, Navigate, useNavigate } from 'react-router';
import {
  MessageCircle, BookOpen, Gamepad2, Flag, Shield, Home,
  Bell, ChevronDown, Zap, Bot, BrainCircuit, ShieldCheck,
  Target, Trophy, Medal, BarChart3, Sun, Moon,
  Menu, X, ChevronRight, Star, Sparkles, CheckCheck, Trash2, Info, AlertTriangle,
  ExternalLink, Clock, Tag, Radio, Camera,
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { useTheme } from '../../store/themeStore';
import {
  fetchNotifications, fetchUnreadCount, markAsRead, markAllAsRead,
  deleteNotification, onNotificationsChange, type NotificationItem,
} from '../../../shared/services/notificationCenter';
import InviteDialog from '../pages/InviteDialog';

const sidebarItems = [
  { to: '/', label: '首页', icon: Home },
  { to: '/chat', label: '智能对话', icon: BrainCircuit, badge: 'AI' },
  { to: '/knowledge', label: '知识库', icon: BookOpen },
  { to: '/scenarios', label: '情景模拟', icon: Gamepad2, badge: 'HOT' },
  { to: '/vision', label: 'AI视觉赛', icon: Camera, badge: '赛' },
  { to: '/report', label: '反诈网关', icon: ShieldCheck },
  { to: '/exchange', label: '积分兑换', icon: Sparkles, badge: 'NEW' },
  { to: '/tasks', label: '任务中心', icon: Target },
  { to: '/profile', label: '我的积分', icon: Zap },
  { to: '/badges', label: '勋章墙', icon: Medal },
  { to: '/leaderboard', label: '排行榜', icon: BarChart3 },
];

const topNavItems = [
  { to: '/', label: '首页', icon: Home },
  { to: '/knowledge', label: '知识库', icon: BookOpen },
  { to: '/vision', label: '视觉赛', icon: Camera },
  { to: '/scenarios', label: '情景模拟', icon: Gamepad2 },
  { to: '/leaderboard', label: '排行榜', icon: Trophy },
  { to: '/report', label: '举报中心', icon: Flag },
  { to: '/data', label: '数据中心', icon: BarChart3 },
];

const mobileTabItems = [
  { to: '/', label: '首页', icon: Home },
  { to: '/chat', label: '助手', icon: MessageCircle },
  { to: '/vision', label: '视觉赛', icon: Camera },
  { to: '/knowledge', label: '知识库', icon: BookOpen },
  { to: '/scenarios', label: '闯关', icon: Gamepad2 },
  { to: '/exchange', label: '兑换', icon: Sparkles },
  { to: '/report', label: '举报', icon: Flag },
  { to: '/profile', label: '我的', icon: Medal },
];

export default function Root() {
  const { state, setSafeMode } = useAppStore();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const isDark = theme === 'dark';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Notifications
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [detailNotif, setDetailNotif] = useState<NotificationItem | null>(null);

  const formatTime = (t: string) => {
    try {
      return new Date(t).toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      });
    } catch { return t; }
  };

  const typeLabel: Record<string, string> = {
    info: '信息', warning: '警告', error: '错误', success: '成功', alert: '紧急',
  };
  const sourceLabel: Record<string, string> = {
    system: '系统通知', risk: '风险检测', report: '举报反馈', activity: '活动通知', admin: '管理员',
  };

  const refreshNotifs = useCallback(async () => {
    const [listResult, count] = await Promise.all([
      fetchNotifications(1, 20),
      fetchUnreadCount(),
    ]);
    setNotifications(listResult.list);
    setUnreadCount(count);
  }, []);

  useEffect(() => {
    refreshNotifs();
    // 轮询：每 5 秒检查未读数变化
    const pollTimer = setInterval(async () => {
      const count = await fetchUnreadCount();
      setUnreadCount(count);
      // 如果未读数变化，刷新列表
      if (notifOpen) {
        const listResult = await fetchNotifications(1, 20);
        setNotifications(listResult.list);
      }
    }, 5000);
    const unsubscribe = onNotificationsChange(() => refreshNotifs());
    return () => { clearInterval(pollTimer); unsubscribe(); };
  }, [refreshNotifs, notifOpen]);

  const notifIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'alert': return <AlertTriangle size={13} style={{ color: '#ef4444' }} />;
      case 'warning': return <AlertTriangle size={13} style={{ color: '#f59e0b' }} />;
      case 'error': return <AlertTriangle size={13} style={{ color: '#ef4444' }} />;
      case 'success': return <CheckCheck size={13} style={{ color: '#10b981' }} />;
      default: return <Info size={13} style={{ color: 'var(--primary)' }} />;
    }
  };

  // 未加载完或未登录，跳转登录页
  if (!state.isLoaded) return null;
  if (!state.userId) {
    return <Navigate to="/login" replace />;
  }

  // 用户名首字
  const userInitial = (state.nickname || state.username || '访')[0];

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--background)' }}>
      {/* ============ DESKTOP SIDEBAR ============ */}
      <aside
        className={`
          hidden lg:flex flex-col flex-shrink-0 border-r border-border h-full transition-all duration-300 ease-in-out
          ${collapsed ? 'w-[68px]' : 'w-[240px]'}
        `}
        style={{ background: 'var(--sidebar)' }}
      >
        {/* Logo Area */}
        <div className="flex items-center gap-3 px-4 h-[56px] border-b border-border flex-shrink-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg"
            style={{ background: 'var(--primary-gradient)' }}
          >
            <Shield size={15} style={{ color: '#fff' }} />
          </div>
          <div className={`flex-1 min-w-0 transition-all duration-300 ${collapsed ? 'opacity-0 w-0' : 'opacity-100'}`}>
            <div className="font-bold text-sm leading-tight" style={{ color: 'var(--foreground)' }}>
              智盾反诈
            </div>
            <div className="text-[10px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>
              智能反诈对话系统
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-2 px-3 overflow-y-auto space-y-1">
          {sidebarItems.map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group relative ${
                  isActive
                    ? 'text-white shadow-md'
                    : 'hover:opacity-80'
                }`
              }
              style={({ isActive }) => ({
                color: isActive ? '#fff' : 'var(--muted-foreground)',
                background: isActive ? 'var(--primary)' : 'transparent',
              })}
            >
              <Icon size={18} strokeWidth={1.8} className="flex-shrink-0" />
              <span className={`truncate transition-all duration-300 ${collapsed ? 'opacity-0 w-0' : 'opacity-100'}`}>
                {label}
              </span>
              {badge && !collapsed && (
                <span
                  className="ml-auto px-1.5 py-0.5 rounded-md text-[9px] font-bold text-white flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)' }}
                >
                  {badge}
                </span>
              )}
              {badge && collapsed && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full" style={{ background: '#f97316' }} />
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom Section */}
        <div className="p-3 border-t border-border space-y-2 flex-shrink-0">
          {/* Collapse Toggle */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="w-full flex items-center justify-center p-2 rounded-lg text-xs transition-all hover:opacity-70"
            style={{ color: 'var(--muted-foreground)' }}
          >
            <ChevronRight
              size={14}
              className={`transition-transform duration-300 ${collapsed ? 'rotate-180' : ''}`}
            />
          </button>

          {/* Theme Toggle */}
          <button
            onClick={toggle}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all hover:opacity-80"
            style={{ background: 'var(--muted)', color: 'var(--muted-foreground)' }}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
            <span className={collapsed ? 'hidden' : ''}>
              {isDark ? '浅色模式' : '深色模式'}
            </span>
          </button>

          {/* CTA */}
          <button
            onClick={() => setInviteDialogOpen(true)}
            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold text-white transition-all duration-200 hover:scale-[1.02] hover:shadow-lg ${collapsed ? 'px-2' : 'px-3'}`}
            style={{ background: 'var(--primary-gradient)' }}
          >
            <Sparkles size={14} />
            <span className={collapsed ? 'hidden' : ''}>邀请好友反诈</span>
          </button>
        </div>
      </aside>

      {/* ============ MAIN CONTENT AREA ============ */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top Header Bar */}
        <header
          className="flex-shrink-0 h-[56px] px-3 sm:px-4 md:px-5 flex items-center justify-between border-b border-border z-10 relative"
          style={{ background: 'var(--sidebar)' }}
        >
          {/* Left: Logo + Nav */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            {/* Mobile menu trigger */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 hover:opacity-70"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <Menu size={18} />
            </button>

            {/* Logo (lg-) */}
            <div className="hidden lg:hidden items-center gap-2 flex-shrink-0">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--primary-gradient)' }}>
                <Shield size={13} style={{ color: '#fff' }} />
              </div>
            </div>

            {/* Desktop Nav Links */}
            <nav className="hidden md:flex items-center gap-0.5">
              {topNavItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 rounded-lg text-xs md:text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                      isActive ? 'shadow-sm' : 'hover:opacity-70'
                    }`
                  }
                  style={({ isActive }) => ({
                    color: isActive ? 'var(--primary)' : 'var(--muted-foreground)',
                    background: isActive ? 'var(--primary-soft)' : 'transparent',
                  })}
                >
                  <Icon size={13} />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {/* Mobile theme toggle */}
            <button
              onClick={toggle}
              className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center hover:opacity-70"
              title={isDark ? '切换到浅色模式' : '切换到深色模式'}
            >
              {isDark
                ? <Sun size={16} style={{ color: 'var(--muted-foreground)' }} />
                : <Moon size={16} style={{ color: 'var(--muted-foreground)' }} />}
            </button>

            {/* Points badge */}
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs"
              style={{
                background: 'rgba(245,158,11,0.08)',
                border: '1px solid rgba(245,158,11,0.2)',
              }}
            >
              <Zap size={11} style={{ color: '#f59e0b' }} />
              <span className="font-semibold" style={{ color: '#f59e0b' }}>{state.points}</span>
            </div>

            {/* Notification bell */}
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className="relative w-8 h-8 rounded-lg flex items-center justify-center hover:opacity-70"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <Bell size={16} />
              {unreadCount > 0 && (
                <span
                  className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-bold text-white border-2"
                  style={{ background: '#ef4444', borderColor: 'var(--sidebar)' }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* 安全模式全局开关 */}
            <button
              onClick={() => setSafeMode(!state.safeMode)}
              className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                state.safeMode ? 'ring-1 ring-offset-1 ring-offset-transparent' : 'hover:opacity-70'
              }`}
              style={{
                color: state.safeMode ? '#3b82f6' : 'var(--muted-foreground)',
                background: state.safeMode ? 'rgba(59,130,246,0.12)' : 'transparent',
                borderColor: state.safeMode ? 'rgba(59,130,246,0.4)' : 'transparent',
              }}
              title={state.safeMode ? '安全模式已开启' : '安全模式已关闭'}
            >
              <Shield size={16} strokeWidth={state.safeMode ? 2.5 : 1.8} />
              {state.safeMode && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50" />
              )}
            </button>

            {/* Notification dropdown */}
            {notifOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-80 rounded-2xl shadow-xl z-50"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
                  <span className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>通知中心</span>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button onClick={async () => { await markAllAsRead(); await refreshNotifs(); }} className="text-[10px] px-2 py-0.5 rounded" style={{ color: 'var(--primary)', background: 'var(--primary-soft)' }}>
                        全部已读
                      </button>
                    )}
                    <button onClick={() => setNotifOpen(false)} className="opacity-50 hover:opacity-80">
                      <X size={14} style={{ color: 'var(--muted-foreground)' }} />
                    </button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="text-center py-6">
                      <Bell size={24} style={{ color: 'var(--muted-foreground)', margin: '0 auto', opacity: 0.3 }} />
                      <p className="text-xs mt-2 opacity-40" style={{ color: 'var(--muted-foreground)' }}>暂无通知</p>
                    </div>
                  ) : notifications.map(n => (
                    <div
                      key={n.id}
                      className="flex items-start gap-2.5 px-4 py-2.5 transition-all hover:opacity-80 cursor-pointer"
                      style={{
                        background: n.read ? 'transparent' : 'rgba(79,110,247,0.04)',
                        borderBottom: '1px solid var(--border)',
                      }}
                      onClick={async () => {
                        if (!n.read) { await markAsRead(n.id); await refreshNotifs(); }
                        setDetailNotif(n);
                      }}
                    >
                      <div className="mt-0.5 flex-shrink-0">{notifIcon(n.type)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate" style={{ color: 'var(--foreground)', fontWeight: n.read ? 400 : 600 }}>{n.title}</p>
                        <p className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--muted-foreground)' }}>{n.content}</p>
                      </div>
                      <button
                        onClick={async e => { e.stopPropagation(); await deleteNotification(n.id); await refreshNotifs(); }}
                        className="opacity-30 hover:opacity-70 flex-shrink-0 mt-0.5"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notification detail modal */}
            {detailNotif && (
              <>
                <div
                  className="fixed inset-0 z-[200] bg-black/40 backdrop-blur-sm"
                  onClick={() => setDetailNotif(null)}
                />
                <div
                  className="fixed inset-0 z-[201] flex items-center justify-center p-4"
                  onClick={() => setDetailNotif(null)}
                >
                  <div
                    className="w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up"
                    style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                    onClick={e => e.stopPropagation()}
                  >
                    {/* Header */}
                    <div
                      className="flex items-center gap-3 px-5 py-4"
                      style={{ borderBottom: '1px solid var(--border)' }}
                    >
                      <div className="flex-shrink-0">{notifIcon(detailNotif.type)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                          {detailNotif.title}
                        </p>
                      </div>
                      <button
                        onClick={() => setDetailNotif(null)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center hover:opacity-70 flex-shrink-0"
                        style={{ color: 'var(--muted-foreground)' }}
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {/* Metadata */}
                    <div className="px-5 py-3 space-y-2" style={{ borderBottom: '1px solid var(--border)' }}>
                      <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        <Tag size={12} />
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium text-white"
                          style={{
                            background:
                              detailNotif.type === 'alert' ? '#ef4444' :
                              detailNotif.type === 'warning' ? '#f59e0b' :
                              detailNotif.type === 'error' ? '#ef4444' :
                              detailNotif.type === 'success' ? '#10b981' : 'var(--primary)',
                          }}
                        >
                          {typeLabel[detailNotif.type] || detailNotif.type}
                        </span>
                        <span className="mx-1">·</span>
                        <Radio size={12} />
                        <span>{sourceLabel[detailNotif.source] || detailNotif.source}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                        <Clock size={12} />
                        <span>{formatTime(detailNotif.createdAt)}</span>
                      </div>
                    </div>

                    {/* Content */}
                    <div className="px-5 py-4 max-h-60 overflow-y-auto">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--foreground)' }}>
                        {detailNotif.content || '暂无详细内容'}
                      </p>
                    </div>

                    {/* Actions */}
                    <div
                      className="flex items-center gap-2 px-5 py-3"
                      style={{ borderTop: '1px solid var(--border)' }}
                    >
                      <button
                        onClick={async () => {
                          await deleteNotification(detailNotif.id);
                          setDetailNotif(null);
                          await refreshNotifs();
                        }}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all hover:opacity-80"
                        style={{ color: '#ef4444', background: 'rgba(239,68,68,0.08)' }}
                      >
                        <Trash2 size={13} />
                        删除
                      </button>
                      <div className="flex-1" />
                      {detailNotif.link && (
                        <button
                          onClick={() => {
                            setDetailNotif(null);
                            navigate(detailNotif.link!);
                          }}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white transition-all hover:scale-[1.02]"
                          style={{ background: 'var(--primary-gradient)' }}
                        >
                          <ExternalLink size={13} />
                          查看详情
                        </button>
                      )}
                      <button
                        onClick={() => setDetailNotif(null)}
                        className="px-4 py-2 rounded-lg text-xs font-medium transition-all hover:opacity-80"
                        style={{ color: 'var(--muted-foreground)', background: 'var(--muted)' }}
                      >
                        关闭
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* User avatar - desktop */}
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-border">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shadow-sm"
                style={{ background: 'var(--primary-gradient)' }}
              >
                {userInitial}
              </div>
              <div className="hidden lg:block min-w-0">
                <div className="text-xs font-semibold leading-tight truncate" style={{ color: 'var(--foreground)' }}>{state.nickname || state.username}</div>
                <div className="flex items-center gap-1">
                  <span
                    className="inline-flex items-center px-1.5 py-0 rounded text-[9px] font-bold text-white"
                    style={{ background: 'var(--primary)' }}
                  >Lv.{state.level}</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* 安全模式全局横幅 */}
        {state.safeMode && (
          <div
            className="flex-shrink-0 flex items-center gap-2 px-4 py-2 text-sm font-medium border-b border-border animate-fade-in"
            style={{
              background: 'linear-gradient(90deg, rgba(59,130,246,0.10), rgba(139,92,246,0.08))',
              borderColor: 'rgba(59,130,246,0.2)',
              color: '#60a5fa',
            }}
          >
            <Shield size={16} strokeWidth={2.5} />
            <span>安全模式已开启 — 系统正在监控使用环境，确保只有您一人在操作</span>
            <div className="flex-1" />
            <button
              onClick={() => setSafeMode(false)}
              className="text-xs px-2.5 py-1 rounded-md transition-all hover:opacity-80"
              style={{ background: 'rgba(59,130,246,0.15)', color: '#93c5fd' }}
            >
              关闭
            </button>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <Outlet />
        </main>

        {/* ============ MOBILE BOTTOM TAB BAR ============ */}
        <nav
          className="lg:hidden fixed bottom-0 left-0 right-0 z-50 flex items-stretch border-t border-border"
          style={{
            background: 'var(--sidebar)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {mobileTabItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 relative active:scale-95 transition-transform"
              style={({ isActive }) => ({
                color: isActive ? 'var(--primary)' : 'var(--muted-foreground)',
              })}
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <div
                      className="absolute top-0 left-1/4 right-1/4 h-[3px] rounded-b-full"
                      style={{ background: 'var(--primary)' }}
                    />
                  )}
                  <Icon size={19} strokeWidth={isActive ? 2.3 : 1.8} />
                  <span className="text-[10px] font-medium">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* ============ MOBILE OVERLAY MENU ============ */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[100]">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div
            className="absolute left-0 top-0 bottom-0 w-[260px] h-full flex flex-col shadow-2xl animate-slide-in"
            style={{ background: 'var(--sidebar)', borderRight: '1px solid var(--border)' }}
          >
            {/* Menu Header */}
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shadow-md" style={{ background: 'var(--primary-gradient)' }}>
                  <Shield size={16} style={{ color: '#fff' }} />
                </div>
                <div>
                  <div className="font-bold text-sm" style={{ color: 'var(--foreground)' }}>智盾反诈</div>
                  <div className="text-[10px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>智能反诈对话系统</div>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:opacity-70"
                style={{ color: 'var(--muted-foreground)' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* User Profile in mobile menu */}
            <div className="p-4 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-base font-bold text-white shadow-md" style={{ background: 'var(--primary-gradient)' }}>
                  {userInitial}
                </div>
                <div>
                  <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>{state.nickname || state.username}</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="px-1.5 py-0 rounded text-[10px] font-bold text-white" style={{ background: 'var(--primary)' }}>Lv.{state.level}</span>
                    <span className="text-[11px] opacity-60" style={{ color: 'var(--muted-foreground)' }}>
                      {state.points} 积分 · {state.badges.filter(b => b.unlockedAt).length} 勋章
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Menu Nav */}
            <nav className="flex-1 py-2 px-3 overflow-y-auto space-y-1">
              {sidebarItems.map(({ to, label, icon: Icon, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all ${
                      isActive ? 'text-white shadow-md' : 'hover:opacity-70'
                    }`
                  }
                  style={({ isActive }) => ({
                    color: isActive ? '#fff' : 'var(--muted-foreground)',
                    background: isActive ? 'var(--primary)' : 'transparent',
                  })}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{label}</span>
                  {badge && (
                    <span className="ml-auto px-1.5 py-0.5 rounded-md text-[9px] font-bold text-white" style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)' }}>
                      {badge}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>

            {/* Menu Footer */}
            <div className="p-3 border-t border-border space-y-2">
              <button
                onClick={toggle}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium"
                style={{ background: 'var(--muted)', color: 'var(--muted-foreground)' }}
              >
                {isDark ? <Sun size={15} /> : <Moon size={15} />}
                {isDark ? '浅色模式' : '深色模式'}
              </button>
              <button
                onClick={() => { setInviteDialogOpen(true); setMobileMenuOpen(false); }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold text-white"
                style={{ background: 'var(--primary-gradient)' }}
              >
                <Sparkles size={14} />
                邀请好友反诈
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 邀请好友弹窗 */}
      <InviteDialog isOpen={inviteDialogOpen} onClose={() => setInviteDialogOpen(false)} />
    </div>
  );
}
