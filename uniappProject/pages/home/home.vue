<template>
	<view class="container">
		<!-- Header -->
		<view class="header" :style="{ paddingTop: statusBarHeight + 'px' }">
			<view class="header-bg-decor">
				<view class="h-ring h-ring-1"></view>
				<view class="h-ring h-ring-2"></view>
				<view class="h-dot h-dot-1"></view>
				<view class="h-dot h-dot-2"></view>
				<view class="h-dot h-dot-3"></view>
			</view>
			<view class="header-top">
				<view class="header-brand">
					<view class="header-icon">🛡️</view>
					<view class="header-info">
						<text class="header-title">智盾反诈</text>
						<text class="header-slogan">让诈骗无处遁形</text>
					</view>
				</view>
				<view class="header-actions">
					<view class="action-btn" @click="goNotifications">
						<text class="action-icon">🔔</text>
						<view class="badge" v-if="unreadCount > 0">
							<view class="badge-pulse"></view>
							<text>{{ unreadCount > 99 ? '99+' : unreadCount }}</text>
						</view>
					</view>
				</view>
			</view>
			<!-- Fraud Type Search -->
			<view class="search-wrap">
				<view class="search-box" :class="{ 'search-focus': fraudSearchText }">
					<text class="search-icon">🔍</text>
					<input class="search-input" type="text" :value="fraudSearchText"
						placeholder="搜索诈骗类型（刷单、冒充、投资...）"
						@input="onFraudSearchInput" @confirm="onFraudSearchConfirm"
						placeholder-style="color:rgba(255,255,255,0.45)" />
					<text class="search-clear" v-if="fraudSearchText" @click="clearFraudSearch">✕</text>
				</view>
				<view class="search-dropdown" v-if="fraudSearchText && filteredFraudTypes.length > 0">
					<view v-for="(ft, i) in filteredFraudTypes.slice(0,5)" :key="ft.id"
						class="search-result-item" :style="{ animationDelay: (i*0.04)+'s' }" @click="goFraudDetail(ft)">
						<text class="sr-emoji">{{ ft.emoji || '⚠️' }}</text>
						<view class="sr-info">
							<text class="sr-name">{{ ft.name }}</text>
							<text class="sr-desc">{{ ft.short_name }}</text>
						</view>
						<text class="sr-risk" :class="'risk-'+(ft.risk_level||'medium')">{{ getRiskLabel(ft.risk_level) }}</text>
					</view>
				</view>
				<view class="search-dropdown" v-if="fraudSearchText && filteredFraudTypes.length === 0">
					<view class="search-empty">未找到相关诈骗类型</view>
				</view>
			</view>
		</view>

		<!-- Anti-Fraud Gateway Panel -->
		<view class="gateway-panel card-in" style="animation-delay:0.06s">
			<view class="section-header">
				<view class="section-title-wrap">
					<text class="section-title-icon">🛡️</text>
					<text class="section-title">反诈网关</text>
				</view>
				<text class="section-sub">一键检测风险，远离诈骗陷阱</text>
			</view>
			<view class="detect-tabs">
				<view class="detect-tab-track" :style="{ transform: 'translateX(' + tabTrackOffset + ')' }"></view>
				<view v-for="tab in detectTabs" :key="tab.key"
					:class="['detect-tab',{active:detectTab===tab.key}]"
					@click="switchDetectTab(tab.key)">
					<text class="dt-icon">{{ tab.icon }}</text>
					<text>{{ tab.label }}</text>
				</view>
			</view>
			<!-- Link tab -->
			<view class="detect-body fade-in" v-if="detectTab==='link'" :key="'link'">
				<view class="detect-input-row">
					<input class="detect-input" type="text" :value="linkInput"
						placeholder="粘贴可疑链接，如 http://..." @input="onLinkInput" placeholder-style="color:#bbb" />
					<view class="detect-btn" @click="doDetectLink" :class="{loading:detectLoading}">
						<text v-if="!detectLoading">🔗 检测</text>
						<view v-else class="btn-spin"></view>
					</view>
				</view>
				<view class="detect-hint">
					<text class="hint-text" @click="linkInput='http://claim-reward.fake-login.com/verify?code=888'">💡 示例：虚假中奖链接</text>
				</view>
			</view>
			<!-- Content tab -->
			<view class="detect-body fade-in" v-if="detectTab==='content'" :key="'content'">
				<textarea class="detect-textarea" :value="contentInput"
					placeholder="粘贴可疑短信/聊天内容..." @input="onContentInput"
					placeholder-style="color:#bbb" maxlength="1000" />
				<view class="detect-btn-row">
					<text class="detect-hint-count">{{ contentInput.length }}/1000</text>
					<view class="detect-btn" @click="doDetectContent" :class="{loading:contentLoading}">
						<text v-if="!contentLoading">📝 检测</text>
						<view v-else class="btn-spin"></view>
					</view>
				</view>
			</view>
			<!-- Image tab -->
			<view class="detect-body fade-in" v-if="detectTab==='image'" :key="'image'">
				<view class="detect-upload-area" @click="pickImage">
					<template v-if="imageFile">
						<image :src="imageFile" mode="aspectFit" class="upload-preview"></image>
						<view class="upload-overlay">点击更换图片</view>
					</template>
					<template v-else>
						<view class="upload-icon-wrap"><text class="upload-icon">📷</text></view>
						<text class="upload-text">点击上传图片检测</text>
						<text class="upload-sub">支持 jpg/png/bmp/gif/webp</text>
					</template>
				</view>
				<view class="detect-btn-row" v-if="imageFile">
					<view class="detect-btn" @click="doDetectImage" :class="{loading:imageLoading}">
						<text v-if="!imageLoading">🔍 检测图片</text>
						<view v-else class="btn-spin"></view>
					</view>
				</view>
			</view>
			<!-- File tab -->
			<view class="detect-body fade-in" v-if="detectTab==='file'" :key="'file'">
				<view class="detect-upload-area" @click="pickFile">
					<template v-if="filePath">
						<view class="upload-icon-wrap"><text class="upload-icon">📄</text></view>
						<text class="upload-text">{{ fileName }}</text>
						<view class="upload-overlay">点击更换文件</view>
					</template>
					<template v-else>
						<view class="upload-icon-wrap"><text class="upload-icon">📄</text></view>
						<text class="upload-text">点击上传文件检测</text>
						<text class="upload-sub">支持 txt/pdf/doc/docx/log</text>
					</template>
				</view>
				<view class="detect-btn-row" v-if="filePath">
					<view class="detect-btn" @click="doDetectFile" :class="{loading:fileLoading}">
						<text v-if="!fileLoading">🔍 检测文件</text>
						<view v-else class="btn-spin"></view>
					</view>
				</view>
			</view>
			<!-- Detection result -->
			<view class="detect-result fade-in" v-if="detectResult" :class="'result-'+detectResult.risk_level">
				<view class="result-header">
					<text class="result-risk-tag" :class="'tag-'+detectResult.risk_level">{{ getRiskLabel(detectResult.risk_level) }}</text>
					<text class="result-score">风险指数 {{ detectResult.risk_score || 0 }}/100</text>
				</view>
				<view class="result-reasons" v-if="detectResult.reasons && detectResult.reasons.length">
					<text v-for="(r,i) in detectResult.reasons" :key="i" class="result-reason">• {{ r }}</text>
				</view>
				<view class="result-keywords" v-if="detectResult.matched_keywords && detectResult.matched_keywords.length">
					<text class="rk-label">命中关键词：</text>
					<text v-for="(k,i) in detectResult.matched_keywords" :key="i" class="rk-tag">{{ k }}</text>
				</view>
				<view class="result-suggestions" v-if="detectResult.suggestions && detectResult.suggestions.length">
					<text v-for="(s,i) in detectResult.suggestions" :key="i" class="result-suggestion">🛡️ {{ s }}</text>
				</view>
				<view class="result-actions">
					<view class="result-action-btn" @click="clearDetectResult">关闭</view>
					<view class="result-action-btn primary" @click="goReportFromDetect">一键举报</view>
				</view>
			</view>
		</view>

		<!-- User greeting card -->
		<view class="greeting-card card-in" v-if="user">
			<view class="greeting-avatar">
				<image :src="user.avatar || '/static/logo.png'" mode="aspectFill" class="avatar-img"></image>
				<view class="avatar-ring"></view>
			</view>
			<view class="greeting-text">
				<text class="greeting-name">{{ user.nickname || user.username }}</text>
				<view class="greeting-badges-sub">
					<view class="level-tag">
						<text class="level-star">✦</text>
						<text>Lv.{{ user.level || 1 }}</text>
					</view>
					<text class="streak-msg">已守护 {{ streak_days }} 天</text>
				</view>
			</view>
			<view class="greeting-right" @click="goPointsDetail">
				<view class="points-badge">
					<text class="points-num">{{ user.points || 0 }}</text>
					<text class="points-label">积分 ›</text>
				</view>
			</view>
		</view>

		<!-- Stats cards -->
		<view class="stats-row">
			<view v-for="(s, i) in statCards" :key="s.key"
				class="stat-card card-in" :style="{ animationDelay: (0.08 + i * 0.05) + 's' }"
				@click="s.action">
				<view class="stat-icon-wrap" :style="{ background: s.bg }">
					<text class="stat-icon-text">{{ s.icon }}</text>
				</view>
				<text class="stat-num" :style="{ color: s.color }">{{ s.value }}</text>
				<text class="stat-label">{{ s.label }}</text>
			</view>
		</view>

		<!-- Fraud Types Grid -->
		<view class="section card-in" v-if="fraudTypes.length > 0" style="animation-delay:0.1s">
			<view class="section-header">
				<text class="section-title">📖 诈骗类型百科</text>
				<text class="section-more" @click="goKnowledge">查看全部 ›</text>
			</view>
			<view class="fraud-grid">
				<view v-for="(ft, i) in fraudTypes" :key="ft.id"
					class="fraud-card card-in" :style="{ animationDelay: (0.12 + i * 0.03) + 's', backgroundColor: getTypeBg(ft.color) }"
					@click="goFraudDetail(ft)">
					<text class="fraud-emoji">{{ ft.emoji || '⚠️' }}</text>
					<text class="fraud-name">{{ ft.name }}</text>
					<text class="fraud-short">{{ ft.short_name || '' }}</text>
					<view class="fraud-bottom">
						<text class="fraud-cases">{{ ft.case_count || 0 }} 案例</text>
						<text class="fraud-arrow">→</text>
					</view>
					<view class="fraud-card-shine"></view>
				</view>
			</view>
		</view>

		<!-- Scenario Recommendations -->
		<view class="section card-in" v-if="scenarios.length > 0" style="animation-delay:0.14s">
			<view class="section-header">
				<text class="section-title">🎭 情景模拟推荐</text>
				<text class="section-more" @click="goScenarios">全部场景 ›</text>
			</view>
			<view class="scenario-list">
				<view v-for="(s, i) in scenarios" :key="s.id"
					class="scenario-card card-in" :style="{ animationDelay: (0.16 + i * 0.04) + 's' }"
					@click="goScenarioDetail(s)">
					<view class="sc-top">
						<view class="sc-emoji-wrap">
							<text class="sc-emoji">{{ s.emoji || '🎭' }}</text>
						</view>
						<view class="sc-info">
							<text class="sc-title">{{ s.title }}</text>
							<text class="sc-desc">{{ s.description || '' }}</text>
						</view>
					</view>
					<view class="sc-bottom">
						<view class="sc-stars">
							<text v-for="i in [1,2,3,4,5]" :key="i"
								class="star" :class="{ filled: i <= getDifficultyStars(s.difficulty) }">★</text>
						</view>
						<view class="sc-meta">
							<text class="sc-meta-item">👤 {{ s.play_count || 0 }}人体验</text>
							<text class="sc-meta-item">⏱ {{ s.estimated_minutes || 5 }}分钟</text>
						</view>
						<view class="sc-btn">去挑战</view>
					</view>
				</view>
			</view>
		</view>

		<!-- Feature grid -->
		<view class="section card-in" style="animation-delay:0.18s">
			<view class="section-header">
				<text class="section-title">⚡ 快捷功能</text>
			</view>
			<view class="feature-grid">
				<view v-for="(f, i) in featureItems" :key="f.key"
					class="feature-item card-in" :style="{ animationDelay: (0.2 + i * 0.03) + 's' }"
					@click="f.action">
					<view class="feature-icon-wrap" :style="{ background: f.bg }">
						<text class="feature-icon">{{ f.icon }}</text>
					</view>
					<text class="feature-name">{{ f.name }}</text>
					<text class="feature-desc">{{ f.desc }}</text>
				</view>
			</view>
		</view>

		<!-- Daily task preview -->
		<view class="section card-in" style="animation-delay:0.22s">
			<view class="section-header">
				<text class="section-title">📋 每日任务</text>
				<text class="section-more" @click="goTasks">查看全部 ›</text>
			</view>
			<view class="task-preview">
				<view
					v-for="t in dailyPreview"
					:key="t.id"
					:class="['task-preview-item', { done: t.done }]"
					@click="t.isTab ? uni.switchTab({url:t.link}) : uni.navigateTo({url:t.link})"
				>
					<view class="tp-emoji-wrap">
						<text class="tp-emoji">{{ t.emoji }}</text>
					</view>
					<view class="tp-info">
						<text class="tp-name">{{ t.name }}</text>
						<text class="tp-reward">+{{ t.points }}积分</text>
					</view>
					<view class="tp-status" v-if="t.done">
						<text class="tp-check">✓</text>
					</view>
					<view class="tp-status tp-go-btn" v-else>
						<text>去完成</text>
					</view>
				</view>
			</view>
		</view>

		<!-- Loading -->
		<view class="skeleton-wrap" v-if="loading">
			<view class="skeleton-user-card">
				<view class="skeleton skeleton-avatar"></view>
				<view class="skeleton-info">
					<view class="skeleton skeleton-text" style="width:60%"></view>
					<view class="skeleton skeleton-text-sm" style="width:36%"></view>
				</view>
				<view class="skeleton" style="width:20%;height:56rpx;border-radius:12rpx"></view>
			</view>
			<view class="skeleton-stats">
				<view v-for="i in 4" :key="i" class="skeleton skeleton-card"></view>
			</view>
			<view class="skeleton-section-title"><view class="skeleton skeleton-text" style="width:36%"></view></view>
			<view class="skeleton-grid-4">
				<view v-for="i in 4" :key="i" class="skeleton skeleton-card"></view>
			</view>
			<view class="skeleton-section-title"><view class="skeleton skeleton-text" style="width:36%"></view></view>
			<view class="skeleton-grid-3">
				<view v-for="i in 6" :key="i" class="skeleton skeleton-card"></view>
			</view>
		</view>
	</view>
</template>

<script>
import { getDashboard, getFraudTypes, getScenarios, detectLink, detectContent, detectImage, detectFile, getUnreadCount } from '@/common/api.js'
import { state, actions } from '@/common/store.js'

export default {
	data() {
		return {
			loading: true,
			stats: {},
			streak_days: 0,
			unreadCount: 0,
			statusBarHeight: 0,
			/* --- Fraud types --- */
			fraudTypes: [],
			allFraudTypes: [],
			fraudSearchText: '',
			/* --- Scenarios --- */
			scenarios: [],
			/* --- Gateway detection --- */
			detectTabs: [
				{ key: 'link', label: '链接', icon: '🔗' },
				{ key: 'content', label: '内容', icon: '📝' },
				{ key: 'image', label: '图片', icon: '📷' },
				{ key: 'file', label: '文件', icon: '📄' }
			],
			detectTab: 'link',
			linkInput: '',
			contentInput: '',
			imageFile: '',
			filePath: '',
			fileName: '',
			detectLoading: false,
			contentLoading: false,
			imageLoading: false,
			fileLoading: false,
			detectResult: null
		}
	},
	computed: {
		user() { return state.user },
		filteredFraudTypes() {
			if (!this.fraudSearchText) return this.allFraudTypes
			const q = this.fraudSearchText.toLowerCase()
			return this.allFraudTypes.filter(ft => {
				const name = (ft.name || '').toLowerCase()
				const short = (ft.short_name || '').toLowerCase()
				const keywords = (ft.keywords || []).join(' ').toLowerCase()
				return name.indexOf(q) !== -1 || short.indexOf(q) !== -1 || keywords.indexOf(q) !== -1
			})
		},
		tabTrackOffset() {
			const idx = this.detectTabs.findIndex(t => t.key === this.detectTab)
			return (idx * 100) + '%'
		},
		statCards() {
			const s = this.stats
			return [
				{ key: 'chat', icon: '💬', value: s.chat_count || 0, label: '对话次数', color: '#6366f1', bg: 'rgba(99,102,241,0.08)', action: this.goChat },
				{ key: 'scenario', icon: '🎯', value: (s.completed_scenarios || 0) + '/' + (s.total_scenarios || 0), label: '情景模拟', color: '#f59e0b', bg: 'rgba(245,158,11,0.08)', action: this.goScenarios },
				{ key: 'knowledge', icon: '📚', value: s.knowledge_viewed || 0, label: '反诈知识', color: '#10b981', bg: 'rgba(16,185,129,0.08)', action: this.goKnowledge },
				{ key: 'report', icon: '📋', value: s.report_count || 0, label: '举报数', color: '#ef4444', bg: 'rgba(239,68,68,0.08)', action: this.goReport }
			]
		},
		featureItems() {
			return [
				{ key: 'chat', icon: '🤖', name: '智能对话', desc: 'AI识别诈骗话术', bg: 'rgba(99,102,241,0.08)', action: this.goChat },
				{ key: 'scenario', icon: '🎭', name: '情景模拟', desc: '沉浸式反诈演练', bg: 'rgba(245,158,11,0.08)', action: this.goScenarios },
				{ key: 'detect', icon: '🔍', name: '风险检测', desc: '深度分析与沙箱', bg: 'rgba(239,68,68,0.08)', action: this.goDetect },
				{ key: 'shop', icon: '🎁', name: '积分商城', desc: '兑换精美奖品', bg: 'rgba(16,185,129,0.08)', action: this.goShop },
				{ key: 'leaderboard', icon: '🏆', name: '排行榜', desc: '看看你的排名', bg: 'rgba(236,72,153,0.08)', action: this.goLeaderboard },
				{ key: 'invite', icon: '👥', name: '邀请好友', desc: '一起赚积分', bg: 'rgba(99,102,241,0.08)', action: this.goInvite },
				{ key: 'tasks', icon: '📋', name: '任务中心', desc: '完成每日任务', bg: 'rgba(245,158,11,0.08)', action: this.goTasks },
				{ key: 'badge', icon: '🏅', name: '勋章墙', desc: '查看反诈成就', bg: 'rgba(236,72,153,0.08)', action: this.goBadgeWall },
				{ key: 'data', icon: '📊', name: '数据中心', desc: '数据可视化', bg: 'rgba(16,185,129,0.08)', action: this.goDataCenter }
			]
		},
		dailyPreview() {
			const s = this.stats
			return [
				{ id: 'chat', name: '智能对话', emoji: '💬', points: 5, done: (s.chat_count || 0) > 0, link: '/pages/chat/chat', isTab: true },
				{ id: 'knowledge', name: '学习反诈知识 x3', emoji: '📚', points: 3, done: (s.knowledge_viewed || 0) >= 3, link: '/pages/knowledge/knowledge', isTab: true },
				{ id: 'scenario', name: '情景模拟挑战', emoji: '🎭', points: 10, done: (s.completed_scenarios || 0) > 0, link: '/pages/scenario-list/scenario-list', isTab: false },
				{ id: 'report', name: '举报诈骗信息', emoji: '📋', points: 8, done: (s.report_count || 0) > 0, link: '/pages/report/report', isTab: false }
			]
		}
	},
	onShow() {
		this.loadData()
		this.loadUnread()
	},
	onLoad() {
		const systemInfo = uni.getSystemInfoSync()
		this.statusBarHeight = (systemInfo.statusBarHeight || 20) + 10 // extra top padding
	},
	methods: {
		async loadData() {
			if (!state.user || !state.user.id) return
			this.loading = true
			try {
				const res = await getDashboard(state.user.id)
				if (res.data) {
					this.stats = res.data.stats || {}
					this.streak_days = res.data.stats.streak_days || 0
					if (res.data.user) {
						actions.saveUser(res.data.user)
					}
				}
			} catch (e) { /* ignore */ }
			finally { this.loading = false }
			this.loadFraudTypes()
			this.loadScenarios()
		},
		async loadUnread() {
			try {
				const res = await getUnreadCount()
				this.unreadCount = res.data ? res.data.count : 0
			} catch (e) { /* ignore */ }
		},
		async loadFraudTypes() {
			try {
				const res = await getFraudTypes()
				if (res.data && Array.isArray(res.data)) {
					this.allFraudTypes = res.data
					this.fraudTypes = res.data.slice(0, 8)
				}
			} catch (e) { /* ignore */ }
		},
		async loadScenarios() {
			try {
				const res = await getScenarios()
				if (res.data && Array.isArray(res.data)) {
					this.scenarios = res.data.slice(0, 2)
				}
			} catch (e) { /* ignore */ }
		},
		/* Fraud search */
		onFraudSearchInput(e) { this.fraudSearchText = e.detail.value || '' },
		onFraudSearchConfirm() { uni.switchTab({ url: '/pages/knowledge/knowledge' }) },
		clearFraudSearch() { this.fraudSearchText = '' },
		goFraudDetail(ft) { uni.navigateTo({ url: '/pages/fraud-detail/fraud-detail?id=' + ft.id }) },
		/* Detect tabs */
		switchDetectTab(key) { this.detectTab = key; this.detectResult = null },
		onLinkInput(e) { this.linkInput = e.detail.value || '' },
		onContentInput(e) { this.contentInput = e.detail.value || '' },
		async doDetectLink() {
			if (!this.linkInput.trim()) { uni.showToast({ title: '请输入链接', icon: 'none' }); return }
			this.detectLoading = true
			try { const res = await detectLink(this.linkInput.trim()); if (res.data) this.detectResult = res.data } catch (e) { /* ignore */ }
			finally { this.detectLoading = false }
		},
		async doDetectContent() {
			if (!this.contentInput.trim()) { uni.showToast({ title: '请输入内容', icon: 'none' }); return }
			this.contentLoading = true
			try { const res = await detectContent(this.contentInput.trim()); if (res.data) this.detectResult = res.data } catch (e) { /* ignore */ }
			finally { this.contentLoading = false }
		},
		pickImage() {
			uni.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'], success: (res) => { this.imageFile = res.tempFilePaths[0] } })
		},
		async doDetectImage() {
			if (!this.imageFile) { uni.showToast({ title: '请选择图片', icon: 'none' }); return }
			this.imageLoading = true
			try { const res = await detectImage(this.imageFile); if (res.data) this.detectResult = res.data } catch (e) { /* ignore */ }
			finally { this.imageLoading = false }
		},
		pickFile() {
			// #ifdef H5
			uni.showToast({ title: 'H5暂不支持本地文件上传', icon: 'none' })
			return
			// #endif
			// #ifdef MP-WEIXIN
			// 微信小程序：用 wx.chooseMessageFile 从聊天记录中选择文件
			try {
				const wxApi = (typeof wx !== 'undefined') ? wx : null
				if (!wxApi || typeof wxApi.chooseMessageFile !== 'function') {
					console.error('wx.chooseMessageFile 不可用')
					uni.showToast({ title: '当前环境不支持选择文件', icon: 'none' })
					return
				}
				wxApi.chooseMessageFile({
					count: 1,
					type: 'all',  // 用 'all' 而非 'file'，兼容更多场景
					success: (res) => {
						if (res.tempFiles && res.tempFiles.length > 0) {
							const f = res.tempFiles[0]
							// 检查扩展名是否在允许范围
							const ext = (f.name || '').split('.').pop().toLowerCase()
							const allowed = ['txt', 'pdf', 'doc', 'docx', 'log', 'md']
							if (allowed.includes(ext)) {
								this.filePath = f.path
								this.fileName = f.name
							} else {
								uni.showToast({ title: '不支持该文件格式：.' + ext, icon: 'none' })
							}
						}
					},
					fail: (err) => {
						console.error('chooseMessageFile 失败:', JSON.stringify(err))
						uni.showToast({ title: '选择文件失败，请重试', icon: 'none' })
					}
				})
			} catch (e) {
				console.error('pickFile 异常:', e)
				uni.showToast({ title: '文件选择异常，请重试', icon: 'none' })
			}
			// #endif
			// #ifndef MP-WEIXIN
			uni.chooseFile({
				count: 1,
				extension: ['txt', 'pdf', 'doc', 'docx', 'log', 'md'],
				success: (res) => {
					if (res.tempFiles.length > 0) {
						this.filePath = res.tempFiles[0].path
						this.fileName = res.tempFiles[0].name
					}
				},
				fail: (err) => {
					console.error('chooseFile 失败:', JSON.stringify(err))
					uni.showToast({ title: '选择文件失败，请重试', icon: 'none' })
				}
			})
			// #endif
		},
		async doDetectFile() {
			if (!this.filePath) { uni.showToast({ title: '请选择文件', icon: 'none' }); return }
			this.fileLoading = true
			try { const res = await detectFile(this.filePath); if (res.data) this.detectResult = res.data } catch (e) { /* ignore */ }
			finally { this.fileLoading = false }
		},
		clearDetectResult() { this.detectResult = null },
		goReportFromDetect() {
			const c = this.detectTab === 'link' ? this.linkInput : this.contentInput
			uni.navigateTo({ url: '/pages/report/report?autoFill=' + encodeURIComponent(c || '') })
		},
		getRiskLabel(level) {
			const m = { critical: '极高风险', dangerous: '极高风险', high: '高风险', suspicious: '可疑', medium: '中等风险', low: '低风险', safe: '安全', none: '无风险' }
			return m[level] || '未知'
		},
		getTypeBg(color) { return color ? color + '18' : '#f0f4ff' },
		getDifficultyStars(d) {
			const m = { easy: 1, beginner: 2, medium: 3, hard: 4, expert: 5 }
			return m[d] || 3
		},
		goScenarioDetail(s) { uni.navigateTo({ url: '/pages/scenario-play/scenario-play?id=' + s.id }) },
		/* Navigation */
		goChat() { uni.switchTab({ url: '/pages/chat/chat' }) },
		goKnowledge() { uni.switchTab({ url: '/pages/knowledge/knowledge' }) },
		goScenarios() { uni.navigateTo({ url: '/pages/scenario-list/scenario-list' }) },
		goDetect() { uni.navigateTo({ url: '/pages/detect/detect' }) },
		goShop() { uni.navigateTo({ url: '/pages/shop/shop' }) },
		goLeaderboard() { uni.navigateTo({ url: '/pages/leaderboard/leaderboard' }) },
		goInvite() { uni.navigateTo({ url: '/pages/invite/invite' }) },
		goReport() { uni.navigateTo({ url: '/pages/report/report' }) },
		goNotifications() { uni.navigateTo({ url: '/pages/notifications/notifications' }) },
		goPointsDetail() { uni.navigateTo({ url: '/pages/points-detail/points-detail' }) },
		goTasks() { uni.navigateTo({ url: '/pages/tasks/tasks' }) },
		goBadgeWall() { uni.navigateTo({ url: '/pages/badge-wall/badge-wall' }) },
		goDataCenter() { uni.navigateTo({ url: '/pages/data-center/data-center' }) }
	}
}
</script>

<style scoped>
/* ===== Layout ===== */
.container { min-height: 100vh; background: linear-gradient(180deg, #F0F2FF 0%, var(--bg-page) 30%); padding-bottom: 40rpx; }
/* ===== Header ===== */
.header {
	background: var(--color-primary-gradient);
	padding: 0 var(--space-md) var(--space-lg); position: relative; overflow: hidden;
}
.header::before {
	content: ''; position: absolute; top: -30%; right: -20%;
	width: 360rpx; height: 360rpx;
	background: radial-gradient(circle, rgba(255,255,255,0.06) 0%, transparent 70%);
	pointer-events: none;
}
.header-bg-decor { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.h-ring {
	position: absolute; border-radius: 50%; border: 2rpx solid rgba(255,255,255,0.08);
	animation: ringFloat 6s ease-in-out infinite;
}
.h-ring-1 { width: 320rpx; height: 320rpx; top: -160rpx; right: -100rpx; animation-delay: 0s; }
.h-ring-2 { width: 200rpx; height: 200rpx; top: -80rpx; right: -40rpx; animation-delay: 2s; border-color: rgba(255,255,255,0.05); }
.h-dot {
	position: absolute; border-radius: 50%; background: rgba(255,255,255,0.12);
	animation: dotPulse 3s ease-in-out infinite;
}
.h-dot-1 { width: 12rpx; height: 12rpx; top: 30%; left: 80%; animation-delay: 0s; }
.h-dot-2 { width: 8rpx; height: 8rpx; top: 60%; left: 88%; animation-delay: 1s; }
.h-dot-3 { width: 10rpx; height: 10rpx; top: 20%; left: 92%; animation-delay: 2s; }
@keyframes ringFloat {
	0%, 100% { transform: translateY(0) scale(1); opacity: 0.4; }
	50% { transform: translateY(-16rpx) scale(1.05); opacity: 0.7; }
}
@keyframes dotPulse {
	0%, 100% { transform: scale(1); opacity: 0.3; }
	50% { transform: scale(1.8); opacity: 0.8; }
}
.header-top { display: flex; align-items: center; padding-top: 20rpx; position: relative; z-index: 1; }
.header-brand { display: flex; align-items: center; flex: 1; }
.header-icon {
	width: 72rpx; height: 72rpx; background: rgba(255,255,255,0.16);
	border-radius: var(--radius-xl); display: flex; align-items: center; justify-content: center;
	margin-right: var(--space-sm); font-size: var(--fs-title); backdrop-filter: blur(4px);
	flex-shrink: 0; animation: logoBounce 3s ease-in-out infinite;
	border: 1rpx solid rgba(255,255,255,0.12);
}
@keyframes logoBounce {
	0%, 100% { transform: translateY(0); }
	50% { transform: translateY(-4rpx); }
}
.header-info { flex: 1; }
.header-title { color: #fff; font-size: 38rpx; font-weight: 800; display: block; letter-spacing: 2rpx; }
.header-slogan { color: rgba(255,255,255,0.6); font-size: var(--fs-body-sm); margin-top: var(--space-xs); display: block; }
.header-actions { display: flex; flex-shrink: 0; }
.action-btn {
	position: relative; width: 74rpx; height: 74rpx;
	background: rgba(255,255,255,0.16); border-radius: var(--radius-round);
	display: flex; align-items: center; justify-content: center; backdrop-filter: blur(4px);
	border: 1rpx solid rgba(255,255,255,0.1);
}
.action-btn:active { transform: scale(0.92); transition: transform var(--transition-fast); }
.action-icon { font-size: 30rpx; }
.badge {
	position: absolute; top: -6rpx; right: -6rpx;
	min-width: 34rpx; height: 34rpx; background: var(--color-danger);
	border-radius: 17rpx; color: #fff; font-size: 18rpx; font-weight: bold;
	display: flex; align-items: center; justify-content: center;
	padding: 0 var(--space-xs); border: 3rpx solid var(--color-primary);
}
.badge-pulse {
	position: absolute; inset: -4rpx; border-radius: 22rpx;
	border: 2rpx solid var(--color-danger); animation: badgePulse 1.5s ease-out infinite;
}
@keyframes badgePulse {
	0% { transform: scale(1); opacity: 1; }
	100% { transform: scale(1.6); opacity: 0; }
}
/* ===== Skeleton ===== */
.skeleton-wrap { padding: 0 var(--space-md); }
.skeleton-user-card {
	display: flex; align-items: center; background: var(--bg-card);
	border-radius: var(--radius-xl); padding: var(--space-md); margin-top: -24rpx;
	box-shadow: var(--shadow-xl); position: relative; z-index: 2; gap: 18rpx;
	border: 1rpx solid var(--border-light);
}
.skeleton-info { flex: 1; }
.skeleton-stats {
	display: flex; gap: 12rpx; margin: 20rpx 0; animation: shimmer 1.5s infinite;
}
.skeleton-grid-4, .skeleton-grid-3 {
	display: flex; flex-wrap: wrap; gap: 12rpx; margin-bottom: 20rpx;
}
.skeleton-grid-4 .skeleton-card { width: calc(25% - 9rpx); }
.skeleton-grid-3 .skeleton-card { width: calc(33.333% - 8rpx); }
.skeleton-section-title { margin-bottom: 12rpx; padding: 0; }
.skeleton-stat-card { height: 120rpx; border-radius: var(--radius-lg); }
/* ===== Greeting Card ===== */
.greeting-card {
	margin: -24rpx var(--space-md) 20rpx;
	background: var(--glass-bg);
	backdrop-filter: blur(var(--glass-blur));
	-webkit-backdrop-filter: blur(var(--glass-blur));
	border-radius: var(--radius-xl); padding: var(--space-md); display: flex;
	align-items: center; box-shadow: var(--shadow-xl), inset 0 1rpx 0 rgba(255,255,255,0.5);
	position: relative; z-index: 2; border: 1rpx solid var(--glass-border);
	animation: cardIn 0.45s ease-out 0.02s both;
}
.greeting-card::after {
	content: ''; position: absolute; top: 0; right: 0; width: 120rpx; height: 100%;
	background: linear-gradient(90deg, transparent, rgba(99,102,241,0.03));
	pointer-events: none; border-radius: 0 var(--radius-xl) var(--radius-xl) 0;
}
.greeting-avatar {
	width: 88rpx; height: 88rpx; border-radius: var(--radius-round); overflow: hidden;
	margin-right: 18rpx; flex-shrink: 0; position: relative;
}
.avatar-ring {
	position: absolute; inset: -3rpx; border-radius: var(--radius-round);
	border: 3rpx solid transparent;
	background: linear-gradient(135deg, var(--color-primary), var(--color-warning), var(--color-danger)) border-box;
	-webkit-mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
	mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
	-webkit-mask-composite: xor; mask-composite: exclude;
	animation: avatarGlow 3s linear infinite;
}
@keyframes avatarGlow {
	0% { transform: rotate(0deg); }
	100% { transform: rotate(360deg); }
}
.avatar-img { width: 100%; height: 100%; }
.greeting-text { flex: 1; }
.greeting-name { font-size: var(--fs-heading); font-weight: 700; color: var(--text-title); display: block; }
.greeting-msg { font-size: var(--fs-body); color: var(--text-hint); margin-top: var(--space-xs); }
.greeting-right { text-align: center; cursor: pointer; }
.points-badge {
	background: linear-gradient(135deg, var(--color-warning), #F97316);
	border-radius: var(--radius-lg); padding: 12rpx var(--space-md);
	box-shadow: 0 4rpx 16rpx rgba(249,115,22,0.25); transition: transform var(--transition-fast);
}
.points-badge:active { transform: scale(0.94); }
.points-num { color: #fff; font-size: var(--fs-heading); font-weight: 700; display: block; }
.points-label { color: rgba(255,255,255,0.85); font-size: var(--fs-caption); }
.greeting-badges-sub { display: flex; align-items: center; margin-top: 6rpx; }
.level-tag {
	display: flex; align-items: center; font-size: var(--fs-caption);
	background: linear-gradient(135deg, var(--color-warning), #F97316);
	color: #fff; padding: 3rpx 14rpx; border-radius: 14rpx; margin-right: 12rpx; font-weight: 600;
}
.level-star { font-size: 16rpx; margin-right: 4rpx; }
.streak-msg { font-size: var(--fs-body-sm); color: var(--text-hint); }
/* ===== Stats ===== */
.stats-row { display: flex; padding: 0 var(--space-md); margin-bottom: 20rpx; gap: 12rpx; }
.stat-card {
	flex: 1;
	background: var(--glass-bg);
	backdrop-filter: blur(10rpx);
	-webkit-backdrop-filter: blur(10rpx);
	border-radius: var(--radius-lg);
	padding: 20rpx 10rpx; text-align: center;
	box-shadow: var(--shadow-sm), inset 0 1rpx 0 rgba(255,255,255,0.4);
	border: 1rpx solid var(--glass-border);
	transition: all var(--transition-fast);
	position: relative; overflow: hidden;
}
.stat-card:active { transform: translateY(2rpx); box-shadow: var(--shadow-sm); }
.stat-card::before {
	content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3rpx;
	background: currentColor; opacity: 0;
	transition: opacity var(--transition-normal);
}
.stat-card:active::before { opacity: 1; }
.stat-icon-wrap {
	width: 64rpx; height: 64rpx; border-radius: var(--radius-xl);
	display: flex; align-items: center; justify-content: center;
	margin: 0 auto 10rpx; transition: transform var(--transition-fast);
}
.stat-card:active .stat-icon-wrap { transform: scale(0.9); }
.stat-icon-text { font-size: 30rpx; }
.stat-num { font-size: var(--fs-heading); font-weight: 800; display: block; transition: all var(--transition-fast); }
.stat-label { font-size: var(--fs-caption); color: var(--text-hint); margin-top: 2rpx; }
/* ===== Section ===== */
.section { padding: 0 var(--space-md); margin-bottom: var(--space-md); }
.section-header { display: flex; align-items: center; margin-bottom: var(--space-sm); }
.section-header .section-title { margin-bottom: 0; margin-right: 12rpx; }
.section-title { font-size: 30rpx; font-weight: 700; color: var(--text-title); margin-bottom: 14rpx; }
.section-title-wrap { display: flex; align-items: center; }
.section-title-icon { font-size: 28rpx; margin-right: 8rpx; }
.section-sub { font-size: var(--fs-body-sm); color: var(--text-hint); margin-left: auto; }
.section-more { font-size: var(--fs-body); color: var(--color-primary); margin-left: auto; font-weight: 500; }
.feature-grid { display: flex; flex-wrap: wrap; }
.feature-item {
	width: calc(33.333% - 14rpx);
	background: var(--glass-bg);
	backdrop-filter: blur(10rpx);
	-webkit-backdrop-filter: blur(10rpx);
	border-radius: 18rpx; padding: 28rpx var(--space-sm) var(--space-md); text-align: center;
	margin: 7rpx; box-shadow: var(--shadow-sm), inset 0 1rpx 0 rgba(255,255,255,0.4);
	border: 1rpx solid var(--glass-border);
	transition: all var(--transition-fast); position: relative; overflow: hidden;
}
.feature-item:active { transform: translateY(2rpx); box-shadow: var(--shadow-sm); }
.feature-icon-wrap {
	width: 80rpx; height: 80rpx; border-radius: var(--radius-xl);
	display: flex; align-items: center; justify-content: center;
	margin: 0 auto 12rpx; transition: transform var(--transition-fast);
}
.feature-item:active .feature-icon-wrap { transform: scale(0.9); }
.feature-icon { font-size: var(--fs-display); }
.feature-name { font-size: var(--fs-body-lg); font-weight: 600; color: var(--text-primary); display: block; }
.feature-desc { font-size: var(--fs-caption); color: var(--text-placeholder); margin-top: var(--space-xs); display: block; }
.search-wrap { margin-top: var(--space-sm); position: relative; z-index: 10; }
.search-box {
	display: flex; align-items: center; background: rgba(255,255,255,0.13);
	border-radius: 40rpx; padding: 0 var(--space-md); height: 72rpx;
	border: 1rpx solid rgba(255,255,255,0.18); backdrop-filter: blur(8px);
	transition: all var(--transition-normal);
}
.search-box.search-focus {
	background: rgba(255,255,255,0.2); border-color: rgba(255,255,255,0.35);
	box-shadow: 0 0 20rpx rgba(255,255,255,0.08);
}
.search-icon { font-size: var(--fs-body-lg); margin-right: 12rpx; }
.search-input { flex: 1; color: #fff; font-size: var(--fs-body-lg); height: 72rpx; }
.search-clear {
	color: rgba(255,255,255,0.6); font-size: var(--fs-body);
	width: 40rpx; height: 40rpx; display: flex; align-items: center; justify-content: center;
	border-radius: var(--radius-round); background: rgba(255,255,255,0.1);
	transition: all var(--transition-fast);
}
.search-clear:active { background: rgba(255,255,255,0.2); }
.search-dropdown {
	position: absolute; top: 80rpx; left: 0; right: 0; z-index: 110;
	background: var(--bg-card); border-radius: var(--radius-lg); overflow: hidden;
	box-shadow: 0 12rpx 40rpx rgba(0,0,0,0.14);
}
.search-empty { text-align: center; padding: 40rpx; color: var(--text-hint); font-size: var(--fs-body); }
.search-result-item {
	display: flex; align-items: center; padding: 20rpx var(--space-md);
	border-bottom: 1rpx solid var(--border-light); transition: background var(--transition-fast);
	animation: fadeIn 0.25s ease-out both;
}
.search-result-item:active { background: var(--bg-input); }
.search-result-item:last-child { border-bottom: none; }
.sr-emoji { font-size: var(--fs-title); margin-right: var(--space-sm); }
.sr-info { flex: 1; }
.sr-name { font-size: var(--fs-subtitle); color: var(--text-primary); display: block; font-weight: 500; }
.sr-desc { font-size: var(--fs-body-sm); color: var(--text-hint); margin-top: 2rpx; display: block; }
.sr-risk { font-size: var(--fs-caption); padding: 4rpx 12rpx; border-radius: var(--radius-md); color: #fff; font-weight: 500; }
.risk-critical, .risk-dangerous { background: var(--risk-critical); }
.risk-high, .risk-suspicious { background: var(--risk-high); }
.risk-medium { background: var(--risk-medium); color: var(--text-primary); }
.risk-low, .risk-safe { background: var(--risk-low); }

/* ===== Gateway Panel (玻璃态) ===== */
.gateway-panel {
	background: var(--glass-bg);
	backdrop-filter: blur(var(--glass-blur));
	-webkit-backdrop-filter: blur(var(--glass-blur));
	margin: var(--space-sm) var(--space-md); border-radius: var(--radius-xl);
	padding: var(--space-md); box-shadow: var(--shadow-xl), inset 0 1rpx 0 rgba(255,255,255,0.6);
	border: 1rpx solid var(--glass-border);
}
.gateway-panel .section-header {
	padding-bottom: var(--space-sm); border-bottom: 1rpx solid var(--border-light); margin-bottom: var(--space-sm);
}
.detect-tabs { display: flex; margin-bottom: var(--space-sm); background: var(--bg-input); border-radius: 14rpx; padding: 5rpx; position: relative; }
.detect-tab-track {
	position: absolute; top: 5rpx; bottom: 5rpx; left: 5rpx;
	width: calc(25% - 5rpx); background: var(--bg-card); border-radius: 10rpx;
	box-shadow: 0 2rpx 12rpx rgba(79,70,229,0.12);
	transition: transform var(--transition-normal);
}
.detect-tab {
	flex: 1; text-align: center; padding: 14rpx 4rpx; font-size: var(--fs-body);
	color: var(--text-hint); border-radius: 10rpx; transition: all var(--transition-normal);
	font-weight: 500; position: relative; z-index: 1; display: flex;
	align-items: center; justify-content: center; gap: 4rpx;
}
.detect-tab.active { color: var(--color-primary); font-weight: 700; }
.dt-icon { font-size: 20rpx; }
.detect-body { margin-bottom: 10rpx; }
.detect-input-row { display: flex; align-items: center; gap: 10rpx; }
.detect-input {
	flex: 1; background: var(--bg-input); border-radius: 14rpx; padding: var(--space-sm) 20rpx;
	font-size: var(--fs-body-lg); color: var(--text-primary); height: 76rpx;
}
.detect-textarea {
	background: var(--bg-input); border-radius: 14rpx; padding: var(--space-sm) 20rpx;
	font-size: var(--fs-body-lg); color: var(--text-primary); width: calc(100% - 40rpx); min-height: 130rpx;
}
.detect-btn {
	background: linear-gradient(135deg, var(--color-primary), var(--color-primary-dark));
	color: #fff; padding: 14rpx var(--space-md); border-radius: 14rpx;
	font-size: var(--fs-body); white-space: nowrap; font-weight: 600;
	box-shadow: 0 4rpx 14rpx rgba(79,70,229,0.25);
	display: flex; align-items: center; justify-content: center; min-width: 120rpx;
	position: relative; overflow: hidden;
}
.detect-btn::after {
	content: ''; position: absolute; inset: 0; background: rgba(255,255,255,0);
	transition: background var(--transition-fast);
}
.detect-btn:active { transform: scale(0.95); transition: transform var(--transition-fast); }
.detect-btn:active::after { background: rgba(255,255,255,0.1); }
.detect-btn.loading { opacity: 0.7; pointer-events: none; }
.btn-spin {
	width: 28rpx; height: 28rpx; border: 3rpx solid rgba(255,255,255,0.3);
	border-top-color: #fff; border-radius: 50%; animation: spin 0.7s linear infinite;
}
.detect-btn-row { display: flex; align-items: center; justify-content: flex-end; margin-top: 12rpx; gap: 12rpx; }
.detect-hint { margin-top: 10rpx; }
.hint-text { font-size: var(--fs-body-sm); color: var(--color-primary); }
.detect-hint-count { font-size: var(--fs-body-sm); color: var(--text-hint); }
.detect-upload-area {
	background: var(--bg-input); border: 2rpx dashed var(--border-medium); border-radius: var(--radius-lg);
	padding: 44rpx 20rpx; text-align: center; position: relative; overflow: hidden;
	transition: all var(--transition-normal);
}
.detect-upload-area:active { border-color: var(--color-primary); background: var(--color-primary-light); }
.upload-preview { width: 200rpx; height: 200rpx; border-radius: var(--radius-md); }
.upload-overlay {
	position: absolute; bottom: 0; left: 0; right: 0; padding: 10rpx;
	background: rgba(0,0,0,0.45); color: #fff; font-size: var(--fs-body-sm);
}
.upload-icon-wrap {
	width: 96rpx; height: 96rpx; border-radius: var(--radius-xl);
	background: var(--color-primary-light); display: flex; align-items: center;
	justify-content: center; margin: 0 auto 16rpx;
}
.upload-icon { font-size: 48rpx; }
.upload-text { font-size: var(--fs-body-lg); color: var(--text-primary); display: block; }
.upload-sub { font-size: var(--fs-body-sm); color: var(--text-placeholder); display: block; margin-top: 6rpx; }
.detect-result { margin-top: var(--space-sm); padding: 20rpx; border-radius: 14rpx; animation: fadeIn 0.3s ease-out; }
.result-critical, .result-dangerous { background: var(--risk-critical-bg); border: 1rpx solid rgba(220,38,38,0.15); }
.result-high, .result-suspicious { background: var(--risk-high-bg); border: 1rpx solid rgba(234,88,12,0.15); }
.result-medium { background: var(--risk-medium-bg); border: 1rpx solid rgba(202,138,4,0.15); }
.result-low, .result-safe { background: var(--risk-low-bg); border: 1rpx solid rgba(22,163,74,0.15); }
.result-header { display: flex; align-items: center; margin-bottom: 10rpx; }
.result-risk-tag { font-size: var(--fs-body); font-weight: 700; padding: 4rpx var(--space-sm); border-radius: var(--radius-sm); color: #fff; }
.tag-critical, .tag-dangerous { background: var(--risk-critical); }
.tag-high, .tag-suspicious { background: var(--risk-high); }
.tag-medium { background: var(--risk-medium); color: var(--text-primary); }
.tag-low, .tag-safe { background: var(--risk-low); }
.result-score { font-size: var(--fs-body); color: var(--text-secondary); margin-left: var(--space-sm); }
.result-reasons { margin-bottom: var(--space-xs); }
.result-reason { font-size: var(--fs-body); color: var(--text-secondary); display: block; line-height: 1.6; }
.result-keywords { margin-bottom: var(--space-xs); display: flex; flex-wrap: wrap; align-items: center; }
.rk-label { font-size: var(--fs-body-sm); color: var(--text-hint); margin-right: var(--space-xs); }
.rk-tag { font-size: var(--fs-caption); color: var(--color-danger); background: var(--color-danger-light); padding: 2rpx 10rpx; border-radius: var(--radius-sm); margin: 2rpx 4rpx; }
.result-suggestions { margin-bottom: 12rpx; }
.result-suggestion { font-size: var(--fs-body); color: var(--text-primary); display: block; line-height: 1.6; }
.result-actions { display: flex; gap: 12rpx; }
.result-action-btn { flex: 1; text-align: center; padding: 14rpx 0; border-radius: var(--radius-md); font-size: var(--fs-body); background: var(--bg-input); color: var(--text-secondary); border: 1rpx solid var(--border-light); }
.result-action-btn.primary { background: var(--color-danger); color: #fff; border: none; }

.fraud-grid { display: flex; flex-wrap: wrap; }
.fraud-card {
	width: calc(25% - 12rpx); border-radius: var(--radius-lg); padding: 20rpx 12rpx;
	text-align: center; margin: 6rpx; box-shadow: var(--shadow-sm);
	transition: all var(--transition-fast); position: relative; overflow: hidden;
	border: 1rpx solid var(--border-light);
}
.fraud-card:active { transform: translateY(2rpx); box-shadow: var(--shadow-sm); }
.fraud-card-shine {
	position: absolute; top: 0; left: -100%; width: 60rpx; height: 100%;
	background: linear-gradient(90deg, transparent, rgba(255,255,255,0.25), transparent);
	transition: left 0.5s ease; pointer-events: none;
}
.fraud-card:active .fraud-card-shine { left: 120%; }
.fraud-emoji { font-size: 38rpx; display: block; margin-bottom: var(--space-xs); }
.fraud-name { font-size: 23rpx; font-weight: 700; color: var(--text-primary); display: block; line-height: 1.3; }
.fraud-short { font-size: 18rpx; color: var(--text-hint); display: block; margin-top: 2rpx; }
.fraud-bottom { display: flex; align-items: center; justify-content: space-between; margin-top: 10rpx; }
.fraud-cases { font-size: 18rpx; color: var(--text-placeholder); }
.fraud-arrow { font-size: var(--fs-body-sm); color: var(--color-primary); font-weight: 700; }
.scenario-card {
	background: var(--glass-bg);
	backdrop-filter: blur(10rpx);
	-webkit-backdrop-filter: blur(10rpx);
	border-radius: var(--radius-lg); padding: 22rpx var(--space-md);
	margin-bottom: 14rpx; box-shadow: var(--shadow-sm), inset 0 1rpx 0 rgba(255,255,255,0.4);
	border: 1rpx solid var(--glass-border);
	transition: all var(--transition-fast);
}
.scenario-card:active { transform: translateY(2rpx); box-shadow: var(--shadow-sm); }
.sc-top { display: flex; align-items: flex-start; margin-bottom: 14rpx; }
.sc-emoji-wrap {
	width: 72rpx; height: 72rpx; border-radius: var(--radius-xl);
	background: var(--color-warning-light); display: flex; align-items: center;
	justify-content: center; margin-right: var(--space-sm); flex-shrink: 0;
}
.sc-emoji { font-size: var(--fs-display); }
.sc-info { flex: 1; }
.sc-title { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); display: block; }
.sc-desc { font-size: var(--fs-body); color: var(--text-hint); margin-top: var(--space-xs); display: block; line-height: 1.4; }
.sc-bottom { display: flex; align-items: center; }
.sc-stars { display: flex; margin-right: 12rpx; }
.star { font-size: var(--fs-subtitle); color: var(--border-medium); margin-right: 4rpx; }
.star.filled { color: var(--color-warning); }
.sc-meta { flex: 1; display: flex; }
.sc-meta-item { font-size: var(--fs-body-sm); color: var(--text-hint); margin-right: var(--space-sm); }
.sc-btn {
	font-size: var(--fs-body-sm); color: #fff; background: linear-gradient(135deg,var(--color-primary),var(--color-primary-dark));
	padding: var(--space-xs) 26rpx; border-radius: var(--radius-xl); font-weight: 600;
	box-shadow: 0 2rpx 8rpx rgba(79,70,229,0.25);
}
.task-preview { background: var(--glass-bg); backdrop-filter: blur(10rpx); -webkit-backdrop-filter: blur(10rpx); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm), inset 0 1rpx 0 rgba(255,255,255,0.4); border: 1rpx solid var(--glass-border); }
.task-preview-item {
	display: flex; align-items: center; padding: 20rpx var(--space-md);
	border-bottom: 1rpx solid var(--border-light); transition: background var(--transition-fast);
}
.task-preview-item:active { background: var(--bg-input); }
.task-preview-item:last-child { border-bottom: none; }
.task-preview-item.done { opacity: 0.5; }
.tp-emoji-wrap {
	width: 56rpx; height: 56rpx; border-radius: var(--radius-md);
	background: var(--bg-input); display: flex; align-items: center;
	justify-content: center; margin-right: 14rpx; flex-shrink: 0;
}
.tp-emoji { font-size: 28rpx; }
.tp-info { flex: 1; }
.tp-name { font-size: var(--fs-subtitle); color: var(--text-primary); display: block; font-weight: 500; }
.tp-reward { font-size: var(--fs-caption); color: var(--color-warning); margin-top: 2rpx; }
.tp-status { display: flex; align-items: center; flex-shrink: 0; }
.tp-check {
	font-size: var(--fs-subtitle); color: var(--color-success); font-weight: 700;
	width: 44rpx; height: 44rpx; display: flex; align-items: center; justify-content: center;
	background: var(--color-success-light); border-radius: var(--radius-round);
}
.tp-go-btn {
	font-size: var(--fs-body-sm); color: var(--color-primary);
	padding: 6rpx 18rpx; background: var(--color-primary-light);
	border-radius: var(--radius-xl); font-weight: 500;
}
.loading-wrap { display: flex; justify-content: center; padding: 80rpx; }

/* ===== Card Enter Animation ===== */
.card-in { animation: cardIn 0.45s ease-out both; }
@keyframes cardIn {
	from { opacity: 0; transform: translateY(28rpx); }
	to { opacity: 1; transform: translateY(0); }
}
.fade-in { animation: fadeIn 0.3s ease-out; }
</style>
