import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Images, Trash2, ArrowRight, AlertTriangle, CheckCircle, X } from 'lucide-react';
import api, { endpoints } from '@/shared/services/apiService';
import { useVisionCtx } from './VisionLayout';

interface ScreenshotItem {
  id: string;
  filename: string;
  filepath: string;
  predicted_class: number;
  predicted_label: string;
  confidence: number;
  inference_time_ms: number;
  expert_judgment: string;
  created_at: string;
}

export default function VisionHistory() {
  const [items, setItems] = useState<ScreenshotItem[]>([]);
  const [selected, setSelected] = useState<ScreenshotItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const navigate = useNavigate();
  const { userId } = useVisionCtx();

  const load = () => {
    setLoading(true);
    api.get(endpoints.vision.screenshots, { params: { user_id: userId } }).then(r => {
      const data = r.data;
      if (data?.items) {
        setItems(data.items);
      }
    }).catch((e) => {
      console.error('加载截图失败:', e);
    }).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [userId]);

  const clearAll = async () => {
    if (!window.confirm('确定要清空全部截图吗？此操作不可恢复。')) return;
    setClearing(true);
    try {
      const r = await api.delete(endpoints.vision.screenshots, { params: { user_id: userId } });
      console.log('清空结果:', r.data);
      setItems([]);
      navigate('/vision/demo');
    } catch (e: any) {
      console.error('清空失败:', e);
      alert('清空失败: ' + (e.message || '未知错误'));
    } finally {
      setClearing(false);
    }
  };

  const imgUrl = (item: ScreenshotItem) => `/uploads/${item.filepath}`;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        <div className="animate-spin w-6 h-6 border-2 border-violet-500 border-t-transparent rounded-full mr-2" />
        加载中...
      </div>
    );
  }

  return (
    <div className="p-4 h-full flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold flex items-center gap-2">
          <Images className="w-5 h-5 text-violet-400" /> 截图回看
        </h1>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-400">({items.length}/20)</span>
          {items.length > 0 && (
            <>
              <button
                onClick={clearAll}
                disabled={clearing}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm bg-red-900/30 text-red-400 hover:bg-red-900/50 transition-colors disabled:opacity-50"
              >
                {clearing ? (
                  <><div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" /> 清空中...</>
                ) : (
                  <><Trash2 className="w-3.5 h-3.5" /> 清空重采</>
                )}
              </button>
              <button
                onClick={() => navigate('/vision/expert')}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm bg-violet-600 hover:bg-violet-500 transition-colors"
              >
                进入评分 <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-gray-500 gap-3">
          <Images className="w-12 h-12 opacity-30" />
          <p>暂无截图，请先去实时推理页面采集</p>
          <button
            onClick={() => navigate('/vision/demo')}
            className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm"
          >
            前往采集
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {items.map(item => (
              <div
                key={item.id}
                onClick={() => setSelected(item)}
                className="group relative bg-gray-800 rounded-lg overflow-hidden border border-gray-700 hover:border-violet-500 cursor-pointer transition-all hover:-translate-y-0.5"
              >
                <img
                  src={imgUrl(item)}
                  alt={item.filename}
                  className="w-full aspect-[4/3] object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
                />
                <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium"
                  style={{ background: item.predicted_class === 1 ? 'rgba(239,68,68,0.85)' : 'rgba(34,197,94,0.85)' }}
                >
                  {item.predicted_class === 1 ? <AlertTriangle className="w-2.5 h-2.5" /> : <CheckCircle className="w-2.5 h-2.5" />}
                  {item.predicted_label}
                </div>
                <div className="p-2">
                  <div className="text-xs text-gray-400 truncate">{item.filename}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5">
                    {(item.confidence * 100).toFixed(1)}% · {item.inference_time_ms.toFixed(0)}ms
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 详情 Dialog */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-gray-800 rounded-xl border border-gray-700 max-w-2xl w-full max-h-[90vh] overflow-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h3 className="font-semibold">截图详情</h3>
              <button onClick={() => setSelected(null)} className="p-1 rounded hover:bg-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <img src={imgUrl(selected)} alt={selected.filename} className="w-full rounded-lg" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="bg-gray-900 rounded-lg p-3">
                  <span className="text-gray-500">预测类别</span>
                  <span className={`ml-2 font-medium ${selected.predicted_class === 1 ? 'text-red-400' : 'text-green-400'}`}>
                    {selected.predicted_label}
                  </span>
                </div>
                <div className="bg-gray-900 rounded-lg p-3">
                  <span className="text-gray-500">置信度</span>
                  <span className="ml-2 font-mono text-violet-300">{(selected.confidence * 100).toFixed(1)}%</span>
                </div>
                <div className="bg-gray-900 rounded-lg p-3">
                  <span className="text-gray-500">推理耗时</span>
                  <span className="ml-2 font-mono">{selected.inference_time_ms.toFixed(0)}ms</span>
                </div>
                <div className="bg-gray-900 rounded-lg p-3">
                  <span className="text-gray-500">采集时间</span>
                  <span className="ml-2">{selected.created_at}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
