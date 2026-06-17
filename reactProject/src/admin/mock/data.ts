import type {
  AdminUser, FraudCaseRecord, RiskDetectionRecord, ReportRecord,
  BlacklistRecord, ScenarioRecord, ChatSession, PointsRecord,
  BadgeRecord, LeaderboardEntry, OperationLog, SystemSetting, DashboardStats,
  ModelConfig, PromptTemplate, ModelCallLog, SentimentRecord, SentimentStats,
  SelfLearnTask, SelfLearnReviewItem, SelfLearnMaterial,
  ActivityRecord,
} from './types';

const now = new Date();
const fmt = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
const daysAgo = (n: number) => { const d = new Date(now); d.setDate(d.getDate() - n); return fmt(d); };
const randomDate = (start: number, end: number) => daysAgo(Math.floor(Math.random() * (end - start) + start));

export const adminUsers: AdminUser[] = [
  { id: 'admin-1', username: 'admin', nickname: '超级管理员', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin', role: 'super_admin', status: 'active', createdAt: daysAgo(365), lastLoginAt: daysAgo(0), phone: '13800138000', email: 'admin@shield.com' },
  { id: 'admin-2', username: 'zhangsan', nickname: '张三', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=zhangsan', role: 'admin', status: 'active', createdAt: daysAgo(300), lastLoginAt: daysAgo(1), phone: '13800138001', email: 'zhangsan@shield.com' },
  { id: 'admin-3', username: 'lisi', nickname: '李四', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=lisi', role: 'editor', status: 'active', createdAt: daysAgo(280), lastLoginAt: daysAgo(2), phone: '13800138002', email: 'lisi@shield.com' },
  { id: 'admin-4', username: 'wangwu', nickname: '王五', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=wangwu', role: 'viewer', status: 'inactive', createdAt: daysAgo(200), lastLoginAt: daysAgo(30), phone: '13800138003', email: 'wangwu@shield.com' },
  { id: 'admin-5', username: 'zhaoliu', nickname: '赵六', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=zhaoliu', role: 'editor', status: 'active', createdAt: daysAgo(150), lastLoginAt: daysAgo(0), phone: '13800138004', email: 'zhaoliu@shield.com' },
];

const fraudNames = [
  { id: 'brushing', name: '刷单返利诈骗', shortName: '刷单', emoji: '🛒', color: '#4F6EF7', riskLevel: 'high' as const },
  { id: 'game_trading', name: '游戏交易诈骗', shortName: '游戏交易', emoji: '🎮', color: '#10b981', riskLevel: 'medium' as const },
  { id: 'impersonation', name: '冒充公检法诈骗', shortName: '冒充公检法', emoji: '👮', color: '#ef4444', riskLevel: 'critical' as const },
  { id: 'fake_investment', name: '虚假投资理财诈骗', shortName: '虚假投资', emoji: '📈', color: '#f59e0b', riskLevel: 'critical' as const },
  { id: 'campus_loan', name: '校园贷诈骗', shortName: '校园贷', emoji: '🎓', color: '#8b5cf6', riskLevel: 'high' as const },
  { id: 'romance_scam', name: '网恋交友诈骗', shortName: '网恋交友', emoji: '💔', color: '#ec4899', riskLevel: 'high' as const },
  { id: 'telecom', name: '电信诈骗', shortName: '电信诈骗', emoji: '📞', color: '#06b6d4', riskLevel: 'high' as const },
];

export const fraudCases: FraudCaseRecord[] = fraudNames.map((f, i) => ({
  id: f.id,
  name: f.name,
  shortName: f.shortName,
  emoji: f.emoji,
  color: f.color,
  riskLevel: f.riskLevel,
  description: `这是一种常见的${f.name}，犯罪分子利用各种手段诱骗受害者上当受骗。`,
  characteristics: ['特征一：以高额回报为诱饵', '特征二：要求先垫付资金', '特征三：通过社交软件联系'],
  typicalScript: ['话术一："只需要动动手指就能赚钱"', '话术二："这是内部渠道，稳赚不赔"', '话术三："先交保证金，马上返还"'],
  redFlags: ['要求先付款', '承诺高额回报', '催促快速决定'],
  prevention: ['不轻信高额回报承诺', '不随意转账给陌生人', '通过官方渠道核实'],
  legalReference: '《中华人民共和国刑法》第二百六十六条',
  hotline: '96110',
  keywords: [f.shortName, '诈骗', '骗子'],
  caseCount: Math.floor(Math.random() * 500) + 100,
  createdAt: randomDate(300, 200),
  updatedAt: randomDate(100, 0),
  status: 'active',
  viewCount: Math.floor(Math.random() * 10000) + 1000,
}));

const usernames = ['张同学', '李同学', '王同学', '赵同学', '陈同学', '刘同学', '杨同学', '黄同学', '周同学', '吴同学', '徐同学', '孙同学', '马同学', '朱同学', '胡同学', '郭同学', '林同学', '何同学', '高同学', '罗同学'];

export const riskDetections: RiskDetectionRecord[] = Array.from({ length: 50 }, (_, i) => {
  const fraud = fraudNames[Math.floor(Math.random() * fraudNames.length)];
  const user = usernames[i % usernames.length];
  const levels: Array<'low' | 'medium' | 'high' | 'critical'> = ['low', 'medium', 'high', 'critical'];
  const actions: Array<'blocked' | 'warned' | 'logged' | 'manual_review'> = ['blocked', 'warned', 'logged', 'manual_review'];
  return {
    id: `rd-${String(i + 1).padStart(4, '0')}`,
    userId: `user-${(i % 20) + 1}`,
    username: user,
    content: ['对方要求我先转账', '收到了可疑链接', '有人冒充警察打电话', '投资平台无法提现', '刷单任务要求垫付'][Math.floor(Math.random() * 5)],
    riskLevel: levels[Math.floor(Math.random() * levels.length)],
    fraudTypeId: fraud.id,
    fraudTypeName: fraud.name,
    detectedAt: randomDate(30, 0),
    status: ['active', 'resolved', 'blocked'][Math.floor(Math.random() * 3)] as any,
    action: actions[Math.floor(Math.random() * actions.length)],
    detail: '系统自动检测识别',
  };
});

export const reports: ReportRecord[] = Array.from({ length: 40 }, (_, i) => {
  const types: Array<'fraud' | 'harassment' | 'spam' | 'phishing' | 'other'> = ['fraud', 'harassment', 'spam', 'phishing', 'other'];
  const statuses: Array<'pending' | 'processing' | 'resolved' | 'rejected'> = ['pending', 'processing', 'resolved', 'rejected'];
  const user = usernames[i % usernames.length];
  return {
    id: `rp-${String(i + 1).padStart(4, '0')}`,
    userId: `user-${(i % 20) + 1}`,
    username: user,
    type: types[Math.floor(Math.random() * types.length)],
    content: ['可疑链接举报', '诈骗短信举报', '虚假投资平台举报', '冒充客服举报', '刷单兼职举报'][i % 5],
    url: i % 3 === 0 ? 'https://example.com/fraud' : undefined,
    contact: i % 2 === 0 ? '138****8888' : undefined,
    status: statuses[Math.floor(Math.random() * statuses.length)],
    createdAt: randomDate(60, 0),
    processedAt: Math.random() > 0.3 ? randomDate(10, 0) : undefined,
    result: Math.random() > 0.3 ? '已核实并处理' : undefined,
    handlerId: Math.random() > 0.3 ? 'admin-2' : undefined,
    handlerName: Math.random() > 0.3 ? '张三' : undefined,
  };
});

export const blacklists: BlacklistRecord[] = Array.from({ length: 30 }, (_, i) => {
  const types: Array<'url' | 'phone' | 'account'> = ['url', 'phone', 'account'];
  const type = types[Math.floor(Math.random() * types.length)];
  const values = {
    url: ['https://fraud-site.com', 'https://fake-bank.cn', 'https://scam-shop.net', 'https://phishing-link.com'],
    phone: ['13800138001', '13900139002', '15000150003', '18600186004'],
    account: ['fraud_user_001', 'scam_account_888', 'fake_seller_666', 'cheat_id_999'],
  };
  return {
    id: `bl-${String(i + 1).padStart(4, '0')}`,
    type,
    value: values[type][Math.floor(Math.random() * values[type].length)],
    reason: ['多次被举报', '系统检测为高风险', '人工审核确认', '关联诈骗案件'][Math.floor(Math.random() * 4)],
    source: ['用户举报', '系统检测', '人工审核', '公安通报'][Math.floor(Math.random() * 4)],
    createdAt: randomDate(180, 0),
    status: 'active',
    hitCount: Math.floor(Math.random() * 200),
    lastHitAt: randomDate(30, 0),
  };
});

export const scenarios: ScenarioRecord[] = [
  { id: 'brushing_trap', title: '刷单陷阱', fraudTypeId: 'brushing', fraudTypeName: '刷单返利诈骗', emoji: '🛒', difficulty: 'easy', description: '模拟真实的刷单诈骗场景，学习识别和防范', totalPoints: 150, estimatedMinutes: 5, stepCount: 4, createdAt: daysAgo(300), updatedAt: daysAgo(10), status: 'active', playCount: 3256, completeCount: 2890, avgScore: 85 },
  { id: 'police_call', title: '假警察来电', fraudTypeId: 'impersonation', fraudTypeName: '冒充公检法诈骗', emoji: '👮', difficulty: 'medium', description: '模拟冒充公检法的电话诈骗场景', totalPoints: 150, estimatedMinutes: 6, stepCount: 5, createdAt: daysAgo(280), updatedAt: daysAgo(15), status: 'active', playCount: 2890, completeCount: 2456, avgScore: 78 },
  { id: 'investment_trap', title: '投资理财陷阱', fraudTypeId: 'fake_investment', fraudTypeName: '虚假投资理财诈骗', emoji: '📈', difficulty: 'hard', description: '模拟虚假投资理财平台的诈骗过程', totalPoints: 200, estimatedMinutes: 8, stepCount: 6, createdAt: daysAgo(250), updatedAt: daysAgo(20), status: 'active', playCount: 2156, completeCount: 1789, avgScore: 72 },
  { id: 'campus_loan_trap', title: '校园贷危机', fraudTypeId: 'campus_loan', fraudTypeName: '校园贷诈骗', emoji: '🎓', difficulty: 'medium', description: '模拟校园贷诈骗的完整过程', totalPoints: 150, estimatedMinutes: 5, stepCount: 4, createdAt: daysAgo(200), updatedAt: daysAgo(5), status: 'active', playCount: 1987, completeCount: 1654, avgScore: 80 },
  { id: 'game_trade_scam', title: '游戏交易骗局', fraudTypeId: 'game_trading', fraudTypeName: '游戏交易诈骗', emoji: '🎮', difficulty: 'easy', description: '模拟游戏账号交易的诈骗场景', totalPoints: 100, estimatedMinutes: 4, stepCount: 3, createdAt: daysAgo(150), updatedAt: daysAgo(8), status: 'active', playCount: 1654, completeCount: 1432, avgScore: 88 },
  { id: 'romance_fraud', title: '网恋杀猪盘', fraudTypeId: 'romance_scam', fraudTypeName: '网恋交友诈骗', emoji: '💔', difficulty: 'hard', description: '模拟网恋交友诈骗的情感操控过程', totalPoints: 200, estimatedMinutes: 10, stepCount: 7, createdAt: daysAgo(120), updatedAt: daysAgo(12), status: 'active', playCount: 1432, completeCount: 1123, avgScore: 68 },
];

const allMsgTypes: Array<'text' | 'image' | 'voice'> = ['text', 'text', 'text', 'image', 'voice'];

function genMessages(count: number, riskLevel: string): any[] {
  const msgs: any[] = [];
  const userMsgs = ['我遇到了可疑情况', '有人要求我转账', '这个链接安全吗', '如何识别诈骗', '收到一条短信说中奖了', '对方自称是公安机关'];
  const botMsgs = ['请详细描述一下情况', '这很可能是诈骗，请不要转账', '请勿点击陌生链接', '请立即拨打96110咨询'];
  for (let j = 0; j < count; j++) {
    msgs.push({
      role: j % 2 === 0 ? 'user' : 'bot',
      type: j % 5 === 0 ? 'image' : j % 7 === 0 ? 'voice' : 'text',
      text: j % 2 === 0 ? userMsgs[j % userMsgs.length] : botMsgs[j % botMsgs.length],
      createdAt: riskLevel === 'critical' ? '刚刚' : `${Math.floor(j / 2) + 1}分钟前`,
    });
  }
  return msgs;
}

export const chatSessions: ChatSession[] = Array.from({ length: 20 }, (_, i) => {
  const user = usernames[i % usernames.length];
  const levels: Array<'low' | 'medium' | 'high' | 'critical'> = ['low', 'medium', 'high', 'critical'];
  const risk = levels[Math.floor(Math.random() * levels.length)];
  const msgCount = Math.floor(Math.random() * 20) + 3;
  return {
    id: `cs-${String(i + 1).padStart(4, '0')}`,
    userId: `user-${(i % 20) + 1}`,
    username: user,
    avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${user}`,
    startedAt: randomDate(30, 0),
    endedAt: Math.random() > 0.2 ? randomDate(5, 0) : undefined,
    riskLevel: risk,
    messageCount: msgCount,
    lastMessage: ['我遇到了可疑情况', '有人要求我转账', '这个链接安全吗', '如何识别诈骗'][Math.floor(Math.random() * 4)],
    msgTypes: [allMsgTypes[i % allMsgTypes.length], 'text'],
    messages: genMessages(msgCount, risk),
  };
});

export const pointsRecords: PointsRecord[] = Array.from({ length: 100 }, (_, i) => {
  const types: Array<'earn' | 'spend' | 'bonus' | 'penalty'> = ['earn', 'earn', 'earn', 'bonus', 'spend', 'penalty'];
  const user = usernames[i % usernames.length];
  const type = types[Math.floor(Math.random() * types.length)];
  const amount = type === 'earn' ? Math.floor(Math.random() * 50) + 5 : type === 'bonus' ? Math.floor(Math.random() * 100) + 20 : type === 'spend' ? -Math.floor(Math.random() * 30) - 5 : -Math.floor(Math.random() * 20) - 5;
  return {
    id: `pt-${String(i + 1).padStart(4, '0')}`,
    userId: `user-${(i % 20) + 1}`,
    username: user,
    amount,
    type,
    description: { earn: '完成对话获得积分', bonus: '活动奖励积分', spend: '积分商城兑换', penalty: '违规扣除积分' }[type]!,
    createdAt: randomDate(60, 0),
  };
});

const badgeDefs = [
  { id: 'first_chat', name: '初识守护', emoji: '🌱' },
  { id: 'first_scenario', name: '勇闯难关', emoji: '⚔️' },
  { id: 'all_scenarios', name: '反诈达人', emoji: '🏆' },
  { id: 'first_report', name: '举报先锋', emoji: '🚩' },
  { id: 'knowledge_explorer', name: '知识探索者', emoji: '📚' },
  { id: 'points_100', name: '积分新星', emoji: '⭐' },
  { id: 'points_500', name: '反诈卫士', emoji: '🛡️' },
  { id: 'points_1000', name: '守护英雄', emoji: '🦸' },
  { id: 'points_2000', name: '钻石守护', emoji: '💎' },
  { id: 'streak_30', name: '全勤标兵', emoji: '🎖️' },
  { id: 'streak_100', name: '百日坚持', emoji: '🔥' },
  { id: 'leaderboard_top10', name: '反诈之王', emoji: '👑' },
  { id: 'invite_5', name: '防诈使者', emoji: '🤝' },
  { id: 'invite_20', name: '反诈传播大使', emoji: '📢' },
];

export const badgeRecords: BadgeRecord[] = Array.from({ length: 50 }, (_, i) => {
  const badge = badgeDefs[Math.floor(Math.random() * badgeDefs.length)];
  const user = usernames[i % usernames.length];
  return {
    id: `bd-${String(i + 1).padStart(4, '0')}`,
    userId: `user-${(i % 20) + 1}`,
    username: user,
    badgeId: badge.id,
    badgeName: badge.name,
    badgeEmoji: badge.emoji,
    unlockedAt: randomDate(180, 0),
  };
});

export const leaderboard: LeaderboardEntry[] = Array.from({ length: 20 }, (_, i) => {
  const user = usernames[i % usernames.length];
  const points = 2000 - i * 85 + Math.floor(Math.random() * 50);
  return {
    rank: i + 1,
    userId: `user-${(i % 20) + 1}`,
    username: user,
    avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${user}`,
    points,
    level: Math.min(6, Math.floor(points / 300) + 1),
    completedScenarios: Math.floor(Math.random() * 6),
    reports: Math.floor(Math.random() * 10),
  };
});

const actions = ['登录系统', '查看用户', '编辑案例', '删除记录', '审核举报', '发布公告', '修改设置', '导出数据', '添加黑名单', '处理风险检测'];
const targets = ['用户管理', '诈骗案例库', '风险规则', '举报管理', '情景模拟', '系统设置', '数据字典'];

export const operationLogs: OperationLog[] = Array.from({ length: 100 }, (_, i) => {
  const admin = adminUsers[i % adminUsers.length];
  return {
    id: `log-${String(i + 1).padStart(4, '0')}`,
    operatorId: admin.id,
    operatorName: admin.nickname,
    action: actions[Math.floor(Math.random() * actions.length)],
    target: targets[Math.floor(Math.random() * targets.length)],
    detail: `对${targets[Math.floor(Math.random() * targets.length)]}进行了${actions[Math.floor(Math.random() * actions.length)]}操作`,
    ip: `192.168.1.${Math.floor(Math.random() * 255)}`,
    createdAt: randomDate(30, 0),
  };
});

export const systemSettings: SystemSetting[] = [
  { key: 'site_name', value: '智盾反诈管理后台', description: '系统名称', category: '基础设置', updatedAt: daysAgo(30) },
  { key: 'logo_url', value: '/logo.png', description: '系统Logo', category: '基础设置', updatedAt: daysAgo(30) },
  { key: 'copyright', value: '© 2024 智盾反诈平台', description: '版权信息', category: '基础设置', updatedAt: daysAgo(30) },
  { key: 'icp', value: '京ICP备12345678号', description: 'ICP备案号', category: '基础设置', updatedAt: daysAgo(30) },
  { key: 'risk_threshold_low', value: '30', description: '低风险阈值', category: '风险规则', updatedAt: daysAgo(10) },
  { key: 'risk_threshold_medium', value: '60', description: '中风险阈值', category: '风险规则', updatedAt: daysAgo(10) },
  { key: 'risk_threshold_high', value: '80', description: '高风险阈值', category: '风险规则', updatedAt: daysAgo(10) },
  { key: 'auto_block_enabled', value: 'true', description: '自动拦截开关', category: '风险规则', updatedAt: daysAgo(5) },
  { key: 'points_per_chat', value: '5', description: '每次对话奖励积分', category: '积分规则', updatedAt: daysAgo(15) },
  { key: 'points_per_scenario', value: '50', description: '完成情景模拟奖励积分', category: '积分规则', updatedAt: daysAgo(15) },
  { key: 'points_per_report', value: '20', description: '有效举报奖励积分', category: '积分规则', updatedAt: daysAgo(15) },
  { key: 'session_timeout', value: '30', description: '会话超时时间(分钟)', category: '安全设置', updatedAt: daysAgo(20) },
  { key: 'login_fail_limit', value: '5', description: '登录失败次数限制', category: '安全设置', updatedAt: daysAgo(20) },
  { key: 'password_min_length', value: '8', description: '密码最小长度', category: '安全设置', updatedAt: daysAgo(20) },
  { key: 'data_retention_days', value: '365', description: '数据保留天数', category: '数据管理', updatedAt: daysAgo(7) },
  { key: 'backup_enabled', value: 'true', description: '自动备份开关', category: '数据管理', updatedAt: daysAgo(7) },
  { key: 'backup_frequency', value: 'daily', description: '备份频率', category: '数据管理', updatedAt: daysAgo(7) },
  { key: 'notify_email', value: 'admin@shield.com', description: '通知邮箱', category: '通知设置', updatedAt: daysAgo(3) },
  { key: 'notify_sms', value: '13800138000', description: '通知手机号', category: '通知设置', updatedAt: daysAgo(3) },
  { key: 'maintain_mode', value: 'false', description: '维护模式', category: '系统状态', updatedAt: daysAgo(1) },
];

const trendDates = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(now);
  d.setDate(d.getDate() - (29 - i));
  return d.toISOString().slice(5, 10);
});

export const dashboardStats: DashboardStats = {
  userCount: 12856,
  userCountChange: 12.5,
  newUsersToday: 186,
  newUsersTodayChange: 23.4,
  activeToday: 2856,
  activeTodayChange: 8.2,
  riskBlocked: 8652,
  riskBlockedChange: 15.3,
  reportCount: 1256,
  reportCountChange: 9.6,
  pendingReportCount: 32,
  pointsIssued: 32856,
  pointsIssuedChange: 11.7,
  chatSessionsToday: 1342,
  chatSessionsTodayChange: 5.8,
  highRiskEvents: 523,
  highRiskEventsChange: -3.1,
  trends: trendDates.map(date => ({
    date,
    newUsers: Math.floor(Math.random() * 200) + 300,
    riskBlocked: Math.floor(Math.random() * 150) + 200,
    reports: Math.floor(Math.random() * 30) + 20,
  })),
  fraudTypeDistribution: [
    { name: '刷单返利', value: 2995, color: '#4F6EF7' },
    { name: '虚假投资', value: 1912, color: '#f59e0b' },
    { name: '冒充公检法', value: 1326, color: '#ef4444' },
    { name: '校园贷', value: 1083, color: '#8b5cf6' },
    { name: '游戏交易', value: 754, color: '#10b981' },
    { name: '其他', value: 583, color: '#6b7280' },
  ],
  riskLevelDistribution: [
    { name: '高风险', value: 3947, color: '#ef4444' },
    { name: '中风险', value: 3035, color: '#f59e0b' },
    { name: '低风险', value: 1670, color: '#10b981' },
  ],
  recentEvents: Array.from({ length: 5 }, (_, i) => {
    const fraud = fraudNames[i % fraudNames.length];
    const user = usernames[i % usernames.length];
    return {
      id: `evt-${i + 1}`,
      user,
      type: fraud.shortName,
      riskLevel: fraud.riskLevel,
      content: ['用户提到"做任务返现，先垫付..."', '用户提到"内幕消息，稳赚不赔..."', '用户提到"公安机关要求转账..."', '用户提到"学生贷款快速到账..."', '用户提到"低价游戏账号看..."'][i],
      time: randomDate(2, 0),
      status: ['已劝阻', '已劝阻', '已劝阻', '已劝阻', '未劝阻'][i],
    };
  }),
  reportStats: { pending: 32, processing: 18, resolved: 1206 },
  recentReports: Array.from({ length: 5 }, (_, i) => ({
    id: `rpt-${i + 1}`,
    content: ['可疑链接举报', '诈骗短信举报', '虚假投资平台举报', '冒充客服举报', '刷单兼职举报'][i],
    time: randomDate(3, 0),
    status: ['pending', 'processing', 'pending', 'resolved', 'resolved'][i] as any,
    type: ['fraud', 'phishing', 'fraud', 'spam', 'fraud'][i] as any,
  })),
};

// ==================== Model Configs ====================
export const modelConfigs: ModelConfig[] = [
  {
    id: 'model-1', name: '反诈劝阻主模型', provider: 'qwen', modelName: 'qwen-turbo-latest',
    apiEndpoint: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation',
    apiKey: 'sk-****-****-****-****-a1b2c3',
    temperature: 0.7, maxTokens: 4096, topP: 0.9,
    status: 'connected', isDefault: true,
    enabledFeatures: ['反诈劝阻', '知识问答', '风险评估'],
    createdAt: daysAgo(120), updatedAt: daysAgo(1),
    lastTestAt: fmt(now), responseTime: 856,
  },
  {
    id: 'model-2', name: 'DeepSeek 推理模型', provider: 'deepseek', modelName: 'deepseek-chat',
    apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
    apiKey: 'sk-****-****-****-****-d4e5f6',
    temperature: 0.5, maxTokens: 8192, topP: 0.95,
    status: 'connected', isDefault: false,
    enabledFeatures: ['复杂推理', '情景模拟', '风险研判'],
    createdAt: daysAgo(90), updatedAt: daysAgo(3),
    lastTestAt: daysAgo(1), responseTime: 1234,
  },
  {
    id: 'model-3', name: 'OpenAI 备用模型', provider: 'openai', modelName: 'gpt-4o-mini',
    apiEndpoint: 'https://api.openai.com/v1/chat/completions',
    apiKey: 'sk-****-****-****-****-g7h8i9',
    temperature: 0.8, maxTokens: 2048, topP: 0.85,
    status: 'connected', isDefault: false,
    enabledFeatures: ['情感分析', '举报处理', '内容审核'],
    createdAt: daysAgo(60), updatedAt: daysAgo(7),
    lastTestAt: daysAgo(3), responseTime: 1567,
  },
  {
    id: 'model-4', name: '腾讯混元模型', provider: 'hunyuan', modelName: 'hunyuan-lite',
    apiEndpoint: 'https://hunyuan.tencentcloudapi.com',
    apiKey: 'sk-****-****-****-****-j0k1l2',
    temperature: 0.6, maxTokens: 4096, topP: 0.9,
    status: 'error', isDefault: false,
    enabledFeatures: ['知识问答', '对话管理'],
    createdAt: daysAgo(45), updatedAt: daysAgo(14),
    lastTestAt: daysAgo(0), responseTime: undefined,
  },
];

export const promptTemplates: PromptTemplate[] = [
  {
    id: 'pt-1', name: '反诈劝阻话术', scenario: '反诈劝阻',
    description: '用于劝阻疑似受骗用户的系统提示词',
    systemPrompt: '你是一个专业的反诈劝阻助手，名叫"盾盾"。你的任务是识别用户正在遭遇的诈骗类型，并用温暖、专业、耐心的语气进行劝阻。\n\n诈骗类型包括：{fraud_types}\n用户历史消息：{user_history}\n当前对话：{user_input}\n\n请：\n1. 判断用户是否面临诈骗风险\n2. 解释该诈骗的常见手法\n3. 给出具体的防范建议\n4. 提供举报渠道\n\n注意：不要直接指责用户，要用同理心引导。',
    temperature: 0.7, maxTokens: 2048,
    createdAt: daysAgo(30), updatedAt: daysAgo(1),
    status: 'active', useCount: 8523,
  },
  {
    id: 'pt-2', name: '知识问答模板', scenario: '知识问答',
    description: '用于回答反诈知识相关问题的系统提示词',
    systemPrompt: '你是一个反诈知识专家。请根据知识库内容回答用户关于{user_input}的问题。\n\n相关知识片段：\n{knowledge_context}\n\n请用通俗易懂的语言回答，包含：\n1. 诈骗类型的基本介绍\n2. 常见手法和特征\n3. 防范要点\n4. 如果遇到该怎么办\n\n回答要简洁、准确，适合学生群体理解。',
    temperature: 0.4, maxTokens: 1536,
    createdAt: daysAgo(28), updatedAt: daysAgo(3),
    status: 'active', useCount: 12580,
  },
  {
    id: 'pt-3', name: '风险研判引擎', scenario: '风险研判',
    description: '用于研判用户输入内容风险等级的系统提示词',
    systemPrompt: '你需要分析用户输入的内容{user_input}，判断其风险等级。\n\n风险规则：\n{risk_rules}\n\n请返回 JSON 格式：\n{\n  "risk_level": "low|medium|high|critical",\n  "fraud_type": "诈骗类型",\n  "confidence": 0.0-1.0,\n  "matched_keywords": ["关键词1"],\n  "matched_rules": ["规则1"],\n  "advice": "建议措施"\n}',
    temperature: 0.1, maxTokens: 1024,
    createdAt: daysAgo(25), updatedAt: daysAgo(5),
    status: 'active', useCount: 23456,
  },
  {
    id: 'pt-4', name: '情景模拟对话', scenario: '情景模拟',
    description: '用于生成情景模拟中的对话系统提示词',
    systemPrompt: '你正在扮演一个{scenario_role}角色。你需要模拟一个{scenario_type}的诈骗场景。\n\n情景设定：{scenario_context}\n当前步骤：第{step}步/{total_steps}步\n用户响应：{user_input}\n\n你的回复应该：\n1. 符合角色行为\n2. 根据诈骗类型逐步引导\n3. 在第{reveal_step}步揭示真相\n4. 揭示后给出教育性总结\n\n保持对话自然流畅，让用户有真实的体验感。',
    temperature: 0.9, maxTokens: 1536,
    createdAt: daysAgo(20), updatedAt: daysAgo(7),
    status: 'active', useCount: 6543,
  },
  {
    id: 'pt-5', name: '举报内容审核', scenario: '举报处理',
    description: '用于自动审核用户举报内容的系统提示词',
    systemPrompt: '请审核以下举报内容：\n举报类型：{report_type}\n举报内容：{report_content}\n举报链接：{report_url}\n\n请判断：\n1. 举报是否有效\n2. 风险等级\n3. 是否需要加入黑名单\n4. 建议的处理方式\n\n回复 JSON 格式。',
    temperature: 0.2, maxTokens: 1024,
    createdAt: daysAgo(15), updatedAt: daysAgo(2),
    status: 'active', useCount: 4125,
  },
  {
    id: 'pt-6', name: '情感分析模板', scenario: '情感分析',
    description: '用于分析用户对话中的情感倾向',
    systemPrompt: '请分析以下对话内容的情感倾向：\n\n对话内容：{user_input}\n上下文：{context}\n\n分析维度：\n1. 主要情绪（积极/消极/中性/焦虑/愤怒/困惑）\n2. 情绪强度（0-1）\n3. 危险信号\n4. 是否处于被诈骗状态\n\n回复 JSON 格式。',
    temperature: 0.3, maxTokens: 512,
    createdAt: daysAgo(10), updatedAt: daysAgo(3),
    status: 'active', useCount: 8976,
  },
];

export const modelCallLogs: ModelCallLog[] = Array.from({ length: 30 }, (_, i) => {
  const model = modelConfigs[i % modelConfigs.length];
  const tpl = promptTemplates[i % promptTemplates.length];
  const inputs = ['用户提到刷单做任务', '咨询什么是校园贷', '举报一个可疑链接', '询问如何识别诈骗电话', '用户说转账了5000元'];
  const outputs = ['已识别为刷单返利诈骗，进行劝阻', '解释了校园贷特征和风险', '审核通过，加入黑名单', '给出了诈骗电话识别指南', '紧急劝阻，指导报警'];
  return {
    id: `log-${i + 1}`,
    modelId: model.id,
    modelName: model.name,
    promptTemplateId: tpl.id,
    scenario: tpl.scenario,
    inputPreview: inputs[i % inputs.length],
    outputPreview: outputs[i % outputs.length],
    tokensUsed: Math.floor(Math.random() * 2000) + 200,
    responseTime: Math.floor(Math.random() * 2000) + 500,
    success: i % 10 !== 0,
    errorMessage: i % 10 === 0 ? '请求超时' : undefined,
    createdAt: randomDate(7, 0),
  };
});

// ==================== Sentiment Analysis ====================
export const sentimentRecords: SentimentRecord[] = Array.from({ length: 30 }, (_, i) => {
  const labelList = ['positive', 'negative', 'anxious', 'angry', 'confused', 'neutral', 'anxious', 'negative'] as const;
  const label = labelList[i % labelList.length];
  const keywordSets = [
    ['感谢', '帮助', '有用'],
    ['被骗', '转账', '怎么办'],
    ['担心', '害怕', '不会'],
    ['骗子', '可恶', '报警'],
    ['不懂', '什么意思', '解释'],
    ['嗯', '好', '知道'],
    ['紧张', '焦虑', '不确定'],
    ['后悔', '难过', '损失'],
  ];
  return {
    id: `sent-${i + 1}`,
    userId: `user-${String((i % 15) + 1).padStart(3, '0')}`,
    username: usernames[(i % 5)],
    sessionId: `session-${String(i + 1).padStart(4, '0')}`,
    label,
    confidence: parseFloat((0.65 + Math.random() * 0.3).toFixed(2)),
    keywords: keywordSets[i % keywordSets.length],
    textPreview: [
      '感谢提醒，我差点就转账了',
      '我已经转账了，还能追回来吗',
      '我很担心，他说不转账就会被抓',
      '这些骗子太可恶了，我一定要举报',
      '你能解释一下什么是刷单吗',
      '好的，我知道了',
      '我现在很紧张，不知道该怎么办',
      '我后悔了，不该轻信他们的',
    ][i % 8],
    riskLevel: label === 'angry' || label === 'anxious' ? 'high' : label === 'negative' ? 'medium' : 'low',
    createdAt: randomDate(3, 0),
  };
});

export const sentimentStats: SentimentStats = {
  total: 8423,
  todayTotal: 256,
  distribution: [
    { label: '积极', value: 2341, color: '#10b981' },
    { label: '中性', value: 2156, color: '#6b7280' },
    { label: '焦虑', value: 1523, color: '#f59e0b' },
    { label: '困惑', value: 1042, color: '#8b5cf6' },
    { label: '消极', value: 873, color: '#ef4444' },
    { label: '愤怒', value: 488, color: '#dc2626' },
  ],
  trends: Array.from({ length: 14 }, (_, i) => ({
    date: new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10),
    positive: Math.floor(Math.random() * 80) + 120,
    negative: Math.floor(Math.random() * 30) + 20,
    anxious: Math.floor(Math.random() * 50) + 30,
    angry: Math.floor(Math.random() * 20) + 10,
    neutral: Math.floor(Math.random() * 60) + 80,
    confused: Math.floor(Math.random() * 35) + 25,
  })),
  highRiskCount: 89,
  recentRecords: sentimentRecords.slice(0, 10),
};

// ==================== Activity Management ====================
export const activityRecords: ActivityRecord[] = [
  {
    id: 'act-1', name: '反诈知识答题挑战赛', type: 'online', status: 'active',
    description: '参与反诈知识在线答题，赢取丰厚积分奖励！题目涵盖刷单、投资、冒充客服等常见诈骗类型，答对越多奖励越高。',
    coverColor: '#4F6EF7', startTime: daysAgo(5), endTime: daysAgo(-10),
    rewardPoints: 500, maxParticipants: 2000, currentParticipants: 1456,
    rules: ['每人每天可答题3次', '每答对1题获得5积分', '连续答对10题额外奖励50积分', '排名前100名获得专属勋章'],
    targetAudience: '全体用户', createdBy: '超级管理员', createdAt: daysAgo(8), updatedAt: daysAgo(5), featured: true,
  },
  {
    id: 'act-2', name: '校园反诈知识讲座', type: 'offline', status: 'upcoming',
    description: '联合当地警方开展校园反诈知识线下讲座，现场讲解最新诈骗手法及防范技巧，参与互动还有小礼品赠送。',
    coverColor: '#10b981', startTime: daysAgo(-3), endTime: daysAgo(-3),
    rewardPoints: 300, maxParticipants: 500, currentParticipants: 423,
    rules: ['需提前报名', '按时签到可获得积分', '现场参与互动额外奖励', '讲座结束后领取电子证书'],
    targetAudience: '在校学生', createdBy: '张三', createdAt: daysAgo(12), updatedAt: daysAgo(7), featured: false,
  },
  {
    id: 'act-3', name: '邀请好友得双倍积分', type: 'reward', status: 'active',
    description: '邀请新用户注册并完成首次对话，邀请人和被邀请人均可获得双倍积分奖励，多邀多得，上不封顶！',
    coverColor: '#f59e0b', startTime: daysAgo(15), endTime: daysAgo(-20),
    rewardPoints: 200, maxParticipants: 0, currentParticipants: 3256,
    rules: ['每邀请1位新用户奖励20积分', '被邀请人完成首次对话额外奖励15积分', '邀请满10人解锁邀请达人勋章', '禁止虚假注册获取积分'],
    targetAudience: '全体用户', createdBy: '超级管理员', createdAt: daysAgo(20), updatedAt: daysAgo(15), featured: true,
  },
  {
    id: 'act-4', name: '电信诈骗防范宣传周', type: 'campaign', status: 'ended',
    description: '为期一周的防范电信诈骗专项宣传活动，通过短视频、图文推送、直播互动等形式普及反诈知识。',
    coverColor: '#ef4444', startTime: daysAgo(30), endTime: daysAgo(23),
    rewardPoints: 800, maxParticipants: 3000, currentParticipants: 2789,
    rules: ['每日观看宣传视频获得10积分', '分享反诈知识到朋友圈获得15积分', '参与直播互动获得20积分', '完成全部任务解锁专属称号'],
    targetAudience: '全体用户', createdBy: '李四', createdAt: daysAgo(35), updatedAt: daysAgo(23), featured: false,
  },
  {
    id: 'act-5', name: '社区反诈志愿者招募', type: 'offline', status: 'active',
    description: '招募社区反诈志愿者，经培训后深入社区开展反诈宣传活动，服务满一定时长可获得志愿者证书和积分奖励。',
    coverColor: '#8b5cf6', startTime: daysAgo(10), endTime: daysAgo(-30),
    rewardPoints: 1000, maxParticipants: 200, currentParticipants: 156,
    rules: ['需通过基础反诈知识测试', '完成培训课程获得500积分', '每完成1次社区服务获得100积分', '累计服务满20小时颁发志愿者证书'],
    targetAudience: '在校学生及社区志愿者', createdBy: '张三', createdAt: daysAgo(18), updatedAt: daysAgo(10), featured: false,
  },
  {
    id: 'act-6', name: '举报有奖专项活动', type: 'reward', status: 'ended',
    description: '鼓励用户积极举报诈骗信息，经核实有效的举报将获得额外积分奖励，月度举报达人还可获得实物奖品。',
    coverColor: '#ec4899', startTime: daysAgo(60), endTime: daysAgo(30),
    rewardPoints: 1500, maxParticipants: 0, currentParticipants: 4123,
    rules: ['每有效举报获得30积分', '每月举报量前10名额外奖励500积分', '连续3个月上榜获得年终大奖', '恶意举报将扣除积分'],
    targetAudience: '全体用户', createdBy: '超级管理员', createdAt: daysAgo(65), updatedAt: daysAgo(30), featured: true,
  },
  {
    id: 'act-7', name: '端午节反诈知识赛', type: 'online', status: 'upcoming',
    description: '端午节主题反诈知识竞赛，以趣味答题形式普及节日期间常见诈骗手法，参与即有奖，排名靠前赢取大礼。',
    coverColor: '#06b6d4', startTime: daysAgo(-1), endTime: daysAgo(-5),
    rewardPoints: 600, maxParticipants: 3000, currentParticipants: 0,
    rules: ['活动期间不限答题次数', '取最高分参与排名', '前50名获得端午限定勋章', '参与即可获得50积分'],
    targetAudience: '全体用户', createdBy: '赵六', createdAt: daysAgo(5), updatedAt: daysAgo(3), featured: false,
  },
  {
    id: 'act-8', name: '反诈情景剧征集大赛', type: 'campaign', status: 'active',
    description: '面向全体用户征集原创反诈情景剧剧本或视频，优秀作品将在平台展示并获得丰厚奖励，优秀创作者可签约成为反诈宣传大使。',
    coverColor: '#f97316', startTime: daysAgo(7), endTime: daysAgo(-10),
    rewardPoints: 2000, maxParticipants: 0, currentParticipants: 328,
    rules: ['作品需为原创', '内容需涉及反诈主题', '评审团打分评选', '一等奖5名奖励2000积分', '参与即可获得100积分'],
    targetAudience: '全体用户', createdBy: '赵六', createdAt: daysAgo(10), updatedAt: daysAgo(7), featured: false,
  },
];

// ==================== Self-Learning ====================
export const selfLearnTasks: SelfLearnTask[] = [
  {
    id: 'slt-1', name: '诈骗案例扩展学习', modelId: 'model-2', modelName: 'DeepSeek 推理模型',
    sourceTypes: ['fraud_case'], sourceFilter: 'high,critical',
    generationCount: 50, temperature: 0.8, topP: 0.92,
    status: 'completed', enabled: true, version: 'v2.1',
    createdAt: daysAgo(30), startedAt: daysAgo(28), completedAt: daysAgo(25),
    totalGenerated: 50, totalReviewed: 48, totalApproved: 42, totalRejected: 6,
  },
  {
    id: 'slt-2', name: '反诈话术生成', modelId: 'model-1', modelName: '反诈劝阻主模型',
    sourceTypes: ['script', 'knowledge'], sourceFilter: 'active',
    generationCount: 30, temperature: 0.7, topP: 0.9,
    status: 'running', enabled: true, version: 'v1.5',
    createdAt: daysAgo(7), startedAt: daysAgo(6),
    totalGenerated: 22, totalReviewed: 15, totalApproved: 11, totalRejected: 4,
  },
  {
    id: 'slt-3', name: '风险规则强化训练', modelId: 'model-3', modelName: 'OpenAI 备用模型',
    sourceTypes: ['risk_rule'], sourceFilter: 'medium,high',
    generationCount: 40, temperature: 0.6, topP: 0.85,
    status: 'idle', enabled: false, version: 'v3.0-beta',
    createdAt: daysAgo(3),
    totalGenerated: 0, totalReviewed: 0, totalApproved: 0, totalRejected: 0,
  },
  {
    id: 'slt-4', name: '知识库增量更新', modelId: 'model-1', modelName: '反诈劝阻主模型',
    sourceTypes: ['knowledge', 'script'], sourceFilter: 'high',
    generationCount: 60, temperature: 0.75, topP: 0.88,
    status: 'completed', enabled: true, version: 'v1.2',
    createdAt: daysAgo(14), startedAt: daysAgo(13), completedAt: daysAgo(12),
    totalGenerated: 60, totalReviewed: 55, totalApproved: 50, totalRejected: 5,
  },
  {
    id: 'slt-5', name: '新型诈骗模式探索', modelId: 'model-2', modelName: 'DeepSeek 推理模型',
    sourceTypes: ['fraud_case', 'risk_rule'], sourceFilter: 'critical',
    generationCount: 20, temperature: 0.9, topP: 0.95,
    status: 'completed', enabled: true, version: 'v4.0',
    createdAt: daysAgo(45), startedAt: daysAgo(43), completedAt: daysAgo(40),
    totalGenerated: 20, totalReviewed: 20, totalApproved: 16, totalRejected: 4,
  },
];

function makeFingerprint(data: Record<string, any>): string {
  return 'fp_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

const genTypes: Array<'fraud_case' | 'script' | 'risk_rule' | 'knowledge'> = ['fraud_case', 'script', 'risk_rule', 'knowledge'];
const riskLabels: Array<'low' | 'medium' | 'high'> = ['low', 'medium', 'high'];
const riskReasons = [
  '生成内容与原始样本高度相似，需检查多样性',
  '包含敏感关键词，需人工复核确认安全性',
  '输出格式符合规范，数据指向不存在异常',
  '与已入库内容去重匹配，相似度 72%',
  'AI对生成内容置信度较高，建议直接入库',
  '新增诈骗类型关键词，建议标记版本并增量合并',
];

type GeneratedFraudCase = {
  name: string; shortName: string; description: string; characteristics: string[];
  typicalScript: string[]; redFlags: string[]; keywords: string[];
};

function genFraudCase(taskId: string, ver: string, taskName: string, i: number): SelfLearnReviewItem {
  const cases: GeneratedFraudCase[] = [
    { name: 'AI换脸诈骗', shortName: 'AI换脸', description: '利用AI深度伪造技术冒充熟人进行视频诈骗', characteristics: ['伪造人脸视频', '冒充熟人借钱', '利用紧急情况催款'], typicalScript: ['换脸视频: "快给我转账，有急事"', '借口摄像头坏了只能发语音'], redFlags: ['视频通话画质异常', '对方急催转账', '要求用不常用方式付款'], keywords: ['AI换脸', '视频诈骗', '冒充好友'] },
    { name: '虚拟货币传销', shortName: '币圈传销', description: '以虚拟货币投资为幌子的新型传销诈骗', characteristics: ['不断发展下线', '承诺高额返利', '使用自建交易所'], typicalScript: ['"这个币马上要上大交易所了"', '"拉一个人就能赚1000"'], redFlags: ['承诺稳赚不赔', '要求拉人头', '提现有门槛'], keywords: ['虚拟货币', '传销', '拉人头'] },
    { name: '共享屏幕诈骗', shortName: '屏幕共享', description: '诱导受害者开启屏幕共享从而窃取信息', characteristics: ['假借客服之名', '诱导共享屏幕', '远程操控转账'], typicalScript: ['"请您打开屏幕共享我来指导您操作"', '"系统检测到您的账户异常"'], redFlags: ['陌生人要求共享屏幕', '指导操作手机银行', '要求安装远程软件'], keywords: ['屏幕共享', '远程操作', '客服诈骗'] },
    { name: '冒充老师收费', shortName: '冒充老师', description: '在家长群中冒充老师发布虚假收费信息', characteristics: ['潜入家长群', '冒充班主任', '发布收费二维码'], typicalScript: ['"各位家长，请缴纳下学期的教材费"', '付款码.jpg'], redFlags: ['群内突然出现的收费通知', '收款方非学校账户', '金额高于常规标准'], keywords: ['家长群', '冒充老师', '收费诈骗'] },
    { name: '二手平台诈骗', shortName: '二手平台', description: '在二手交易平台上利用各种手段骗取货款或物品', characteristics: ['发布低价商品', '要求脱离平台交易', '发送虚假链接'], typicalScript: ['"我在外地不方便走平台，加微信聊"', '假交易链接'], redFlags: ['要求脱离平台交易', '价格明显低于市场', '买家卖家频繁变换'], keywords: ['二手交易', '脱离平台', '低价诱导'] },
    { name: '积分兑换诈骗', shortName: '积分诈骗', description: '冒充银行或运营商发送积分兑换链接实施诈骗', characteristics: ['伪装官方短信', '诱导点击链接', '套取银行卡信息'], typicalScript: ['"您的积分即将过期，点击兑换"', '需要输入银行卡信息'], redFlags: ['短信链接非官方域名', '要求输入银行卡密码', '积分价值明显偏高'], keywords: ['积分兑换', '伪基站', '短信诈骗'] },
    { name: '快递理赔诈骗', shortName: '快递理赔', description: '冒充快递公司客服以理赔为由实施诈骗', characteristics: ['谎称快递丢失', '主动提出赔偿', '诱导下载APP'], typicalScript: ['"您的快递丢失了，可以申请三倍赔偿"', '"请下载理赔APP"'], redFlags: ['主动提出高额赔偿', '要求下载非官方APP', '要求提供支付密码'], keywords: ['快递理赔', '假冒客服', '下载APP'] },
    { name: '注销校园贷', shortName: '注销校园贷', description: '以帮助注销校园贷账户为由进行诈骗', characteristics: ['谎称为京东/支付宝客服', '要求清空额度', '引导到借款平台'], typicalScript: ['"您的校园贷账户需要注销"', '"请先清空您的借款额度"'], redFlags: ['自称客服主动联系', '要求操作借款平台', '提到影响征信'], keywords: ['校园贷', '注销账户', '征信'] },
  ];
  const c = cases[i % cases.length];
  return {
    id: `slr-${taskId}-${String(i + 1).padStart(3, '0')}`,
    taskId, taskName, version: ver,
    sourceIds: fraudNames.slice(0, 2 + (i % 3)).map(f => f.id),
    sourceNames: fraudNames.slice(0, 2 + (i % 3)).map(f => f.name),
    generatedType: 'fraud_case',
    generatedData: {
      name: c.name, shortName: c.shortName, emoji: ['🤖', '💰', '🖥️', '👨‍🏫', '📦', '🎁', '🚚', '🎓'][i % 8],
      riskLevel: ['high', 'critical', 'high', 'medium', 'medium', 'high', 'medium', 'high'][i % 8] as any,
      description: c.description, characteristics: c.characteristics,
      typicalScript: c.typicalScript, redFlags: c.redFlags,
      prevention: ['不轻信陌生来电', '通过官方渠道核实', '不点击不明链接', '不扫描陌生二维码'],
      keywords: c.keywords, hotline: '96110',
    },
    originalData: fraudNames.slice(0, 2).map(f => ({ name: f.name, emoji: f.emoji, riskLevel: f.riskLevel })),
    aiScore: Math.round(65 + Math.random() * 30),
    aiEvaluation: `基于${fraudNames[i % fraudNames.length].name}的特征，生成了新颖的诈骗类型变种，话术真实性评估为${Math.random() > 0.5 ? '高' : '中'}`,
    contaminationRisk: riskLabels[i % 3],
    riskReason: riskReasons[i % riskReasons.length],
    status: i < 6 ? (i < 4 ? 'approved' : 'rejected') : 'pending',
    reviewedBy: i < 6 ? adminUsers[i % 3].nickname : undefined,
    reviewedAt: i < 6 ? daysAgo(20 - i) : undefined,
    reviewComment: i < 4 ? '内容合理，加入案例库' : i < 6 ? '内容重复度高，建议重新生成' : undefined,
    createdAt: daysAgo(22 - i),
  };
}

export const selfLearnReviews: SelfLearnReviewItem[] = [
  ...Array.from({ length: 42 }, (_, i) => {
    const task = selfLearnTasks[0];
    return genFraudCase(task.id, task.version, task.name, i);
  }),
  ...Array.from({ length: 11 }, (_, i) => {
    const task = selfLearnTasks[1];
    return {
      id: `slr-slt-2-${String(i + 1).padStart(3, '0')}`,
      taskId: task.id, taskName: task.name, version: task.version,
      sourceIds: ['police_call', 'brushing_trap'],
      sourceNames: ['假警察来电', '刷单陷阱'],
      generatedType: 'script' as const,
      generatedData: {
        script: [
          `反诈劝阻话术v${task.version}: "您好，我是反诈中心智能助手。根据我们检测，您可能正在遭遇一种新型诈骗..."`,
          `识别要点: 对方使用了${['虚假投资', '刷单返利', '冒充公检法', 'AI换脸'][i % 4]}的手段`,
        ],
        replyTemplates: ['请您立即停止转账操作', '建议拨打96110核实', '不要相信对方的任何说辞'],
      },
      originalData: [{ title: '假警察来电', fraudType: '冒充公检法诈骗' }, { title: '刷单陷阱', fraudType: '刷单返利诈骗' }],
      aiScore: 70 + Math.round(Math.random() * 25),
      aiEvaluation: `话术生成质量良好，语气符合反诈劝阻要求，覆盖${2 + (i % 2)}种诈骗类型`,
      contaminationRisk: 'low' as const,
      riskReason: '生成内容与知识库内容匹配度好，无明显重复',
      status: i < 6 ? 'approved' : i < 9 ? 'rejected' : 'pending',
      reviewedBy: i < 9 ? adminUsers[i % 3].nickname : undefined,
      reviewedAt: i < 9 ? daysAgo(4 - Math.floor(i / 3)) : undefined,
      reviewComment: i < 6 ? '话术合理有效，合并入知识库' : i < 9 ? '话术引导性不足' : undefined,
      createdAt: daysAgo(5 - Math.floor(i / 3)),
    };
  }),
  ...Array.from({ length: 16 }, (_, i) => {
    const task = selfLearnTasks[4];
    return {
      id: `slr-slt-5-${String(i + 1).padStart(3, '0')}`,
      taskId: task.id, taskName: task.name, version: task.version,
      sourceIds: fraudNames.slice(0, 3).map(f => f.id),
      sourceNames: fraudNames.slice(0, 3).map(f => f.name),
      generatedType: 'risk_rule' as const,
      generatedData: {
        ruleName: `新型风险规则_${['AI诈骗识别', '跨境资金异常', '社交工程检测', '虚拟资产流转'][i % 4]}`,
        pattern: `(关键词|行为模式) = ${['AI换脸+转账请求', '跨境异常交易', '诱导分享屏幕', '虚拟货币大额交易'][i % 4]}`,
        riskLevel: ['high', 'critical', 'high', 'medium'][i % 4],
        action: ['blocked', 'manual_review', 'blocked', 'warned'][i % 4],
        threshold: 0.7 + Math.random() * 0.2,
      },
      originalData: fraudNames.slice(0, 3).map(f => ({ name: f.name, riskLevel: f.riskLevel })),
      aiScore: 72 + Math.round(Math.random() * 22),
      aiEvaluation: '规则设计合理，基于已有诈骗类型的交叉特征推导，具有较高实战价值',
      contaminationRisk: i < 10 ? 'low' : 'medium',
      riskReason: i < 10 ? '规则独立性好，不与已有规则冲突' : '与现有规则存在部分重叠',
      status: i < 12 ? 'approved' : 'pending',
      reviewedBy: i < 12 ? adminUsers[i % 3].nickname : undefined,
      reviewedAt: i < 12 ? daysAgo(38 - Math.floor(i / 4)) : undefined,
      reviewComment: i < 12 ? '规则有效，已加入规则引擎' : undefined,
      createdAt: daysAgo(40 - Math.floor(i / 3)),
    };
  }),
];

export const selfLearnMaterials: SelfLearnMaterial[] = [
  ...selfLearnReviews.filter(r => r.status === 'approved').map((r, i) => ({
    id: `slm-${String(i + 1).padStart(4, '0')}`,
    reviewItemId: r.id,
    version: r.version,
    type: r.generatedType,
    content: r.generatedData,
    sourceTaskId: r.taskId,
    sourceTaskName: r.taskName,
    sourceVersion: r.version,
    mergedTo: r.generatedType === 'fraud_case' ? 'fraud_case_library' : r.generatedType === 'script' ? 'knowledge_base' : 'risk_rule_engine',
    mergedAt: r.reviewedAt || daysAgo(10),
    mergedBy: r.reviewedBy || adminUsers[0].nickname,
    isActive: i < 40,
    rollbackVersion: i < 5 ? `v${parseFloat(r.version.slice(1)) - 0.1}` : undefined,
    fingerprint: makeFingerprint(r.generatedData),
  })),
];
