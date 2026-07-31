import { useEffect, useState, useCallback } from 'react';
import { Gavel, CheckCircle, XCircle, Download } from 'lucide-react';
import api, { endpoints } from '@/shared/services/apiService';
import { useVisionCtx } from './VisionLayout';

interface Item {
  id: string; filename: string; filepath: string;
  predicted_class: number; predicted_label: string;
  confidence: number; inference_time_ms: number;
  expert_judgment: string; created_at: string;
}

export default function VisionExpert() {
  const [items, setItems] = useState<Item[]>([]);
  const [idx, setIdx] = useState(0);
  const [judgments, setJudgments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const { userId } = useVisionCtx();

  useEffect(() => {
    api.get(endpoints.vision.screenshots, { params: { user_id: userId } }).then(r => {
      const data = r.data?.items || [];
      setItems(data);
      const j: Record<string, string> = {};
      data.forEach((it: Item) => { if (it.expert_judgment) j[it.id] = it.expert_judgment; });
      setJudgments(j);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIdx(i => Math.min(i + 1, items.length - 1));
      if (e.key === 'ArrowLeft') setIdx(i => Math.max(i - 1, 0));
      if (e.key === 'Enter' || e.key === '1') judge('correct');
      if (e.key === 'Backspace' || e.key === '2') judge('incorrect');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [judgments, items.length]);

  const judge = useCallback(async (j: string) => {
    const item = items[idx]; if (!item) return;
    setJudgments(prev => ({ ...prev, [item.id]: j }));
    try { await api.put(endpoints.vision.expertScore(item.id), { judgment: j }); } catch {}
    if (idx < items.length - 1) setTimeout(() => setIdx(i => i + 1), 150);
  }, [idx, items]);

  const correct = Object.values(judgments).filter(v => v === 'correct').length;
  const incorrect = Object.values(judgments).filter(v => v === 'incorrect').length;
  const score = Math.min(correct * 1.75, 35);
  const pct = items.length ? ((idx + 1) / items.length * 100) : 0;

  const exportResult = async () => {
    const res = await api.get(endpoints.vision.expertSummary, { params: { user_id: userId } });
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'expert_summary.json'; a.click();
  };

  if (loading) return <div className="flex items-center justify-center h-full text-gray-500">加载中...</div>;

  const cur = items[idx];

  return (
    <div className="p-4 h-full flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold flex items-center gap-2"><Gavel className="w-5 h-5 text-violet-400" /> 专家评分（人脸安全检测）</h1>
        <button onClick={exportResult} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-gray-700 hover:bg-gray-600"><Download className="w-3.5 h-3.5" /> 导出报告</button>
      </div>
      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-gray-500">暂无截图</div>
      ) : (
        <div className="flex-1 flex gap-4 min-h-0">
          <div className="flex-1 flex items-center justify-center bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
            {cur && <img src={`/uploads/${cur.filepath}`} alt={cur.filename} className="max-w-full max-h-full object-contain" />}
          </div>
          <div className="w-64 shrink-0 flex flex-col gap-3 overflow-auto">
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
              <div className="text-2xl font-bold">№ {idx + 1}<span className="text-base text-gray-500">/{items.length}</span></div>
              {cur && <div className="mt-2 space-y-1 text-xs text-gray-400">
                <div>判定: <span className={cur.predicted_class === 1 ? 'text-green-400' : cur.predicted_class === 2 ? 'text-red-400' : 'text-yellow-400'}>{cur.predicted_label}</span></div>
                <div>置信: {(cur.confidence * 100).toFixed(1)}% · 耗时: {cur.inference_time_ms.toFixed(0)}ms</div>
                <div>人脸数: {(cur as any).face_count ?? '—'}</div>
              </div>}
            </div>
            <p className="text-xs text-gray-500 px-1">
              评委判定人脸检测结果是否正确（人脸数/框/安全状态是否准确）
            </p>
            <button onClick={() => judge('correct')} className="flex items-center justify-center gap-2 py-3 rounded-lg bg-green-600 hover:bg-green-500 font-medium transition-colors"><CheckCircle className="w-5 h-5" /> ✅ 判定正确</button>
            <button onClick={() => judge('incorrect')} className="flex items-center justify-center gap-2 py-3 rounded-lg bg-red-600 hover:bg-red-500 font-medium transition-colors"><XCircle className="w-5 h-5" /> ❌ 判定错误</button>
            <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-2">
              <div className="text-xs text-gray-400">进度</div>
              <div className="h-2 bg-gray-700 rounded-full overflow-hidden"><div className="h-full bg-violet-500 rounded-full transition-all" style={{ width: `${pct}%` }} /></div>
              <div className="flex justify-between text-xs text-gray-400">
                <span>正确: {correct}</span><span>错误: {incorrect}</span>
              </div>
              <div className="text-center text-lg font-bold text-violet-300">{score.toFixed(2)}<span className="text-sm text-gray-500">/35.00</span></div>
            </div>
            <div className="flex-1 overflow-auto space-y-1">
              {items.map((it, i) => (
                <div key={it.id} onClick={() => setIdx(i)}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                    i === idx ? 'bg-violet-600/30 text-violet-200 ring-1 ring-violet-500' :
                    judgments[it.id] === 'correct' ? 'bg-green-900/20 text-green-400' :
                    judgments[it.id] === 'incorrect' ? 'bg-red-900/20 text-red-400' : 'text-gray-500 hover:bg-gray-800'
                  }`}>
                  <span className="w-6 text-center">#{i + 1}</span>
                  <span className="truncate flex-1">{it.predicted_label}</span>
                  <span>{judgments[it.id] === 'correct' ? '✓' : judgments[it.id] === 'incorrect' ? '✗' : '·'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
