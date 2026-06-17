<template>
	<view class="container">
		<!-- Header -->
		<view class="header" :style="{ paddingTop: statusBarHeight + 'px' }">
			<view class="header-bg">
				<view class="h-orb h-orb-1"></view>
				<view class="h-orb h-orb-2"></view>
				<view class="h-grid"></view>
			</view>
			<view class="header-top">
				<view class="header-left">
					<view class="header-icon-wrap">
						<text class="header-icon">🛡️</text>
						<view class="header-dot"></view>
					</view>
					<view class="header-bar">
						<text class="header-title">智能反诈对话</text>
						<view class="header-sub-row">
							<view class="ai-badge-sm" :class="{ active: useAi }">
								<text>{{ useAi ? 'AI 增强' : '规则引擎' }}</text>
							</view>
							<text class="header-sub">实时识别诈骗话术</text>
						</view>
					</view>
				</view>
				<view class="header-actions">
					<view :class="['ai-toggle', { active: useAi }]" @click="toggleAi">
						<view class="toggle-thumb"></view>
					</view>
					<view class="header-action-btn" @click="startNewSession" v-if="messages.length > 0">
						<text class="action-icon">＋</text>
					</view>
					<view class="history-btn" @click="showHistory = true">
						<text class="history-icon">📋</text>
					</view>
				</view>
			</view>
		</view>

		<!-- Session risk banner -->
		<view class="session-risk" v-if="sessionRiskLevel" :class="'session-' + sessionRiskLevel">
			<view class="sr-left">
				<view class="sr-icon-ring" :class="'sr-ring-' + sessionRiskLevel">
					<text class="sr-icon">{{ riskEmoji(sessionRiskLevel) }}</text>
				</view>
				<view class="sr-info">
					<text class="sr-title">对话风险等级</text>
					<text class="sr-level">{{ riskLabel(sessionRiskLevel) }}风险</text>
				</view>
			</view>
			<text class="sr-action" v-if="sessionRiskLevel === 'critical' || sessionRiskLevel === 'high'" @click="emergencyReport">立即举报</text>
		</view>

		<!-- Chat messages -->
		<scroll-view class="chat-list" scroll-y :scroll-into-view="scrollTo" @scrolltoupper="loadHistory" :enable-flex="true" :refresher-enabled="true" :refresher-triggered="historyLoading" @refresherrefresh="loadHistory">
			<!-- Welcome / empty guide -->
			<view class="welcome-guide" v-if="messages.length === 0 && !historyLoading">
				<view class="wg-hero">
					<view class="wg-shield-wrap">
						<text class="wg-shield">🛡️</text>
						<view class="wg-pulse-ring"></view>
					</view>
					<text class="wg-title">智能反诈助手</text>
					<text class="wg-sub">我是你的AI防骗顾问，可以帮你识别诈骗话术、分析可疑内容</text>
				</view>
				<view class="wg-cards">
					<view class="wg-card" @click="sendQuickReply('什么是刷单诈骗？')">
						<view class="wgc-icon-wrap" style="background:rgba(79,110,247,0.08)">
							<text class="wgc-icon">💬</text>
						</view>
						<view class="wgc-info">
							<text class="wgc-title">知识问答</text>
							<text class="wgc-desc">了解各类诈骗手法</text>
						</view>
					</view>
					<view class="wg-card" @click="sendQuickReply('我遇到了可疑情况，帮我分析一下')">
						<view class="wgc-icon-wrap" style="background:rgba(245,158,11,0.08)">
							<text class="wgc-icon">🔍</text>
						</view>
						<view class="wgc-info">
							<text class="wgc-title">风险分析</text>
							<text class="wgc-desc">判断对话是否有风险</text>
						</view>
					</view>
					<view class="wg-card" @click="pickImage">
						<view class="wgc-icon-wrap" style="background:rgba(16,185,129,0.08)">
							<text class="wgc-icon">🖼️</text>
						</view>
						<view class="wgc-info">
							<text class="wgc-title">图片识别</text>
							<text class="wgc-desc">分析截图是否有诈</text>
						</view>
					</view>
					<view class="wg-card" @click="sendQuickReply('我想了解一下投资骗局')">
						<view class="wgc-icon-wrap" style="background:rgba(139,92,246,0.08)">
							<text class="wgc-icon">📖</text>
						</view>
						<view class="wgc-info">
							<text class="wgc-title">案例学习</text>
							<text class="wgc-desc">查看真实诈骗案例</text>
						</view>
					</view>
				</view>
				<view class="wg-quick-words">
					<text class="wgqw-label">试试问这些：</text>
					<view class="wgqw-list">
						<view class="wgqw-item" v-for="(w, i) in welcomeWords" :key="i" @click="sendQuickReply(w)">{{ w }}</view>
					</view>
				</view>
			</view>
			<view class="load-more-tip" v-if="historyLoading">
				<view class="lm-spinner"></view>
				<text>加载历史中...</text>
			</view>
			<view class="load-more-tip" v-else-if="!hasMoreHistory && messages.length > 0">— 已加载全部消息 —</view>
			<view v-for="(msg, index) in messages" :key="msg.id || index" :id="'msg-' + index">
				<!-- Timestamp divider -->
				<view class="time-divider" v-if="index === 0 || (msg.created_at && messages[index-1].created_at && (new Date(msg.created_at).getTime() - new Date(messages[index-1].created_at).getTime()) > 300000)">
					<text class="time-text">{{ formatTime(msg.created_at) }}</text>
				</view>
				<!-- User message -->
				<view class="message-row user-row" v-if="msg.role === 'user'">
					<view class="message-bubble user-bubble" :class="{ 'img-bubble': msg.type === 'image' }">
						<view v-if="msg.type === 'image'" class="img-msg-wrap">
							<image class="msg-image" :src="msg.image_url || msg.text" mode="widthFix" @click="previewImage(msg.image_url || msg.text)"></image>
							<text class="img-caption" v-if="msg.image_caption">{{ msg.image_caption }}</text>
						</view>
						<view v-else-if="msg.type === 'voice'" class="voice-wave-wrap" @click="playVoice(msg.text)">
							<text class="vv-play">▶</text>
							<view class="voice-wave-bars">
								<view v-for="h in voiceBars" :key="h" class="voice-wave-bar"
									:style="{ height: h + 'rpx', background: 'rgba(255,255,255,' + (msg.voice_duration ? 0.9 : 0.5) + ')' }" />
							</view>
							<text class="voice-wave-dur" v-if="msg.voice_duration">{{ msg.voice_duration }}"</text>
						</view>
						<text v-else>{{ msg.text }}</text>
					</view>
					<image class="message-avatar" :src="userAvatar" mode="aspectFill"></image>
				</view>
				<!-- Bot message -->
				<view class="message-row bot-row" v-else>
					<view class="bot-avatar-wrap">
						<text class="bot-avatar-text">🛡️</text>
					</view>
					<view class="message-bubble bot-bubble">
						<rich-text :nodes="renderMarkdown(msg.text)"></rich-text>
						<view class="msg-meta" v-if="msg.ai_enhanced">
							<text class="ai-mark">AI 分析</text>
						</view>
						<!-- Risk level badge -->
						<view class="risk-tag-row" v-if="msg.risk_level && msg.risk_level !== 'none'">
							<view :class="['risk-tag', 'tag-' + msg.risk_level]">
								<text>{{ riskEmoji(msg.risk_level) }} {{ riskLabel(msg.risk_level) }}风险</text>
							</view>
							<text class="risk-type-name" v-if="msg.detected_fraud_type">{{ msg.detected_fraud_type }}</text>
						</view>
						<!-- Emotion card -->
						<view :class="['emotion-card', 'emo-' + msg.sentiment.label]" v-if="msg.sentiment">
							<view class="emo-top">
								<text class="emo-card-icon">{{ emotionEmoji(msg.sentiment.label) }}</text>
								<text class="emo-card-label">{{ emotionLabel(msg.sentiment.label) }}</text>
							</view>
							<view class="emo-bar-wrap">
								<view class="emo-bar" :style="{ width: Math.round(msg.sentiment.confidence * 100) + '%' }"></view>
							</view>
							<text class="emo-card-conf">可信度 {{ Math.round(msg.sentiment.confidence * 100) }}%</text>
						</view>
					</view>
				</view>
			</view>
			<!-- Typing indicator -->
			<view class="message-row bot-row" v-if="typing">
				<view class="bot-avatar-wrap">
					<text class="bot-avatar-text">🛡️</text>
				</view>
				<view class="typing-indicator">
					<view class="typing-dot"></view>
					<view class="typing-dot"></view>
					<view class="typing-dot"></view>
				</view>
			</view>
			<view id="chat-bottom"></view>
		</scroll-view>

		<!-- Quick replies -->
		<view class="quick-replies" v-if="quickReplies.length > 0">
			<scroll-view scroll-x show-scrollbar="false">
				<view class="quick-replies-inner">
					<view v-for="(qr, i) in quickReplies" :key="i" class="quick-reply-btn" @click="sendQuickReply(qr)">
						<text>{{ qr }}</text>
					</view>
				</view>
			</scroll-view>
		</view>

		<!-- Input area -->
		<view class="input-area">
			<view class="input-more" @click="showMediaMenu = !showMediaMenu">
				<text class="more-icon" :class="{ rotated: showMediaMenu }">+</text>
			</view>
			<view class="input-wrapper">
				<input class="chat-input" v-model="inputText" :placeholder="useAi ? '描述你遇到的诈骗情况...' : '输入消息...'" confirm-type="send" @confirm="sendMessage" :adjust-position="true" />
			</view>
			<view class="stop-btn" v-if="streamingMsgId" @click="stopStream">
				<text class="stop-icon">■</text>
			</view>
			<view v-else class="send-btn" @click="sendMessage" :class="{ disabled: (!inputText.trim() && !pendingFile) || typing }">
				<text class="send-icon">➤</text>
			</view>
		</view>

		<!-- Media menu -->
		<view class="media-menu" v-if="showMediaMenu">
			<view class="media-item" @click="pickImage">
				<view class="media-icon-wrap" style="background:rgba(99,102,241,0.08)"><text class="media-icon">🖼️</text></view>
				<text class="media-label">图片</text>
			</view>
			<view :class="['media-item', isRecording ? 'recording' : '']" @click="isRecording ? stopRecording : startRecording">
				<view class="media-icon-wrap" :style="isRecording ? 'background:rgba(239,68,68,0.12)' : 'background:rgba(245,158,11,0.08)'">
					<text class="media-icon">{{ isRecording ? '⏹️' : '🎙️' }}</text>
				</view>
				<text class="media-label" :style="{ color: isRecording ? '#EF4444' : '#64748B' }">{{ isRecording ? '停止' : '语音' }}</text>
			</view>
			<view class="media-item" @click="showMediaMenu = false">
				<view class="media-icon-wrap" style="background:rgba(148,163,184,0.08)"><text class="media-icon">✖️</text></view>
				<text class="media-label">取消</text>
			</view>
		</view>

		<!-- Recording banner -->
		<view class="recording-banner" v-if="isRecording">
			<view class="rec-left">
				<view class="rec-pulse"></view>
				<text class="rec-text">正在录音 {{ recordingDuration }}s...</text>
			</view>
			<view class="rec-actions">
				<text class="rec-cancel" @click="cancelRecording">丢弃</text>
				<text class="rec-done" @click="stopRecording">完成</text>
			</view>
		</view>

		<!-- Image preview bar -->
		<view class="image-preview-bar" v-if="showImagePreview">
			<image class="preview-thumb" :src="imagePreviewUrl" mode="aspectFill" />
			<input class="preview-caption" v-model="imageCaption" placeholder="添加图片说明（可选）..." />
			<text class="preview-send" @click="sendImageMessage">发送</text>
			<text class="preview-cancel" @click="cancelImagePreview">✕</text>
		</view>

		<!-- Pending image preview (legacy) -->
		<view class="pending-preview" v-if="pendingFile && pendingType === 'image' && !showImagePreview">
			<image class="pending-img" :src="pendingFile" mode="aspectFit"></image>
			<text class="pending-cancel" @click="clearPending">✕</text>
		</view>

		<!-- Emergency bar -->
		<view class="emergency-bar">
			<view class="em-left">
				<text class="em-icon">⚠</text>
				<text class="em-text">紧急情况请直接拨打</text>
			</view>
			<text class="em-phone" @click="call96110">96110</text>
		</view>

		<!-- Disclaimer -->
		<view class="chat-disclaimer">AI 生成内容仅供参考，请以警方判断为准</view>

		<!-- History drawer -->
		<view class="history-overlay" v-if="showHistory" @click="showHistory = false">
			<view class="history-drawer" @click.stop>
				<view class="drawer-header">
					<text class="drawer-title">对话历史</text>
					<text class="drawer-close" @click="showHistory = false">✕</text>
				</view>
				<scroll-view class="drawer-list" scroll-y>
					<view v-for="s in sessions" :key="s.id" :class="['hist-item', { current: s.id === sessionId }]" @click="switchSession(s)">
						<view class="hist-info">
							<text class="hist-msg">{{ s.last_message || '(空)' }}</text>
							<text class="hist-time">{{ s.started_at ? s.started_at.slice(0, 16) : '' }}</text>
						</view>
						<view :class="['hist-risk', s.risk_level !== 'none' ? 'risk-' + s.risk_level : '']">
							{{ s.risk_level !== 'none' ? riskLabel(s.risk_level) : '安全' }}
						</view>
					</view>
					<view class="empty-hint" v-if="sessions.length === 0">暂无历史对话</view>
				</scroll-view>
			</view>
		</view>
	</view>
</template>

<script>
import { sendChat, getChatSessions, getChatSessionDetail, streamChat, fileToBase64, compressImage, uploadChatFile } from '@/common/api.js'
import { state } from '@/common/store.js'

export default {
	data() {
		return {
			scrollTo: '',
			inputText: '',
			messages: [],
			sessionId: '',
			statusBarHeight: 0,
			typing: false,
			streamingMsgId: null,
			quickReplies: [],
			hasMoreHistory: true,
			historyLoading: false,
			useAi: true,  // 默认 AI 增强（参照 PC 端）
			showMediaMenu: false,
			/* 图片：参照 PC 端用 base64 内联 */
			showImagePreview: false,
			imagePreviewUrl: '',
			imageCaption: '',
			pendingImageBase64: null,
			pendingFile: '',
			pendingType: '',
			/* 语音：改进录音 UI */
			isRecording: false,
			recordingDuration: 0,
			_recStartTime: 0,
			_recTimer: null,
			_mediaRecorder: null,
			_chunks: [],
			_cancelling: false,  /* 防止 cancel 后 onstop 覆盖状态 */
			/* 播放 */
			playingVoiceId: null,
			_audioCtx: null,
			voiceBars: [3,6,4,8,5,9,4,6,7,3,5,8,4,6,5,3,7,4],
			showHistory: false,
			sessions: [],
			streamAbort: null,
			voiceDuration: 0,
			welcomeWords: [
				'什么是刷单诈骗？',
				'如何识别假冒公检法？',
				'我遇到了可疑链接',
				'投资理财骗局有哪些特征？',
				'收到陌生转账请求怎么办？',
				'帮我分析这条短信有没有风险',
			]
		}
	},
	computed: {
		userAvatar() { return state.user ? (state.user.avatar || '/static/logo.png') : '/static/logo.png' },
		sessionRiskLevel() {
			const levels = ['critical', 'high', 'medium', 'low']
			for (const lvl of levels) {
				if (this.messages.some(m => m.risk_level === lvl)) return lvl
			}
			return ''
		}
	},
	onLoad() {
		const systemInfo = uni.getSystemInfoSync()
		this.statusBarHeight = (systemInfo.statusBarHeight || 20) + 10
	},
	onShow() {
		// Preload sessions
		this.loadSessions()
	},
	methods: {
		/* ---- session mgmt ---- */
		async loadSessions() {
			if (!state.user || !state.user.id) return
			try {
				const res = await getChatSessions(state.user.id)
				// ApiResponse: { success, message, data: { list, total, page, page_size } }
				this.sessions = (res.data && res.data.list) || []
			} catch (e) { /* ignore */ }
		},
		async switchSession(s) {
			this.showHistory = false
			this.sessionId = s.id
			this.messages = []
			this.quickReplies = []
			this.historyLoading = true
			try {
				const res = await getChatSessionDetail(s.id)
				// ApiResponse: { success, message, data: { messages, ... } }
				if (res.data && res.data.messages) {
					this.messages = res.data.messages.map(m => ({
						...m,
						emotion: m.sentiment ? m.sentiment.label : undefined,
						image_caption: m.type === 'image' ? m.text : '',
						text: m.type === 'image' ? (m.image_url || m.text) : m.text
					}))
				}
			} catch (e) { /* ignore */ }
			finally {
				this.historyLoading = false
				this.$nextTick(() => this.scrollToBottom())
			}
		},
		async loadHistory() {
			this.historyLoading = true
			// Load more sessions if current session history
			uni.showToast({ title: '下拉查看历史会话', icon: 'none', duration: 1200 })
			setTimeout(() => { this.historyLoading = false }, 500)
		},

		/* ---- message send ---- */
		async sendMessage() {
			const text = this.inputText.trim()
			const hasImage = this.pendingType === 'image' && !!this.pendingImageBase64
			const hasVoice = this.pendingType === 'voice' && !!this.pendingFile
			if (!text && !hasImage && !hasVoice) return
			if (this.typing) return
			if (!state.user || !state.user.id) {
				uni.showToast({ title: '请先登录', icon: 'none' })
				return
			}

			let msgType = 'text'
			let displayText = text
			let imageUrl = ''
			let voiceUrl = ''
			let voiceDur = 0

			// 图片：转 base64 内联（参照 PC 端 Chat.tsx）
			if (hasImage) {
				msgType = 'image'
				imageUrl = this.pendingImageBase64
				displayText = this.imageCaption.trim() || '请分析这张图片，判断其中的内容是否存在诈骗风险'
			}
			// 语音：先上传音频文件到服务器，获取访问 URL
			if (hasVoice) {
				msgType = 'voice'
				voiceDur = this.voiceDuration
				displayText = text || `语音 ${voiceDur}s`
				const raw = this.pendingFile
				if (raw.startsWith('data:')) {
					// H5 端已是 base64 data URL，直接内联传
					voiceUrl = raw
				} else {
					// 微信小程序 / App 端：先上传音频文件再获取 URL（比 base64 内联更可靠）
					try {
						const upRes = await uploadChatFile(state.user.id, raw, 'voice')
						voiceUrl = (upRes.data && upRes.data.url) || upRes.url || ''
						if (!voiceUrl) {
							try { voiceUrl = await fileToBase64(raw) } catch (_e) { voiceUrl = raw }
						}
					} catch (e) {
						console.error('语音上传失败，降级 base64:', e)
						try { voiceUrl = await fileToBase64(raw) } catch (_e) { voiceUrl = raw }
					}
				}
			}

			this.inputText = ''
			this.showMediaMenu = false
			const savedFile = this.pendingFile
			const savedType = this.pendingType
			this.clearPending()
			this.pendingImageBase64 = null

			// 添加用户消息
			const userMsg = {
				role: 'user',
				text: savedType === 'image' ? savedFile : (displayText || text || '[消息]'),
				id: 'u' + Date.now(),
				type: msgType,
				image_url: savedType === 'image' ? savedFile : '',
				image_caption: savedType === 'image' ? (displayText || '') : '',
				voice_duration: voiceDur
			}
			this.messages.push(userMsg)
			this.quickReplies = []
			this.$nextTick(() => this.scrollToBottom())

			this.typing = true

			// AI 增强模式：流式传输
			if (this.useAi && typeof streamChat === 'function') {
				this.startStreamChat(displayText || text, { 
					type: msgType, 
					imageUrl, voiceUrl, 
					voiceDuration: voiceDur 
				})
			} else {
				try {
					const res = await sendChat(state.user.id, displayText || text, this.sessionId, this.useAi, {
						type: msgType,
						imageUrl, voiceUrl,
						voiceDuration: voiceDur,
					})
					this.handleResponse(res)
				} catch (e) { /* handled in api */ }
				finally {
					this.typing = false
					this.$nextTick(() => this.scrollToBottom())
				}
			}
		},
		startStreamChat(msg, opts = {}) {
			const botMsgId = 'b' + Date.now()
			this.messages.push({
				role: 'bot', text: '', id: botMsgId,
				ai_enhanced: true
			})
			this.streamingMsgId = botMsgId
			let fullText = ''
			let settled = false

			const settle = (label) => {
				if (settled) return true
				settled = true
				return false
			}

			// 安全超时：120 秒后强制重置状态（防止回调永不触发导致 typing 卡死）
			const safetyTimer = setTimeout(() => {
				if (settle('timeout')) return
				if (this.streamAbort && typeof this.streamAbort.abort === 'function') {
					this.streamAbort.abort()
				}
				this.typing = false
				this.streamingMsgId = null
				this.streamAbort = null
				const idx = this.messages.findIndex(m => m.id === botMsgId)
				if (idx !== -1 && !this.messages[idx].text) {
					this.messages[idx].text = 'AI 响应超时，请稍后重试。'
				}
				uni.showToast({ title: '响应超时，请重试', icon: 'none', duration: 2000 })
			}, 120000)

			this.streamAbort = streamChat(state.user.id, msg, this.sessionId, {
				useAi: true,
				type: opts.type || 'text',
				imageUrl: opts.imageUrl || '',
				voiceUrl: opts.voiceUrl || '',
				voiceDuration: opts.voiceDuration || 0,
				onChunk: (data) => {
					if (data && data.__session) {
						this.sessionId = data.__session
						return
					}
					fullText += (typeof data === 'string' ? data : '')
					const idx = this.messages.findIndex(m => m.id === botMsgId)
					if (idx !== -1) this.messages[idx].text = fullText
					this.$nextTick(() => this.scrollToBottom())
				},
				onDone: (data) => {
					clearTimeout(safetyTimer)
					if (settle('done')) return
					this.typing = false
					this.streamingMsgId = null
					this.streamAbort = null
					const idx = this.messages.findIndex(m => m.id === botMsgId)
					if (idx !== -1) {
						this.messages[idx].text = data.text || fullText
						this.messages[idx].risk_level = data.risk_level
						this.messages[idx].detected_fraud_type = data.detected_fraud_type
						this.messages[idx].sentiment = data.sentiment
						this.messages[idx].ai_enhanced = data.ai_enhanced || true
					}
					this.sessionId = data.session_id || this.sessionId
					if (data.quick_replies) this.quickReplies = data.quick_replies
					if (data.points_earned > 0) {
						uni.showToast({ title: '+' + data.points_earned + '积分', icon: 'none', duration: 1500 })
					}
					if (data.badge_unlocked) {
						uni.showToast({ title: '🎖解锁新勋章: ' + data.badge_unlocked.name, icon: 'none', duration: 2000 })
					}
					this.$nextTick(() => this.scrollToBottom())
				},
				onError: (err) => {
					clearTimeout(safetyTimer)
					if (settle('error')) return
					this.typing = false
					this.streamingMsgId = null
					this.streamAbort = null
					const idx = this.messages.findIndex(m => m.id === botMsgId)
					if (idx !== -1 && !fullText) {
						this.messages[idx].text = '抱歉，AI服务暂时不可用，请稍后重试。'
					}
				}
			})
		},
		handleResponse(res) {
			// res = { success, message, data }  ← ApiResponse 包装
			const data = res.data
			if (!data) {
				this.messages.push({
					role: 'bot', text: '收到回复，但格式异常，请重试。',
					id: 'b' + Date.now()
				})
				return
			}
			this.sessionId = data.session_id || ''
			const msg = data.message
			if (!msg) {
				this.messages.push({
					role: 'bot', text: '收到回复，但格式异常，请重试。',
					id: 'b' + Date.now()
				})
				return
			}
			this.messages.push({
				role: 'bot', text: msg.text || '',
				risk_level: msg.risk_level,
				detected_fraud_type: msg.detected_fraud_type,
				sentiment: msg.sentiment,
				ai_enhanced: msg.ai_enhanced || false,
				id: msg.id || ('b' + Date.now())
			})
			if (msg.quick_replies) this.quickReplies = msg.quick_replies
			if (data.points_earned > 0) {
				uni.showToast({ title: '+' + data.points_earned + '积分', icon: 'none', duration: 1500 })
			}
			if (data.badge_unlocked) {
				uni.showToast({ title: '🎖解锁新勋章: ' + data.badge_unlocked.name, icon: 'none', duration: 2000 })
			}
		},

		/* ---- media ---- */
		pickImage() {
			this.showMediaMenu = false
			uni.chooseImage({
				count: 1,
				sizeType: ['compressed'],
				sourceType: ['album', 'camera'],
				success: async (res) => {
					const fp = res.tempFilePaths[0]
					this.pendingFile = fp
					this.pendingType = 'image'
					// 压缩并转 base64（参照 PC 端做法）
					try {
						this.pendingImageBase64 = await compressImage(fp)
					} catch (e) {
						try {
							this.pendingImageBase64 = await fileToBase64(fp)
						} catch (e2) {
							uni.showToast({ title: '图片处理失败', icon: 'none' })
							return
						}
					}
					// 显示图片预览栏（参照 PC 端 image preview bar）
					if (this.pendingImageBase64) {
						this.showImagePreview = true
						this.imagePreviewUrl = fp
						this.imageCaption = ''
					}
				}
			})
		},
		/* 录音：开始 */
		startRecording() {
			if (this.typing) return
			this.showMediaMenu = false
			this._cancelling = false
			this._recStartTime = Date.now()
			this.recordingDuration = 0
			this.isRecording = true

			// #ifdef H5
			navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
				const mt = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
				const rec = new MediaRecorder(stream, { mimeType: mt })
				this._mediaRecorder = rec
				this._chunks = []
				rec.ondataavailable = e => { if (e.data.size > 0) this._chunks.push(e.data) }
				rec.onstop = async () => {
					stream.getTracks().forEach(t => t.stop())
					if (this._cancelling) { this._cancelling = false; this._chunks = []; return }
					this.isRecording = false; this._clearRecTimer()
					const blob = new Blob(this._chunks, { type: 'audio/webm' })
					this._chunks = []
					const dur = Math.max(Math.round((Date.now() - this._recStartTime) / 1000), 1)
					const reader = new FileReader()
					reader.onloadend = () => { this.pendingFile = reader.result; this.pendingType = 'voice'; this.voiceDuration = dur }
					reader.onerror = () => uni.showToast({ title: '语音处理失败', icon: 'none' })
					reader.readAsDataURL(blob)
				}
				rec.onerror = () => { this.isRecording = false; this._clearRecTimer(); uni.showToast({ title: '录音失败', icon: 'none' }) }
				rec.start()
			}).catch(() => { this.isRecording = false; uni.showToast({ title: '无法访问麦克风', icon: 'none' }) })
			// #endif
			// #ifndef H5
			const rec = uni.getRecorderManager()
			this._mediaRecorder = rec
			rec.onStop(res => {
				if (this._cancelling) { this._cancelling = false; return }
				this.isRecording = false; this._clearRecTimer()
				this.voiceDuration = Math.max(Math.round(res.duration / 1000), 1)
				this.pendingFile = res.tempFilePath || ''
				this.pendingType = 'voice'
			})
			rec.onError(() => { this.isRecording = false; this._clearRecTimer(); uni.showToast({ title: '录音失败', icon: 'none' }) })
			rec.start({ format: 'mp3', duration: 60000 })
			// #endif

			this._recTimer = setInterval(() => {
				this.recordingDuration = Math.round((Date.now() - this._recStartTime) / 1000)
			}, 1000)
		},
		/* 停止录音 */
		stopRecording() {
			if (this._mediaRecorder) {
				try {
					// #ifdef H5
					if (this._mediaRecorder.state !== 'inactive') this._mediaRecorder.stop()
					// #endif
					// #ifndef H5
					this._mediaRecorder.stop()
					// #endif
				} catch (e) { /* ignore */ }
			}
		},
		/* 取消录音 */
		cancelRecording() {
			this._cancelling = true  /* 阻止 onstop 回调覆盖状态 */
			if (this._mediaRecorder) {
				try {
					// #ifdef H5
					if (this._mediaRecorder.state !== 'inactive') this._mediaRecorder.stop()
					// #endif
					// #ifndef H5
					this._mediaRecorder.stop()
					// #endif
				} catch (e) { /* ignore */ }
			}
			this._chunks = []
			this.isRecording = false
			this._clearRecTimer()
			this.recordingDuration = 0
			this.pendingFile = ''
			this.pendingType = ''
		},
		_clearRecTimer() {
			if (this._recTimer) { clearInterval(this._recTimer); this._recTimer = null }
		},
		recordVoice() {
			// 向下兼容旧 media menu，改为使用新录音方法
			this.startRecording()
		},
		previewImage(url) {
			uni.previewImage({ urls: [url] })
		},
		playVoice(url) {
			const innerAudio = uni.createInnerAudioContext()
			innerAudio.src = url
			innerAudio.play()
		},
		clearPending() {
			this.pendingFile = ''
			this.pendingType = ''
			this.pendingImageBase64 = null
			this.voiceDuration = 0
		},

		/* ---- helpers ---- */
		toggleAi() {
			this.useAi = !this.useAi
			uni.showToast({ title: this.useAi ? 'AI增强模式' : '规则引擎模式', icon: 'none', duration: 1200 })
		},
		sendQuickReply(text) {
			this.inputText = text
			this.sendMessage()
		},
		startNewSession() {
			this.messages = []
			this.sessionId = ''
			this.quickReplies = []
			this.hasMoreHistory = true
			this.streamingMsgId = null
			this.clearPending()
			this.cancelRecording()
			if (this.streamAbort) { this.streamAbort.abort(); this.streamAbort = null }
		},
		stopStream() {
			if (this.streamAbort && typeof this.streamAbort.abort === 'function') {
				this.streamAbort.abort()
				this.streamAbort = null
			}
			this.typing = false
			this.streamingMsgId = null
			uni.showToast({ title: '已停止生成', icon: 'none', duration: 1500 })
		},
		scrollToBottom() {
			this.scrollTo = 'chat-bottom'
		},
		riskLabel(level) {
			const labels = { critical: '极高', high: '高', medium: '中', low: '低' }
			return labels[level] || '未知'
		},
		riskEmoji(level) {
			const emojis = { critical: '🚨', high: '⚠️', medium: '⚡', low: 'ℹ️' }
			return emojis[level] || '📌'
		},
		emotionEmoji(e) {
			const map = { alert: '🔔', warning: '⚠️', calm: '😊', info: '💡', urgent: '🔥' }
			return map[e] || '💬'
		},
		emotionLabel(e) {
			const map = { alert: '警惕提醒', warning: '风险警告', calm: '安心回复', info: '知识科普', urgent: '紧急警示' }
			return map[e] || ''
		},
		emergencyReport() {
			uni.navigateTo({ url: '/pages/report/report' })
		},
		/* 图片预览栏 - 发送图片（参照 PC 端 sendImageMessage） */
		sendImageMessage() {
			if (!this.pendingImageBase64) return
			const cap = this.imageCaption.trim() || '请分析这张图片，判断其中的内容是否存在诈骗风险'
			const prevUrl = this.imagePreviewUrl
			this.pendingFile = prevUrl
			this.pendingType = 'image'
			this.showImagePreview = false
			this.inputText = cap
			this.sendMessage()
		},
		/* 图片预览栏 - 取消 */
		cancelImagePreview() {
			this.showImagePreview = false
			this.imagePreviewUrl = ''
			this.imageCaption = ''
			this.pendingImageBase64 = null
		},
		/* 拨打 96110 */
		call96110() {
			uni.makePhoneCall({ phoneNumber: '96110' })
		},
		/* 时间格式化 */
		formatTime(ts) {
			if (!ts) return ''
			const d = new Date(ts)
			const now = new Date()
			const h = String(d.getHours()).padStart(2,'0')
			const m = String(d.getMinutes()).padStart(2,'0')
			if (d.toDateString() === now.toDateString()) return `今天 ${h}:${m}`
			const yesterday = new Date(now); yesterday.setDate(yesterday.getDate()-1)
			if (d.toDateString() === yesterday.toDateString()) return `昨天 ${h}:${m}`
			return `${d.getMonth()+1}/${d.getDate()} ${h}:${m}`
		},
		/* 简易 Markdown → rich-text nodes（参照 PC 端 renderMarkdown） */
		renderMarkdown(text) {
			if (!text) return []
			const nodes = []
			const lines = text.split('\n')
			for (let i = 0; i < lines.length; i++) {
				let line = lines[i]
				if (line === '') { nodes.push({ name: 'br' }); continue }
				// ## heading
				if (line.startsWith('## ')) {
					nodes.push({ name: 'div', attrs: { class: 'm-h2' }, children: [{ type: 'text', text: line.slice(3) }] })
					continue
				}
				// • bullet
				if (line.trim().startsWith('•')) {
					nodes.push({ name: 'div', attrs: { class: 'm-bullet' }, children: this._parseInline(line.trim().slice(1).trim()) })
					continue
				}
				// 1. numbered
				if (/^\d+\.\s/.test(line.trim())) {
					const t = line.trim().replace(/^\d+\.\s/, '')
					nodes.push({ name: 'div', attrs: { class: 'm-num' }, children: this._parseInline(t) })
					continue
				}
				nodes.push(...this._parseInline(line))
				if (i < lines.length - 1) nodes.push({ name: 'br' })
			}
			return nodes
		},
		_parseInline(text) {
			if (!text) return [{ type: 'text', text: '' }]
			const parts = []
			let remaining = text
			let lastIdx = 0
			// **bold**
			const boldRe = /\*\*(.+?)\*\*/g
			let m
			while ((m = boldRe.exec(text)) !== null) {
				if (m.index > lastIdx) parts.push({ type: 'text', text: text.slice(lastIdx, m.index) })
				parts.push({ name: 'strong', attrs: { class: 'm-strong' }, children: [{ type: 'text', text: m[1] }] })
				lastIdx = m.index + m[0].length
			}
			if (lastIdx < text.length) parts.push({ type: 'text', text: text.slice(lastIdx) })
			return parts.length > 0 ? parts : [{ type: 'text', text }]
		},
	},
	beforeDestroy() {
		if (this.streamAbort) this.streamAbort.abort()
		if (this._recTimer) clearInterval(this._recTimer)
		if (this._audioCtx) { this._audioCtx.stop(); this._audioCtx.destroy() }
	}
}
</script>

<style scoped>
/* ===== Layout ===== */
.container { display: flex; flex-direction: column; height: 100vh; background: var(--bg-page); }

/* ===== Header ===== */
.header { background: var(--color-primary-gradient); padding: 0 var(--space-md) var(--space-md); position: relative; overflow: hidden; }
.header-bg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.h-orb { position: absolute; border-radius: 50%; background: radial-gradient(circle, rgba(255,255,255,0.12), transparent); animation: orbFloat 6s ease-in-out infinite; }
.h-orb-1 { width: 200rpx; height: 200rpx; top: -60rpx; right: -40rpx; }
.h-orb-2 { width: 140rpx; height: 140rpx; top: 30%; right: 20%; animation-delay: 3s; }
.h-grid { position: absolute; inset: 0; opacity: 0.04; background-image: linear-gradient(rgba(255,255,255,0.8) 1rpx, transparent 1rpx), linear-gradient(90deg, rgba(255,255,255,0.8) 1rpx, transparent 1rpx); background-size: 40rpx 40rpx; mask-image: radial-gradient(ellipse 80% 60% at 50% 30%, black 30%, transparent 70%); }
@keyframes orbFloat { 0%,100% { transform: translate(0,0) scale(1); opacity:0.5 } 50% { transform: translate(20rpx,-16rpx) scale(1.15); opacity:0.8 } }
.header-top { display: flex; align-items: center; justify-content: space-between; position: relative; z-index: 1; }
.header-left { display: flex; align-items: center; flex: 1; }
.header-icon-wrap { width: 72rpx; height: 72rpx; background: rgba(255,255,255,0.15); border-radius: var(--radius-xl); display: flex; align-items: center; justify-content: center; margin-right: var(--space-sm); position: relative; backdrop-filter: blur(10rpx); }
.header-icon { font-size: var(--fs-title); }
.header-dot { position: absolute; bottom: -2rpx; right: -2rpx; width: 18rpx; height: 18rpx; background: #10B981; border-radius: 50%; border: 3rpx solid rgba(99,102,241,0.8); animation: dotBreathe 2s ease-in-out infinite; }
@keyframes dotBreathe { 0%,100% { transform: scale(1) } 50% { transform: scale(1.3) } }
.header-bar { flex: 1; }
.header-title { color: #fff; font-size: var(--fs-title); font-weight: 800; display: block; letter-spacing: 1rpx; }
.header-sub-row { display: flex; align-items: center; margin-top: 6rpx; gap: 10rpx; }
.ai-badge-sm { display: flex; align-items: center; padding: 3rpx 12rpx; border-radius: 10rpx; background: rgba(255,255,255,0.18); font-size: 18rpx; color: rgba(255,255,255,0.7); }
.ai-badge-sm.active { background: rgba(16,185,129,0.7); color: #fff; font-weight: 600; }
.header-sub { color: rgba(255,255,255,0.6); font-size: var(--fs-body-sm); }
.header-actions { display: flex; align-items: center; gap: 14rpx; }
.ai-toggle { width: 56rpx; height: 30rpx; background: rgba(255,255,255,0.25); border-radius: 15rpx; padding: 3rpx; display: flex; align-items: center; transition: background var(--transition-normal); }
.ai-toggle.active { background: #10B981; }
.toggle-thumb { width: 24rpx; height: 24rpx; border-radius: 50%; background: #fff; box-shadow: 0 2rpx 6rpx rgba(0,0,0,0.15); transition: transform var(--transition-normal); }
.ai-toggle.active .toggle-thumb { transform: translateX(26rpx); }
.history-btn { width: 60rpx; height: 60rpx; background: rgba(255,255,255,0.15); border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(10rpx); }
.history-btn:active { background: rgba(255,255,255,0.25); }
.history-icon { font-size: var(--fs-subtitle); }
.header-action-btn { width: 60rpx; height: 60rpx; background: rgba(255,255,255,0.15); border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(10rpx); }
.header-action-btn:active { background: rgba(255,255,255,0.25); }
.action-icon { font-size: 32rpx; color: #fff; font-weight: 300; }
/* ===== Chat List ===== */
.chat-list { flex: 1; padding: var(--space-sm); overflow-y: auto; background: linear-gradient(180deg, var(--bg-page) 0%, #F8FAFC 100%); }
.load-more-tip { display: flex; align-items: center; justify-content: center; gap: 10rpx; text-align: center; color: var(--text-hint); font-size: var(--fs-body-sm); padding: 20rpx 0; }
.lm-spinner { width: 24rpx; height: 24rpx; border: 2rpx solid var(--border-medium); border-top-color: var(--color-primary); border-radius: 50%; animation: spin 0.7s linear infinite; }

/* Welcome guide */
.welcome-guide { padding: var(--space-md) var(--space-sm); animation: fadeIn 0.5s ease-out; }
.wg-hero { display: flex; flex-direction: column; align-items: center; padding: 32rpx 0 20rpx; }
.wg-shield-wrap { position: relative; width: 120rpx; height: 120rpx; display: flex; align-items: center; justify-content: center; margin-bottom: 20rpx; }
.wg-shield { font-size: 72rpx; position: relative; z-index: 1; }
.wg-pulse-ring { position: absolute; inset: -8rpx; border-radius: 50%; border: 2rpx solid rgba(79,110,247,0.15); animation: wgPulse 2.5s ease-out infinite; }
@keyframes wgPulse { 0% { transform: scale(0.9); opacity: 0.7; } 50% { transform: scale(1.05); opacity: 0.3; } 100% { transform: scale(0.9); opacity: 0.7; } }
.wg-title { font-size: var(--fs-heading); font-weight: 800; color: var(--text-title); margin-bottom: 8rpx; }
.wg-sub { font-size: var(--fs-body); color: var(--text-hint); text-align: center; max-width: 500rpx; line-height: 1.6; }
.wg-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16rpx; padding: 0 var(--space-xs); }
.wg-card { display: flex; align-items: center; gap: 14rpx; padding: 20rpx 16rpx; background: var(--bg-card); border-radius: var(--radius-lg); border: 1rpx solid var(--border-light); box-shadow: var(--shadow-sm); transition: all var(--transition-fast); }
.wg-card:active { background: var(--bg-hover); transform: scale(0.97); box-shadow: var(--shadow-md); }
.wgc-icon-wrap { width: 56rpx; height: 56rpx; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.wgc-icon { font-size: 28rpx; }
.wgc-info { flex: 1; min-width: 0; }
.wgc-title { font-size: var(--fs-body); font-weight: 600; color: var(--text-primary); display: block; }
.wgc-desc { font-size: var(--fs-caption); color: var(--text-hint); display: block; margin-top: 2rpx; }
.wg-quick-words { margin-top: 24rpx; padding: 0 var(--space-xs); }
.wgqw-label { font-size: var(--fs-body-sm); color: var(--text-hint); margin-bottom: 12rpx; display: block; }
.wgqw-list { display: flex; flex-wrap: wrap; gap: 10rpx; }
.wgqw-item { font-size: var(--fs-body-sm); color: var(--color-primary); background: var(--color-primary-light); padding: 10rpx 18rpx; border-radius: var(--radius-pill); border: 1rpx solid rgba(79,110,247,0.1); transition: all var(--transition-fast); }
.wgqw-item:active { background: #E0E7FF; transform: scale(0.96); }

/* Time divider */
.time-divider { text-align: center; padding: 16rpx 0; }
.time-text { font-size: var(--fs-caption); color: var(--text-hint); background: var(--bg-page); padding: 4rpx 20rpx; border-radius: var(--radius-pill); }

/* Message rows */
.message-row { display: flex; margin-bottom: 16rpx; align-items: flex-end; }
.user-row { justify-content: flex-end; }
.bot-row { justify-content: flex-start; }
.message-avatar { width: 64rpx; height: 64rpx; border-radius: var(--radius-round); margin-left: 12rpx; flex-shrink: 0; border: 2rpx solid var(--border-light); }
.bot-avatar-wrap { width: 64rpx; height: 64rpx; background: linear-gradient(135deg, #EEF2FF, #E0E7FF); border-radius: var(--radius-round); margin-right: 12rpx; display: flex; align-items: center; justify-content: center; flex-shrink: 0; border: 2rpx solid rgba(99,102,241,0.15); box-shadow: 0 2rpx 8rpx rgba(99,102,241,0.08); }
.bot-avatar-text { font-size: var(--fs-title); }

/* Message bubbles */
.message-bubble { max-width: 520rpx; padding: 20rpx 24rpx; border-radius: var(--radius-xl); font-size: var(--fs-subtitle); line-height: 1.65; word-break: break-all; position: relative; animation: msgIn 0.35s cubic-bezier(0.34,1.56,0.64,1) both; }
@keyframes msgIn { from { opacity: 0; transform: translateY(20rpx) scale(0.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
.user-bubble { background: var(--color-primary-gradient); color: #fff; border-bottom-right-radius: 6rpx; box-shadow: 0 4rpx 16rpx rgba(99,102,241,0.25); }
.user-bubble.img-bubble { background: transparent; padding: 0; box-shadow: none; border-radius: 0; }
.bot-bubble { background: var(--bg-card); color: var(--text-primary); border-bottom-left-radius: 6rpx; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light); }
.img-msg-wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 8rpx; }
.msg-image { max-width: 400rpx; border-radius: var(--radius-lg); display: block; border: 2rpx solid rgba(99,102,241,0.2); box-shadow: 0 4rpx 16rpx rgba(99,102,241,0.15); }
.img-caption { font-size: var(--fs-caption); color: var(--text-hint); text-align: right; max-width: 400rpx; padding: 0 4rpx; line-height: 1.4; }
/* Voice + AI mark */
.voice-wave-wrap { display: flex; align-items: center; gap: 10rpx; }
.vv-play { font-size: 26rpx; }
.voice-wave-bars { display: flex; align-items: flex-end; gap: 3rpx; height: 32rpx; }
.voice-wave-bar { width: 4rpx; border-radius: 2rpx; min-width: 3rpx; }
.voice-wave-dur { font-size: var(--fs-body-sm); color: rgba(255,255,255,0.75); flex-shrink: 0; }
.msg-meta { margin-top: 8rpx; }
.ai-mark { font-size: 18rpx; color: var(--color-primary); background: var(--color-primary-light); padding: 2rpx 10rpx; border-radius: 8rpx; font-weight: 600; }

/* Risk tags */
.risk-tag-row { display: flex; align-items: center; margin-top: 12rpx; gap: 8rpx; flex-wrap: wrap; }
.risk-tag { padding: 4rpx 14rpx; border-radius: var(--radius-sm); font-size: var(--fs-caption); font-weight: 700; }
.tag-critical { background: var(--risk-critical-bg); color: var(--risk-critical); }
.tag-high { background: var(--risk-high-bg); color: var(--risk-high); }
.tag-medium { background: var(--risk-medium-bg); color: var(--risk-medium); }
.tag-low { background: var(--risk-low-bg); color: var(--risk-low); }
.risk-type-name { font-size: var(--fs-caption); color: var(--text-secondary); }

/* Session risk banner */
.session-risk { display: flex; align-items: center; justify-content: space-between; padding: 16rpx 20rpx; margin: 0 var(--space-sm); border-radius: var(--radius-lg); }
.session-critical { background: var(--risk-critical-bg); border: 1rpx solid rgba(220,38,38,0.15); }
.session-high { background: var(--risk-high-bg); border: 1rpx solid rgba(234,88,12,0.15); }
.session-medium { background: var(--risk-medium-bg); border: 1rpx solid rgba(202,138,4,0.15); }
.sr-left { display: flex; align-items: center; gap: 12rpx; }
.sr-icon-ring { width: 52rpx; height: 52rpx; border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; }
.sr-ring-critical { background: rgba(220,38,38,0.12); }
.sr-ring-high { background: rgba(234,88,12,0.12); }
.sr-ring-medium { background: rgba(202,138,4,0.12); }
.sr-icon { font-size: 26rpx; }
.sr-info { display: flex; flex-direction: column; }
.sr-title { font-size: var(--fs-caption); color: var(--text-hint); }
.sr-level { font-size: var(--fs-body-lg); font-weight: 700; }
.session-critical .sr-level { color: var(--risk-critical); }
.session-high .sr-level { color: var(--risk-high); }
.session-medium .sr-level { color: var(--risk-medium); }
.sr-action { font-size: var(--fs-caption); color: #fff; font-weight: 600; padding: 8rpx 20rpx; background: var(--color-danger); border-radius: var(--radius-pill); box-shadow: 0 4rpx 12rpx rgba(239,68,68,0.3); }
/* Typing indicator */
.typing-indicator { background: var(--bg-card); padding: 20rpx 24rpx; border-radius: var(--radius-xl); border-bottom-left-radius: 6rpx; display: flex; align-items: center; gap: 6rpx; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light); }
.typing-dot { width: 12rpx; height: 12rpx; border-radius: 50%; background: var(--color-primary); opacity: 0.3; animation: typingBounce 1.4s ease-in-out infinite; }
.typing-dot:nth-child(2) { animation-delay: 0.2s; }
.typing-dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes typingBounce { 0%,60%,100% { opacity: 0.3; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-8rpx); } }

/* Quick replies */
.quick-replies { padding: 14rpx 0 16rpx; background: rgba(255,255,255,0.95); backdrop-filter: blur(24rpx); border-top: 1rpx solid var(--border-light); position: relative; }
.quick-replies::before { content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: 48rpx; height: 4rpx; background: var(--border-medium); border-radius: 2rpx; }
.quick-replies-inner { display: flex; padding: 0 var(--space-sm); white-space: nowrap; gap: 10rpx; margin-top: 6rpx; }
.quick-reply-btn { padding: 12rpx 24rpx; background: var(--color-primary-light); color: var(--color-primary); border-radius: var(--radius-pill); font-size: var(--fs-body); font-weight: 500; white-space: nowrap; flex-shrink: 0; transition: all var(--transition-fast); border: 1rpx solid rgba(99,102,241,0.08); }
.quick-reply-btn:active { background: #E0E7FF; transform: scale(0.96); box-shadow: 0 2rpx 8rpx rgba(99,102,241,0.12); }

/* Input area */
.input-area { display: flex; align-items: center; padding: 12rpx var(--space-sm); background: var(--bg-card); border-top: 1rpx solid var(--border-light); gap: 12rpx; }
.input-more { width: 64rpx; height: 64rpx; background: var(--bg-input); border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; transition: all var(--transition-fast); }
.input-more:active { background: #E2E8F0; transform: scale(0.94); }
.more-icon { font-size: 36rpx; color: var(--color-primary); font-weight: 500; transition: transform var(--transition-normal); }
.more-icon.rotated { transform: rotate(45deg); }
.input-wrapper { flex: 1; background: var(--bg-input); border-radius: 28rpx; padding: 0 24rpx; transition: all var(--transition-normal); border: 2rpx solid transparent; }
.input-wrapper:focus-within { border-color: var(--color-primary); background: #fff; box-shadow: 0 0 0 4rpx rgba(99,102,241,0.08); }
.chat-input { height: 72rpx; font-size: var(--fs-subtitle); color: var(--text-primary); }
.send-btn { width: 64rpx; height: 64rpx; background: var(--color-primary-gradient); border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; box-shadow: 0 4rpx 14rpx rgba(99,102,241,0.3); transition: all var(--transition-fast); }
.send-btn.disabled { background: var(--border-medium); box-shadow: none; }
.send-btn:active:not(.disabled) { transform: scale(0.92); }
.send-icon { color: #fff; font-size: 28rpx; }
.stop-btn { width: 64rpx; height: 64rpx; background: linear-gradient(135deg, #EF4444, #DC2626); border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; box-shadow: 0 4rpx 14rpx rgba(239,68,68,0.4); animation: stopPulse 1.5s ease-in-out infinite; }
.stop-btn:active { transform: scale(0.9); }
.stop-icon { color: #fff; font-size: 24rpx; font-weight: 700; }
@keyframes stopPulse { 0%,100% { box-shadow: 0 4rpx 14rpx rgba(239,68,68,0.4); } 50% { box-shadow: 0 4rpx 24rpx rgba(239,68,68,0.7); } }
/* Media menu */
.media-menu { display: flex; justify-content: space-around; padding: 24rpx 40rpx; background: var(--bg-card); border-top: 1rpx solid var(--border-light); animation: fadeIn 0.2s ease-out; }
.media-item { text-align: center; }
.media-icon-wrap { width: 88rpx; height: 88rpx; border-radius: var(--radius-xl); display: flex; align-items: center; justify-content: center; margin: 0 auto 8rpx; transition: transform var(--transition-fast); }
.media-item:active .media-icon-wrap { transform: scale(0.92); }
.media-icon { font-size: 40rpx; }
.media-label { font-size: var(--fs-body-sm); color: var(--text-secondary); }

/* Recording banner */
.recording-banner { display: flex; align-items: center; justify-content: space-between; background: rgba(239,68,68,0.06); border: 1rpx solid rgba(239,68,68,0.15); border-radius: var(--radius-lg); padding: var(--space-sm) 20rpx; margin: 0 var(--space-sm) 12rpx; animation: fadeIn 0.2s ease-out; }
.rec-left { display: flex; align-items: center; gap: 12rpx; }
.rec-pulse { width: 16rpx; height: 16rpx; border-radius: 50%; background: #EF4444; animation: recPulse 1s ease-in-out infinite; }
@keyframes recPulse { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:0.3; transform:scale(1.3); } }
.rec-text { color: #EF4444; font-size: var(--fs-body-lg); font-weight: 500; }
.rec-actions { display: flex; gap: 12rpx; }
.rec-cancel { color: var(--text-hint); font-size: var(--fs-body); padding: 8rpx 20rpx; background: var(--bg-input); border-radius: var(--radius-pill); }
.rec-done { color: #fff; font-size: var(--fs-body); font-weight: 500; padding: 8rpx 20rpx; background: #EF4444; border-radius: var(--radius-pill); box-shadow: 0 4rpx 12rpx rgba(239,68,68,0.25); }

/* Image preview */
.image-preview-bar { display: flex; align-items: center; background: var(--bg-card); border: 1rpx solid var(--border-medium); border-radius: var(--radius-lg); padding: var(--space-sm); margin: 0 var(--space-sm) 8rpx; box-shadow: var(--shadow-sm); animation: slideUp 0.25s ease-out; }
.preview-thumb { width: 96rpx; height: 96rpx; border-radius: var(--radius-md); object-fit: cover; flex-shrink: 0; background: var(--bg-input); }
.preview-caption { flex: 1; height: 60rpx; background: var(--bg-input); border-radius: var(--radius-md); padding: 0 var(--space-sm); font-size: var(--fs-body); border: 1rpx solid var(--border-medium); margin: 0 12rpx; }
.preview-send { color: #fff; font-size: var(--fs-body-sm); font-weight: 500; padding: 10rpx 20rpx; background: var(--color-primary); border-radius: var(--radius-lg); white-space: nowrap; flex-shrink: 0; }
.preview-cancel { color: var(--text-hint); font-size: 24rpx; padding: 10rpx 14rpx; flex-shrink: 0; }

/* Emotion card */
.emotion-card { margin-top: 14rpx; padding: 16rpx; border-radius: var(--radius-md); }
.emotion-card.emo-alert { background: rgba(245,158,11,0.06); border: 1rpx solid rgba(245,158,11,0.12); }
.emotion-card.emo-warning { background: rgba(239,68,68,0.06); border: 1rpx solid rgba(239,68,68,0.12); }
.emotion-card.emo-calm { background: rgba(16,185,129,0.06); border: 1rpx solid rgba(16,185,129,0.12); }
.emotion-card.emo-info { background: rgba(100,116,139,0.05); border: 1rpx solid rgba(100,116,139,0.08); }
.emotion-card.emo-urgent { background: rgba(220,38,38,0.08); border: 1rpx solid rgba(220,38,38,0.18); }
.emo-top { display: flex; align-items: center; gap: 8rpx; margin-bottom: 10rpx; }
.emo-card-icon { font-size: 28rpx; }
.emo-card-label { font-size: var(--fs-body-sm); font-weight: 600; }
.emo-alert .emo-card-label { color: #F59E0B; }
.emo-warning .emo-card-label { color: #EF4444; }
.emo-calm .emo-card-label { color: #10B981; }
.emo-info .emo-card-label { color: #64748B; }
.emo-urgent .emo-card-label { color: #DC2626; }
.emo-bar-wrap { height: 6rpx; background: rgba(0,0,0,0.06); border-radius: 3rpx; margin-bottom: 6rpx; overflow: hidden; }
.emo-bar { height: 100%; border-radius: 3rpx; transition: width 0.6s cubic-bezier(0.4,0,0.2,1); }
.emo-alert .emo-bar { background: linear-gradient(90deg, #F59E0B, #FCD34D); }
.emo-warning .emo-bar { background: linear-gradient(90deg, #EF4444, #FCA5A5); }
.emo-calm .emo-bar { background: linear-gradient(90deg, #10B981, #6EE7B7); }
.emo-info .emo-bar { background: linear-gradient(90deg, #64748B, #94A3B8); }
.emo-urgent .emo-bar { background: linear-gradient(90deg, #DC2626, #F87171); }
.emo-card-conf { font-size: var(--fs-caption); color: var(--text-hint); }
/* Emergency bar */
.emergency-bar { display: flex; align-items: center; justify-content: space-between; background: rgba(239,68,68,0.04); border: 1rpx solid rgba(239,68,68,0.1); border-radius: var(--radius-lg); padding: 12rpx 20rpx; margin: 8rpx var(--space-sm); }
.em-left { display: flex; align-items: center; gap: 8rpx; }
.em-icon { font-size: var(--fs-subtitle); }
.em-text { font-size: var(--fs-caption); color: var(--text-hint); }
.em-phone { font-size: 30rpx; font-weight: 800; color: #EF4444; letter-spacing: 2rpx; padding: 4rpx var(--space-sm); border-radius: var(--radius-lg); background: rgba(239,68,68,0.08); }

/* Disclaimer */
.chat-disclaimer { text-align: center; font-size: 18rpx; color: var(--text-hint); padding: 4rpx var(--space-sm) 12rpx; }

/* Pending preview */
.pending-preview { position: relative; padding: var(--space-sm); background: var(--bg-card); border-top: 1rpx solid var(--border-light); }
.pending-img { width: 160rpx; height: 160rpx; border-radius: var(--radius-md); }
.pending-cancel { position: absolute; top: 8rpx; left: 160rpx; width: 40rpx; height: 40rpx; background: rgba(0,0,0,0.5); color: #fff; border-radius: var(--radius-round); display: flex; align-items: center; justify-content: center; font-size: var(--fs-caption); }

/* History drawer */
.history-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(15,23,42,0.5); backdrop-filter: blur(4rpx); z-index: 100; display: flex; justify-content: flex-end; animation: fadeIn 0.2s ease-out; }
.history-drawer { width: 580rpx; height: 100%; background: var(--bg-card); display: flex; flex-direction: column; animation: slideInRight 0.3s cubic-bezier(0.4,0,0.2,1); }
.drawer-header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-xl) var(--space-md) var(--space-md); border-bottom: 1rpx solid var(--border-light); }
.drawer-title { font-size: var(--fs-heading); font-weight: 700; color: var(--text-title); }
.drawer-close { font-size: var(--fs-title); color: var(--text-hint); padding: 8rpx; }
.drawer-list { flex: 1; overflow-y: auto; }
.hist-item { display: flex; align-items: center; padding: 20rpx var(--space-md); border-bottom: 1rpx solid var(--border-light); transition: background var(--transition-fast); }
.hist-item:active { background: var(--bg-hover); }
.hist-item.current { background: var(--color-primary-light); border-left: 4rpx solid var(--color-primary); }
.hist-info { flex: 1; overflow: hidden; }
.hist-msg { font-size: var(--fs-body-lg); color: var(--text-primary); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 360rpx; }
.hist-time { font-size: var(--fs-body-sm); color: var(--text-hint); margin-top: 4rpx; display: block; }
.hist-risk { font-size: var(--fs-caption); padding: 4rpx 12rpx; border-radius: var(--radius-sm); font-weight: 600; color: var(--color-success); background: var(--color-success-light); }
.hist-risk.risk-critical { color: var(--risk-critical); background: var(--risk-critical-bg); }
.hist-risk.risk-high { color: var(--risk-high); background: var(--risk-high-bg); }
.hist-risk.risk-medium { color: var(--risk-medium); background: var(--risk-medium-bg); }
.empty-hint { text-align: center; color: var(--text-hint); font-size: var(--fs-body-lg); padding: 80rpx; }

/* Markdown styles */
.bot-bubble .m-h2 { font-weight: 600; font-size: var(--fs-subtitle); color: var(--text-title); margin: 8rpx 0 4rpx; display: block; }
.bot-bubble .m-strong { font-weight: 600; color: var(--text-title); }
.bot-bubble .m-bullet { margin: 3rpx 0; display: block; }
.bot-bubble .m-num { margin: 4rpx 0; display: block; padding-left: 8rpx; }
</style>
