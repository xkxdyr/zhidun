import { useState, useEffect, useCallback } from 'react';
import { Outlet, useLocation, useNavigate, Navigate } from 'react-router';
import {
  Box, Drawer, AppBar, Toolbar, IconButton, InputBase, Badge, Avatar,
  Typography, MenuItem, Menu, Divider, Collapse, ListItemButton, ListItemIcon,
  ListItemText, Tooltip, useTheme, useMediaQuery, Breadcrumbs, Link, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, Button, Stack, Popover, Paper,
  Card, CardContent,
} from '@mui/material';
import {
  LayoutDashboard, Users, BookOpen, ShieldAlert, FileWarning,
  MessageSquare, Settings, ChevronLeft, ChevronRight, Menu as MenuIcon,
  BellRing, Search, LogOut, BarChart3, Award, Trophy,
  Activity, Ban, ClipboardList, Database, Layers, Bot, Brain,
  Sun, Moon, TrendingUp, LineChart, CalendarDays, CheckCheck, Trash2,
  AlertTriangle, Info, Circle, Bell, Gift, School,
  Cpu, Gauge, Zap,
} from 'lucide-react';
import { useAdminTheme } from '../store/themeStore';
import { useAdminAuth } from '../store/adminAuthStore';
import {
  fetchNotifications, fetchUnreadCount, markAsRead, markAllAsRead,
  deleteNotification, onNotificationsChange, type NotificationItem,
} from '../../shared/services/notificationCenter';
import type { AiEngineStatus } from '../mock/types';
import { getAiEngineStatus } from '../mock/api';

interface NavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  path: string;
  children?: NavItem[];
  chip?: string;
}

const SIDEBAR_WIDTH = 260;
const SIDEBAR_COLLAPSED = 64;

const navItems: NavItem[] = [
  { key: 'dashboard', label: '首页概览', icon: <LayoutDashboard size={18} />, path: '/admin' },
  {
    key: 'core', label: '核心管理', icon: <Layers size={18} />, path: '',
    children: [
      { key: 'fraud-cases', label: '诈骗案例库', icon: <BookOpen size={16} />, path: '/admin/fraud-cases' },
      { key: 'knowledge', label: '知识库管理', icon: <Database size={16} />, path: '/admin/knowledge' },
      { key: 'risk-rules', label: '风险规则引擎', icon: <ShieldAlert size={16} />, path: '/admin/risk-rules' },
      { key: 'scenarios', label: '情景模拟管理', icon: <Activity size={16} />, path: '/admin/scenarios' },
      { key: 'chat', label: '智能对话管理', icon: <MessageSquare size={16} />, path: '/admin/chat' },
    ],
  },
  {
    key: 'ai', label: 'AI 配置', icon: <Bot size={18} />, path: '',
    children: [
      { key: 'model-config', label: '大模型配置', icon: <Bot size={16} />, path: '/admin/model-config', chip: 'NEW' },
      { key: 'sentiment', label: '情感分析', icon: <LineChart size={16} />, path: '/admin/sentiment', chip: 'NEW' },
      { key: 'self-learning', label: '自我学习', icon: <Brain size={16} />, path: '/admin/self-learning', chip: 'NEW' },
    ],
  },
  {
    key: 'risk', label: '风险与举报', icon: <FileWarning size={18} />, path: '',
    children: [
      { key: 'risk-detections', label: '风险检测记录', icon: <TrendingUp size={16} />, path: '/admin/risk-detections' },
      { key: 'reports', label: '举报管理', icon: <FileWarning size={16} />, path: '/admin/reports' },
      { key: 'blacklist', label: '黑名单管理', icon: <Ban size={16} />, path: '/admin/blacklist' },
    ],
  },
  {
    key: 'users', label: '用户与运营', icon: <Users size={18} />, path: '',
    children: [
      { key: 'user-management', label: '用户管理', icon: <Users size={16} />, path: '/admin/users' },
      { key: 'points', label: '积分与等级', icon: <Award size={16} />, path: '/admin/points' },
      { key: 'badges', label: '勋章管理', icon: <Trophy size={16} />, path: '/admin/badges' },
      { key: 'leaderboard', label: '排行榜管理', icon: <BarChart3 size={16} />, path: '/admin/leaderboard' },
      { key: 'activities', label: '活动管理', icon: <CalendarDays size={16} />, path: '/admin/activities', chip: 'NEW' },
      { key: 'prizes', label: '奖品管理', icon: <Gift size={16} />, path: '/admin/prizes', chip: 'NEW' },
      { key: 'campuses', label: '校园管理', icon: <School size={16} />, path: '/admin/campuses', chip: 'NEW' },
    ],
  },
  {
    key: 'system', label: '系统管理', icon: <Settings size={18} />, path: '',
    children: [
      { key: 'settings', label: '系统设置', icon: <Settings size={16} />, path: '/admin/settings' },
      { key: 'notifications', label: '通知管理', icon: <Bell size={16} />, path: '/admin/notifications', chip: 'NEW' },
      { key: 'logs', label: '操作日志', icon: <ClipboardList size={16} />, path: '/admin/logs' },
      { key: 'dict', label: '数据字典', icon: <Database size={16} />, path: '/admin/dict' },
      { key: 'help-manual', label: '帮助手册', icon: <BookOpen size={16} />, path: '/admin/help-manual', chip: 'NEW' },
    ],
  },
];

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>(['core', 'risk', 'ai']);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [notifAnchorEl, setNotifAnchorEl] = useState<null | HTMLElement>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [detailNotif, setDetailNotif] = useState<NotificationItem | null>(null);
  const [aiSideStatus, setAiSideStatus] = useState<AiEngineStatus | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('md'));
  const { mode, toggleTheme } = useAdminTheme();
  const { isAuthenticated, isLoaded, admin, logout } = useAdminAuth();

  // 通知中心（hooks 必须在条件返回之前调用）
  const refreshNotifications = useCallback(async () => {
    const [listResult, count] = await Promise.all([
      fetchNotifications(1, 20),
      fetchUnreadCount(),
    ]);
    setNotifications(listResult.list);
    setUnreadCount(count);
  }, []);

  useEffect(() => {
    refreshNotifications();
    // 轮询：每 5 秒检查未读数变化
    const pollTimer = setInterval(async () => {
      const count = await fetchUnreadCount();
      setUnreadCount(count);
    }, 5000);
    const unsubscribe = onNotificationsChange(() => refreshNotifications());
    return () => { clearInterval(pollTimer); unsubscribe(); };
  }, [refreshNotifications]);

  // 侧边栏系统状态轮询（每 30 秒）
  useEffect(() => {
    getAiEngineStatus().then(setAiSideStatus).catch(() => {});
    const aiTimer = setInterval(() => {
      getAiEngineStatus().then(setAiSideStatus).catch(() => {});
    }, 30000);
    return () => clearInterval(aiTimer);
  }, []);

  // 路由切换时自动关闭移动端侧边栏
  useEffect(() => {
    if (isMobile) setMobileOpen(false);
  }, [location.pathname, isMobile]);

  // 未认证跳转登录（使用声明式 Navigate 避免渲染期 navigate 报错）
  if (!isLoaded) return null;
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleNotifClick = (e: React.MouseEvent<HTMLElement>) => {
    setNotifAnchorEl(e.currentTarget);
    refreshNotifications();
  };

  const handleMarkRead = async (id: string) => {
    await markAsRead(id);
    await refreshNotifications();
  };

  const handleDeleteNotif = async (id: string) => {
    await deleteNotification(id);
    await refreshNotifications();
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead();
    await refreshNotifications();
  };

  const notifIcon = (type: NotificationItem['type']) => {
    const iconProps = { size: 14 };
    switch (type) {
      case 'alert': return <AlertTriangle {...iconProps} color="#ef4444" />;
      case 'warning': return <AlertTriangle {...iconProps} color="#f59e0b" />;
      case 'error': return <AlertTriangle {...iconProps} color="#ef4444" />;
      case 'success': return <CheckCheck {...iconProps} color="#10b981" />;
      default: return <Info {...iconProps} color="#4F6EF7" />;
    }
  };

  // 全局搜索
  const handleGlobalSearch = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && searchKeyword.trim()) {
      // 搜索导航逻辑
      const kw = searchKeyword.trim().toLowerCase();
      const searchMap: Record<string, string> = {
        '用户': '/admin/users', '案例': '/admin/fraud-cases', '诈骗': '/admin/fraud-cases',
        '知识': '/admin/knowledge', '规则': '/admin/risk-rules', '风险': '/admin/risk-detections',
        '举报': '/admin/reports', '黑名单': '/admin/blacklist', '情景': '/admin/scenarios',
        '积分': '/admin/points', '勋章': '/admin/badges', '排行': '/admin/leaderboard',
        '设置': '/admin/settings', '日志': '/admin/logs', '活动': '/admin/activities',
        '校园': '/admin/campuses',
      };
      for (const [key, path] of Object.entries(searchMap)) {
        if (kw.includes(key)) {
          navigate(path);
          setSearchKeyword('');
          return;
        }
      }
    }
  };

  const toggleOpen = (key: string) => {
    if (collapsed) {
      setCollapsed(false);
      setOpenKeys(prev => prev.includes(key) ? prev : [...prev, key]);
    } else {
      setOpenKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
    }
  };

  const isActive = (path: string) => location.pathname === path;

  const getBreadcrumbs = () => {
    const crumbs: { label: string; path?: string }[] = [{ label: '首页', path: '/admin' }];
    for (const item of navItems) {
      if (item.children) {
        for (const child of item.children) {
          if (child.path === location.pathname) {
            crumbs.push({ label: item.label });
            crumbs.push({ label: child.label });
            return crumbs;
          }
        }
      }
      if (item.path === location.pathname && item.key !== 'dashboard') {
        crumbs.push({ label: item.label });
        return crumbs;
      }
    }
    return crumbs;
  };

  const breadcrumbs = getBreadcrumbs();

  const sidebarWidth = collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_WIDTH;

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Logo */}
      <Box
        sx={{
          height: 56, display: 'flex', alignItems: 'center', px: collapsed ? 1.5 : 2,
          borderBottom: `1px solid ${muiTheme.palette.divider}`, gap: 1.5,
        }}
      >
        <Box
          sx={{
            width: 36, height: 36, borderRadius: 2,
            background: `linear-gradient(135deg, ${muiTheme.palette.primary.main}, ${muiTheme.palette.secondary.main})`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ShieldAlert size={18} color="#fff" />
        </Box>
        {!collapsed && (
          <Typography variant="subtitle2" sx={{ fontWeight: 700, whiteSpace: 'nowrap', fontSize: 14 }}>
            智盾反诈 · 管理后台
          </Typography>
        )}
      </Box>

      {/* 系统状态小卡片 */}
      {!collapsed && aiSideStatus && (
        <Box sx={{ px: 1.5, pt: 1, pb: 1.5, borderBottom: `1px solid ${muiTheme.palette.divider}` }}>
          <Card
            variant="outlined"
            sx={{
              borderRadius: 2.5,
              bgcolor: mode === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(79,110,247,0.03)',
              borderColor: mode === 'dark' ? `${muiTheme.palette.divider}` : `${muiTheme.palette.primary.main}20`,
              boxShadow: 'none',
            }}
          >
            <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
              {/* Header */}
              <Stack direction="row" spacing={1} alignItems="center" mb={1.2}>
                <Box
                  sx={{
                    width: 8, height: 8, borderRadius: '50%',
                    bgcolor: aiSideStatus.systemStatus === 'online' ? '#10b981' : aiSideStatus.systemStatus === 'degraded' ? '#f59e0b' : '#ef4444',
                    boxShadow: `0 0 6px ${aiSideStatus.systemStatus === 'online' ? '#10b981' : aiSideStatus.systemStatus === 'degraded' ? '#f59e0b' : '#ef4444'}`,
                  }}
                />
                <Typography variant="caption" fontWeight={700} sx={{ fontSize: 11 }}>
                  系统状态
                </Typography>
                <Chip
                  label={aiSideStatus.systemStatus === 'online' ? '正常' : aiSideStatus.systemStatus === 'degraded' ? '降级' : '离线'}
                  size="small"
                  sx={{
                    ml: 'auto', height: 16, fontSize: 9, fontWeight: 700,
                    bgcolor: aiSideStatus.systemStatus === 'online' ? '#10b98115' : aiSideStatus.systemStatus === 'degraded' ? '#f59e0b15' : '#ef444415',
                    color: aiSideStatus.systemStatus === 'online' ? '#10b981' : aiSideStatus.systemStatus === 'degraded' ? '#f59e0b' : '#ef4444',
                  }}
                />
              </Stack>

              {/* Metrics — 3 horizontal cells */}
              <Stack direction="row" spacing={0} sx={{ mt: 1, alignItems: 'stretch' }}>
                {/* 引擎负载 */}
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', px: 0.5 }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Cpu size={16} color={aiSideStatus.engineLoadPercent > 80 ? '#ef4444' : aiSideStatus.engineLoadPercent > 60 ? '#f59e0b' : '#10b981'} />
                  </Box>
                  <Typography variant="caption" fontWeight={700} sx={{ display: 'block', fontSize: 13, mt: 0.2, lineHeight: '16px', height: 16, color: aiSideStatus.engineLoadPercent > 80 ? '#ef4444' : aiSideStatus.engineLoadPercent > 60 ? '#f59e0b' : '#10b981' }}>
                    {aiSideStatus.engineLoadPercent}%
                  </Typography>
                  <Typography variant="caption" color="text.disabled" sx={{ fontSize: 9, mt: 0.2, lineHeight: '12px', height: 12 }}>
                    引擎负载
                  </Typography>
                </Box>

                {/* 活跃用户 */}
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', px: 0.5 }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Users size={16} color={muiTheme.palette.primary.main} />
                  </Box>
                  <Typography variant="caption" fontWeight={700} sx={{ display: 'block', fontSize: 13, mt: 0.2, lineHeight: '16px', height: 16 }}>
                    {aiSideStatus.activeUsers?.toLocaleString()}
                  </Typography>
                  <Typography variant="caption" color="text.disabled" sx={{ fontSize: 9, mt: 0.2, lineHeight: '12px', height: 12 }}>
                    活跃用户
                  </Typography>
                </Box>

                {/* 响应延迟 */}
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', px: 0.5 }}>
                  <Box sx={{ height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Gauge size={16} color={aiSideStatus.avgResponseTime > 2000 ? '#ef4444' : aiSideStatus.avgResponseTime > 1000 ? '#f59e0b' : '#10b981'} />
                  </Box>
                  <Typography variant="caption" fontWeight={700} sx={{ display: 'block', fontSize: 13, mt: 0.2, lineHeight: '16px', height: 16, color: aiSideStatus.avgResponseTime > 2000 ? '#ef4444' : aiSideStatus.avgResponseTime > 1000 ? '#f59e0b' : '#10b981' }}>
                    {aiSideStatus.avgResponseTime}ms
                  </Typography>
                  <Typography variant="caption" color="text.disabled" sx={{ fontSize: 9, mt: 0.2, lineHeight: '12px', height: 12 }}>
                    响应延迟
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* Nav */}
      <Box sx={{ flex: 1, overflow: 'auto', py: 1 }}>
        {navItems.map(item => {
          if (item.children) {
            const isOpen = openKeys.includes(item.key);
            return (
              <Box key={item.key}>
                <ListItemButton
                  onClick={() => toggleOpen(item.key)}
                  sx={{
                    minHeight: 44, px: collapsed ? 1.5 : 2.5, mx: 0.75, borderRadius: 2,
                    mb: 0.25,
                    color: 'text.secondary',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: collapsed ? 'auto' : 40, color: 'inherit' }}>
                    {item.icon}
                  </ListItemIcon>
                  {!collapsed && (
                    <>
                      <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 13, fontWeight: 500 }} />
                      <ChevronRight
                        size={14}
                        style={{ transition: 'transform 0.2s', transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
                      />
                    </>
                  )}
                </ListItemButton>
                <Collapse in={isOpen && !collapsed} timeout="auto" unmountOnExit>
                  <Box sx={{ pl: 4, pr: 1, py: 0.5 }}>
                    {item.children.map(child => (
                      <ListItemButton
                        key={child.key}
                        onClick={() => navigate(child.path)}
                        sx={{
                          minHeight: 38, px: 1.5, borderRadius: 2, mb: 0.25,
                          bgcolor: isActive(child.path) ? `${muiTheme.palette.primary.main}18` : 'transparent',
                          color: isActive(child.path) ? 'primary.main' : 'text.secondary',
                          '&:hover': { bgcolor: isActive(child.path) ? `${muiTheme.palette.primary.main}22` : 'action.hover' },
                        }}
                      >
                        <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                          {child.icon}
                        </ListItemIcon>
                        <ListItemText primary={child.label} primaryTypographyProps={{ fontSize: 13 }} />
                        {child.chip && (
                          <Chip
                            label={child.chip}
                            size="small"
                            sx={{
                              height: 18, fontSize: 10, fontWeight: 700,
                              background: `linear-gradient(135deg, ${muiTheme.palette.primary.main}, ${muiTheme.palette.secondary.main})`,
                              color: '#fff',
                            }}
                          />
                        )}
                      </ListItemButton>
                    ))}
                  </Box>
                </Collapse>
              </Box>
            );
          }
          return (
            <ListItemButton
              key={item.key}
              onClick={() => navigate(item.path)}
              sx={{
                minHeight: 44, px: collapsed ? 1.5 : 2.5, mx: 0.75, borderRadius: 2, mb: 0.25,
                bgcolor: isActive(item.path) ? `${muiTheme.palette.primary.main}18` : 'transparent',
                color: isActive(item.path) ? 'primary.main' : 'text.secondary',
                '&:hover': { bgcolor: isActive(item.path) ? `${muiTheme.palette.primary.main}22` : 'action.hover' },
              }}
            >
              <ListItemIcon sx={{ minWidth: collapsed ? 'auto' : 40, color: 'inherit' }}>
                {item.icon}
              </ListItemIcon>
              {!collapsed && (
                <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: 13, fontWeight: 500 }} />
              )}
            </ListItemButton>
          );
        })}
      </Box>

      {/* Collapse toggle */}
      <Box sx={{ borderTop: `1px solid ${muiTheme.palette.divider}` }}>
        <IconButton
          onClick={() => setCollapsed(!collapsed)}
          sx={{ width: '100%', borderRadius: 0, height: 44, color: 'text.secondary' }}
          aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </IconButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: '100vh', bgcolor: 'background.default' }}>
      {/* Accessibility: Skip-to-content link */}
      <a href="#admin-main-content" className="skip-to-content">
        跳到主要内容
      </a>

      {/* Desktop Sidebar */}
      {!isMobile && (
        <Box
          component="nav"
          sx={{
            width: sidebarWidth,
            flexShrink: 0,
            transition: 'width 0.25s ease',
          }}
        >
          <Drawer
            variant="permanent"
            aria-label="主导航侧边栏"
            sx={{
              width: sidebarWidth,
              flexShrink: 0,
              transition: 'width 0.25s ease',
              '& .MuiDrawer-paper': {
                width: sidebarWidth,
                boxSizing: 'border-box',
                bgcolor: 'background.paper',
                borderRight: `1px solid ${muiTheme.palette.divider}`,
                transition: 'width 0.25s ease',
                overflow: 'hidden',
              },
            }}
          >
            {drawerContent}
          </Drawer>
        </Box>
      )}

      {/* Mobile Drawer */}
      <Drawer
        variant="temporary"
        aria-label="导航菜单"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            width: SIDEBAR_WIDTH,
            boxSizing: 'border-box',
            bgcolor: 'background.paper',
            borderRight: `1px solid ${muiTheme.palette.divider}`,
            overflow: 'hidden',
          },
        }}
      >
        {drawerContent}
      </Drawer>

      {/* Main */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        {/* AppBar */}
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            bgcolor: 'background.paper',
            borderBottom: `1px solid ${muiTheme.palette.divider}`,
            zIndex: muiTheme.zIndex.drawer - 1,
          }}
        >
          <Toolbar sx={{ gap: 1.5, minHeight: '56px !important', px: { xs: '12px !important', md: '24px !important' } }}>
            <IconButton
              size="small"
              sx={{ color: 'text.secondary' }}
              onClick={() => isMobile ? setMobileOpen(true) : setCollapsed(!collapsed)}
              aria-label={isMobile ? '打开导航菜单' : collapsed ? '展开侧边栏' : '收起侧边栏'}
            >
              <MenuIcon size={18} />
            </IconButton>

            {/* Search */}
            <Box
              sx={{
                display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.75,
                borderRadius: 2, bgcolor: 'action.hover', flex: 1, maxWidth: 360,
                '&:focus-within': { bgcolor: 'action.selected' },
                transition: 'background 0.2s',
              }}
            >
              <Search size={15} color={muiTheme.palette.text.disabled} />
              <InputBase
                placeholder="搜索页面..."
                size="small"
                sx={{ fontSize: 13, flex: 1 }}
                value={searchKeyword}
                onChange={e => setSearchKeyword(e.target.value)}
                onKeyDown={handleGlobalSearch}
                inputProps={{ 'aria-label': '搜索页面' }}
              />
            </Box>

            <Box sx={{ flex: 1 }} />

            {/* Theme Toggle */}
            <Tooltip title={mode === 'dark' ? '切换亮色模式' : '切换暗色模式'}>
              <IconButton onClick={toggleTheme} size="small" sx={{ color: 'text.secondary' }}>
                {mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </IconButton>
            </Tooltip>

            {/* Notifications */}
            <Tooltip title="通知中心">
              <IconButton onClick={handleNotifClick} size="small" sx={{ color: 'text.secondary' }}>
                <Badge badgeContent={unreadCount} color="error" invisible={unreadCount === 0}>
                  <BellRing size={18} />
                </Badge>
              </IconButton>
            </Tooltip>
            <Popover
              open={Boolean(notifAnchorEl)}
              anchorEl={notifAnchorEl}
              onClose={() => setNotifAnchorEl(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              PaperProps={{ sx: { width: 380, maxHeight: 480, borderRadius: 3, mt: 1 } }}
            >
              <Box sx={{ p: 2, borderBottom: `1px solid ${muiTheme.palette.divider}` }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="subtitle2" fontWeight={600}>通知中心</Typography>
                  <Button size="small" onClick={handleMarkAllRead} startIcon={<CheckCheck size={14} />} sx={{ fontSize: 11 }}>
                    全部已读
                  </Button>
                </Box>
              </Box>
              <Box sx={{ maxHeight: 360, overflow: 'auto' }}>
                {notifications.length === 0 ? (
                  <Box sx={{ textAlign: 'center', py: 4 }}>
                    <BellRing size={32} color={muiTheme.palette.text.disabled} />
                    <Typography variant="body2" color="text.disabled" mt={1}>暂无通知</Typography>
                  </Box>
                ) : (
                  notifications.map(item => (
                    <Box
                      key={item.id}
                      sx={{
                        px: 2, py: 1.5,
                        borderBottom: `1px solid ${muiTheme.palette.divider}`,
                        bgcolor: item.read ? 'transparent' : 'action.hover',
                        cursor: 'pointer',
                        '&:hover': { bgcolor: 'action.selected' },
                      }}
                      onClick={() => {
                        handleMarkRead(item.id);
                        setDetailNotif(item);
                      }}
                    >
                      <Stack direction="row" spacing={1.5} alignItems="flex-start">
                        <Box sx={{ mt: 0.3 }}>{notifIcon(item.type)}</Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="body2" fontWeight={item.read ? 400 : 600} sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.title}
                            </Typography>
                            {!item.read && <Circle size={8} fill={muiTheme.palette.primary.main} color={muiTheme.palette.primary.main} />}
                          </Stack>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.content}
                          </Typography>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" mt={0.5}>
                            <Typography variant="caption" color="text.disabled" fontSize={10}>
                              {new Date(item.createdAt).toLocaleString('zh-CN')}
                            </Typography>
                            <IconButton size="small" sx={{ p: 0.25 }} onClick={e => { e.stopPropagation(); handleDeleteNotif(item.id); }} aria-label="删除通知">
                              <Trash2 size={12} />
                            </IconButton>
                          </Stack>
                        </Box>
                      </Stack>
                    </Box>
                  ))
                )}
              </Box>
            </Popover>

            {/* Notification detail dialog */}
            <Dialog
              open={Boolean(detailNotif)}
              onClose={() => setDetailNotif(null)}
              maxWidth="sm"
              fullWidth
              PaperProps={{ sx: { borderRadius: 3 } }}
            >
              {detailNotif && (
                <>
                  <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
                    <Box sx={{ mt: 0.2 }}>{notifIcon(detailNotif.type)}</Box>
                    <Typography variant="h6" sx={{ flex: 1, fontSize: 16, fontWeight: 600 }}>
                      {detailNotif.title}
                    </Typography>
                  </DialogTitle>
                  <DialogContent dividers>
                    <Stack spacing={1.5} sx={{ mb: 2 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip
                          label={{
                            info: '信息', warning: '警告', error: '错误', success: '成功', alert: '紧急',
                          }[detailNotif.type] || detailNotif.type}
                          size="small"
                          color={
                            detailNotif.type === 'alert' || detailNotif.type === 'error' ? 'error' :
                            detailNotif.type === 'warning' ? 'warning' :
                            detailNotif.type === 'success' ? 'success' : 'primary'
                          }
                          variant="filled"
                        />
                        <Chip
                          label={{
                            system: '系统通知', risk: '风险检测', report: '举报反馈',
                            activity: '活动通知', admin: '管理员',
                          }[detailNotif.source] || detailNotif.source}
                          size="small"
                          variant="outlined"
                        />
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(detailNotif.createdAt).toLocaleString('zh-CN', {
                          year: 'numeric', month: '2-digit', day: '2-digit',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </Typography>
                    </Stack>
                    <Typography
                      variant="body1"
                      sx={{
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.8,
                        color: 'text.primary',
                        minHeight: 80,
                      }}
                    >
                      {detailNotif.content || '暂无详细内容'}
                    </Typography>
                  </DialogContent>
                  <DialogActions sx={{ px: 3, py: 2 }}>
                    <Button
                      onClick={async () => {
                        await handleDeleteNotif(detailNotif.id);
                        setDetailNotif(null);
                      }}
                      color="error"
                      size="small"
                      startIcon={<Trash2 size={14} />}
                    >
                      删除
                    </Button>
                    <Box sx={{ flex: 1 }} />
                    {detailNotif.link && (
                      <Button
                        onClick={() => {
                          const link = detailNotif.link!;
                          setDetailNotif(null);
                          navigate(link);
                        }}
                        variant="contained"
                        size="small"
                        sx={{ borderRadius: 2 }}
                      >
                        查看详情
                      </Button>
                    )}
                    <Button
                      onClick={() => setDetailNotif(null)}
                      size="small"
                      sx={{ borderRadius: 2 }}
                    >
                      关闭
                    </Button>
                  </DialogActions>
                </>
              )}
            </Dialog>

            {/* User */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
              onClick={e => setAnchorEl(e.currentTarget)}
              role="button"
              aria-label="用户菜单"
              tabIndex={0}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAnchorEl(e.currentTarget as HTMLElement); } }}
            >
              <Avatar
                src={admin?.avatar || "https://api.dicebear.com/7.x/avataaars/svg?seed=admin"}
                sx={{ width: 30, height: 30 }}
              />
              <Typography variant="body2" sx={{ fontWeight: 500, display: { xs: 'none', sm: 'block' } }}>
                {admin?.nickname || admin?.username || '管理员'}
              </Typography>
            </Box>
            <Menu
              anchorEl={anchorEl}
              open={Boolean(anchorEl)}
              onClose={() => setAnchorEl(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <MenuItem onClick={() => setAnchorEl(null)}>个人中心</MenuItem>
              <MenuItem onClick={() => { setAnchorEl(null); navigate('/admin/settings'); }}>系统设置</MenuItem>
              <Divider />
              <MenuItem onClick={() => { setAnchorEl(null); logout(); navigate('/admin/login'); }}>
                <LogOut size={14} style={{ marginRight: 8 }} />
                退出登录
              </MenuItem>
            </Menu>
          </Toolbar>

          {/* Breadcrumbs */}
          <Toolbar sx={{ minHeight: '36px !important', px: { xs: '12px !important', md: '24px !important' }, py: 0 }}>
            <Breadcrumbs separator={<ChevronRight fontSize="small" />} aria-label="breadcrumb">
              {breadcrumbs.map((crumb, idx) =>
                idx < breadcrumbs.length - 1 ? (
                  <Link
                    key={idx}
                    underline="hover"
                    color="text.secondary"
                    href={crumb.path ? undefined : undefined}
                    onClick={crumb.path ? () => navigate(crumb.path!) : undefined}
                    sx={{ fontSize: 12, cursor: 'pointer' }}
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <Typography key={idx} color="text.primary" fontSize={12}>
                    {crumb.label}
                  </Typography>
                )
              )}
            </Breadcrumbs>
          </Toolbar>
        </AppBar>

        {/* Content */}
        <Box
          component="main"
          id="admin-main-content"
          sx={{ flex: 1, overflow: 'auto', p: { xs: 1.5, sm: 2, md: 3 } }}
          tabIndex={-1}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
