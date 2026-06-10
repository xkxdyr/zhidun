import { useState, useEffect, useCallback } from 'react';
import { Outlet, useLocation, useNavigate, Navigate } from 'react-router';
import {
  Box, Drawer, AppBar, Toolbar, IconButton, InputBase, Badge, Avatar,
  Typography, MenuItem, Menu, Divider, Collapse, ListItemButton, ListItemIcon,
  ListItemText, Tooltip, useTheme, Breadcrumbs, Link, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, Button, Stack, Popover, Paper,
} from '@mui/material';
import {
  LayoutDashboard, Users, BookOpen, ShieldAlert, FileWarning,
  MessageSquare, Settings, ChevronLeft, ChevronRight, Menu as MenuIcon,
  BellRing, Search, LogOut, BarChart3, Award, Trophy,
  Activity, Ban, ClipboardList, Database, Layers, Bot, Brain,
  Sun, Moon, TrendingUp, LineChart, CalendarDays, CheckCheck, Trash2,
  AlertTriangle, Info, Circle, Bell,
} from 'lucide-react';
import { useAdminTheme } from '../store/themeStore';
import { useAdminAuth } from '../store/adminAuthStore';
import {
  fetchNotifications, fetchUnreadCount, markAsRead, markAllAsRead,
  deleteNotification, onNotificationsChange, type NotificationItem,
} from '../../shared/services/notificationCenter';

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
    ],
  },
  {
    key: 'system', label: '系统管理', icon: <Settings size={18} />, path: '',
    children: [
      { key: 'settings', label: '系统设置', icon: <Settings size={16} />, path: '/admin/settings' },
      { key: 'notifications', label: '通知管理', icon: <Bell size={16} />, path: '/admin/notifications', chip: 'NEW' },
      { key: 'logs', label: '操作日志', icon: <ClipboardList size={16} />, path: '/admin/logs' },
      { key: 'dict', label: '数据字典', icon: <Database size={16} />, path: '/admin/dict' },
    ],
  },
];

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>(['core', 'risk', 'ai']);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [notifAnchorEl, setNotifAnchorEl] = useState<null | HTMLElement>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchKeyword, setSearchKeyword] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const muiTheme = useTheme();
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
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </IconButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: '100vh', bgcolor: 'background.default' }}>
      {/* Sidebar */}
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
          <Toolbar sx={{ gap: 1.5, minHeight: '56px !important', px: '24px !important' }}>
            <IconButton size="small" sx={{ color: 'text.secondary' }}>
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
                        if (item.link) navigate(item.link);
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
                            <IconButton size="small" sx={{ p: 0.25 }} onClick={e => { e.stopPropagation(); handleDeleteNotif(item.id); }}>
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

            {/* User */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
              onClick={e => setAnchorEl(e.currentTarget)}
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
          <Toolbar sx={{ minHeight: '36px !important', px: '24px !important', py: 0 }}>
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
          sx={{ flex: 1, overflow: 'auto', p: 3 }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
