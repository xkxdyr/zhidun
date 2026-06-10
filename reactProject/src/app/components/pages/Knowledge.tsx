import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield, ChevronRight, AlertTriangle, CheckCircle,
  Scale, Phone, BookOpen, ChevronDown, ChevronUp, ArrowLeft,
  Search,
} from 'lucide-react';
import { fetchFraudTypes, FraudType } from '../../data/knowledgeBase';
import { useAppStore } from '../../store/appStore';
import { api, endpoints } from '../../../shared/services/apiService';

function RiskBadge({ level }: { level: string }) {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    critical: { label: '极高风险', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
    high: { label: '高风险', color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
    medium: { label: '中风险', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  };
  const info = map[level] || map['medium'];
  return (
    <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold"
      style={{ background: info.bg, color: info.color, border: `1px solid ${info.color}30` }}>
      {info.label}
    </span>
  );
}

function FraudDetail({ fraud, onClose }: { fraud: FraudType; onClose: () => void }) {
  const [openSection, setOpenSection] = useState<string | null>('characteristics');
  const { state, refreshProfile } = useAppStore();
  const viewedRef = useRef(false);

  useEffect(() => {
    if (viewedRef.current) return;
    (async () => {
      if (!state.userId) return;
      try {
        await api.post(endpoints.interaction.knowledgeView(state.userId), {
          fraud_type_id: fraud.id,
        });
        await refreshProfile();
      } catch {
        // 离线兜底
      }
      viewedRef.current = true;
    })();
  }, [fraud.id, state.userId, refreshProfile]);

  const sections = [
    {
      id: 'characteristics', label: '主要特征', icon: BookOpen, color: 'var(--primary)',
      content: (
        <ul className="space-y-2">
          {fraud.characteristics.map((c, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <div className="w-1.5 h-1.5 rounded-full mt-2 flex-shrink-0" style={{ background: 'var(--primary)' }} />
              <span className="text-sm leading-relaxed" style={{ color: 'var(--foreground)' }}>{c}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'script', label: '典型话术', icon: AlertTriangle, color: '#f59e0b',
      content: (
        <div className="space-y-2">
          {fraud.typicalScript.map((s, i) => (
            <div key={i} className="px-3.5 py-3 rounded-xl text-sm leading-relaxed italic"
              style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)', color: 'var(--foreground)' }}>
              {s}
            </div>
          ))}
        </div>
      ),
    },
    {
      id: 'redflags', label: '识别红旗', icon: AlertTriangle, color: '#ef4444',
      content: (
        <ul className="space-y-2">
          {fraud.redFlags.map((r, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="text-base flex-shrink-0">🚩</span>
              <span className="text-sm leading-relaxed" style={{ color: 'var(--foreground)' }}>{r}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'prevention', label: '防范建议', icon: CheckCircle, color: '#10b981',
      content: (
        <ul className="space-y-2">
          {fraud.prevention.map((p, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <CheckCircle size={14} className="mt-0.5 flex-shrink-0" style={{ color: '#10b981' }} />
              <span className="text-sm leading-relaxed" style={{ color: 'var(--foreground)' }}>{p}</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'cases', label: `真实案例（${fraud.cases.length}）`, icon: Scale, color: '#8b5cf6',
      content: (
        <div className="space-y-3">
          {fraud.cases.map((c, i) => (
            <div key={i} className="p-4 rounded-xl" style={{ background: 'rgba(139,92,246,0.06)', border: '1px solid rgba(139,92,246,0.2)' }}>
              <div className="font-semibold text-sm mb-1.5" style={{ color: 'var(--foreground)' }}>{c.title}</div>
              <p className="text-xs leading-relaxed mb-2 opacity-70" style={{ color: 'var(--muted-foreground)' }}>{c.summary}</p>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}>
                损失金额：{c.loss}
              </span>
            </div>
          ))}
        </div>
      ),
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
      className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 px-4 md:px-6 py-4 md:py-5" style={{ background: fraud.bgColor, borderBottom: `1px solid ${fraud.color}30` }}>
        <button onClick={onClose} className="flex items-center gap-1.5 text-xs font-medium mb-3 hover:opacity-70"
          style={{ color: 'var(--muted-foreground)' }}>
          <ArrowLeft size={13} /> 返回列表
        </button>
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl flex-shrink-0 shadow-sm"
            style={{ background: `${fraud.color}20` }}>
            {fraud.emoji}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold" style={{ color: 'var(--foreground)' }}>{fraud.name}</h2>
              <RiskBadge level={fraud.riskLevel} />
            </div>
            <p className="text-xs opacity-60 leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>{fraud.description}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 px-3 py-2.5 rounded-xl"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <Phone size={12} style={{ color: '#ef4444' }} />
          <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>遇到问题拨打：</span>
          <a href={`tel:${fraud.hotline.split('（')[0]}`}
            className="text-sm font-extrabold tracking-wide" style={{ color: '#ef4444', fontFamily: '"Rajdhani", monospace' }}>
            {fraud.hotline}
          </a>
        </div>
      </div>

      {/* Accordion */}
      <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-2">
        {sections.map(section => (
          <div key={section.id} className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)', background: 'var(--card)' }}>
            <button onClick={() => setOpenSection(openSection === section.id ? null : section.id)}
              className="w-full flex items-center justify-between px-4 py-3.5 transition-all hover:opacity-70">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${section.color}14` }}>
                  <section.icon size={13} style={{ color: section.color }} />
                </div>
                <span className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>{section.label}</span>
              </div>
              {openSection === section.id
                ? <ChevronUp size={14} style={{ color: 'var(--muted-foreground)' }} />
                : <ChevronDown size={14} style={{ color: 'var(--muted-foreground)' }} />}
            </button>
            <AnimatePresence>
              {openSection === section.id && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                  <div className="px-4 pb-4" style={{ borderTop: '1px solid var(--border)' }}>
                    <div className="pt-3">{section.content}</div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}

        <div className="rounded-xl px-4 py-3 flex items-start gap-3"
          style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <Scale size={14} className="mt-0.5 flex-shrink-0" style={{ color: '#6366f1' }} />
          <div>
            <div className="text-xs font-semibold mb-1" style={{ color: '#6366f1' }}>法律依据</div>
            <div className="text-xs leading-relaxed opacity-70" style={{ color: 'var(--muted-foreground)' }}>
              {fraud.legalReference}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function Knowledge() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('type'));
  const [search, setSearch] = useState('');
  const [fraudTypes, setFraudTypes] = useState<FraudType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFraudTypes().then(data => {
      setFraudTypes(data);
      setLoading(false);
    });
  }, []);

  const filtered = fraudTypes.filter(
    ft => ft.name.includes(search) || ft.shortName.includes(search) || ft.keywords.some(k => k.includes(search))
  );

  const selected = selectedId ? fraudTypes.find(f => f.id === selectedId) : null;

  function selectFraud(id: string) {
    setSelectedId(id);
    setSearchParams({ type: id });
  }

  function clearSelection() {
    setSelectedId(null);
    setSearchParams({});
  }

  return (
    <div className="h-full flex flex-col md:flex-row" style={{ background: 'var(--background)' }}>
      {/* Sidebar - list panel */}
      <div className={`
        ${selected ? 'hidden md:flex' : 'flex'}
        w-full md:w-72 lg:w-80 flex-shrink-0 flex-col h-full md:border-r border-border
      `}>
        <div className="p-4 border-b border-border">
          <h1 className="text-lg font-extrabold mb-3 tracking-tight" style={{ color: 'var(--foreground)' }}>反诈知识库</h1>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted-foreground)' }} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索诈骗类型..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl outline-none text-sm"
              style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map(ft => (
            <button key={ft.id} onClick={() => selectFraud(ft.id)}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition-all duration-200 hover:opacity-70"
              style={{
                background: selectedId === ft.id ? ft.bgColor : 'transparent',
                border: selectedId === ft.id ? `1px solid ${ft.color}30` : '1px solid transparent',
              }}>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 shadow-sm"
                style={{ background: ft.bgColor }}>{ft.emoji}</div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold mb-1" style={{ color: 'var(--foreground)' }}>{ft.shortName}</div>
                <RiskBadge level={ft.riskLevel} />
              </div>
              <ChevronRight size={14} style={{ color: 'var(--muted-foreground)' }} />
            </button>
          ))}
        </div>
        <div className="px-4 py-3 border-t border-border text-[11px] opacity-40" style={{ color: 'var(--muted-foreground)' }}>
          共 {fraudTypes.length} 种诈骗类型 · 持续更新
        </div>
      </div>

      {/* Detail panel */}
      <div className={`${selected ? 'flex' : 'hidden md:flex'} flex-1 overflow-hidden`}>
        <AnimatePresence mode="wait">
          {selected ? (
            <FraudDetail key={selected.id} fraud={selected} onClose={clearSelection} />
          ) : (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="h-full w-full flex flex-col items-center justify-center gap-3">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center"
                style={{ background: 'var(--muted)' }}>
                <Shield size={32} style={{ color: 'var(--border)' }} />
              </div>
              <div className="text-sm font-medium opacity-40" style={{ color: 'var(--muted-foreground)' }}>选择左侧诈骗类型</div>
              <div className="text-xs opacity-30" style={{ color: 'var(--muted-foreground)' }}>了解详细手法、识别方法和防范建议</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
