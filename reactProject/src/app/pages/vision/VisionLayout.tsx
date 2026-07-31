import { useEffect, useState, createContext, useContext, useRef } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router';
import { Camera, Images, Gavel, BarChart3, Cpu, Wifi, WifiOff, UserCheck, Shield } from 'lucide-react';
import api, { endpoints } from '@/shared/services/apiService';
import { useAppStore } from '@/app/store/appStore';

// ── Context ──
interface VisionCtx {
  modelInfo: { model_name: string; labels: string[]; num_classes: number; mock_mode: boolean; has_registered_face?: boolean } | null;
  screenshotCount: number;
  /** 当前用户 ID（登录用户或访客 ID），统一给子页面使用 */
  userId: string;
}
const VisionContext = createContext<VisionCtx>({ modelInfo: null, screenshotCount: 0, userId: 'default' });
export const useVisionCtx = () => useContext(VisionContext);

const NAV_ITEMS = [
  { to: '/vision/demo',    icon: Camera,     label: '实时推理' },
  { to: '/vision/history', icon: Images,     label: '截图回看' },
  { to: '/vision/expert',  icon: Gavel,      label: '专家评分' },
  { to: '/vision/report',  icon: BarChart3,  label: '评估报告' },
];

export default function VisionLayout() {
  const [modelInfo, setModelInfo] = useState<VisionCtx['modelInfo']>(null);
  const [screenshotCount, setScreenshotCount] = useState(0);
  const navigate = useNavigate();

  // ── 当前用户 ID ──
  const { state: appState, setSafeMode } = useAppStore();
  const guestIdRef = useRef('guest_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));
  const userId = appState.userId || guestIdRef.current;
  const safeMode = appState.safeMode;

  useEffect(() => {
    api.get(endpoints.vision.modelInfo, { params: { user_id: userId } }).then(r => setModelInfo(r.data)).catch(() => {});
  }, [userId]);

  useEffect(() => {
    const poll = () => {
      api.get(endpoints.vision.screenshots, { params: { user_id: userId } }).then(r => setScreenshotCount(r.data?.total ?? 0)).catch(() => {});
    };
    poll();
    const t = setInterval(poll, 5000);
    return () => clearInterval(t);
  }, [userId]);

  return (
    <VisionContext.Provider value={{ modelInfo, screenshotCount, userId }}>
      <div className="flex h-screen bg-gray-950 text-gray-100">
        {/* Sidebar */}
        <aside className="w-[220px] bg-gray-900 border-r border-gray-800 flex flex-col shrink-0">
          <div
            className="h-14 flex items-center gap-2 px-4 border-b border-gray-800 cursor-pointer hover:bg-gray-800/50"
            onClick={() => navigate('/')}
          >
            <div className="w-7 h-7 rounded bg-violet-600 flex items-center justify-center text-xs font-bold">AI</div>
            <span className="font-semibold text-sm">视觉竞赛模块</span>
          </div>
          <nav className="flex-1 py-3 px-2 space-y-1">
            {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                    isActive
                      ? 'bg-violet-600/20 text-violet-300 font-medium'
                      : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="px-3 py-3 border-t border-gray-800 space-y-2">
            {/* 安全模式开关 */}
            <button
              onClick={() => setSafeMode(!safeMode)}
              className={`flex items-center justify-center gap-2 w-full py-2 rounded-lg text-sm transition-colors ${
                safeMode
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                  : 'bg-gray-800 hover:bg-gray-700 text-gray-400'
              }`}
            >
              <Shield size={15} strokeWidth={safeMode ? 2.5 : 1.8} />
              {safeMode ? '安全模式 ON' : '安全模式 OFF'}
            </button>
            <button
              onClick={() => navigate('/')}
              className="flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm transition-colors"
            >
              返回主页
            </button>
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3 h-3" />
              <span>{modelInfo?.model_name || 'face_safety_detector'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Wifi className="w-3 h-3 text-green-400" />
              <span>ResNet-10 SSD AI 视觉模型</span>
            </div>
            <div className="flex items-center gap-1.5">
              {modelInfo?.has_registered_face ? (
                <>
                  <UserCheck className="w-3 h-3 text-green-400" />
                  <span className="text-green-400">人脸已绑定</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-yellow-400" />
                  <span className="text-yellow-400">未绑定人脸</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Images className="w-3 h-3" />
              <span>截图: {screenshotCount}/20</span>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-auto flex flex-col">
          {/* 安全模式全局横幅 */}
          {safeMode && (
            <div className="flex-shrink-0 flex items-center gap-2 px-4 py-2 text-sm font-medium border-b border-blue-500/20 animate-fade-in"
              style={{ background: 'linear-gradient(90deg, rgba(59,130,246,0.12), rgba(139,92,246,0.08))' }}
            >
              <Shield size={16} strokeWidth={2.5} className="text-blue-400" />
              <span className="text-blue-400">安全模式已开启 — 系统正在监控使用环境，确保只有您一人在操作</span>
              <div className="flex-1" />
              <button
                onClick={() => setSafeMode(false)}
                className="text-xs px-2.5 py-1 rounded-md transition-all hover:opacity-80 text-blue-300"
                style={{ background: 'rgba(59,130,246,0.15)' }}
              >
                关闭
              </button>
            </div>
          )}
          <div className="flex-1 overflow-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </VisionContext.Provider>
  );
}
