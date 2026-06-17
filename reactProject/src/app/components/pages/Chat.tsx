import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Send, Shield, AlertTriangle, Flag, Phone,
  Bot, User, RefreshCw, Image, Mic, X, Play, Pause, Square, Trash2,
  Sparkles, Zap,
} from 'lucide-react';
import { api, endpoints, getAuthToken } from '../../../shared/services/apiService';
import { useAppStore } from '../../store/appStore';
import { useNavigate } from 'react-router';

type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';
type MessageType = 'text' | 'image' | 'voice';

interface Message {
  id: string;
  role: 'user' | 'bot';
  type: MessageType;
  text: string;
  response?: {
    text: string;
    riskLevel: RiskLevel;
    showReport?: boolean;
    showEmergency?: boolean;
    quickReplies?: string[];
    aiEnhanced?: boolean;
    sentiment?: {
      label: string;
      confidence: number;
      advice: string;
    };
  };
  timestamp: Date;
  imageUrl?: string;
  imageCaption?: string;
  voiceUrl?: string;
  voiceDuration?: number;
  voicePlayed?: boolean;
}

function riskBorderColor(level: RiskLevel): string {
  switch (level) {
    case 'critical': return 'var(--risk-critical)';
    case 'high': return 'var(--risk-high)';
    case 'medium': return 'var(--risk-medium)';
    case 'low': return 'var(--risk-low)';
    default: return 'transparent';
  }
}

function riskBgColor(level: RiskLevel): string {
  switch (level) {
    case 'critical': return 'rgba(239,68,68,0.08)';
    case 'high': return 'rgba(249,115,22,0.08)';
    case 'medium': return 'rgba(245,158,11,0.08)';
    case 'low': return 'rgba(16,185,129,0.06)';
    default: return 'var(--card)';
  }
}

function riskLabel(level: RiskLevel): string {
  switch (level) {
    case 'critical': return '🚨 极高风险';
    case 'high': return '⚠️ 高风险';
    case 'medium': return '⚡ 中等风险';
    case 'low': return '✅ 低风险';
    default: return '';
  }
}

function renderMarkdown(text: string): string {
  return text
    .replace(/^## (.+)$/gm, '<div class="msg-h2">$1</div>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^• (.+)$/gm, '<div class="msg-bullet">• $1</div>')
    .replace(/^\d+\. (.+)$/gm, '<div class="msg-num">$1</div>')
    .replace(/\n\n/g, '<br/><br/>')
    .replace(/\n/g, '<br/>');
}

const INITIAL_MESSAGES: Message[] = [
  {
    id: 'init',
    role: 'bot',
    type: 'text',
    text: '',
    response: {
      text: `你好！我是**守护盾·反诈助手** 🛡️\n\n我可以帮你：\n• 了解各类诈骗手法和防范知识\n• 判断你遇到的情况是否有风险\n• 举报可疑链接和内容\n• 完成反诈知识闯关\n\n你可以直接告诉我你遇到的情况，或者问我关于诈骗的任何问题。`,
      riskLevel: 'none',
      suggestions: [],
      showReport: false,
      showEmergency: false,
      quickReplies: ['什么是刷单诈骗？', '如何识别假冒警察？', '我遇到了可疑情况', '我想了解投资诈骗'],
    },
    timestamp: new Date(),
  },
];

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null); // 正在流式生成中的消息ID
  const [useAI, setUseAI] = useState(true); // AI 增强模式开关（默认开启）
  const sessionIdRef = useRef<string | null>(null);  // 会话上下文追踪
  const useAIRef = useRef(false);                     // ref 版 useAI（流式闭包用）
  useEffect(() => { useAIRef.current = useAI; }, [useAI]);
  const streamAbortRef = useRef<AbortController | null>(null);  // 取消进行中的流
  /* image upload */
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageFileRef = useRef<File | null>(null);  // 保存选中的文件，用于上传 base64
  /* voice recording */
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const recordingDurationRef = useRef(0);  // 用 ref 避免 onstop 闭包过期
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartRef = useRef(0);  // 录音起始时间戳，用于精确计算时长
  /* SpeechRecognition — 浏览器端语音转文字 */
  const speechRecognitionRef = useRef<any>(null);
  const voiceTranscriptRef = useRef('');  // 转录文本（ref 避免闭包过期）
  const [transcribingText, setTranscribingText] = useState('');  // 实时显示转录
  /* audio playback */
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { state, refreshProfile } = useAppStore();
  const navigate = useNavigate();

  /** 压缩图片：用 canvas 缩小到 maxSize px，转 JPEG quality 输出 */
  function compressImage(file: File, maxSize = 1920, quality = 0.75): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(file); return; }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (b) => resolve(b || file),
          'image/jpeg',
          quality,
        );
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  /** 将 Blob/File 转为 base64 data URL（图片可先压缩） */
  async function fileToBase64(blob: Blob, compress = false): Promise<string> {
    let target = blob;
    if (compress && blob instanceof File && blob.type.startsWith('image/')) {
      try { target = await compressImage(blob); } catch { /* 降级用原图 */ }
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(target);
    });
  }

  // 调用后端聊天 API（非流式）
  async function sendToBackend(message: string, msgType = 'text', imageUrl = '', voiceUrl = '', voiceDuration = 0) {
    if (!state.userId) return null;
    try {
      const res = await api.post(endpoints.interaction.chat(state.userId), {
        message,
        type: msgType,
        session_id: sessionIdRef.current,
        use_ai: useAI,
        image_url: imageUrl,
        voice_url: voiceUrl,
        voice_duration: voiceDuration,
      });
      const data = res.data;
      if (data?.session_id) {
        sessionIdRef.current = data.session_id;
      }
      return {
        sessionId: data?.session_id,
        message: data?.message,
        pointsEarned: data?.points_earned || 0,
        badgeUnlocked: data?.badge_unlocked,
      };
    } catch (e) {
      console.error('非流式请求失败', e);
      return null;
    }
  }

  // SSE 流式传输 — 返回 reader 以便外部逐事件读取
  async function streamToBackend(
    message: string,
    onChunk: (text: string) => void,
    onDone: (result: any) => void,
    onError: (msg: string) => void,
    msgType = 'text',
    imageUrl = '',
    voiceUrl = '',
    voiceDuration = 0,
  ) {
    if (!state.userId) {
      onError('未登录');
      return;
    }
    const token = getAuthToken();
    const ctrl = new AbortController();
    streamAbortRef.current = ctrl;

    console.log('[streamToBackend] 发送消息, session_id:', sessionIdRef.current, '| msg:', message.substring(0, 50));

    // 60s 超时保护
    const timeoutId = setTimeout(() => ctrl.abort(), 60000);

    try {
      const resp = await fetch(`/api/chat/stream/${state.userId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          message,
          type: msgType,
          session_id: sessionIdRef.current,
          use_ai: useAIRef.current,
          image_url: imageUrl,
          voice_url: voiceUrl,
          voice_duration: voiceDuration,
        }),
        signal: ctrl.signal,
      });

      if (!resp.ok) {
        onError(`服务器错误 (${resp.status})`);
        return;
      }

      const reader = resp.body?.getReader();
      if (!reader) {
        onError('无法读取响应流');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              switch (currentEvent) {
                case 'session':
                  if (data.session_id) {
                    sessionIdRef.current = data.session_id;
                    console.log('[SSE session] 收到新会话 ID:', data.session_id);
                  }
                  break;
                case 'chunk':
                  onChunk(data.text || '');
                  break;
                case 'done':
                  onDone(data);
                  break;
                case 'error':
                  onError(data.message || 'AI 服务异常');
                  break;
              }
            } catch {
              // 跳过非 JSON 行
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.warn('流式请求已取消或超时');
      } else {
        console.error('流式请求失败', err);
        onError(err.message || '网络错误');
      }
    } finally {
      clearTimeout(timeoutId);
      if (streamAbortRef.current === ctrl) {
        streamAbortRef.current = null;
      }
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // 组件卸载时清理 SpeechRecognition
  useEffect(() => {
    return () => {
      if (speechRecognitionRef.current) {
        try { speechRecognitionRef.current.abort(); } catch {}
      }
    };
  }, []);

  // 页面加载时恢复最近一次聊天会话
  useEffect(() => {
    if (!state.userId) return;
    const clearedKey = `chat_cleared_${state.userId}`;
    const clearedSessionId = localStorage.getItem(clearedKey);
    console.log('[恢复] localStorage 清除标记:', clearedSessionId, '| key:', clearedKey);

    (async () => {
      try {
        const res = await api.get(endpoints.interaction.chatSessions(state.userId), {
          params: { page: 1, page_size: 1 },
        });
        const data = (res.data as any);
        const sessions = data?.list;
        console.log('[恢复] 后端返回的会话列表 (page_size=1):', JSON.stringify(sessions?.map((s: any) => ({ id: s.id, started_at: s.started_at, message_count: s.message_count, status: s.status })) || []));

        if (!sessions || sessions.length === 0) {
          console.log('[恢复] 无会话记录，使用默认欢迎消息');
          return;
        }
        const latestSessionId = sessions[0].id;
        console.log('[恢复] 最新会话 ID:', latestSessionId, '| 清除标记 ID:', clearedSessionId, '| 是否匹配:', clearedSessionId === latestSessionId);

        // 如果用户之前清除了这个会话且没有在新会话里聊天，则跳过恢复
        if (clearedSessionId && clearedSessionId === latestSessionId) {
          console.log('[恢复] 跳过恢复：清除的会话仍是唯一/最新会话');
          return;
        }

        sessionIdRef.current = latestSessionId;
        console.log('[恢复] 设置 sessionIdRef.current =', latestSessionId);

        // 加载该会话的消息
        const msgRes = await api.get(endpoints.interaction.chatSessionById(latestSessionId));
        const detail = (msgRes.data as any);
        const msgs = detail?.messages;
        console.log('[恢复] 加载到消息数:', msgs?.length || 0, '| 前2条:', JSON.stringify(msgs?.slice(0, 2).map((m: any) => ({ role: m.role, text: (m.text || '').substring(0, 50) }))));
        if (!msgs || msgs.length === 0) {
          console.log('[恢复] 会话无消息，跳过恢复');
          return;
        }

        const restored: Message[] = msgs.map((m: any) => ({
          id: m.id,
          role: m.role === 'assistant' ? 'bot' : m.role,
          type: m.type || 'text',
          text: m.text || '',
          imageUrl: m.image_url || undefined,
          voiceUrl: m.voice_url || undefined,
          voiceDuration: m.voice_duration || undefined,
          response: m.role !== 'user' ? {
            text: m.text || '',
            riskLevel: m.risk_level || 'none',
            showReport: false,
            showEmergency: false,
          } : undefined,
          timestamp: new Date(m.created_at || Date.now()),
        }));

        console.log('[恢复] 恢复消息数:', restored.length, '| 将设置到 messages state');
        setMessages([...INITIAL_MESSAGES, ...restored]);
      } catch (e) {
        console.error('[恢复] 出错:', e);
      }
    })();
  }, [state.userId]);

  /* ---- image upload ---- */
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    imageFileRef.current = file;  // 保存文件引用用于后续 base64 上传
    const url = URL.createObjectURL(file);
    setImagePreviewUrl(url);
    setShowImagePreview(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const sendImageMessage = async () => {
    if (!imagePreviewUrl) return;
    const file = imageFileRef.current;
    const caption = imageCaption.trim() || '我收到了一张图片';
    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      type: 'image',
      text: imageCaption.trim() || '图片',
      imageUrl: imagePreviewUrl,
      imageCaption: imageCaption.trim() || undefined,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    setShowImagePreview(false);
    setImagePreviewUrl('');
    setImageCaption('');
    imageFileRef.current = null;
    setIsTyping(true);

    // 将图片压缩后转 base64 传给后端
    let imageBase64 = '';
    if (file) {
      try {
        if (file.size <= 20 * 1024 * 1024) {
          imageBase64 = await fileToBase64(file, true); // 压缩后编码
        }
      } catch (e) { console.error('图片转 base64 失败', e); }
    }

    try {
      // AI 增强模式：流式传输
      if (useAI) {
        const botMsgId = (Date.now() + 1).toString();
        const placeholder: Message = {
          id: botMsgId, role: 'bot', type: 'text', text: '',
          response: { text: '', riskLevel: 'none', showReport: false, showEmergency: false, aiEnhanced: true },
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, placeholder]);
        setIsTyping(false);
        setStreamingMsgId(botMsgId);

        let streamedText = '';
        await streamToBackend(
          caption,
          (chunk: string) => {
            streamedText += chunk;
            setMessages(prev => prev.map(m => {
              if (m.id !== botMsgId) return m;
              return { ...m, response: { ...m.response!, text: streamedText } };
            }));
          },
          (doneResult: any) => {
            setStreamingMsgId(null);
            setMessages(prev => prev.map(m => {
              if (m.id !== botMsgId) return m;
              return { ...m, response: {
                text: doneResult.text || streamedText,
                riskLevel: doneResult.risk_level || 'none',
                showReport: doneResult.show_report || false,
                showEmergency: doneResult.show_emergency || false,
                quickReplies: doneResult.quick_replies,
                aiEnhanced: true,
              }};
            }));
            refreshProfile();
          },
          () => {
            setStreamingMsgId(null);
            setMessages(prev => prev.map(m => {
              if (m.id !== botMsgId) return m;
              return { ...m, response: { text: '图片已收到。目前我主要通过文字进行分析，请用文字描述你遇到的具体情况。', riskLevel: 'none', showReport: false, showEmergency: false }};
            }));
          },
          'image',
          imageBase64,  // base64 图片数据
        );
        return;
      }

      // 规则引擎模式
      const result = await sendToBackend(caption, 'image', imageBase64);
      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'bot', type: 'text', text: '',
        response: result?.message ? {
          text: result.message.text || '已收到你的图片，请用文字描述具体情况以便我更好地帮助你。',
          riskLevel: result.message.risk_level || 'none',
          showReport: result.message.show_report,
          showEmergency: result.message.show_emergency,
          quickReplies: result.message.quick_replies,
          aiEnhanced: result.message.ai_enhanced || false,
        } : {
          text: '图片已收到。目前我主要通过文字进行分析，请用文字描述你遇到的具体情况。',
          riskLevel: 'none', showReport: false, showEmergency: false,
        },
        timestamp: new Date(),
      };
      setIsTyping(false);
      setMessages(prev => [...prev, botMsg]);
      refreshProfile();
    } catch (e) {
      console.error('图片发送失败', e);
      // 降级处理
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'bot', type: 'text', text: '',
        response: { text: '图片已收到。目前我主要通过文字进行分析，请用文字描述你遇到的具体情况。', riskLevel: 'none', showReport: false, showEmergency: false },
        timestamp: new Date(),
      }]);
      setIsTyping(false);
    }
  };

  const cancelImagePreview = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    imageFileRef.current = null;
    setShowImagePreview(false);
    setImagePreviewUrl('');
    setImageCaption('');
  };

  /* ---- voice recording ---- */
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // 优先 opus，不支持则降级为通用 webm
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      voiceChunksRef.current = [];
      recordingDurationRef.current = 0;
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) voiceChunksRef.current.push(e.data);
      };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        // 用 Date.now() 计算实际经过时间，确保精度（至少 1 秒）
        const elapsed = Math.round((Date.now() - recordingStartRef.current) / 1000);
        const duration = Math.max(elapsed, 1);

        // 停止语音识别并等待 onend（确保 final 结果已写入 voiceTranscriptRef）
        if (speechRecognitionRef.current) {
          const recog = speechRecognitionRef.current;
          await new Promise<void>((resolve) => {
            const safety = setTimeout(() => resolve(), 2000);
            const origEnd = recog.onend as (() => void) | null;
            recog.onend = () => {
              clearTimeout(safety);
              if (origEnd) { try { origEnd.call(recog); } catch {} }
              resolve();
            };
            try { recog.stop(); } catch { clearTimeout(safety); resolve(); }
          });
        }
        const transcribed = voiceTranscriptRef.current.trim();

        // 优先使用浏览器转录文本，否则降级为提示
        const displayText = transcribed || `语音 ${duration}s`;
        const voiceText = transcribed
          ? `用户通过语音说："${transcribed}"`
          : '用户发来了一段语音消息（未能转录）。请友好地引导用户用文字描述遇到的问题。';

        const blob = new Blob(voiceChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const userMsg: Message = {
          id: Date.now().toString(),
          role: 'user',
          type: 'voice',
          text: displayText,
          voiceUrl: url,
          voiceDuration: duration,
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, userMsg]);
        setIsTyping(true);

        // 将语音 Blob 转为 base64 传给后端（用于数据库存储）
        let voiceBase64 = '';
        try {
          if (blob.size <= 5 * 1024 * 1024) {
            voiceBase64 = await fileToBase64(blob);
          }
        } catch (e) { console.error('语音转 base64 失败', e); }

        try {
          // AI 增强模式：流式传输
          if (useAIRef.current) {
            const botMsgId = (Date.now() + 1).toString();
            const placeholder: Message = {
              id: botMsgId, role: 'bot', type: 'text', text: '',
              response: { text: '', riskLevel: 'none', showReport: false, showEmergency: false, aiEnhanced: true },
              timestamp: new Date(),
            };
            setMessages(prev => [...prev, placeholder]);
            setIsTyping(false);
            setStreamingMsgId(botMsgId);

            let streamedText = '';
            await streamToBackend(
              voiceText,
              (chunk: string) => {
                streamedText += chunk;
                setMessages(prev => prev.map(m => {
                  if (m.id !== botMsgId) return m;
                  return { ...m, response: { ...m.response!, text: streamedText } };
                }));
              },
              (doneResult: any) => {
                setStreamingMsgId(null);
                setMessages(prev => prev.map(m => {
                  if (m.id !== botMsgId) return m;
                  return { ...m, response: {
                    text: doneResult.text || streamedText,
                    riskLevel: doneResult.risk_level || 'none',
                    showReport: doneResult.show_report || false,
                    showEmergency: doneResult.show_emergency || false,
                    quickReplies: doneResult.quick_replies,
                aiEnhanced: true,
              }};
            }));
            refreshProfile();
          },
          () => {
            setStreamingMsgId(null);
            setMessages(prev => prev.map(m => {
              if (m.id !== botMsgId) return m;
              return { ...m, response: { text: '语音已收到，请用文字描述您遇到的情况，我会更好地帮助您分析风险。', riskLevel: 'none', showReport: false, showEmergency: false }};
            }));
          },
              'voice',
              '',
              voiceBase64,  // base64 语音数据
              duration,
            );
            setRecordingDuration(0);
            recordingDurationRef.current = 0;
            return;
          }

          // 规则引擎模式
          const result = await sendToBackend(voiceText, 'voice', '', voiceBase64, duration);
          const responseText = result?.message?.text || '语音已收到，请用文字描述您遇到的情况，我会更好地帮助您分析风险。';
          const botMsg: Message = {
            id: (Date.now() + 1).toString(),
            role: 'bot', type: 'text', text: '',
            response: {
              text: responseText,
              riskLevel: result?.message?.risk_level || 'none',
              showReport: result?.message?.show_report,
              showEmergency: result?.message?.show_emergency,
              quickReplies: result?.message?.quick_replies,
              aiEnhanced: result?.message?.ai_enhanced || false,
            },
            timestamp: new Date(),
          };
          setIsTyping(false);
          setMessages(prev => [...prev, botMsg]);
          refreshProfile();
        } catch (e) {
          console.error('语音发送失败', e);
          // 降级处理
          setMessages(prev => [...prev, {
            id: (Date.now() + 1).toString(),
            role: 'bot', type: 'text', text: '',
            response: { text: '语音已收到，请用文字描述您遇到的情况，我会更好地帮助您分析风险。', riskLevel: 'none', showReport: false, showEmergency: false },
            timestamp: new Date(),
          }]);
          setIsTyping(false);
        }
        setRecordingDuration(0);
        recordingDurationRef.current = 0;
      };
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingDuration(0);
      recordingDurationRef.current = 0;
      recordingStartRef.current = Date.now();  // 记录起始时间
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => {
          const next = prev + 1;
          recordingDurationRef.current = next; // 同步更新 ref
          return next;
        });
      }, 1000);

      // ---- 启动浏览器语音识别 (SpeechRecognition) ----
      const SpeechRecognitionAPI =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognitionAPI) {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = 'zh-CN';
        recognition.interimResults = true;
        recognition.continuous = true;
        speechRecognitionRef.current = recognition;
        voiceTranscriptRef.current = '';
        setTranscribingText('');

        recognition.onresult = (event: any) => {
          let interim = '';
          let finalText = voiceTranscriptRef.current;
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) {
              finalText += result[0].transcript;
            } else {
              interim += result[0].transcript;
            }
          }
          voiceTranscriptRef.current = finalText;
          setTranscribingText(finalText + interim);
        };

        recognition.onerror = (event: any) => {
          console.warn('语音识别错误', event.error);
        };

        recognition.start();
      }
    } catch {
      alert('无法访问麦克风，请检查浏览器权限设置。');
    }
  };

  const stopRecording = () => {
    // 先停录音，onstop 里会等待语音识别结束
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    // 中止语音识别，丢弃转录结果
    if (speechRecognitionRef.current) {
      try { speechRecognitionRef.current.abort(); } catch {}
    }
    voiceTranscriptRef.current = '';
    setTranscribingText('');
    setIsRecording(false);
    setRecordingDuration(0);
    recordingDurationRef.current = 0;
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    voiceChunksRef.current = [];
    recordingStartRef.current = 0;
  };

  /* ---- voice playback ---- */
  const toggleVoicePlay = (msgId: string, voiceUrl?: string) => {
    if (!voiceUrl) return;
    if (playingVoiceId === msgId) {
      audioRef.current?.pause();
      setPlayingVoiceId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(voiceUrl);
    audio.onended = () => {
      setPlayingVoiceId(null);
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, voicePlayed: true } : m));
    };
    audio.onerror = () => setPlayingVoiceId(null);
    audio.play().catch(() => setPlayingVoiceId(null));
    audioRef.current = audio;
    setPlayingVoiceId(msgId);
  };

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim()) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      type: 'text',
      text: text.trim(),
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    // AI 增强模式：使用流式传输
    if (useAI) {
      const botMsgId = (Date.now() + 1).toString();
      // 先插入一个空占位的 bot 消息
      const placeholder: Message = {
        id: botMsgId,
        role: 'bot',
        type: 'text',
        text: '',
        response: {
          text: '',
          riskLevel: 'none',
          showReport: false,
          showEmergency: false,
          aiEnhanced: true,
        },
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, placeholder]);
      setIsTyping(false); // 取消 typing dots，用流式文字代替
      setStreamingMsgId(botMsgId); // 标记为正在流式生成

      let streamedText = '';
      await streamToBackend(
        text.trim(),
        (chunk: string) => {
          streamedText += chunk;
          setMessages(prev => prev.map(m => {
            if (m.id !== botMsgId) return m;
            return {
              ...m,
              response: {
                ...(m.response || { text: '', riskLevel: 'none', showReport: false, showEmergency: false }),
                text: streamedText,
              },
            };
          }));
        },
        (doneResult: any) => {
          // 流完成，更新最终数据
          setStreamingMsgId(null);
          setMessages(prev => prev.map(m => {
            if (m.id !== botMsgId) return m;
            return {
              ...m,
              response: {
                text: doneResult.text || streamedText,
                riskLevel: doneResult.risk_level || 'none',
                showReport: doneResult.show_report || false,
                showEmergency: doneResult.show_emergency || false,
                quickReplies: doneResult.quick_replies,
                aiEnhanced: doneResult.ai_enhanced ?? true,
                sentiment: doneResult.sentiment || undefined,
              },
            };
          }));
          refreshProfile();
        },
        (errMsg: string) => {
          // 错误降级
          setStreamingMsgId(null);
          setMessages(prev => prev.map(m => {
            if (m.id !== botMsgId) return m;
            return {
              ...m,
              response: {
                text: streamedText || '抱歉，AI 服务暂时不可用。已降级为规则引擎回复。',
                riskLevel: 'none',
                showReport: false,
                showEmergency: false,
              },
            };
          }));
        },
      );
      return;
    }

    // 规则引擎模式：使用非流式
    const result = await sendToBackend(text.trim());

    const botMsg: Message = {
      id: (Date.now() + 1).toString(),
      role: 'bot',
      type: 'text',
      text: '',
      response: result?.message ? {
        text: result.message.text,
        riskLevel: result.message.risk_level || 'none',
        showReport: result.message.show_report,
        showEmergency: result.message.show_emergency,
        quickReplies: result.message.quick_replies,
        aiEnhanced: result.message.ai_enhanced || false,
        sentiment: result.message.sentiment || undefined,
      } : {
        text: '抱歉，当前无法连接到服务器。请检查网络后重试。',
        riskLevel: 'none',
        showReport: false,
        showEmergency: false,
      },
      timestamp: new Date(),
    };

    setIsTyping(false);
    setMessages(prev => [...prev, botMsg]);

    refreshProfile();
  }, [state.userId, refreshProfile, useAI]);

  const handleSend = () => sendMessage(input);

  const stopStreaming = () => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    setStreamingMsgId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    // 取消进行中的流式请求
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    // 记录被清除的会话 ID，恢复时通过比对判断是否有新会话
    const oldSessionId = sessionIdRef.current;
    console.log('[清除] 当前 sessionIdRef.current:', oldSessionId, '| userId:', state.userId);
    if (state.userId) {
      localStorage.setItem(`chat_cleared_${state.userId}`, oldSessionId || 'EMPTY');
      console.log('[清除] localStorage 已存储:', oldSessionId || 'EMPTY', '| key:', `chat_cleared_${state.userId}`);
    }
    sessionIdRef.current = null;  // 重置会话ID，确保新一轮对话创建新会话
    console.log('[清除] sessionIdRef.current 已重置为 null');
    setStreamingMsgId(null);  // 清除等待动画状态
    setMessages(INITIAL_MESSAGES);
    setInput('');
    setIsTyping(false);
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setShowImagePreview(false);
    setImagePreviewUrl('');
    setImageCaption('');
  };

  return (
    <>
      <style>{`@keyframes typing-bounce{0%,60%,100%{opacity:0.2;transform:scale(0.7)}30%{opacity:1;transform:scale(1)}}@keyframes stop-pulse{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,0.4)}50%{box-shadow:0 0 0 6px rgba(239,68,68,0)}}`}</style>
      <div className="h-full flex flex-col" style={{ background: 'var(--background)' }}>
      {/* Header */}
      <div
        className="flex-shrink-0 px-4 md:px-6 py-3 flex items-center justify-between"
        style={{ borderBottom: '1px solid var(--border)', background: 'var(--sidebar)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 shadow-md"
            style={{ background: 'var(--primary-gradient)' }}
          >
            {useAI ? <Sparkles size={17} style={{ color: '#fff' }} /> : <Bot size={17} style={{ color: '#fff' }} />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold truncate" style={{ color: 'var(--foreground)' }}>守护盾·反诈助手</div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: useAI ? '#f59e0b' : '#10b981' }} />
              <span className="text-[11px] truncate" style={{ color: 'var(--muted-foreground)' }}>
                {useAI ? '在线 · AI 增强模式' : '在线 · 风险研判引擎已就绪'}
              </span>
            </div>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
          <button
            onClick={() => setUseAI(!useAI)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium transition-all ${
              useAI ? 'text-white' : ''
            }`}
            style={{
              background: useAI
                ? 'linear-gradient(135deg, #f59e0b, #f97316)'
                : 'transparent',
              border: useAI ? 'none' : '1px solid var(--border)',
              color: useAI ? '#fff' : 'var(--muted-foreground)',
            }}
            title={useAI ? '切换到规则引擎模式' : '切换到 AI 增强模式'}
          >
            {useAI ? <Sparkles size={12} /> : <Zap size={12} />}
            <span className="hidden sm:inline">{useAI ? 'AI 增强' : '规则引擎'}</span>
          </button>
          <button onClick={clearChat}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-medium transition-all hover:opacity-70"
            style={{ color: 'var(--muted-foreground)', border: '1px solid var(--border)' }}>
            <RefreshCw size={12} />
            <span className="hidden sm:inline">清除</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-4 md:px-6 py-4 space-y-3 md:space-y-4">
        <AnimatePresence initial={false}>
          {messages.map(msg => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
            >
              {/* Avatar */}
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                style={
                  msg.role === 'bot'
                    ? { background: 'var(--primary-gradient)' }
                    : { background: 'var(--secondary)' }
                }
              >
                {msg.role === 'bot' ? (
                  <Shield size={14} style={{ color: 'var(--primary-foreground)' }} />
                ) : (
                  <User size={14} style={{ color: 'var(--muted-foreground)' }} />
                )}
              </div>

              <div className={`flex flex-col gap-2 max-w-[85%] sm:max-w-[75%] ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                {/* Bubble */}
                {msg.role === 'user' ? (
                  msg.type === 'image' ? (
                    /* ---- user image bubble ---- */
                    <div className="flex flex-col gap-2">
                      <img
                        src={msg.imageUrl}
                        alt={msg.imageCaption || '图片消息'}
                        className="rounded-2xl rounded-tr-sm max-w-[240px] cursor-pointer object-cover"
                        style={{ border: '2px solid var(--primary)' }}
                        onClick={() => msg.imageUrl && window.open(msg.imageUrl, '_blank')}
                      />
                      {msg.imageCaption && (
                        <div className="text-xs text-right" style={{ color: 'var(--muted-foreground)' }}>
                          {msg.imageCaption}
                        </div>
                      )}
                    </div>
                  ) : msg.type === 'voice' ? (
                    /* ---- user voice bubble ---- */
                    <button
                      onClick={() => toggleVoicePlay(msg.id, msg.voiceUrl)}
                      className="flex items-center gap-3 px-4 py-3 rounded-2xl rounded-tr-sm min-w-[140px]"
                      style={{
                        background: 'var(--primary)',
                        color: 'var(--primary-foreground)',
                        fontSize: '0.88rem',
                      }}
                    >
                      {playingVoiceId === msg.id ? (
                        <Pause size={18} />
                      ) : (
                        <Play size={18} />
                      )}
                      {/* waveform bars */}
                      <div className="flex items-center gap-0.5 flex-1">
                        {[3, 6, 4, 8, 5, 9, 4, 6, 7, 3, 5, 8, 4, 6, 5, 3, 7, 4].map((h, i) => (
                          <div
                            key={i}
                            className="rounded-full transition-all"
                            style={{
                              width: 2,
                              height: h * 2,
                              background: playingVoiceId === msg.id ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.6)',
                              opacity: playingVoiceId === msg.id ? 1 : 0.7,
                            }}
                          />
                        ))}
                      </div>
                      <span className="text-xs opacity-80">{msg.voiceDuration ?? 0}s</span>
                      {msg.voicePlayed && (
                        <div className="w-1.5 h-1.5 rounded-full bg-green-400" title="已播放" />
                      )}
                    </button>
                  ) : (
                    /* ---- user text bubble ---- */
                    <div
                      className="px-4 py-3 rounded-2xl rounded-tr-sm"
                      style={{
                        background: 'var(--primary)',
                        color: 'var(--primary-foreground)',
                        fontSize: '0.88rem',
                        lineHeight: 1.6,
                      }}
                    >
                      {msg.text}
                    </div>
                  )
                ) : (
                  <div
                    className="px-4 py-3 rounded-2xl rounded-tl-sm"
                    style={{
                      background: msg.response?.riskLevel !== 'none'
                        ? riskBgColor(msg.response!.riskLevel)
                        : 'var(--card)',
                      border: msg.response?.riskLevel !== 'none'
                        ? `1px solid ${riskBorderColor(msg.response!.riskLevel)}30`
                        : '1px solid var(--border)',
                      fontSize: '0.88rem',
                      lineHeight: 1.7,
                      color: 'var(--foreground)',
                    }}
                  >
                    {/* Badges row */}
                    <div className="flex items-center gap-1.5 mb-2 flex-wrap">
                      {/* AI badge */}
                      {msg.response?.aiEnhanced && (
                        <div
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
                          style={{
                            fontSize: '0.7rem',
                            background: 'rgba(245,158,11,0.12)',
                            color: '#f59e0b',
                            border: '1px solid rgba(245,158,11,0.3)',
                          }}
                        >
                          <Sparkles size={10} />
                          AI 生成
                        </div>
                      )}
                      {/* Risk badge */}
                      {msg.response?.riskLevel && msg.response.riskLevel !== 'none' && (
                        <div
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
                          style={{
                            fontSize: '0.7rem',
                            background: `${riskBorderColor(msg.response.riskLevel)}20`,
                            color: riskBorderColor(msg.response.riskLevel),
                            border: `1px solid ${riskBorderColor(msg.response.riskLevel)}40`,
                          }}
                        >
                          {riskLabel(msg.response.riskLevel)}
                        </div>
                      )}
                    </div>

                    {/* Message content */}
                    {msg.id === streamingMsgId && !msg.response?.text ? (
                      <div className="flex items-center gap-1.5 py-1.5">
                        <span className="block w-2 h-2 rounded-full" style={{ background: 'var(--primary)', animation: 'typing-bounce 1.4s infinite both', animationDelay: '0s' }} />
                        <span className="block w-2 h-2 rounded-full" style={{ background: 'var(--primary)', animation: 'typing-bounce 1.4s infinite both', animationDelay: '0.2s' }} />
                        <span className="block w-2 h-2 rounded-full" style={{ background: 'var(--primary)', animation: 'typing-bounce 1.4s infinite both', animationDelay: '0.4s' }} />
                      </div>
                    ) : (
                      <div
                        className="msg-content"
                        dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.response?.text || msg.text) }}
                      />
                    )}

                    {/* 情绪分析提示 */}
                    {msg.role === 'bot' && msg.response?.sentiment &&
                      msg.response.sentiment.label !== 'neutral' && msg.response.sentiment.advice && (
                      (() => {
                        const s = msg.response.sentiment!;
                        const sentimentMeta: Record<string, { emoji: string; label: string; color: string; bg: string }> = {
                          anxious: { emoji: '😰', label: '焦虑', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
                          angry: { emoji: '😠', label: '愤怒', color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
                          confused: { emoji: '🤔', label: '困惑', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
                          negative: { emoji: '😟', label: '消极', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
                          positive: { emoji: '😊', label: '积极', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
                        };
                        const meta = sentimentMeta[s.label] || { emoji: '💬', label: s.label, color: '#6b7280', bg: 'rgba(107,114,128,0.1)' };
                        return (
                          <div className="mt-3 p-2.5 rounded-lg flex gap-2 items-start"
                            style={{ background: meta.bg, border: `1px solid ${meta.color}33` }}>
                            <span style={{ fontSize: 16, lineHeight: 1.2 }}>{meta.emoji}</span>
                            <div className="flex-1">
                              <div className="flex items-center gap-1.5 mb-0.5">
                                <span className="text-xs font-semibold" style={{ color: meta.color }}>
                                  情绪识别 · {meta.label}
                                </span>
                                <span className="text-[10px] opacity-60">
                                  {Math.round(s.confidence * 100)}%
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed" style={{ color: 'var(--foreground)', opacity: 0.85 }}>
                                {s.advice}
                              </p>
                            </div>
                          </div>
                        );
                      })()
                    )}

                    {/* Action buttons */}
                    {(msg.response?.showEmergency || msg.response?.showReport) && (
                      <div className="flex gap-2 mt-3 flex-wrap">
                        {msg.response.showEmergency && (
                          <a
                            href="tel:96110"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
                            style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)' }}
                          >
                            <Phone size={12} />
                            立即拨打 96110
                          </a>
                        )}
                        {msg.response.showReport && (
                          <button
                            onClick={() => navigate('/report')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
                            style={{ background: 'rgba(245,158,11,0.12)', color: 'var(--accent)', border: '1px solid rgba(245,158,11,0.3)' }}
                          >
                            <Flag size={12} />
                            一键举报
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Quick replies */}
                {msg.role === 'bot' && msg.response?.quickReplies && msg.response.quickReplies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.response.quickReplies.map(qr => (
                      <button
                        key={qr}
                        onClick={() => sendMessage(qr)}
                        className="px-3 py-1 rounded-full text-xs transition-all hover:opacity-80"
                        style={{
                          border: '1px solid var(--border)',
                          color: 'var(--muted-foreground)',
                          background: 'var(--muted)',
                        }}
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                )}

                {/* Timestamp */}
                <span style={{ fontSize: '0.65rem', color: 'var(--muted-foreground)' }}>
                  {msg.timestamp.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Typing indicator */}
        {isTyping && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-3"
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: 'var(--primary-gradient)' }}
            >
              <Shield size={14} style={{ color: 'var(--primary-foreground)' }} />
            </div>
            <div
              className="px-4 py-3 rounded-2xl rounded-tl-sm flex items-center gap-1.5"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              {[0, 1, 2].map(i => (
                <motion.div
                  key={i}
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ background: 'var(--muted-foreground)' }}
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </div>
          </motion.div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Emergency banner */}
      <div
        className="flex-shrink-0 mx-3 sm:mx-4 md:mx-6 mb-2 px-3 md:px-4 py-2 rounded-xl flex items-center justify-between gap-2"
        style={{
          background: 'rgba(239,68,68,0.05)',
          border: '1px solid rgba(239,68,68,0.15)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle size={14} className="flex-shrink-0" style={{ color: '#ef4444' }} />
          <span className="text-[11px] md:text-xs truncate" style={{ color: 'var(--muted-foreground)' }}>
            紧急情况请直接拨打反诈热线
          </span>
        </div>
        <a
          href="tel:96110"
          className="text-sm font-extrabold flex-shrink-0 tracking-wide"
          style={{ color: '#ef4444', fontFamily: '"Rajdhani", monospace' }}
        >
          96110
        </a>
      </div>

      {/* Input */}
      <div className="flex-shrink-0 px-3 sm:px-4 md:px-6 pb-3 md:pb-4">
        {/* image preview bar */}
        {showImagePreview && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-3 p-3 rounded-xl flex items-start gap-3"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
          >
            <img
              src={imagePreviewUrl}
              alt="预览"
              className="w-16 h-16 rounded-lg object-cover flex-shrink-0"
            />
            <div className="flex-1 flex flex-col gap-2">
              <input
                value={imageCaption}
                onChange={e => setImageCaption(e.target.value)}
                placeholder="添加图片说明（可选）…"
                className="bg-transparent outline-none text-sm flex-1"
                style={{ color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px' }}
              />
              <div className="flex gap-2">
                <button
                  onClick={sendImageMessage}
                  className="px-3 py-1 rounded-lg text-xs font-medium"
                  style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                >
                  发送图片
                </button>
                <button
                  onClick={cancelImagePreview}
                  className="px-3 py-1 rounded-lg text-xs"
                  style={{ border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}
                >
                  取消
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* recording banner */}
        {isRecording && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-3 p-3 rounded-xl flex items-center gap-3"
            style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}
          >
            <motion.div
              className="w-3 h-3 rounded-full"
              style={{ background: '#ef4444' }}
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1, repeat: Infinity }}
            />
            <div className="flex flex-col gap-0.5 min-w-0">
              <span style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 500 }}>
                正在录音 {recordingDuration}s …
              </span>
              {transcribingText && (
                <span style={{ fontSize: '0.72rem', color: 'var(--muted-foreground)' }} className="truncate">
                  "{transcribingText}"
                </span>
              )}
            </div>
            <div className="flex-1" />
            <button
              onClick={cancelRecording}
              className="p-1.5 rounded-lg"
              style={{ color: 'var(--muted-foreground)' }}
            >
              <Trash2 size={16} />
            </button>
            <button
              onClick={stopRecording}
              className="p-1.5 rounded-lg"
              style={{ color: '#ef4444' }}
            >
              <Square size={16} />
            </button>
          </motion.div>
        )}

        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl"
          style={{
            background: 'var(--card)',
            border: '1px solid var(--border)',
          }}
        >
          {/* image upload button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isTyping || isRecording}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-all flex-shrink-0"
            style={{ color: 'var(--muted-foreground)' }}
            title="发送图片"
          >
            <Image size={18} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />

          {/* voice record button */}
          <button
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isTyping}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all flex-shrink-0 ${isRecording ? '' : ''}`}
            style={{ color: isRecording ? '#ef4444' : 'var(--muted-foreground)' }}
            title={isRecording ? '停止录音' : '语音输入'}
          >
            {isRecording ? <Square size={16} /> : <Mic size={18} />}
          </button>

          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isRecording ? '正在录音…' : '描述你遇到的情况，或询问任何反诈问题…'}
            disabled={isTyping || isRecording}
            className="flex-1 bg-transparent outline-none text-sm min-w-0"
            style={{ color: 'var(--foreground)' }}
          />
          {streamingMsgId ? (
            <button
              onClick={stopStreaming}
              className="w-8 h-8 rounded-lg flex items-center justify-center transition-all flex-shrink-0"
              style={{
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                color: '#fff',
                animation: 'stop-pulse 1.5s ease-in-out infinite',
              }}
              title="停止生成"
            >
              <Square size={12} />
            </button>
          ) : (
            <button
              onClick={handleSend}
              disabled={!input.trim() || isTyping || isRecording}
              className="w-8 h-8 rounded-lg flex items-center justify-center transition-all flex-shrink-0"
              style={{
                background: input.trim() && !isTyping && !isRecording ? 'var(--primary)' : 'var(--muted)',
                color: input.trim() && !isTyping && !isRecording ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
              }}
            >
              <Send size={14} />
            </button>
          )}
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--muted-foreground)', marginTop: 6, textAlign: 'center' }}>
          支持文字、图片、语音输入。本系统基于规则引擎提供参考建议，不构成法律意见。遇到紧急情况请拨打 110 或 96110
        </div>
      </div>

      <style>{`
        .msg-content .msg-h2 {
          font-weight: 600;
          font-size: 0.92rem;
          color: var(--foreground);
          margin-bottom: 6px;
          margin-top: 4px;
        }
        .msg-content strong { color: var(--foreground); font-weight: 600; }
        .msg-content code {
          background: rgba(79,110,247,0.12);
          color: var(--primary);
          padding: 1px 5px;
          border-radius: 4px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.82em;
        }
        .msg-content .msg-bullet { margin: 2px 0; }
        .msg-content .msg-num { margin: 3px 0; }
      `}</style>
    </div>
    </>
  );
}
