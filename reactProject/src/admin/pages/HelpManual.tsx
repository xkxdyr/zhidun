import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Box, Stack, Typography, Card, CardContent, Accordion, AccordionSummary,
  AccordionDetails, Chip, List, ListItem, ListItemIcon, ListItemText,
  Divider, Button,
} from '@mui/material';
import {
  ChevronDown, BookOpen, LayoutDashboard, Layers, Bot, FileWarning,
  Users, Settings, MessageSquare, ShieldAlert, Activity, Trophy, Ban,
  BarChart3, Bell, ClipboardList, Database, Search, Gift, CalendarDays,
  School, Brain, LineChart, TrendingUp, Award, HelpCircle, ExternalLink,
} from 'lucide-react';

interface ManualSection {
  id: string;
  icon: React.ReactNode;
  title: string;
  color: string;
  items: { q: string; a: string }[];
}

const sections: ManualSection[] = [
  {
    id: 'overview', icon: <BookOpen size={20} />, title: '平台概述', color: '#4F6EF7',
    items: [
      {
        q: '智盾反诈管理后台是什么？',
        a: '智盾反诈管理后台是一个面向管理员的反诈平台管理系统，提供用户管理、风险检测、诈骗案例库、AI 模型配置、举报处理、运营活动等全方位管理功能。管理员可通过该平台实时监控反诈系统运行状态、管理反诈知识库、处理用户举报，并通过游戏化激励机制鼓励用户参与反诈学习与实践。',
      },
      {
        q: '支持哪些用户角色？',
        a: '系统支持四种管理员角色：超级管理员（super_admin）拥有所有权限；管理员（admin）可操作大部分功能；编辑者（editor）可编辑内容但不可删除；查看者（viewer）仅可查看数据。角色权限可在用户管理中配置。',
      },
      { q: '如何切换亮色/暗色主题？', a: '点击顶部导航栏右侧的太阳/月亮图标即可切换主题模式，系统会记住您的偏好。' },
    ],
  },
  {
    id: 'navigation', icon: <Search size={20} />, title: '导航与搜索', color: '#10b981',
    items: [
      {
        q: '如何快速找到某个功能？',
        a: '顶部导航栏提供了全局搜索功能，输入关键词（如"用户"、"勋章"、"举报"等）后按 Enter 键即可跳转到对应页面。侧边栏按模块分组展示了所有管理功能，点击分组标题可展开/折叠子菜单。',
      },
      { q: '侧边栏可以折叠吗？', a: '点击侧边栏底部的折叠按钮或顶部导航栏的菜单图标，可将侧边栏收起为仅显示图标模式，节省屏幕空间。在移动设备上，侧边栏会自动切换为抽屉模式。' },
      { q: '面包屑导航有什么作用？', a: '页面顶部的面包屑导航显示当前所在位置，帮助管理员了解当前页面的层级关系。点击面包屑中的上级链接可快速返回。' },
    ],
  },
  {
    id: 'core', icon: <Layers size={20} />, title: '核心管理模块', color: '#f59e0b',
    items: [
      { q: '诈骗案例库是什么？', a: '诈骗案例库存储了各类诈骗的典型案例，包括诈骗类型、标题、摘要和损失信息。案例库为 AI 模型和情景模拟提供真实素材，也是用户学习反诈知识的内容来源。管理员可新增、编辑、删除案例。' },
      { q: '知识库管理如何操作？', a: '知识库管理用于维护反诈知识条目，包括诈骗类型分类、防范技巧、识别方法等。知识内容会通过智能对话和情景模拟传递给用户，帮助用户提升反诈意识。' },
      { q: '风险规则引擎的功能？', a: '风险规则引擎定义了系统识别诈骗风险的规则集合。每条规则包含匹配模式、风险等级和处置动作（拦截、警告、记录或人工审核）。管理员可以调整规则的优先级和启用状态来优化检测效果。' },
      { q: '情景模拟管理做什么？', a: '情景模拟是用户学习反诈知识的重要方式。管理员可创建模拟诈骗场景（含难度级别、积分奖励），用户通过与 AI 对话完成模拟场景来学习识别诈骗。每个场景包含多步交互和得分点。' },
      { q: '对话管理查看什么？', a: '对话管理展示所有用户与 AI 的对话记录，包括会话摘要、消息列表、风险等级评估等。管理员可查看完整对话内容，了解用户的反诈需求，并对高风险对话进行标记和处理。' },
    ],
  },
  {
    id: 'ai', icon: <Bot size={20} />, title: 'AI 配置模块', color: '#8b5cf6',
    items: [
      { q: '大模型配置如何设置？', a: '大模型配置页面支持接入多种 AI 模型（OpenAI、Claude、通义千问、GLM、DeepSeek、混元等）。管理员可配置 API 端点、密钥、温度参数、最大 Token 数等，并测试连通性。支持设置默认模型和自动切换。' },
      { q: '情感分析的作用？', a: '情感分析模块实时监测用户对话中的情感状态（积极、消极、焦虑、愤怒、困惑等），帮助管理员及时发现需要关怀的用户。系统会展示情感分布趋势图和高风险用户列表。' },
      { q: '自我学习功能是什么？', a: '自我学习允许 AI 从案例库和用户对话中自动生成新的反诈知识内容。管理员可创建学习任务，配置数据源和生成参数，然后审核 AI 生成的内容（通过/驳回/修改）后合并到知识库中。此功能支持版本管理和回滚。' },
    ],
  },
  {
    id: 'risk', icon: <FileWarning size={20} />, title: '风险与举报模块', color: '#ef4444',
    items: [
      { q: '风险检测记录包含哪些信息？', a: '风险检测记录展示系统自动检测到的潜在诈骗风险事件，包括风险等级（低/中/高/严重）、涉及的诈骗类型、检测时间、处置状态和处理动作。管理员可查看详情并对记录进行标记和处理。' },
      { q: '如何处理用户举报？', a: '举报管理页面列出所有用户提交的举报（诈骗、骚扰、垃圾信息、钓鱼等类型）。管理员可查看举报内容、审核后标记为处理中/已解决/已驳回，并填写处理结果。系统会自动通知用户处理进度。' },
      { q: '黑名单管理怎么用？', a: '黑名单用于拦截已知的诈骗链接、电话和账户。管理员可手动添加黑名单条目（支持 URL、电话号码、账号三种类型），系统会自动统计命中次数。黑名单来源支持系统自动检测和手动添加两种方式。' },
    ],
  },
  {
    id: 'users', icon: <Users size={20} />, title: '用户与运营模块', color: '#06b6d4',
    items: [
      { q: '用户管理可以做什么？', a: '用户管理页面展示所有平台用户的列表，支持搜索筛选。管理员可查看用户详细信息、修改用户状态（正常/封禁）、管理用户角色和权限。' },
      { q: '积分与等级如何管理？', a: '系统通过积分机制激励用户参与反诈学习。积分与等级页面展示所有用户的积分流水记录（获得/消耗/奖励/惩罚），管理员可查看积分明细和排名变化。' },
      { q: '勋章管理系统如何运作？', a: '勋章是游戏化激励的核心要素。管理员可定义勋章（名称、图标、获取条件），系统自动根据用户行为授予勋章。管理员也可以手动给特定用户授予勋章。勋章画廊展示了所有勋章及获得人数。' },
      { q: '排行榜管理做什么？', a: '排行榜展示用户的反诈积分排名，包括积分、等级、完成情景数量、举报次数等维度。可用于组织运营活动和激励竞赛。' },
      { q: '活动管理有什么功能？', a: '活动管理支持创建线上/线下/奖励/宣传四类运营活动。管理员可设置活动时间、参与人数上限、积分奖励、活动规则等，并实时查看参与情况。支持将活动设为精选以在用户端突出展示。' },
      { q: '奖品管理和校园管理？', a: '奖品管理用于配置积分兑换奖品池（奖品名称、所需积分、库存等）。校园管理支持多校园隔离运营，可针对不同学校设置独立的内容和活动策略。' },
    ],
  },
  {
    id: 'system', icon: <Settings size={20} />, title: '系统管理模块', color: '#ec4899',
    items: [
      { q: '系统设置包含哪些内容？', a: '系统设置页面包含平台的核心配置项，如系统名称、Logo、公告内容、功能开关等。所有设置按类别分组展示，管理员可实时修改并即时生效。' },
      { q: '通知管理怎么用？', a: '通知管理用于向用户推送系统消息。管理员可创建系统通知、风险提醒、活动通知等类型消息，支持按用户分组或全量推送。顶部通知中心实时显示未读消息数。' },
      { q: '操作日志记录什么？', a: '操作日志记录所有管理员的操作行为（操作人、动作、目标、详情、IP、时间），支持按操作类型筛选和关键词搜索。日志数据可导出为 CSV 文件用于审计。' },
      { q: '数据字典的作用？', a: '数据字典维护系统内所有枚举类型的选项值，如诈骗类型列表、风险等级定义、活动类型等。管理员可增删改数据字典条目，确保前端下拉选项与数据定义保持一致。' },
    ],
  },
  {
    id: 'faq', icon: <HelpCircle size={20} />, title: '常见问题 FAQ', color: '#f97316',
    items: [
      { q: '如何导出数据？', a: '操作日志和对话管理页面提供 CSV 导出功能。点击页面上的"导出"按钮，系统会生成包含当前筛选条件下所有数据的 CSV 文件并自动下载。导出文件名包含导出日期，方便归档管理。' },
      { q: '如何测试 AI 模型连接？', a: '在大模型配置页面，每个已添加的模型右侧有"测试连接"按钮。点击后会发送测试请求并显示响应时间。添加新模型时，填写 API 信息后也可直接测试连通性，无需先保存。' },
      { q: '如何给用户授予勋章？', a: '在勋章管理页面，点击"手动授予"按钮，输入用户 ID 并选择要授予的勋章，确认后即可完成授予。系统也会根据勋章定义的条件自动授予符合条件的用户。' },
      { q: '通知能发送给指定用户吗？', a: '通知管理支持全量推送和条件筛选推送（如按活跃度、风险等级等维度），具体能力取决于后端通知服务的配置。未来版本将支持按用户 ID 精确推送。' },
      { q: '忘记密码怎么办？', a: '请联系超级管理员在用户管理中重置密码。如果超级管理员忘记密码，需要通过数据库直接修改或使用后端提供的密码重置脚本。' },
      { q: '系统出现异常如何排查？', a: '首先查看操作日志定位问题发生的时间点和操作记录。然后检查 AI 引擎状态（侧边栏系统状态卡片）确认各服务是否在线。如问题持续，可联系技术支持并提供相关日志信息。' },
    ],
  },
];

const iconMap: Record<string, { icon: React.ComponentType<any>; color: string; label: string }> = {
  dashboard: { icon: LayoutDashboard, color: '#4F6EF7', label: '首页概览' },
  fraudCases: { icon: BookOpen, color: '#f59e0b', label: '诈骗案例库' },
  knowledge: { icon: Database, color: '#10b981', label: '知识库' },
  riskRules: { icon: ShieldAlert, color: '#ef4444', label: '风险规则' },
  scenarios: { icon: Activity, color: '#8b5cf6', label: '情景模拟' },
  chat: { icon: MessageSquare, color: '#06b6d4', label: '对话管理' },
  modelConfig: { icon: Bot, color: '#ec4899', label: '大模型配置' },
  sentiment: { icon: LineChart, color: '#f97316', label: '情感分析' },
  selfLearning: { icon: Brain, color: '#84cc16', label: '自我学习' },
  riskDetections: { icon: TrendingUp, color: '#dc2626', label: '风险检测' },
  reports: { icon: FileWarning, color: '#6366f1', label: '举报管理' },
  blacklist: { icon: Ban, color: '#f43f5e', label: '黑名单' },
  users: { icon: Users, color: '#14b8a6', label: '用户管理' },
  points: { icon: Award, color: '#a855f7', label: '积分等级' },
  badges: { icon: Trophy, color: '#f59e0b', label: '勋章管理' },
  leaderboard: { icon: BarChart3, color: '#06b6d4', label: '排行榜' },
  activities: { icon: CalendarDays, color: '#10b981', label: '活动管理' },
  prizes: { icon: Gift, color: '#ec4899', label: '奖品管理' },
  campuses: { icon: School, color: '#8b5cf6', label: '校园管理' },
  settings: { icon: Settings, color: '#6366f1', label: '系统设置' },
  notifications: { icon: Bell, color: '#ef4444', label: '通知管理' },
  logs: { icon: ClipboardList, color: '#f59e0b', label: '操作日志' },
  dict: { icon: Database, color: '#10b981', label: '数据字典' },
};

export default function HelpManual() {
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleItem = (sectionId: string, idx: number) => {
    const key = `${sectionId}-${idx}`;
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(key)) { next.delete(key); } else { next.add(key); }
      return next;
    });
  };

  const toggleAllInSection = (sectionId: string, itemsLen: number) => {
    const allKeys = Array.from({ length: itemsLen }, (_, i) => `${sectionId}-${i}`);
    const allExpanded = allKeys.every(k => expandedItems.has(k));
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (allExpanded) {
        allKeys.forEach(k => next.delete(k));
      } else {
        allKeys.forEach(k => next.add(k));
      }
      return next;
    });
  };

  const activeSectionData = sections.find(s => s.id === activeSection) || sections[0];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box>
          <Typography variant="h5" fontWeight={700}>帮助手册</Typography>
          <Typography variant="body2" color="text.secondary">
            智盾反诈管理后台操作指南与常见问题解答
          </Typography>
        </Box>

        {/* Overview Cards */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          {sections.map((sec) => {
            const allExpanded = sec.items.every((_, i) => expandedItems.has(`${sec.id}-${i}`));
            return (
              <motion.div
                key={sec.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: sections.indexOf(sec) * 0.05 }}
              >
                <Card
                  variant="outlined"
                  sx={{
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    borderColor: activeSection === sec.id ? sec.color : 'divider',
                    borderWidth: activeSection === sec.id ? 2 : 1,
                    bgcolor: activeSection === sec.id ? `${sec.color}08` : 'background.paper',
                    '&:hover': { borderColor: sec.color, bgcolor: `${sec.color}06` },
                  }}
                  onClick={() => setActiveSection(sec.id)}
                >
                  <CardContent sx={{ p: 2, '&:last-child': { pb: 2 }, textAlign: 'center' }}>
                    <Box sx={{ color: sec.color, mb: 1 }}>{sec.icon}</Box>
                    <Typography variant="body2" fontWeight={600} gutterBottom>{sec.title}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {sec.items.length} 个条目
                    </Typography>
                    <Box sx={{ mt: 1 }}>
                      <Chip
                        label={allExpanded ? '已展开' : '点击查看'}
                        size="small"
                        sx={{
                          height: 20, fontSize: 10,
                          bgcolor: `${sec.color}15`, color: sec.color, fontWeight: 600,
                        }}
                      />
                    </Box>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </Box>

        {/* Main Content */}
        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2, md: 3 }, '&:last-child': { pb: 3 } }}>
            <Stack direction="row" spacing={2} alignItems="center" mb={3}>
              <Box sx={{ color: activeSectionData.color }}>{activeSectionData.icon}</Box>
              <Box sx={{ flex: 1 }}>
                <Typography variant="h6" fontWeight={700}>{activeSectionData.title}</Typography>
                <Typography variant="caption" color="text.secondary">
                  共 {activeSectionData.items.length} 个帮助条目 · 点击条目展开详情
                </Typography>
              </Box>
              <Button
                size="small"
                variant="outlined"
                onClick={() => toggleAllInSection(activeSectionData.id, activeSectionData.items.length)}
                startIcon={<ChevronDown size={14} />}
                sx={{ flexShrink: 0 }}
              >
                {activeSectionData.items.every((_, i) => expandedItems.has(`${activeSectionData.id}-${i}`))
                  ? '全部收起' : '全部展开'}
              </Button>
            </Stack>
            <Divider sx={{ mb: 2 }} />

            {activeSectionData.items.map((item, idx) => {
              const key = `${activeSectionData.id}-${idx}`;
              const isOpen = expandedItems.has(key);
              return (
                <Accordion
                  key={key}
                  expanded={isOpen}
                  onChange={() => toggleItem(activeSectionData.id, idx)}
                  disableGutters
                  elevation={0}
                  sx={{
                    '&:before': { display: 'none' },
                    '&:not(:last-child)': { mb: 1 },
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '8px !important',
                    overflow: 'hidden',
                    bgcolor: isOpen ? `${activeSectionData.color}06` : 'transparent',
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ChevronDown size={16} />}
                    sx={{
                      minHeight: 48,
                      '& .MuiAccordionSummary-content': { my: 0.5 },
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Box
                        sx={{
                          width: 24, height: 24, borderRadius: 1,
                          bgcolor: `${activeSectionData.color}18`,
                          color: activeSectionData.color,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <HelpCircle size={14} />
                      </Box>
                      <Typography variant="body2" fontWeight={500}>{item.q}</Typography>
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 4.5, pb: 2 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                      {item.a}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              );
            })}
          </CardContent>
        </Card>

        {/* Quick Links */}
        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2, md: 3 }, '&:last-child': { pb: 3 } }}>
            <Stack direction="row" spacing={2} alignItems="center" mb={2}>
              <ExternalLink size={18} color="#4F6EF7" />
              <Typography variant="subtitle1" fontWeight={600}>功能模块快速索引</Typography>
            </Stack>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1 }}>
              {Object.entries(iconMap).map(([path, { icon: Icon, color, label }]) => (
                <Box
                  key={path}
                  component="a"
                  href={`/admin/${path === 'dashboard' ? '' : path}`}
                  sx={{
                    display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1,
                    borderRadius: 2, textDecoration: 'none', cursor: 'pointer',
                    color: 'text.primary', '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box sx={{ color, display: 'flex' }}><Icon size={14} /></Box>
                  <Typography variant="caption" noWrap>{label}</Typography>
                </Box>
              ))}
            </Box>
          </CardContent>
        </Card>
      </Stack>
    </motion.div>
  );
}
