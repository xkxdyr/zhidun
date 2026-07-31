import { useEffect, useRef, useState, createContext, useContext } from 'react';
import { ShieldAlert, Camera } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import api, { endpoints } from '../../shared/services/apiService';
import { useCameraDevices } from '../../shared/hooks/useCameraDevices';

// ── 共享摄像头流 Context（供 VisionDemo 复用）──
interface SafetyStreamCtx {
  stream: MediaStream | null;
  cameraId: string;
  setCameraId: (id: string) => void;
  devices: { deviceId: string; label: string; groupId: string }[];
}
export const SafetyStreamContext = createContext<SafetyStreamCtx>({
  stream: null, cameraId: '', setCameraId: () => {}, devices: [],
});
export const useSafetyStream = () => useContext(SafetyStreamContext);

interface FaceResult {
  face_count: number;
  safety_label: string;
  is_safe: boolean;
  inference_time_ms: number;
}

const INFER_INTERVAL_MS = 800; // 800ms 推理一次，节省资源

export default function GlobalSafetyMonitor() {
  const { state, setSafeMode } = useAppStore();
  const safeMode = state.safeMode;
  const useOnnx = state.useOnnx;
  const userId = state.userId || 'default';

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const safeModeRef = useRef(false);
  const [cameraId, setCameraId] = useState<string>('');

  // 摄像头设备枚举
  const { devices: cameraDevices } = useCameraDevices();

  // 同步 safeMode 到 ref
  useEffect(() => { safeModeRef.current = safeMode; }, [safeMode]);

  const useOnnxRef = useRef(false);
  useEffect(() => { useOnnxRef.current = useOnnx; }, [useOnnx]);

  // ── 摄像头启停 ──
  useEffect(() => {
    if (!safeMode) {
      // 关闭安全模式 → 释放摄像头
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
        setStream(null);
      }
      setWarning(null);
      setCameraError(null);
      return;
    }

    // 开启安全模式 → 请求摄像头（cameraId 为空则使用系统默认摄像头）
    let cancelled = false;
    let localStream: MediaStream | null = null;
    (async () => {
      try {
        const constraints: MediaStreamConstraints = cameraId
          ? { video: { width: 320, height: 240, deviceId: { exact: cameraId } } }
          : { video: { width: 320, height: 240 } };
        const s = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) { s.getTracks().forEach(t => t.stop()); return; }
        localStream = s;
        setStream(s);
        setCameraError(null);
        if (videoRef.current) videoRef.current.srcObject = s;
      } catch (e: any) {
        if (!cancelled) setCameraError(e.message || '无法访问摄像头');
      }
    })();

    return () => {
      cancelled = true;
      if (localStream) {
        localStream.getTracks().forEach(t => t.stop());
      }
      setStream(null);
    };
  }, [safeMode, cameraId]);

  // ── 推理循环 ──
  useEffect(() => {
    if (!stream || !canvasRef.current || !videoRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const video = videoRef.current;

    let running = true;

    const infer = async () => {
      if (!running || !safeModeRef.current) return;
      const vw = video.videoWidth || 320;
      const vh = video.videoHeight || 240;
      canvas.width = vw;
      canvas.height = vh;
      ctx.drawImage(video, 0, 0);
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.5));
      if (!blob || !running || !safeModeRef.current) return;

      try {
        const fd = new FormData();
        fd.append('file', blob, 'safety_frame.jpg');
        fd.append('user_id', userId);
        if (useOnnxRef.current) fd.append('use_onnx', 'true');
        const res = await api.post(endpoints.vision.infer, fd, {
          headers: { 'Content-Type': undefined as any },
        });
        const data = ((res as any).data?.data || (res as any).data || res) as FaceResult;

        if (!running || !safeModeRef.current) return;

        // 安全检测
        if (data.face_count > 1) {
          setWarning(`检测到 ${data.face_count} 张人脸！安全模式下只允许用户一人操作`);
        } else if (data.face_count === 0) {
          setWarning('未检测到人脸，请确保您在摄像头前');
        } else {
          setWarning(null);
        }
      } catch {
        // 推理失败静默
      }
    };

    infer();
    const timer = setInterval(infer, INFER_INTERVAL_MS);
    return () => { running = false; clearInterval(timer); };
  }, [stream, userId]);

  // ── 不渲染任何可见 UI，只提供 stream context 和 warning modal ──
  return (
    <SafetyStreamContext.Provider value={{ stream, cameraId, setCameraId: (id: string) => setCameraId(id), devices: cameraDevices }}>
      {/* 隐藏的视频和 canvas（不可见，只用于推理） */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ position: 'fixed', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none', zIndex: -1 }}
      />
      <canvas
        ref={canvasRef}
        style={{ position: 'fixed', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none', zIndex: -1 }}
      />

      {/* 摄像头错误提示 */}
      {cameraError && safeMode && (
        <div className="fixed bottom-4 right-4 z-[500] max-w-sm rounded-xl p-4 shadow-2xl border border-red-500/40 animate-bounce"
          style={{ background: 'rgba(24,24,27,0.95)' }}
        >
          <div className="flex items-start gap-3">
            <Camera className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-400">摄像头访问失败</p>
              <p className="text-xs text-gray-400 mt-0.5">{cameraError}</p>
              <button
                onClick={() => setSafeMode(false)}
                className="mt-2 text-xs px-3 py-1 rounded-md bg-red-500/20 text-red-300 hover:bg-red-500/30"
              >
                关闭安全模式
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 安全警告弹窗 */}
      {warning && safeMode && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.85)' }}
        >
          <div className="rounded-2xl border-2 border-red-500/60 p-6 max-w-sm w-full text-center shadow-2xl shadow-red-900/30"
            style={{ background: '#18181b' }}
          >
            <div className="mx-auto w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
              <ShieldAlert className="w-8 h-8 text-red-400" />
            </div>
            <h3 className="text-lg font-bold text-red-400 mb-2">安全警告</h3>
            <p className="text-gray-300 text-sm leading-relaxed mb-5">{warning}</p>
            <div className="flex gap-2 justify-center">
              <button
                onClick={() => setWarning(null)}
                className="px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors"
              >
                我知道了
              </button>
              <button
                onClick={() => { setWarning(null); setSafeMode(false); }}
                className="px-6 py-2.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm font-medium transition-colors"
              >
                关闭安全模式
              </button>
            </div>
          </div>
        </div>
      )}
    </SafetyStreamContext.Provider>
  );
}
