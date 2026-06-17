import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Gift, Zap, Package, Ticket, Smartphone, Coins,
  ShoppingBag, Clock, ChevronDown, RefreshCw, AlertCircle,
  Check, X, History, Filter, Search,
} from 'lucide-react';
import { useAppStore, PrizeItem, ExchangeRecordItem } from '../../store/appStore';

const categoryMap: Record<string, { label: string; icon: typeof Gift; color: string }> = {
  physical: { label: '实物', icon: Package, color: '#f97316' },
  virtual: { label: '虚拟', icon: Ticket, color: '#8b5cf6' },
  voucher: { label: '兑换券', icon: Gift, color: '#10b981' },
  other: { label: '其他', icon: ShoppingBag, color: '#6366f1' },
};

const statusLabel: Record<string, string> = {
  completed: '已兑换',
  cancelled: '已取消',
};

function EmptyState({ icon: Icon, title, description }: { icon: typeof Gift; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4">
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
        style={{ background: 'var(--muted)' }}
      >
        <Icon size={28} style={{ color: 'var(--muted-foreground)', opacity: 0.5 }} />
      </div>
      <div className="text-sm font-semibold mb-1" style={{ color: 'var(--foreground)' }}>{title}</div>
      <div className="text-xs text-center opacity-50" style={{ color: 'var(--muted-foreground)' }}>{description}</div>
    </div>
  );
}

export default function PrizeExchange() {
  const { state, getPrizes, exchangePrize, getExchangeHistory, refreshProfile } = useAppStore();

  const [prizes, setPrizes] = useState<PrizeItem[]>([]);
  const [history, setHistory] = useState<ExchangeRecordItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [historyPage, setHistoryPage] = useState(1);

  // Exchange dialog
  const [confirmPrize, setConfirmPrize] = useState<PrizeItem | null>(null);
  const [exchanging, setExchanging] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Points animation
  const [prevPoints, setPrevPoints] = useState(state.points);
  const [pointsChanging, setPointsChanging] = useState(false);

  const loadPrizes = useCallback(async () => {
    setLoading(true);
    const data = await getPrizes(selectedCategory);
    setPrizes(data);
    setLoading(false);
  }, [getPrizes, selectedCategory]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    const data = await getExchangeHistory(historyPage, 10);
    setHistory(data.list);
    setHistoryTotal(data.total);
    setHistoryLoading(false);
  }, [getExchangeHistory, historyPage]);

  useEffect(() => {
    loadPrizes();
    loadHistory();
  }, [loadPrizes, loadHistory]);

  // Points change animation
  useEffect(() => {
    if (state.points !== prevPoints) {
      setPointsChanging(true);
      const timer = setTimeout(() => setPointsChanging(false), 800);
      setPrevPoints(state.points);
      return () => clearTimeout(timer);
    }
  }, [state.points]);

  const handleExchange = async () => {
    if (!confirmPrize) return;
    setExchanging(true);
    try {
      const res = await exchangePrize(confirmPrize.id);
      setToast({ message: res.message || `成功兑换 ${confirmPrize.name}！`, type: 'success' });
      setConfirmPrize(null);
      // Reload
      await loadPrizes();
      await loadHistory();
      await refreshProfile();
    } catch (e: any) {
      setToast({ message: e.message || '兑换失败，请稍后重试', type: 'error' });
      setConfirmPrize(null);
    } finally {
      setExchanging(false);
    }
  };

  const filteredPrizes = prizes;

  return (
    <motion.div
      className="max-w-5xl mx-auto px-4 py-6 space-y-6"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: 'var(--foreground)' }}>
            <Gift className="inline mr-2 -mt-1" size={24} style={{ color: 'var(--primary)' }} />
            积分商城
          </h1>
          <p className="text-sm mt-1 opacity-60" style={{ color: 'var(--muted-foreground)' }}>
            用反诈积分兑换心仪奖品
          </p>
        </div>

        {/* Points badge */}
        <motion.div
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl"
          style={{
            background: 'linear-gradient(135deg, rgba(245,158,11,0.12), rgba(239,68,68,0.12))',
            border: '1px solid rgba(245,158,11,0.25)',
          }}
          animate={pointsChanging ? { scale: [1, 1.08, 1] } : {}}
        >
          <Zap size={16} style={{ color: '#f59e0b' }} />
          <span className="text-lg font-extrabold" style={{ color: '#f59e0b' }}>
            {state.points}
          </span>
          <span className="text-xs opacity-60" style={{ color: 'var(--muted-foreground)' }}>
            积分
          </span>
        </motion.div>
      </div>

      {/* Category filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => setSelectedCategory('')}
          className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
            selectedCategory === ''
              ? 'text-white shadow-sm'
              : 'opacity-60 hover:opacity-90'
          }`}
          style={{
            background: selectedCategory === '' ? 'var(--primary)' : 'var(--muted)',
            color: selectedCategory === '' ? '#fff' : 'var(--muted-foreground)',
          }}
        >
          全部
        </button>
        {Object.entries(categoryMap).map(([key, { label, icon: Icon, color }]) => (
          <button
            key={key}
            onClick={() => setSelectedCategory(key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
              selectedCategory === key
                ? 'shadow-sm'
                : 'opacity-60 hover:opacity-90'
            }`}
            style={{
              background: selectedCategory === key ? `${color}20` : 'var(--muted)',
              color: selectedCategory === key ? color : 'var(--muted-foreground)',
              border: selectedCategory === key ? `1px solid ${color}40` : '1px solid transparent',
            }}
          >
            <Icon size={12} />
            {label}
          </button>
        ))}
      </div>

      {/* Prize Grid */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl h-52 animate-pulse"
              style={{ background: 'var(--muted)' }}
            />
          ))}
        </div>
      ) : filteredPrizes.length === 0 ? (
        <EmptyState
          icon={Gift}
          title="暂无奖品"
          description={selectedCategory ? '该分类下暂无奖品，试试其他分类' : '奖品正在筹备中，敬请期待'}
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredPrizes.map((prize) => {
            const cat = categoryMap[prize.category] || categoryMap.other;
            const canExchange = state.points >= prize.points_required
              && prize.status === 'active'
              && (prize.stock === 0 || prize.exchanged_count < prize.stock);

            return (
              <motion.div
                key={prize.id}
                className="rounded-2xl p-4 flex flex-col gap-3 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg relative overflow-hidden"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                whileHover={{ y: -4 }}
              >
                {/* Emoji + Category badge */}
                <div className="flex items-start justify-between">
                  <div className="text-4xl">{prize.emoji || '🎁'}</div>
                  <span
                    className="px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1"
                    style={{ background: `${cat.color}15`, color: cat.color }}
                  >
                    <cat.icon size={10} />
                    {cat.label}
                  </span>
                </div>

                {/* Name & Description */}
                <div>
                  <div className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>
                    {prize.name}
                  </div>
                  <div
                    className="text-[11px] mt-0.5 line-clamp-2"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    {prize.description || '暂无描述'}
                  </div>
                </div>

                {/* Stock info */}
                {prize.stock > 0 && (
                  <div className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                    <Package size={11} />
                    <span>剩余 {Math.max(0, prize.stock - prize.exchanged_count)} / {prize.stock}</span>
                  </div>
                )}

                {/* Points + Action */}
                <div className="flex items-center justify-between mt-auto">
                  <div className="flex items-center gap-1">
                    <Zap size={14} style={{ color: '#f59e0b' }} />
                    <span className="font-bold text-sm" style={{ color: '#f59e0b' }}>
                      {prize.points_required}
                    </span>
                  </div>
                  <button
                    onClick={() => canExchange && setConfirmPrize(prize)}
                    disabled={!canExchange}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed"
                    style={{
                      background: canExchange ? 'var(--primary-gradient)' : 'var(--muted)',
                      color: canExchange ? '#fff' : 'var(--muted-foreground)',
                    }}
                  >
                    {state.points < prize.points_required ? '积分不足' : '立即兑换'}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Exchange History */}
      <div className="rounded-2xl p-5" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <History size={18} style={{ color: 'var(--primary)' }} />
            <span className="font-semibold text-sm" style={{ color: 'var(--foreground)' }}>
              兑换记录
            </span>
            <span className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
              ({historyTotal} 条)
            </span>
          </div>
          {historyTotal > 10 && (
            <button
              onClick={() => setHistoryPage(historyPage + 1)}
              disabled={historyPage * 10 >= historyTotal}
              className="text-xs font-medium disabled:opacity-30"
              style={{ color: 'var(--primary)' }}
            >
              加载更多
            </button>
          )}
        </div>

        {historyLoading && history.length === 0 ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-14 rounded-xl animate-pulse"
                style={{ background: 'var(--muted)' }}
              />
            ))}
          </div>
        ) : history.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="暂无兑换记录"
            description="快去挑选心仪的奖品吧"
          />
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
                style={{ background: 'var(--muted)' }}
              >
                <div className="text-2xl">{item.prize_emoji || '🎁'}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                    {item.prize_name}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] opacity-50" style={{ color: 'var(--muted-foreground)' }}>
                      <Clock size={10} className="inline mr-0.5" />
                      {(() => {
                        try { return new Date(item.created_at).toLocaleString('zh-CN'); } catch { return item.created_at; }
                      })()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs">
                  <Zap size={11} style={{ color: '#f59e0b' }} />
                  <span className="font-semibold" style={{ color: '#f59e0b' }}>-{item.points_spent}</span>
                </div>
                <span
                  className="px-2 py-0.5 rounded-lg text-[10px] font-medium"
                  style={{
                    background: item.status === 'completed' ? 'rgba(16,185,129,0.1)' : 'rgba(156,163,175,0.1)',
                    color: item.status === 'completed' ? '#10b981' : 'var(--muted-foreground)',
                  }}
                >
                  {statusLabel[item.status] || item.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Exchange Confirm Dialog */}
      <AnimatePresence>
        {confirmPrize && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => !exchanging && setConfirmPrize(null)}
            />
            <motion.div
              className="relative rounded-2xl p-6 max-w-sm w-full shadow-2xl"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
            >
              <div className="text-center mb-5">
                <div className="text-5xl mb-3">{confirmPrize.emoji || '🎁'}</div>
                <div className="text-lg font-bold mb-1" style={{ color: 'var(--foreground)' }}>
                  确认兑换
                </div>
                <div className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
                  你将使用积分兑换以下奖品
                </div>
              </div>

              <div
                className="rounded-xl p-4 mb-5 space-y-2"
                style={{ background: 'var(--muted)' }}
              >
                <div className="flex justify-between text-sm">
                  <span style={{ color: 'var(--muted-foreground)' }}>奖品</span>
                  <span className="font-medium" style={{ color: 'var(--foreground)' }}>{confirmPrize.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: 'var(--muted-foreground)' }}>所需积分</span>
                  <span className="font-bold" style={{ color: '#f59e0b' }}>{confirmPrize.points_required}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: 'var(--muted-foreground)' }}>当前积分</span>
                  <span className="font-bold" style={{ color: '#10b981' }}>{state.points}</span>
                </div>
                <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex justify-between text-sm">
                    <span style={{ color: 'var(--muted-foreground)' }}>兑换后剩余</span>
                    <span className="font-bold" style={{ color: state.points >= confirmPrize.points_required ? '#10b981' : '#ef4444' }}>
                      {state.points - confirmPrize.points_required}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmPrize(null)}
                  disabled={exchanging}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-all hover:opacity-80 disabled:opacity-40"
                  style={{ background: 'var(--muted)', color: 'var(--muted-foreground)' }}
                >
                  取消
                </button>
                <button
                  onClick={handleExchange}
                  disabled={exchanging || state.points < confirmPrize.points_required}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:scale-[1.02] disabled:opacity-40 disabled:hover:scale-100"
                  style={{ background: 'var(--primary-gradient)' }}
                >
                  {exchanging ? (
                    <span className="flex items-center justify-center gap-2">
                      <RefreshCw size={14} className="animate-spin" />
                      兑换中...
                    </span>
                  ) : (
                    '确认兑换'
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className="fixed top-20 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl shadow-lg"
            style={{
              background: toast.type === 'success' ? '#10b981' : '#ef4444',
              color: '#fff',
            }}
            initial={{ x: 100, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 100, opacity: 0 }}
            onAnimationComplete={() => {
              setTimeout(() => setToast(null), 2500);
            }}
          >
            {toast.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
            <span className="text-sm font-medium">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
