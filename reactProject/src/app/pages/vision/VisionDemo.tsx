import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Camera, Play, Square, Timer, Zap, Shield, ShieldAlert, UserCheck, UserRoundPlus, RefreshCw, Image as ImgIcon, LogIn, User, Trash2, Monitor } from 'lucide-react';
import api, { endpoints } from '@/shared/services/apiService';
import { useAppStore } from '@/app/store/appStore';
import { useVisionCtx } from './VisionLayout';
import { useSafetyStream } from '@/app/components/GlobalSafetyMonitor';
import { useCameraDevices } from '@/shared/hooks/useCameraDevices';

interface FaceBox {
  bbox: number[];     // [x1, y1, x2, y2]
  confidence: number;
}

interface FaceResult {
  face_count: number;
  faces: FaceBox[];
  safety_label: string;
  safety_class: number;    // 0=无人 1=单人安全 2=多人危险
  is_safe: boolean;
  is_verified: boolean;
  verified_confidence: number;
  confidence: number;
  inference_time_ms: number;
  onnx_class?: number;           // ONNX 双引擎模式字段
  onnx_label?: string;
  onnx_confidence?: number;
  engine_mode?: string;          // "dnn" | "onnx_dual"
  onnx_override?: boolean;       // ONNX 推理被 DNN 人脸数覆盖
}

interface Capture {
  id: string;
  frame: string;
  safety_label: string;
  face_count: number;
  is_verified: boolean;
}

const TOTAL_CAPTURES = 20;
const COUNTDOWN_SEC = 180;
const INFER_INTERVAL_MS = 250;
const AUTO_CAPTURE_INTERVAL_MS = 2000;

export default function VisionDemo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const isOwnStreamRef = useRef(true);  // true=自己打开的摄像头, false=来自全局安全监控的共享流
  const [lastResult, setLastResult] = useState<FaceResult | null>(null);
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [autoCapture, setAutoCapture] = useState(false);
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);  // 安全警告内容（摄像头相关 UI）
  const [countdown, setCountdown] = useState(COUNTDOWN_SEC);
  const [countdownRunning, setCountdownRunning] = useState(false); // 倒计时是否进行中（自动采集中）
  const [isCapturing, setIsCapturing] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [hasRegistered, setHasRegistered] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);  // 自动采集错误信息（用户可见）
  const captureErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safeModeRef = useRef(false);  // 用 ref 避免 infer 闭包过期
  const navigate = useNavigate();

  // ── 从父布局获取用户 ID（登录用户或访客 ID，统一一致）──
  const { userId } = useVisionCtx();

  // ── 全局安全模式 + ONNX 开关（C 端全局功能）──
  const { state: appState, setSafeMode, setUseOnnx } = useAppStore();
  const safeMode = appState.safeMode;
  const useOnnx = appState.useOnnx;

  // ── 全局安全监控共享流 ──
  const { stream: sharedStream, cameraId: safetyCameraId, setCameraId: setSafetyCameraId } = useSafetyStream();

  // ── 当前登录用户显示信息 ──
  const currentUserId = appState.userId;
  const currentNickname = appState.nickname || '访客';
  const isLoggedIn = !!currentUserId;

  // ── 摄像头设备枚举与选择 ──
  const { devices: cameraDevices, selectedDeviceId, setSelectedDeviceId } = useCameraDevices();

  // ── 摄像头 ──
  const initCamera = useCallback(async (deviceId?: string) => {
    setCameraError(null);
    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { width: 640, height: 480, deviceId: { exact: deviceId } }
          : { width: 640, height: 480 },
      };
      const s = await navigator.mediaDevices.getUserMedia(constraints);
      // 停掉旧的自己打开的流，避免设备切换时摄像头占用
      setStream(prev => {
        if (prev && isOwnStreamRef.current) {
          prev.getTracks().forEach(t => t.stop());
        }
        return s;
      });
      isOwnStreamRef.current = true;
      if (videoRef.current) videoRef.current.srcObject = s;
    } catch (e: any) {
      setCameraError(e.message || '无法访问摄像头');
    }
  }, []);

  // 摄像头管理：安全模式 ON → 复用全局共享流；安全模式 OFF → 自开摄像头
  useEffect(() => {
    if (safeMode) {
      if (sharedStream) {
        setStream(sharedStream);
        isOwnStreamRef.current = false;
        setCameraError(null);
        if (videoRef.current) videoRef.current.srcObject = sharedStream;
      }
      // sharedStream 为空时等待 GlobalSafetyMonitor 完成初始化
      return;
    }
    // 安全模式关闭 → 自己打开摄像头（使用选中的 deviceId）
    initCamera(selectedDeviceId || undefined);
  }, [safeMode, sharedStream, initCamera, selectedDeviceId]);

  // ── 检查是否已注册 ──
  useEffect(() => {
    api.get(endpoints.vision.modelInfo, { params: { user_id: userId } }).then((r: any) => {
      setHasRegistered(r.data?.has_registered_face ?? false);
    }).catch(() => {});
  }, [userId]);

  // ── 同步 safeMode 到 ref ──
  useEffect(() => { safeModeRef.current = safeMode; }, [safeMode]);

  const useOnnxRef = useRef(false);
  useEffect(() => { useOnnxRef.current = useOnnx; }, [useOnnx]);

  // ── ONNX 模型选择 ──
  const [availableModels, setAvailableModels] = useState<{name:string, label:string, num_labels:number, task?:string}[]>([]);
  const [selectedModel, setSelectedModel] = useState('default');
  const modelRef = useRef('default');
  useEffect(() => { modelRef.current = selectedModel; }, [selectedModel]);
  const selectedIsDetect = availableModels.find(m => m.name === selectedModel)?.task === 'detection';

  // ── 加载可用模型列表 ──
  useEffect(() => {
    api.get(endpoints.vision.models).then((r: any) => {
      const models = r.data?.data?.models || r.data?.models || [];
      setAvailableModels(models);
      if (models.length > 0 && !models.find((m:any) => m.name === 'default')) {
        setSelectedModel(models[0].name);
      }
    }).catch(() => {});
  }, []);

  // ── 推理循环 ──
  useEffect(() => {
    if (!stream || !canvasRef.current || !videoRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const video = videoRef.current;

    const infer = async () => {
      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 480;
      canvas.width = vw;
      canvas.height = vh;
      ctx.drawImage(video, 0, 0);
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.8));
      if (!blob) return;

      try {
        const fd = new FormData();
        fd.append('file', blob, 'frame.jpg');
        fd.append('user_id', userId);
        if (useOnnxRef.current) {
          fd.append('use_onnx', 'true');
          fd.append('model', modelRef.current);
        }
        const res = await api.post<FaceResult>(endpoints.vision.infer, fd, {
          headers: { 'Content-Type': undefined as any },
        });
        const data = ((res as any).data?.data || (res as any).data || res) as FaceResult;
        setLastResult(data);

        // 安全模式：检测多人/无人违规
        if (safeModeRef.current) {
          if (data.face_count > 1) {
            setSafetyWarning(`检测到 ${data.face_count} 张人脸！安全模式下只允许用户一人在摄像头前`);
          } else if (data.face_count === 0) {
            setSafetyWarning('未检测到人脸，请将脸对准摄像头');
          } else {
            setSafetyWarning(null); // 单人，安全
          }
        }

        // 绘制标注
        ctx.drawImage(video, 0, 0);

        // 顶部安全状态条
        const barH = 32;
        ctx.fillStyle = data.is_safe ? 'rgba(34,197,94,0.85)' : 'rgba(239,68,68,0.85)';
        ctx.fillRect(0, 0, canvas.width, barH);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        let statusText = data.is_safe ? 'SAFE' : 'UNSAFE';
        statusText += ` | ${data.safety_label} | ${data.face_count} face(s)`;
        if (data.is_verified) {
          statusText += ` | VERIFIED ${(data.verified_confidence * 100).toFixed(0)}%`;
        }
        ctx.fillText(statusText, 10, barH - 10);

        // 绘制人脸框
        for (const face of data.faces || []) {
          const [x1, y1, x2, y2] = face.bbox;
          const color = data.is_verified ? '#22c55e' : '#3b82f6';
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

          // 角标
          ctx.fillStyle = color;
          ctx.font = '11px sans-serif';
          ctx.fillText(`face ${(face.confidence * 100).toFixed(0)}%`, x1, y1 - 4);
        }

        // 人脸计数提示
        if (data.face_count === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(0, canvas.height / 2 - 20, canvas.width, 40);
          ctx.fillStyle = '#fbbf24';
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('请将脸对准摄像头', canvas.width / 2, canvas.height / 2 + 7);
          ctx.textAlign = 'left';
        } else if (data.face_count > 1) {
          ctx.fillStyle = 'rgba(239,68,68,0.6)';
          ctx.fillRect(0, canvas.height / 2 - 20, canvas.width, 40);
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`检测到 ${data.face_count} 张人脸 — 不安全!`, canvas.width / 2, canvas.height / 2 + 7);
          ctx.textAlign = 'left';
        }
      } catch (e) {
        // 推理失败静默
      }
    };

    infer();
    const t = setInterval(infer, INFER_INTERVAL_MS);
    return () => clearInterval(t);
  }, [stream]);

  // ── 倒计时：自动采集一开启即开始 3 分钟倒计时 ──
  useEffect(() => {
    const t = setInterval(() => {
      setCountdownRunning(autoCaptureRef.current);
      setCountdown(c => {
        if (!autoCaptureRef.current) return COUNTDOWN_SEC; // 未开启自动采集则保持满值
        if (c <= 1) {
          setAutoCapture(false);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // ── 自动采集开关：重置倒计时 ──
  useEffect(() => {
    if (autoCapture) {
      setCountdown(COUNTDOWN_SEC);
      setCountdownRunning(true);
    } else {
      setCountdown(COUNTDOWN_SEC);
      setCountdownRunning(false);
    }
  }, [autoCapture]);

  // ── 人脸注册 ──
  const registerFace = useCallback(async () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    setIsRegistering(true);
    try {
      // 重绘原始视频帧（清除标注，避免标注干扰 LBPH 训练）
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        canvas.width = vw;
        canvas.height = vh;
        ctx.drawImage(video, 0, 0);
      }
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.9));
      if (!blob) return;
      const fd = new FormData();
      fd.append('file', blob, 'register.jpg');
      fd.append('user_id', userId);
      const res = await api.post(endpoints.vision.faceRegister, fd, {
        headers: { 'Content-Type': undefined as any },
      });
      const r: any = res;
      if (r.data?.data?.success || r.data?.success) {
        setHasRegistered(true);
      } else {
        alert((r.data?.data?.error || r.data?.error) ?? '注册失败，请确保只有您一人在画面中');
      }
    } catch (e: any) {
      alert('注册失败: ' + (e.message || e));
    } finally {
      setIsRegistering(false);
    }
  }, []);

  // ── 截帧 ──
  const captureFrame = useCallback(async () => {
    if (captures.length >= TOTAL_CAPTURES || isCapturing) return;
    setIsCapturing(true);
    setCaptureError(null);  // 清除旧错误
    try {
      const canvas = canvasRef.current;
      if (!canvas) {
        setCaptureError('Canvas 元素未就绪，请刷新页面重试');
        return;
      }
      // 检查 canvas 是否有有效画面数据（非空白）
      if (canvas.width === 0 || canvas.height === 0) {
        setCaptureError('摄像头画面尚未就绪，请等待视频流初始化完成后再开启自动采集');
        return;
      }
      // 检查 canvas 像素是否全透明/纯黑（推理循环尚未绘制帧）
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const pixel = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
        if (pixel[3] === 0) {
          setCaptureError('Canvas 无画面数据，请确认摄像头已正常开启');
          return;
        }
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.9));
      if (!blob) {
        setCaptureError('截图生成为空，可能因为摄像头帧数据异常');
        return;
      }

      // 推理
      const fd = new FormData();
      fd.append('file', blob, `capture_${Date.now()}.jpg`);
      fd.append('user_id', userId);
      if (useOnnxRef.current) {
        fd.append('use_onnx', 'true');
        fd.append('model', modelRef.current);
      }
      const infRes = await api.post<FaceResult>(endpoints.vision.infer, fd, {
        headers: { 'Content-Type': undefined as any },
      });
      const d = ((infRes as any).data?.data || (infRes as any).data || infRes) as FaceResult;

      // 保存截图
      const saveFd = new FormData();
      saveFd.append('file', blob, `capture_${Date.now()}.jpg`);
      saveFd.append('user_id', userId);
      saveFd.append('predicted_class', String(d.safety_class ?? 0));
      saveFd.append('predicted_label', d.safety_label || '');
      saveFd.append('confidence', String(d.confidence ?? 0));
      saveFd.append('inference_time_ms', String(d.inference_time_ms ?? 0));
      saveFd.append('face_count', String(d.face_count ?? 0));
      saveFd.append('face_bboxes_json', JSON.stringify(d.faces || []));
      saveFd.append('is_verified', String(d.is_verified ?? false));
      saveFd.append('verified_confidence', String(d.verified_confidence ?? 0));
      await api.post(endpoints.vision.screenshots, saveFd, {
        headers: { 'Content-Type': undefined as any },
      });

      setCaptures(prev => [...prev, {
        id: String(Date.now()),
        frame: dataUrl,
        safety_label: d.safety_label || '',
        face_count: d.face_count ?? 0,
        is_verified: d.is_verified ?? false,
      }]);

      // 清除错误（成功采集）
      setCaptureError(null);
    } catch (e: any) {
      const detail = e?.response?.data?.detail || e?.message || String(e);
      const msg = `截取失败: ${detail}`;
      console.error(msg, e);
      setCaptureError(msg);
    } finally {
      setIsCapturing(false);
      // 5 秒后自动清除错误提示
      if (captureErrorTimerRef.current) clearTimeout(captureErrorTimerRef.current);
      captureErrorTimerRef.current = setTimeout(() => setCaptureError(null), 5000);
    }
  }, [captures.length, isCapturing, userId]);

  // ── 自动采集（用 ref 避免闭包过期，interval 仅在 autoCapture 变化时重建）──
  const captureFrameRef = useRef(captureFrame);
  captureFrameRef.current = captureFrame;

  // 用 ref 记录 autoCapture / captures.length / countdown，避免因它们变化频繁重建 interval
  const autoCaptureRef = useRef(autoCapture);
  autoCaptureRef.current = autoCapture;
  const capturesLenRef = useRef(captures.length);
  capturesLenRef.current = captures.length;
  const countdownRef = useRef(countdown);
  countdownRef.current = countdown;

  useEffect(() => {
    if (!autoCapture) return;
    const t = setInterval(() => {
      if (capturesLenRef.current >= TOTAL_CAPTURES || countdownRef.current <= 0) return;
      captureFrameRef.current();
    }, AUTO_CAPTURE_INTERVAL_MS);
    return () => clearInterval(t);
  }, [autoCapture]);

  // ── 完成 ──
  const finish = () => {
    stream?.getTracks().forEach(t => t.stop());
    navigate('/vision/history');
  };

  // ── 清空重采 ──
  const clearAll = async () => {
    if (!window.confirm('确定要清空全部截图并重置采集吗？此操作不可恢复。')) return;
    setClearing(true);
    try {
      await api.delete(endpoints.vision.screenshots, { params: { user_id: userId } });
      setCaptures([]);
      setCountdown(COUNTDOWN_SEC);
      setCountdownRunning(false);
      setAutoCapture(false);
      console.log('清空重采成功');
    } catch (e: any) {
      console.error('清空失败:', e);
      alert('清空失败: ' + (e.message || '未知错误'));
    } finally {
      setClearing(false);
    }
  };

  // ── 清理（仅释放自己打开的摄像头，不释放全局共享流）──
  useEffect(() => () => {
    if (captureErrorTimerRef.current) clearTimeout(captureErrorTimerRef.current);
    if (isOwnStreamRef.current) {
      stream?.getTracks().forEach(t => t.stop());
    }
  }, [stream]);

  const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="p-4 h-full flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-lg font-bold flex items-center gap-2">
          <Camera className="w-5 h-5 text-violet-400" /> 人脸安全检测
        </h1>
        <div className="flex items-center gap-3 text-sm">
          {/* 摄像头选择器 */}
          {cameraDevices.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-gray-400" />
              <select
                value={safeMode ? safetyCameraId : selectedDeviceId}
                onChange={e => {
                  const id = e.target.value;
                  if (safeMode) {
                    setSafetyCameraId(id);
                  } else {
                    setSelectedDeviceId(id);
                  }
                }}
                className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200 outline-none focus:border-violet-500 max-w-[200px]"
                title="选择摄像头"
              >
                {cameraDevices.map(d => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {/* 倒计时（从采集第一张开始） */}
          <div className={`flex flex-col items-center px-3 py-1 rounded-lg border-2 transition-colors ${
            !countdownRunning
              ? 'bg-gray-800 border-gray-600 text-gray-400'
              : countdown <= 30
                ? 'bg-red-500/15 border-red-500 text-red-300 animate-pulse'
                : countdown <= 60
                  ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                  : 'bg-green-500/15 border-green-500 text-green-300'
          }`}>
            <div className="flex items-center gap-1.5">
              <Timer className="w-4 h-4" />
              <span className="font-mono font-extrabold tabular-nums text-2xl leading-none">
                {fmtTime(countdown)}
              </span>
            </div>
            <div className="text-[10px] mt-0.5 whitespace-nowrap">
              {countdownRunning ? '自动采集倒计时' : '未开启采集'}
            </div>
            {countdownRunning && (
              <div className="w-20 h-1.5 mt-1 rounded-full bg-gray-700 overflow-hidden">
                <div
                  className="h-full transition-all duration-1000 ease-linear"
                  style={{
                    width: `${(countdown / COUNTDOWN_SEC) * 100}%`,
                    background: countdown <= 30 ? '#f87171' : countdown <= 60 ? '#fbbf24' : '#4ade80',
                  }}
                />
              </div>
            )}
          </div>
          <span className="text-gray-400 text-sm font-medium">{captures.length}/{TOTAL_CAPTURES} 张</span>
        </div>
      </div>

      <div className="flex-1 flex gap-4 min-h-0">
        {/* 视频区 */}
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <div className="relative flex-1 bg-black rounded-xl overflow-hidden border border-gray-700 min-h-[360px]">
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-red-400 gap-2">
                <ShieldAlert className="w-10 h-10" />
                <p className="text-sm">{cameraError}</p>
                <button onClick={() => initCamera(selectedDeviceId || undefined)} className="flex items-center gap-1 px-3 py-1.5 rounded bg-gray-700 text-sm hover:bg-gray-600">
                  <RefreshCw className="w-3 h-3" /> 重试
                </button>
              </div>
            ) : (
              <>
                <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
                <canvas ref={canvasRef} className="absolute inset-0 w-full h-full object-cover" />
              </>
            )}
          </div>

          {/* 缩略条 */}
          {captures.length > 0 && (
            <div className="flex gap-1 overflow-x-auto py-1">
              {captures.map((c, i) => (
                <div key={c.id} className="shrink-0 w-16 h-12 rounded overflow-hidden bg-gray-800 relative group">
                  <img src={c.frame} alt={`#${i + 1}`} className="w-full h-full object-cover" />
                  <span className={`absolute bottom-0 left-0 right-0 text-[9px] text-center py-0.5 ${c.safety_label === '单人(安全)' ? 'bg-green-700/80' : 'bg-red-700/80'}`}>
                    {c.safety_label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 右侧面板 */}
        <div className="w-56 shrink-0 flex flex-col gap-3">
          {/* 当前结果 */}
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
            <div className="text-sm text-gray-400">安全判定</div>
            {lastResult ? (
              <>
                <div className="flex items-center gap-2">
                  {lastResult.is_safe ? (
                    <Shield className="w-6 h-6 text-green-400" />
                  ) : (
                    <ShieldAlert className="w-6 h-6 text-red-400" />
                  )}
                  <span className={`text-xl font-bold ${lastResult.is_safe ? 'text-green-400' : 'text-red-400'}`}>
                    {lastResult.safety_label}
                  </span>
                </div>
                <div className="text-sm text-gray-300 space-y-1">
                  <div className="flex justify-between">
                    <span>人脸数</span>
                    <span className="font-mono text-violet-300">{lastResult.face_count}</span>
                  </div>
                  {lastResult.is_verified ? (
                    <div className="flex items-center gap-1 text-green-400">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>已验证 {(lastResult.verified_confidence * 100).toFixed(0)}%</span>
                    </div>
                  ) : lastResult.face_count === 1 ? (
                    <div className="text-yellow-400 text-xs">未验证身份</div>
                  ) : null}
                </div>
                <div className="text-xs text-gray-500 flex items-center gap-1">
                  <Zap className="w-3 h-3" />
                  {lastResult.inference_time_ms.toFixed(0)}ms
                  {(lastResult.engine_mode === 'onnx_dual' || lastResult.engine_mode === 'onnx_detect') && (
                    <span className="text-amber-400 ml-1"> · ONNX</span>
                  )}
                  {lastResult.onnx_override && (
                    <span className="text-orange-400 ml-1" title="ONNX 分类与 DNN 人脸数不一致，已以 DNN 为准">
                      · 已校准
                    </span>
                  )}
                </div>
              </>
            ) : (
              <div className="text-gray-500 text-sm">模型加载中...</div>
            )}
          </div>

          {/* 人脸注册 */}
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-2">
            <div className="text-sm text-gray-400 flex items-center gap-1.5">
              <UserRoundPlus className="w-3.5 h-3.5" />
              身份注册
            </div>
            {/* 当前账号信息 */}
            <div className="flex items-center gap-2 text-xs text-gray-400 bg-gray-900/50 rounded-lg p-2">
              {isLoggedIn ? (
                <>
                  <LogIn className="w-3 h-3 text-green-400" />
                  <span>绑定账号: <span className="text-violet-300">{currentNickname}</span></span>
                  <span className="text-gray-600">({currentUserId?.slice(0,8)}...)</span>
                </>
              ) : (
                <>
                  <User className="w-3 h-3 text-yellow-400" />
                  <span className="text-yellow-400/80">未登录，请先登录以绑定身份</span>
                </>
              )}
            </div>
            <button
              onClick={registerFace}
              disabled={isRegistering || !stream}
              className={`w-full py-2 rounded-lg text-sm font-medium transition-colors ${
                hasRegistered
                  ? 'bg-green-700/40 text-green-300 border border-green-600'
                  : 'bg-violet-600 hover:bg-violet-500 disabled:bg-gray-700 disabled:text-gray-500'
              }`}
            >
              {isRegistering ? '注册中...' : hasRegistered ? `已注册 ✓ (${currentNickname})` : '注册当前人脸'}
            </button>
            {hasRegistered && (
              <p className="text-xs text-green-600">人脸与账号 {currentNickname} 已绑定，他人无法通过验证</p>
            )}
          </div>

          {/* 操作面板 */}
          <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 space-y-3">
            <button
              onClick={captureFrame}
              disabled={captures.length >= TOTAL_CAPTURES || isCapturing}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:bg-gray-700 disabled:text-gray-500 text-sm font-medium transition-colors"
            >
              <ImgIcon className="w-4 h-4" /> 手动截取
            </button>

            <div
              onClick={() => setAutoCapture(v => !v)}
              className="flex items-center justify-between cursor-pointer text-sm text-gray-300 select-none"
            >
              <span className="flex items-center gap-1.5">
                {autoCapture ? <Square className="w-3.5 h-3.5 text-green-400" /> : <Play className="w-3.5 h-3.5 text-gray-500" />}
                自动采集
              </span>
              <div className={`w-9 h-5 rounded-full relative transition-colors ${autoCapture ? 'bg-green-500' : 'bg-gray-600'}`}>
                <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-transform ${autoCapture ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
              </div>
            </div>

            {/* 安全模式开关 */}
            <div
              onClick={() => { const nv = !safeMode; setSafeMode(nv); if (!nv) setSafetyWarning(null); }}
              className="flex items-center justify-between cursor-pointer text-sm text-gray-300 select-none"
            >
              <span className="flex items-center gap-1.5">
                <Shield className={`w-3.5 h-3.5 ${safeMode ? 'text-blue-400' : 'text-gray-500'}`} />
                安全模式
              </span>
              <div className={`w-9 h-5 rounded-full relative transition-colors ${safeMode ? 'bg-blue-500' : 'bg-gray-600'}`}>
                <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-transform ${safeMode ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
              </div>
            </div>

            {/* ONNX 双引擎开关 */}
            <div
              onClick={() => setUseOnnx(!useOnnx)}
              className="flex items-center justify-between cursor-pointer text-sm text-gray-300 select-none"
            >
              <span className="flex items-center gap-1.5">
                <Zap className={`w-3.5 h-3.5 ${useOnnx ? 'text-amber-400' : 'text-gray-500'}`} />
                ONNX 双引擎
              </span>
              <div className={`w-9 h-5 rounded-full relative transition-colors ${useOnnx ? 'bg-amber-500' : 'bg-gray-600'}`}>
                <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-transform ${useOnnx ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
              </div>
            </div>
            {useOnnx && (
              <>
                <div className="flex items-center justify-between text-sm text-gray-300 select-none">
                  <span className="flex items-center gap-1.5">
                    <span className="text-xs">模型</span>
                  </span>
                  <select
                    value={selectedModel}
                    onChange={e => setSelectedModel(e.target.value)}
                    className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200 outline-none focus:border-amber-500"
                  >
                    {availableModels.length === 0 ? (
                      <option value="default">默认模型</option>
                    ) : (
                      availableModels.map(m => (
                        <option key={m.name} value={m.name}>
                          {m.label} {m.task === 'detection' ? '(检测)' : `(${m.num_labels}类)`}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <p className="text-xs text-amber-400 leading-relaxed">
                  {selectedIsDetect
                    ? 'ONNX 检测引擎开启：YOLO 目标检测，检测框直接作为人脸安全判定'
                    : 'ONNX 双引擎开启：CNN 分类 + ResNet-10 SSD 检测并行推理'}
                </p>
              </>
            )}
            {safeMode && (
              <p className="text-xs text-blue-400 leading-relaxed">
                安全模式开启：确保摄像头中只出现您一人，检测到多人或无人时弹出警告
              </p>
            )}
            {autoCapture && (
              <p className="text-xs text-green-400 leading-relaxed">
                每2秒自动采集一帧，满20张或倒计时归零自动停止
              </p>
            )}

            {/* 采集错误提示 */}
            {captureError && (
              <div className="bg-red-900/40 border border-red-500/50 rounded-lg p-2.5 text-xs text-red-300 leading-relaxed">
                <div className="flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{captureError}</span>
                </div>
              </div>
            )}

            <div className="text-center text-xs text-gray-500">
              {captures.length}/{TOTAL_CAPTURES} · {fmtTime(countdown)}
            </div>

            {captures.length > 0 && (
              <button
                onClick={clearAll}
                disabled={clearing}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm bg-red-900/30 text-red-400 hover:bg-red-900/50 transition-colors disabled:opacity-50"
              >
                {clearing ? (
                  <><div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" /> 清空中...</>
                ) : (
                  <><Trash2 className="w-3.5 h-3.5" /> 清空重采</>
                )}
              </button>
            )}

            <button
              onClick={finish}
              className="w-full py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-sm font-medium transition-colors"
            >
              完成采集
            </button>
          </div>
        </div>
      </div>

      {/* 安全模式警告弹窗 */}
      {safetyWarning && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-900 rounded-2xl border-2 border-red-500/60 p-6 max-w-sm w-full text-center shadow-2xl shadow-red-900/30">
            <div className="mx-auto w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
              <ShieldAlert className="w-8 h-8 text-red-400" />
            </div>
            <h3 className="text-lg font-bold text-red-400 mb-2">安全警告</h3>
            <p className="text-gray-300 text-sm leading-relaxed mb-5">{safetyWarning}</p>
            <button
              onClick={() => setSafetyWarning(null)}
              className="px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition-colors"
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
