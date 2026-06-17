import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Flag, Link, FileText, Phone, CheckCircle,
  AlertTriangle, ExternalLink, Copy, Check,
} from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

type ReportType = 'url' | 'content' | 'account' | 'call';
type RiskResult = 'safe' | 'suspicious' | 'dangerous' | null;

const URL_BLACKLIST_PATTERNS = [
  /bit\.ly|tinyurl|t\.cn/i,
  /login.*verify|verify.*login/i,
  /\d{4,}\.\w{2,}/,
  /account.*freeze|freeze.*account/i,
  /click.*claim|claim.*prize/i,
  /bank.*update|update.*bank/i,
];

const CONTENT_RISK_KEYWORDS = [
  '安全账户', '配合调查', '公检法', '涉嫌洗钱', '保证金', '解冻金',
  '高额返利', '稳赚不赔', '内部消息', '私下交易', '免费领取',
  '链接点击', '验证码', '转账', '汇款', '充值',
];

function analyzeUrl(url: string): { risk: RiskResult; reason: string } {
  if (!url) return { risk: null, reason: '' };

  try {
    const parsed = new URL(url.startsWith('http') ? url : `http://${url}`);
    const hostname = parsed.hostname;

    for (const pattern of URL_BLACKLIST_PATTERNS) {
      if (pattern.test(url)) {
        return { risk: 'dangerous', reason: '该链接包含已知高风险特征（短链接/关键词匹配）' };
      }
    }

    const officialDomains = ['gov.cn', 'police.com.cn', 'court.gov.cn', 'procuratorate.gov.cn'];
    if (officialDomains.some(d => hostname.endsWith(d))) {
      return { risk: 'safe', reason: '该链接来自政府官方域名' };
    }

    if (/\d+\.\d+\.\d+\.\d+/.test(hostname)) {
      return { risk: 'dangerous', reason: 'IP地址直接访问链接，高度可疑' };
    }

    const ipLikeSubdomain = hostname.split('.').some(part => /^\d+$/.test(part) && parseInt(part) > 100);
    if (ipLikeSubdomain) {
      return { risk: 'suspicious', reason: '域名结构异常，存在钓鱼风险' };
    }

    return { risk: 'suspicious', reason: '无法确认该链接的安全性，建议谨慎' };
  } catch {
    return { risk: 'suspicious', reason: '链接格式异常，可能存在风险' };
  }
}

function analyzeContent(content: string): { risk: RiskResult; matches: string[] } {
  if (!content) return { risk: null, matches: [] };
  const matches = CONTENT_RISK_KEYWORDS.filter(kw => content.includes(kw));
  if (matches.length >= 3) return { risk: 'dangerous', matches };
  if (matches.length >= 1) return { risk: 'suspicious', matches };
  return { risk: 'safe', matches: [] };
}

function RiskResultCard({ risk, reason }: { risk: RiskResult; reason: string }) {
  if (!risk) return null;
  const map = {
    safe: { icon: CheckCircle, color: '#10b981', bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.25)', label: '初步判断安全' },
    suspicious: { icon: AlertTriangle, color: 'var(--accent)', bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.25)', label: '存在可疑特征' },
    dangerous: { icon: Flag, color: '#ef4444', bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.25)', label: '高风险！建议举报' },
  };
  const info = map[risk];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl px-4 py-4 flex items-start gap-3"
      style={{ background: info.bg, border: `1px solid ${info.border}` }}
    >
      <info.icon size={18} style={{ color: info.color, flexShrink: 0, marginTop: 2 }} />
      <div>
        <div style={{ fontWeight: 600, fontSize: '0.88rem', color: info.color, marginBottom: 4 }}>{info.label}</div>
        <div style={{ fontSize: '0.83rem', color: 'var(--foreground)', lineHeight: 1.6 }}>{reason}</div>
      </div>
    </motion.div>
  );
}

const REPORT_CHANNELS = [
  {
    name: '国家反诈中心APP',
    desc: '官方举报渠道，可直接上报可疑链接、账号、电话',
    url: 'https://www.gjfz.gov.cn',
    icon: '📱',
  },
  {
    name: '12321网络不良信息举报',
    desc: '中央网信办举报中心，受理违法有害信息',
    url: 'https://www.12321.cn',
    icon: '🌐',
  },
  {
    name: '96110反诈热线',
    desc: '全天候反诈咨询与举报热线，可语音举报',
    url: 'tel:96110',
    icon: '📞',
  },
  {
    name: '110报警',
    desc: '遭受诈骗损失或正在被骗，立即拨打报警',
    url: 'tel:110',
    icon: '🚨',
  },
];

export default function Report() {
  const [reportType, setReportType] = useState<ReportType>('url');
  const [urlInput, setUrlInput] = useState('');
  const [contentInput, setContentInput] = useState('');
  const [accountInput, setAccountInput] = useState('');
  const [callInput, setCallInput] = useState('');
  const [urlResult, setUrlResult] = useState<{ risk: RiskResult; reason: string } | null>(null);
  const [contentResult, setContentResult] = useState<{ risk: RiskResult; matches: string[] } | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);
  const { state, refreshProfile } = useAppStore();

  function analyzeNow() {
    if (reportType === 'url' && urlInput) {
      // 调用后端 API
      api.post(endpoints.detect.link, { url: urlInput })
        .then(res => {
          const data = res.data;
          const riskMap: Record<string, RiskResult> = {
            critical: 'dangerous',
            dangerous: 'dangerous',
            high: 'dangerous',
            medium: 'suspicious',
            suspicious: 'suspicious',
            low: 'safe',
            safe: 'safe',
          };
          const risk = riskMap[data.risk_level] || 'suspicious';
          const reasons = data.reasons?.join('；') || data.suggestions?.[0] || '检测完成';
          setUrlResult({ risk, reason: reasons });
        })
        .catch(() => {
          // 降级到前端本地检测
          setUrlResult(analyzeUrl(urlInput));
        });
    } else if (reportType === 'content' && contentInput) {
      // 调用后端 API
      api.post(endpoints.detect.content, { content: contentInput })
        .then(res => {
          const data = res.data;
          const riskMap: Record<string, RiskResult> = {
            critical: 'dangerous',
            high: 'dangerous',
            medium: 'suspicious',
            low: 'safe',
            safe: 'safe',
          };
          const risk = riskMap[data.risk_level] || 'safe';
          const matches = data.matched_keywords || [];
          setContentResult({ risk, matches });
        })
        .catch(() => {
          // 降级到前端本地检测
          setContentResult(analyzeContent(contentInput));
        });
    }
  }

  async function submitReport() {
    if (!state.userId) return;
    try {
      await api.post(endpoints.interaction.report(state.userId), {
        type: reportType,
        content: urlInput || contentInput || accountInput || callInput || '',
        url: reportType === 'url' ? urlInput : undefined,
        contact: reportType === 'call' ? callInput : undefined,
      });
      await refreshProfile();
    } catch {
      // 离线兜底
    }
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 3000);
  }

  function copyHotline(text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const tabItems: Array<{ id: ReportType; icon: typeof Link; label: string }> = [
    { id: 'url', icon: Link, label: '可疑链接' },
    { id: 'content', icon: FileText, label: '可疑内容' },
    { id: 'account', icon: Flag, label: '可疑账号' },
    { id: 'call', icon: Phone, label: '诈骗来电' },
  ];

  return (
    <div className="h-full overflow-y-auto" style={{ background: 'var(--background)' }}>
      <div className="max-w-2xl mx-auto px-4 md:px-6 py-5 md:py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Flag size={20} style={{ color: '#ef4444' }} />
            <h1 style={{ fontWeight: 700, fontSize: '1.3rem', color: 'var(--foreground)' }}>一键举报</h1>
          </div>
          <p style={{ color: 'var(--muted-foreground)', fontSize: '0.85rem' }}>
            发现可疑内容？提交举报，系统将进行初步风险研判并引导你到官方渠道完成举报。
          </p>
        </div>

        {/* Type tabs */}
        <div className="flex gap-1 p-1 rounded-xl mb-6" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
          {tabItems.map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                setReportType(tab.id);
                setUrlResult(null);
                setContentResult(null);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all"
              style={{
                background: reportType === tab.id ? 'var(--primary)' : 'transparent',
                color: reportType === tab.id ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
              }}
            >
              <tab.icon size={13} />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Form */}
        <div className="rounded-xl p-6 mb-4" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
          <AnimatePresence mode="wait">
            {reportType === 'url' && (
              <motion.div key="url" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--foreground)' }}>
                  可疑链接 URL
                </label>
                <div className="flex gap-2 mt-2">
                  <input
                    value={urlInput}
                    onChange={e => setUrlInput(e.target.value)}
                    placeholder="粘贴可疑链接，如 https://..."
                    className="flex-1 px-3 py-2.5 rounded-lg outline-none text-sm"
                    style={{
                      background: 'var(--input-background)',
                      border: '1px solid var(--border)',
                      color: 'var(--foreground)',
                    }}
                  />
                  <button
                    onClick={analyzeNow}
                    disabled={!urlInput}
                    className="px-4 py-2.5 rounded-lg text-sm font-medium transition-all"
                    style={{
                      background: urlInput ? 'var(--primary)' : 'var(--muted)',
                      color: urlInput ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                    }}
                  >
                    分析
                  </button>
                </div>
                {urlResult && (
                  <div className="mt-3">
                    <RiskResultCard risk={urlResult.risk} reason={urlResult.reason} />
                  </div>
                )}
              </motion.div>
            )}

            {reportType === 'content' && (
              <motion.div key="content" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--foreground)' }}>
                  可疑内容（聊天记录/短信/通知等）
                </label>
                <textarea
                  value={contentInput}
                  onChange={e => setContentInput(e.target.value)}
                  placeholder="粘贴可疑内容文本…"
                  rows={5}
                  className="w-full mt-2 px-3 py-2.5 rounded-lg outline-none text-sm resize-none"
                  style={{
                    background: 'var(--input-background)',
                    border: '1px solid var(--border)',
                    color: 'var(--foreground)',
                    lineHeight: 1.6,
                  }}
                />
                {contentInput && (
                  <button
                    onClick={analyzeNow}
                    className="mt-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
                    style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                  >
                    风险研判
                  </button>
                )}
                {contentResult && (
                  <div className="mt-3">
                    <RiskResultCard
                      risk={contentResult.risk}
                      reason={
                        contentResult.matches.length > 0
                          ? `检测到高风险关键词：${contentResult.matches.slice(0, 5).join('、')}`
                          : '未检测到明显风险词汇，但请仍保持警惕'
                      }
                    />
                    {contentResult.matches.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {contentResult.matches.map(m => (
                          <span
                            key={m}
                            className="px-2 py-0.5 rounded text-xs"
                            style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {reportType === 'account' && (
              <motion.div key="account" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--foreground)' }}>
                  可疑账号（QQ号 / 微信号 / 银行账号等）
                </label>
                <input
                  value={accountInput}
                  onChange={e => setAccountInput(e.target.value)}
                  placeholder="输入可疑账号信息…"
                  className="w-full mt-2 px-3 py-2.5 rounded-lg outline-none text-sm"
                  style={{
                    background: 'var(--input-background)',
                    border: '1px solid var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
                <div
                  className="mt-3 px-3 py-2.5 rounded-lg flex items-start gap-2"
                  style={{ background: 'rgba(6,182,212,0.06)', border: '1px solid rgba(6,182,212,0.2)' }}
                >
                  <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--primary)' }} />
                  <p style={{ fontSize: '0.78rem', color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                    账号举报建议通过国家反诈中心APP进行，可实时冻结涉案账户。点击下方"提交举报"获取引导。
                  </p>
                </div>
              </motion.div>
            )}

            {reportType === 'call' && (
              <motion.div key="call" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--foreground)' }}>
                  诈骗来电号码
                </label>
                <input
                  value={callInput}
                  onChange={e => setCallInput(e.target.value)}
                  placeholder="输入诈骗电话号码…"
                  className="w-full mt-2 px-3 py-2.5 rounded-lg outline-none text-sm"
                  style={{
                    background: 'var(--input-background)',
                    border: '1px solid var(--border)',
                    color: 'var(--foreground)',
                  }}
                />
                <div
                  className="mt-3 px-3 py-2.5 rounded-lg"
                  style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}
                >
                  <p style={{ fontSize: '0.78rem', color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
                    可拨打 <strong style={{ color: 'var(--accent)' }}>96110</strong> 举报诈骗电话，或通过国家反诈中心APP直接上报。
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            onClick={submitReport}
            className="w-full mt-4 py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-all hover:opacity-90"
            style={{ background: '#ef4444', color: '#fff' }}
          >
            {submitted ? (
              <>
                <CheckCircle size={15} />
                已记录，正在引导举报渠道
              </>
            ) : (
              <>
                <Flag size={15} />
                提交举报
              </>
            )}
          </button>
        </div>

        {/* Channels */}
        <div>
          <h2 style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--foreground)', marginBottom: 12 }}>
            官方举报渠道
          </h2>
          <div className="space-y-2.5">
            {REPORT_CHANNELS.map(ch => (
              <div
                key={ch.name}
                className="rounded-xl p-4 flex items-center gap-4"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <div className="text-2xl flex-shrink-0">{ch.icon}</div>
                <div className="flex-1 min-w-0">
                  <div style={{ fontWeight: 500, fontSize: '0.88rem', color: 'var(--foreground)', marginBottom: 2 }}>
                    {ch.name}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted-foreground)', lineHeight: 1.4 }}>
                    {ch.desc}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {ch.url.startsWith('tel:') ? (
                    <button
                      onClick={() => copyHotline(ch.url.replace('tel:', ''))}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all hover:opacity-70"
                      style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                      复制
                    </button>
                  ) : (
                    <a
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all hover:opacity-70"
                      style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                    >
                      <ExternalLink size={12} />
                      访问
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
