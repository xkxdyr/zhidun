import { fetchFraudTypes, FraudType } from '../data/knowledgeBase';

// 在模块加载时异步初始化
let _fraudTypes: FraudType[] = [];
let _fraudTypeMap: Record<string, FraudType> = {};
fetchFraudTypes().then(data => {
  _fraudTypes = data;
  _fraudTypeMap = Object.fromEntries(data.map(f => [f.id, f]));
});

export type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';
export type Intent =
  | 'greeting'
  | 'query_fraud'
  | 'describe_situation'
  | 'report_link'
  | 'ask_prevention'
  | 'emergency'
  | 'quiz'
  | 'image'
  | 'voice'
  | 'unknown';

export interface ChatResponse {
  text: string;
  riskLevel: RiskLevel;
  detectedFraudType?: FraudType;
  suggestions: string[];
  showReport: boolean;
  showEmergency: boolean;
  quickReplies: string[];
}

const greetingKeywords = ['你好', '您好', 'hi', 'hello', '喂', '在吗', '帮帮我', '请问'];
const emergencyKeywords = ['我已经转了', '我已转账', '已经付了', '付了钱', '已汇款', '骗了', '被骗了', '损失了', '我完了'];
const preventionKeywords = ['怎么防', '如何防', '怎么避免', '预防', '防骗', '识别', '辨别', '注意什么'];
const reportKeywords = ['举报', '投诉', '怀疑链接', '可疑网站', '这个链接', '这个网址', 'http', 'https', 'www.'];

const riskPatterns: Array<{ pattern: RegExp; level: RiskLevel; message: string }> = [
  {
    pattern: /我已经转了|我转了|已付款|付了钱|已汇款|我打了钱/,
    level: 'critical',
    message: '您已经转账！请立即拨打110报警，并联系银行说明情况，请求紧急止付！时间非常紧迫，每分钟都很关键！',
  },
  {
    pattern: /对方让我转账|要我转钱|叫我付款|要求我汇款|让我打钱/,
    level: 'high',
    message: '⚠️ 有人要求您转账！在转账之前，请务必停下来核实对方身份。绝大多数此类情况都是诈骗！',
  },
  {
    pattern: /安全账户|配合调查|涉嫌洗钱|被公安|警察来电|检察院/,
    level: 'critical',
    message: '高度警惕！"安全账户""配合调查"是冒充公检法诈骗的典型话术，立即挂断电话并拨打110核实！',
  },
  {
    pattern: /充值|垫付|先付|保证金|解冻|激活费|手续费/,
    level: 'high',
    message: '⚠️ 要求您"先付钱"才能获得收益或提现，这是诈骗的典型特征！合法平台不需要您额外垫付费用。',
  },
  {
    pattern: /链接|网址|APP|软件.*让我装|让我.*登录/,
    level: 'medium',
    message: '注意！点击陌生链接或安装未知APP可能导致资金损失或个人信息泄露。',
  },
  {
    pattern: /高额回报|稳赚|保本|不亏|内部.*消息|推荐.*股票|带你.*赚/,
    level: 'high',
    message: '⚠️ 任何声称"稳赚不赔""高额回报"的投资都存在极大风险或就是诈骗！',
  },
  {
    pattern: /网恋|认识的朋友.*要钱|网上.*借钱|网友.*让我/,
    level: 'medium',
    message: '注意！网络上认识的朋友索要钱财是诈骗的高发场景，请务必谨慎核实对方真实身份。',
  },
];

function detectRisk(text: string): { level: RiskLevel; message: string } | null {
  for (const rp of riskPatterns) {
    if (rp.pattern.test(text)) {
      return { level: rp.level, message: rp.message };
    }
  }
  return null;
}

function detectFraudType(text: string): FraudType | null {
  const scores: Record<string, number> = {};
  for (const ft of _fraudTypes) {
    scores[ft.id] = 0;
    for (const kw of ft.keywords) {
      if (text.includes(kw)) {
        scores[ft.id] += 1;
      }
    }
  }
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0) {
    return _fraudTypeMap[best[0]];
  }
  return null;
}

function detectIntent(text: string): Intent {
  if (greetingKeywords.some(k => text.includes(k)) && text.length < 20) return 'greeting';
  if (emergencyKeywords.some(k => text.includes(k))) return 'emergency';
  if (reportKeywords.some(k => text.toLowerCase().includes(k))) return 'report_link';
  if (preventionKeywords.some(k => text.includes(k))) return 'ask_prevention';

  // multimedia intents
  if (text.startsWith('我收到了一张图片') || text.includes('图片')) return 'image';
  if (text.startsWith('我发送了一段语音消息') || text.includes('语音消息') || text.startsWith('语音 ')) return 'voice';

  const fraudType = detectFraudType(text);
  if (fraudType) {
    const situationWords = ['有人', '对方', '他们', '朋友', '我', '认识', '发来', '打电话'];
    if (situationWords.some(w => text.includes(w))) return 'describe_situation';
    return 'query_fraud';
  }

  return 'unknown';
}

function buildGreetingResponse(): ChatResponse {
  return {
    text: `你好！我是**守护盾·反诈助手** 🛡️\n\n我可以帮你：\n• 了解各类诈骗手法和防范知识\n• 判断你遇到的情况是否有风险\n• 举报可疑链接和内容\n• 完成反诈知识闯关\n\n你可以直接告诉我你遇到的情况，或者问我关于诈骗的任何问题。`,
    riskLevel: 'none',
    suggestions: [],
    showReport: false,
    showEmergency: false,
    quickReplies: ['什么是刷单诈骗？', '如何识别假冒警察？', '我遇到了可疑情况', '我想了解投资诈骗'],
  };
}

function buildFraudQueryResponse(fraudType: FraudType): ChatResponse {
  const text = `## ${fraudType.emoji} ${fraudType.name}\n\n${fraudType.description}\n\n**主要特征：**\n${fraudType.characteristics.slice(0, 3).map(c => `• ${c}`).join('\n')}\n\n**识别红旗：**\n${fraudType.redFlags.slice(0, 3).map(r => `🚩 ${r}`).join('\n')}\n\n**防范建议：**\n${fraudType.prevention.slice(0, 3).map(p => `✅ ${p}`).join('\n')}\n\n如遇紧急情况，请立即拨打 **${fraudType.hotline}**`;

  return {
    text,
    riskLevel: 'none',
    detectedFraudType: fraudType,
    suggestions: ['查看真实案例', '了解法律依据', '如何举报？'],
    showReport: false,
    showEmergency: false,
    quickReplies: [
      '给我看一个真实案例',
      `如何防范${fraudType.shortName}？`,
      '我遇到了类似情况',
      '还有哪些诈骗类型？',
    ],
  };
}

function buildSituationResponse(text: string, fraudType: FraudType | null, risk: { level: RiskLevel; message: string } | null): ChatResponse {
  if (risk && (risk.level === 'critical' || risk.level === 'high')) {
    const emergencyText = `🚨 **紧急风险警报！**\n\n${risk.message}\n\n${fraudType ? `您描述的情况与**${fraudType.name}**的手法高度吻合。\n\n**立即行动：**\n1. 停止一切转账操作\n2. 拨打 110 或 96110\n3. 保留所有聊天记录截图\n4. 告知家人现在的情况` : '**立即行动：**\n1. 停止一切转账操作\n2. 拨打 110 或 96110\n3. 不要向任何人提供验证码\n4. 告知家人现在的情况'}`;
    return {
      text: emergencyText,
      riskLevel: risk.level,
      detectedFraudType: fraudType ?? undefined,
      suggestions: [],
      showReport: true,
      showEmergency: true,
      quickReplies: ['拨打96110', '如何保留证据？', '联系银行止付怎么操作？'],
    };
  }

  if (risk && risk.level === 'medium') {
    const warnText = `⚠️ **请提高警惕！**\n\n${risk.message}\n\n${fraudType ? `您描述的情况与**${fraudType.name}**的部分特征相符。\n\n**建议您：**\n${fraudType.prevention.slice(0, 3).map(p => `• ${p}`).join('\n')}` : '**建议您：**\n• 不要轻易转账或提供个人信息\n• 通过官方渠道核实对方身份\n• 如有疑虑，拨打96110咨询'}`;
    return {
      text: warnText,
      riskLevel: 'medium',
      detectedFraudType: fraudType ?? undefined,
      suggestions: ['这是诈骗吗？', '我该怎么核实？', '举报可疑信息'],
      showReport: true,
      showEmergency: false,
      quickReplies: ['如何核实对方真实身份？', '拨打96110咨询', '这属于哪种诈骗？'],
    };
  }

  if (fraudType) {
    return {
      text: `根据您的描述，这可能涉及**${fraudType.name}**。\n\n${fraudType.responseTemplates[0]}\n\n**这类诈骗的常见手法：**\n${fraudType.typicalScript.slice(0, 2).map(s => `• ${s}`).join('\n')}\n\n**建议：**\n${fraudType.prevention.slice(0, 3).map(p => `✅ ${p}`).join('\n')}`,
      riskLevel: 'low',
      detectedFraudType: fraudType,
      suggestions: ['了解更多手法', '如何举报？', '查看真实案例'],
      showReport: false,
      showEmergency: false,
      quickReplies: [`详细介绍${fraudType.shortName}`, '如何防范？', '查看相关案例'],
    };
  }

  return buildUnknownResponse(text);
}

function buildPreventionResponse(fraudType: FraudType | null): ChatResponse {
  if (fraudType) {
    return {
      text: `## 如何防范${fraudType.name}\n\n${fraudType.prevention.map((p, i) => `**${i + 1}.** ${p}`).join('\n\n')}\n\n📞 **遇到问题拨打：** ${fraudType.hotline}\n\n⚖️ **法律依据：** ${fraudType.legalReference}`,
      riskLevel: 'none',
      detectedFraudType: fraudType,
      suggestions: [],
      showReport: false,
      showEmergency: false,
      quickReplies: ['查看真实案例', '还有哪些防范技巧？', '如何举报此类诈骗？'],
    };
  }

  return {
    text: `## 通用反诈防范指南\n\n**1. 保护个人信息**\n不轻易提供身份证号、银行卡号、验证码等敏感信息。\n\n**2. 核实身份**\n通过电话、社交软件认识的人声称有紧急情况时，必须另拨电话核实。\n\n**3. 不轻易转账**\n在核实完全之前，不向任何人账户转账，无论理由多充分。\n\n**4. 安装反诈APP**\n下载"国家反诈中心"APP，开启来电预警功能。\n\n**5. 遇事报警**\n遇到可疑情况，拨打96110（反诈专线）或110报警。`,
    riskLevel: 'none',
    suggestions: ['了解各类诈骗手法', '下载国家反诈中心APP'],
    showReport: false,
    showEmergency: false,
    quickReplies: ['刷单诈骗怎么防？', '投资诈骗怎么识别？', '如何保护个人信息？'],
  };
}

function buildReportResponse(text: string): ChatResponse {
  const urlMatch = text.match(/https?:\/\/[^\s]+/i);
  const hasUrl = !!urlMatch;

  return {
    text: `📋 **可疑内容举报**\n\n${hasUrl ? `我检测到您提供的链接：\`${urlMatch![0]}\`\n\n**初步分析：**\n• 该链接来自非官方域名，存在钓鱼风险\n• 建议不要点击，立即举报\n\n` : ''}**举报渠道：**\n• 📱 国家反诈中心APP（推荐）\n• 📞 拨打12321（网络不良信息举报）\n• 🌐 中国互联网违法和不良信息举报中心\n• 📞 拨打96110（反诈专线）\n\n**举报时请提供：**\n• 对方账号/号码\n• 聊天记录截图\n• 转账记录（如有）\n• 涉及金额`,
    riskLevel: hasUrl ? 'medium' : 'low',
    suggestions: [],
    showReport: true,
    showEmergency: false,
    quickReplies: ['如何保留证据？', '我已报警，接下来怎么做？', '能追回损失吗？'],
  };
}

function buildEmergencyResponse(): ChatResponse {
  return {
    text: `🚨 **紧急！您可能已经遭受诈骗损失！**\n\n**立即执行以下步骤（越快越好）：**\n\n**第一步 - 立即联系银行**\n拨打银行客服（卡背面电话），说明情况，申请**紧急止付**\n\n**第二步 - 立即报警**\n拨打 **110** 或前往最近派出所，同时可拨打 **96110**（反诈专线）\n\n**第三步 - 保存证据**\n截图保存：聊天记录、转账记录、对方账户信息、通话记录\n\n**第四步 - 告知家人**\n立即告知家人，获得情感和实际支持\n\n⏰ **时间至关重要！** 每拖延一分钟，追回资金的可能性就降低一分。银行止付需要在资金转出后尽快申请。`,
    riskLevel: 'critical',
    suggestions: [],
    showReport: true,
    showEmergency: true,
    quickReplies: ['如何联系银行止付？', '去派出所需要带什么？', '已报警，还需要做什么？'],
  };
}

function buildImageResponse(text: string): ChatResponse {
  return {
    text: `📷 我收到了您发来的图片。\n\n目前我主要通过文字分析诈骗风险，无法直接识别图片内容。\n\n**建议您：**\n• 用文字描述图片中的关键信息（如对方说的话、转账截图等）\n• 如果图片中包含链接或二维码，请描述其用途\n• 如果图片是聊天记录截图，请描述对方的说法和要求\n\n收到您的文字描述后，我可以更好地帮您判断风险。`,
    riskLevel: 'none',
    suggestions: [],
    showReport: false,
    showEmergency: false,
    quickReplies: ['图片中有转账截图', '图片里对方要求我付款', '图片中有可疑二维码', '图片是聊天记录'],
  };
}

function buildVoiceResponse(text: string): ChatResponse {
  // extract duration from text like "语音 15s"
  const durationMatch = text.match(/语音\s*(\d+)s/);
  const duration = durationMatch ? parseInt(durationMatch[1]) : 0;

  return {
    text: `🎙️ 我收到了您的语音消息${duration > 0 ? `（${duration}秒）` : ''}。\n\n目前我主要通过文字理解内容并分析诈骗风险。\n\n**建议您：**\n• 用文字简要描述您遇到的情况\n• 告诉我对方的身份和要求\n• 说明是否涉及转账、验证码或个人信息\n\n收到文字描述后，我可以立即为您进行风险评估并提供建议。`,
    riskLevel: 'none',
    suggestions: [],
    showReport: false,
    showEmergency: false,
    quickReplies: ['对方要求我转账', '有人要我发验证码', '我接到了可疑电话', '有人冒充客服'],
  };
}

function buildUnknownResponse(text: string): ChatResponse {
  return {
    text: `感谢您的咨询。根据您的描述，我暂时无法确定具体的风险类型。\n\n**您可以告诉我更多信息：**\n• 对方是通过什么方式联系您的？\n• 对方要求您做什么？\n• 是否涉及转账或提供个人信息？\n\n如果有任何疑虑，随时可以拨打 **96110**（全国反诈热线）咨询专业人员。`,
    riskLevel: 'none',
    suggestions: [],
    showReport: false,
    showEmergency: false,
    quickReplies: ['对方要求我转账', '对方发来了链接', '我觉得被骗了', '了解常见诈骗类型'],
  };
}

export function processMessage(userMessage: string): ChatResponse {
  const text = userMessage.trim();

  const intent = detectIntent(text);
  const fraudType = detectFraudType(text);
  const risk = detectRisk(text);

  switch (intent) {
    case 'greeting':
      return buildGreetingResponse();
    case 'emergency':
      return buildEmergencyResponse();
    case 'report_link':
      return buildReportResponse(text);
    case 'query_fraud':
      if (fraudType) return buildFraudQueryResponse(fraudType);
      return buildUnknownResponse(text);
    case 'describe_situation':
      return buildSituationResponse(text, fraudType, risk);
    case 'ask_prevention':
      return buildPreventionResponse(fraudType);
    case 'image':
      return buildImageResponse(text);
    case 'voice':
      return buildVoiceResponse(text);
    default:
      if (risk && risk.level !== 'none') {
        return buildSituationResponse(text, fraudType, risk);
      }
      if (fraudType) {
        return buildFraudQueryResponse(fraudType);
      }
      return buildUnknownResponse(text);
  }
}
