<template>
	<view class="container" :style="{ paddingTop: statusBarHeight + 'px' }">
		<!-- 动态粒子背景 -->
		<view class="bg-layer">
			<view class="bg-particle" v-for="i in 12" :key="i" :style="particleStyle(i)"></view>
			<view class="bg-blob blob-1"></view>
			<view class="bg-blob blob-2"></view>
			<view class="bg-grid"></view>
		</view>

		<scroll-view class="page-scroll" scroll-y="true" :enhanced="true" :show-scrollbar="false">
			<!-- Logo 区域 -->
			<view class="logo-section">
				<view class="logo-badge">
					<view class="logo-shield">
						<view class="shield-inner">盾</view>
					</view>
					<view class="logo-aura"></view>
				</view>
				<view class="logo-title">智盾反诈</view>
				<view class="logo-subtitle">AI 驱动的反欺诈安全助手</view>
			</view>

			<!-- 毛玻璃表单卡片 -->
			<view class="form-card">
				<!-- Tab 切换 -->
				<view class="tab-bar">
					<view class="tab-slider" :class="{ right: activeTab === 'register' }"></view>
					<view
						v-for="tab in tabs"
						:key="tab.key"
						:class="['tab-item', { active: activeTab === tab.key }]"
						@click="switchTab(tab.key)"
					>
						<text class="tab-label">{{ tab.label }}</text>
					</view>
				</view>

				<!-- ===== 登录表单 ===== -->
				<view class="form-panel" v-show="activeTab === 'login'">
					<view class="input-wrapper" :class="{ error: loginErrors.username }">
						<view class="input-prefix">
							<text class="prefix-icon">@</text>
						</view>
						<input
							class="field-input"
							v-model="loginForm.username"
							placeholder="用户名"
							placeholder-style="color:rgba(255,255,255,0.3)"
							@focus="loginErrors.username = ''"
						/>
						<view class="input-suffix" v-if="loginForm.username" @click.stop="loginForm.username = ''">
							<text class="suffix-icon">✕</text>
						</view>
					</view>

					<view class="input-wrapper" :class="{ error: loginErrors.password }">
						<view class="input-prefix">
							<text class="prefix-icon">🔑</text>
						</view>
						<input
							class="field-input"
							v-model="loginForm.password"
							:type="showLoginPwd ? 'text' : 'password'"
							placeholder="密码"
							placeholder-style="color:rgba(255,255,255,0.3)"
							@focus="loginErrors.password = ''"
						/>
						<view class="input-suffix" @click.stop="showLoginPwd = !showLoginPwd">
							<text class="suffix-icon">{{ showLoginPwd ? '◉' : '○' }}</text>
						</view>
					</view>

					<view class="form-error" v-if="loginErrors.username || loginErrors.password">
						<text class="error-dot">●</text>
						<text>{{ loginErrors.username || loginErrors.password }}</text>
					</view>

					<view class="btn-submit-wrapper">
						<view class="btn-submit" :class="{ loading: loading }" @click="handleLogin">
							<view class="btn-ripple" v-if="!loading"></view>
							<text class="btn-text" v-if="!loading">登 录</text>
							<view class="btn-loading-dots" v-else>
								<view class="dot" v-for="i in 3" :key="i" :style="{ animationDelay: (i-1)*0.15 + 's' }"></view>
							</view>
						</view>
					</view>
				</view>

				<!-- ===== 注册表单 ===== -->
				<view class="form-panel" v-show="activeTab === 'register'">
					<view class="input-wrapper" :class="{ error: registerErrors.username }">
						<view class="input-prefix">
							<text class="prefix-icon">@</text>
						</view>
						<input
							class="field-input"
							v-model="registerForm.username"
							placeholder="用户名（3-50位）"
							placeholder-style="color:rgba(255,255,255,0.3)"
							@focus="registerErrors.username = ''"
						/>
						<view class="input-suffix" v-if="registerForm.username" @click.stop="registerForm.username = ''">
							<text class="suffix-icon">✕</text>
						</view>
					</view>

					<view class="input-wrapper">
						<view class="input-prefix">
							<text class="prefix-icon">✎</text>
						</view>
						<input
							class="field-input"
							v-model="registerForm.nickname"
							placeholder="给自己起个名字"
							placeholder-style="color:rgba(255,255,255,0.3)"
						/>
						<view class="input-suffix" v-if="registerForm.nickname" @click.stop="registerForm.nickname = ''">
							<text class="suffix-icon">✕</text>
						</view>
					</view>

					<view class="input-wrapper" :class="{ error: registerErrors.password }">
						<view class="input-prefix">
							<text class="prefix-icon">🔑</text>
						</view>
						<input
							class="field-input"
							v-model="registerForm.password"
							:type="showRegPwd ? 'text' : 'password'"
							placeholder="密码（至少6位）"
							placeholder-style="color:rgba(255,255,255,0.3)"
							@focus="registerErrors.password = ''"
						/>
						<view class="input-suffix" @click.stop="showRegPwd = !showRegPwd">
							<text class="suffix-icon">{{ showRegPwd ? '◉' : '○' }}</text>
						</view>
					</view>

					<view class="input-wrapper">
						<view class="input-prefix">
							<text class="prefix-icon">♟</text>
						</view>
						<input
							class="field-input"
							v-model="registerForm.refCode"
							placeholder="邀请码（选填）"
							placeholder-style="color:rgba(255,255,255,0.3)"
						/>
						<view class="input-suffix" v-if="registerForm.refCode" @click.stop="registerForm.refCode = ''">
							<text class="suffix-icon">✕</text>
						</view>
					</view>

					<view class="form-error" v-if="registerErrors.username || registerErrors.password">
						<text class="error-dot">●</text>
						<text>{{ registerErrors.username || registerErrors.password }}</text>
					</view>

					<view class="btn-submit-wrapper">
						<view class="btn-submit" :class="{ loading: loading }" @click="handleRegister">
							<view class="btn-ripple" v-if="!loading"></view>
							<text class="btn-text" v-if="!loading">注 册</text>
							<view class="btn-loading-dots" v-else>
								<view class="dot" v-for="i in 3" :key="i" :style="{ animationDelay: (i-1)*0.15 + 's' }"></view>
							</view>
						</view>
					</view>
				</view>
			</view>

			<!-- 游客入口 -->
			<view class="guest-card" @click="handleGuest" :class="{ disabled: loading }">
				<view class="guest-left">
					<view class="guest-icon-wrap">
						<text class="guest-icon">🎭</text>
					</view>
					<view class="guest-info">
						<text class="guest-title">游客模式</text>
						<text class="guest-desc">无需注册，即刻体验</text>
					</view>
				</view>
				<view class="guest-arrow">→</view>
			</view>

			<!-- 安全提示 -->
			<view class="safe-bar">
				<view class="safe-dot-pulse"></view>
				<text class="safe-text">安全加密传输 · 隐私数据保护</text>
			</view>

			<view class="safe-bottom"></view>
		</scroll-view>
	</view>
</template>

<script>
import { login, register, guestRegister, setToken } from '@/common/api.js'
import { actions } from '@/common/store.js'

export default {
	data() {
		return {
			activeTab: 'login',
			loading: false,
			statusBarHeight: 0,
			tabs: [
				{ key: 'login', label: '登录' },
				{ key: 'register', label: '注册' }
			],
			loginForm: { username: '', password: '' },
			registerForm: { username: '', nickname: '', password: '', refCode: '' },
			showLoginPwd: false,
			showRegPwd: false,
			loginErrors: { username: '', password: '' },
			registerErrors: { username: '', password: '' }
		}
	},
	onLoad() {
		const systemInfo = uni.getSystemInfoSync()
		this.statusBarHeight = systemInfo.statusBarHeight || 20
	},
	methods: {
		particleStyle(i) {
			const left = ((i * 37 + 13) % 100)
			const top = ((i * 53 + 7) % 100)
			const size = 6 + (i % 5) * 2
			const delay = (i * 0.7) % 5
			const dur = 3 + (i % 3)
			return {
				left: left + '%',
				top: top + '%',
				width: size + 'rpx',
				height: size + 'rpx',
				animationDelay: delay + 's',
				animationDuration: dur + 's'
			}
		},
		switchTab(tab) {
			if (this.loading) return
			this.activeTab = tab
			this.loginErrors = { username: '', password: '' }
			this.registerErrors = { username: '', password: '' }
		},
		async handleLogin() {
			this.loginErrors = { username: '', password: '' }
			if (!this.loginForm.username) {
				this.loginErrors.username = '请输入用户名'
				return
			}
			if (!this.loginForm.password) {
				this.loginErrors.password = '请输入密码'
				return
			}
			this.loading = true
			try {
				const res = await login(this.loginForm.username, this.loginForm.password)
				setToken(res.access_token)
				actions.login(res.user, res.access_token)
				uni.switchTab({ url: '/pages/home/home' })
			} catch (e) {
				this.loginErrors.password = '用户名或密码错误'
			}
			finally { this.loading = false }
		},
		async handleRegister() {
			this.registerErrors = { username: '', password: '' }
			const { username, password } = this.registerForm
			if (!username || username.length < 3) {
				this.registerErrors.username = '用户名至少3个字符'
				return
			}
			if (!password || password.length < 6) {
				this.registerErrors.password = '密码至少6位'
				return
			}
			this.loading = true
			try {
				const res = await register(username, password, this.registerForm.nickname, this.registerForm.refCode)
				setToken(res.access_token)
				actions.login(res.user, res.access_token)
				uni.switchTab({ url: '/pages/home/home' })
			} catch (e) {
				this.registerErrors.username = '注册失败，请重试'
			}
			finally { this.loading = false }
		},
		async handleGuest() {
			this.loading = true
			try {
				const res = await guestRegister()
				setToken(res.access_token)
				actions.login(res.user, res.access_token)
				uni.switchTab({ url: '/pages/home/home' })
			} catch (e) { /* handled in api */ }
			finally { this.loading = false }
		}
	}
}
</script>

<style scoped>
/* ============================================
   登录页样式 — 现代玻璃态设计
   ============================================ */

/* ── 容器 & 背景层 ── */
.container {
	position: relative;
	width: 100vw;
	height: 100vh;
	overflow: hidden;
	background: radial-gradient(ellipse 100% 60% at 50% 0%, #6C5CE7 0%, #4834D4 30%, #2D1B8E 70%, #0F0529 100%);
}

/* ── 动态背景层 ── */
.bg-layer {
	position: absolute; inset: 0;
	pointer-events: none; overflow: hidden; z-index: 0;
}
.bg-particle {
	position: absolute;
	border-radius: 50%;
	background: rgba(255,255,255,0.08);
	animation: particleFloat linear infinite;
}
@keyframes particleFloat {
	0%, 100% { transform: translateY(0) scale(1); opacity: 0.3; }
	25%  { transform: translateY(-30rpx) scale(1.4); opacity: 0.7; }
	50%  { transform: translateY(-60rpx) scale(0.8); opacity: 0.2; }
	75%  { transform: translateY(-30rpx) scale(1.2); opacity: 0.6; }
}
.bg-blob {
	position: absolute;
	border-radius: 50%;
	filter: blur(80rpx);
	opacity: 0.12;
}
.bg-blob.blob-1 {
	width: 500rpx; height: 500rpx;
	background: #A29BFE;
	top: -120rpx; right: -180rpx;
	animation: blobMorph 12s ease-in-out infinite;
}
.bg-blob.blob-2 {
	width: 380rpx; height: 380rpx;
	background: #74B9FF;
	bottom: -80rpx; left: -140rpx;
	animation: blobMorph 10s ease-in-out infinite reverse 2s;
}
@keyframes blobMorph {
	0%, 100% { border-radius: 50% 50% 50% 50% / 50% 50% 50% 50%; }
	25%  { border-radius: 40% 60% 60% 40% / 60% 40% 60% 40%; }
	50%  { border-radius: 60% 40% 40% 60% / 40% 60% 40% 60%; }
	75%  { border-radius: 45% 55% 55% 45% / 55% 45% 55% 45%; }
}
.bg-grid {
	position: absolute; inset: 0;
	background-image:
		linear-gradient(rgba(255,255,255,0.015) 1rpx, transparent 1rpx),
		linear-gradient(90deg, rgba(255,255,255,0.015) 1rpx, transparent 1rpx);
	background-size: 60rpx 60rpx;
	mask-image: radial-gradient(ellipse 80% 60% at 50% 30%, black 30%, transparent 70%);
	-webkit-mask-image: radial-gradient(ellipse 80% 60% at 50% 30%, black 30%, transparent 70%);
}

/* ── 滚动区 ── */
.page-scroll {
	position: relative; z-index: 1;
	width: 100%; height: 100%;
	padding: 0 48rpx;
}

/* ── Logo 区域 ── */
.logo-section {
	text-align: center;
	padding: 80rpx 0 48rpx;
}
.logo-badge {
	position: relative;
	display: inline-block;
	margin-bottom: 24rpx;
}
.logo-shield {
	width: 104rpx; height: 112rpx;
	background: linear-gradient(135deg, rgba(255,255,255,0.2), rgba(255,255,255,0.05));
	border: 2rpx solid rgba(255,255,255,0.2);
	border-radius: 28rpx 28rpx 32rpx 32rpx;
	display: flex; align-items: center; justify-content: center;
	position: relative; z-index: 2;
	backdrop-filter: blur(12rpx);
	-webkit-backdrop-filter: blur(12rpx);
	box-shadow: 0 8rpx 32rpx rgba(0,0,0,0.15), inset 0 1rpx 0 rgba(255,255,255,0.15);
	animation: shieldFloat 3s ease-in-out infinite;
}
@keyframes shieldFloat {
	0%, 100% { transform: translateY(0); }
	50% { transform: translateY(-8rpx); }
}
.shield-inner {
	font-size: 44rpx;
	font-weight: 900;
	color: #fff;
	text-shadow: 0 2rpx 8rpx rgba(0,0,0,0.2);
}
.logo-aura {
	position: absolute; z-index: 1;
	top: 50%; left: 50%;
	transform: translate(-50%, -50%);
	width: 160rpx; height: 160rpx;
	border-radius: 50%;
	background: radial-gradient(circle, rgba(162,155,254,0.35) 0%, transparent 70%);
	animation: auraPulse 3s ease-in-out infinite;
}
@keyframes auraPulse {
	0%, 100% { transform: translate(-50%, -50%) scale(0.9); opacity: 0.4; }
	50% { transform: translate(-50%, -50%) scale(1.2); opacity: 0.8; }
}
.logo-title {
	font-size: 48rpx;
	font-weight: 800;
	color: #fff;
	letter-spacing: 12rpx;
	margin-bottom: 8rpx;
}
.logo-subtitle {
	font-size: 24rpx;
	color: rgba(255,255,255,0.5);
	letter-spacing: 4rpx;
}

/* ── 毛玻璃表单卡片 ── */
.form-card {
	background: rgba(255,255,255,0.08);
	backdrop-filter: blur(24rpx);
	-webkit-backdrop-filter: blur(24rpx);
	border-radius: 36rpx;
	padding: 28rpx 32rpx 32rpx;
	border: 1rpx solid rgba(255,255,255,0.12);
	box-shadow: 0 8rpx 48rpx rgba(0,0,0,0.18), inset 0 1rpx 0 rgba(255,255,255,0.06);
	animation: cardIn 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.15s both;
}
@keyframes cardIn {
	from { opacity: 0; transform: translateY(40rpx) scale(0.96); }
	to { opacity: 1; transform: translateY(0) scale(1); }
}

/* ── Tab 栏 ── */
.tab-bar {
	display: flex;
	position: relative;
	background: rgba(255,255,255,0.06);
	border-radius: 44rpx;
	padding: 6rpx;
	margin-bottom: 32rpx;
}
.tab-slider {
	position: absolute;
	top: 6rpx; left: 6rpx;
	width: calc(50% - 6rpx);
	height: calc(100% - 12rpx);
	background: rgba(255,255,255,0.18);
	border-radius: 40rpx;
	box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.1);
	transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}
.tab-slider.right {
	transform: translateX(100%);
}
.tab-item {
	flex: 1;
	text-align: center;
	padding: 20rpx 0;
	position: relative; z-index: 2;
	transition: all 0.3s ease;
}
.tab-label {
	font-size: 30rpx;
	font-weight: 500;
	color: rgba(255,255,255,0.55);
	transition: all 0.3s ease;
}
.tab-item.active .tab-label {
	color: #fff;
	font-weight: 700;
	text-shadow: 0 1rpx 4rpx rgba(0,0,0,0.15);
}

/* ── 表单面板 ── */
.form-panel {
	animation: panelIn 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
@keyframes panelIn {
	from { opacity: 0; transform: translateX(24rpx); }
	to { opacity: 1; transform: translateX(0); }
}

/* ── 输入框 ── */
.input-wrapper {
	display: flex;
	align-items: center;
	background: rgba(255,255,255,0.08);
	border-radius: 20rpx;
	margin-bottom: 20rpx;
	padding: 0 20rpx;
	border: 2rpx solid rgba(255,255,255,0.06);
	transition: all 0.25s ease;
	height: 96rpx;
}
.input-wrapper:focus-within {
	background: rgba(255,255,255,0.14);
	border-color: rgba(255,255,255,0.35);
	box-shadow: 0 0 0 6rpx rgba(255,255,255,0.04);
	transform: translateY(-1rpx);
}
.input-wrapper.error {
	border-color: rgba(255,107,107,0.6);
	background: rgba(255,107,107,0.1);
	animation: shake 0.45s ease;
}
@keyframes shake {
	0%, 100% { transform: translateX(0); }
	15% { transform: translateX(-10rpx); }
	30% { transform: translateX(10rpx); }
	45% { transform: translateX(-6rpx); }
	60% { transform: translateX(6rpx); }
	75% { transform: translateX(-3rpx); }
}
.input-prefix {
	width: 48rpx; height: 48rpx;
	border-radius: 14rpx;
	background: rgba(255,255,255,0.1);
	display: flex; align-items: center; justify-content: center;
	margin-right: 16rpx;
	flex-shrink: 0;
}
.prefix-icon {
	font-size: 24rpx;
	color: rgba(255,255,255,0.7);
}
.field-input {
	flex: 1;
	height: 96rpx;
	line-height: 96rpx;
	font-size: 28rpx;
	color: #fff;
	background: transparent;
}
.input-suffix {
	width: 44rpx; height: 44rpx;
	border-radius: 50%;
	background: rgba(255,255,255,0.08);
	display: flex; align-items: center; justify-content: center;
	flex-shrink: 0;
	transition: all 0.2s ease;
}
.input-suffix:active {
	background: rgba(255,255,255,0.18);
	transform: scale(0.88);
}
.suffix-icon {
	font-size: 20rpx;
	color: rgba(255,255,255,0.5);
}

/* ── 表单错误 ── */
.form-error {
	display: flex; align-items: center; gap: 8rpx;
	padding: 4rpx 8rpx 12rpx;
	animation: fadeIn 0.25s ease;
}
@keyframes fadeIn {
	from { opacity: 0; transform: translateY(-6rpx); }
}
.error-dot {
	font-size: 14rpx;
	color: #ff6b6b;
}
.form-error text {
	font-size: 22rpx;
	color: #ff8a8a;
}

/* ── 提交按钮 ── */
.btn-submit-wrapper {
	margin-top: 8rpx;
}
.btn-submit {
	width: 100%;
	height: 100rpx;
	background: linear-gradient(135deg, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.1) 100%);
	border: 1rpx solid rgba(255,255,255,0.2);
	border-radius: 24rpx;
	display: flex; align-items: center; justify-content: center;
	position: relative;
	overflow: hidden;
	transition: all 0.25s ease;
	box-shadow: 0 6rpx 24rpx rgba(0,0,0,0.15), inset 0 1rpx 0 rgba(255,255,255,0.12);
}
.btn-submit:active {
	transform: scale(0.97);
	background: rgba(255,255,255,0.3);
}
.btn-submit.loading {
	opacity: 0.7;
	pointer-events: none;
}
.btn-ripple {
	position: absolute; inset: 0;
	background: radial-gradient(circle at var(--ripple-x, 50%) var(--ripple-y, 50%),
		rgba(255,255,255,0.2) 0%, transparent 60%);
	opacity: 0;
	transition: opacity 0.3s;
}
.btn-submit:active .btn-ripple { opacity: 1; }
.btn-text {
	font-size: 34rpx;
	font-weight: 700;
	color: #fff;
	letter-spacing: 12rpx;
	position: relative; z-index: 1;
}
.btn-loading-dots {
	display: flex; align-items: center; gap: 12rpx;
	position: relative; z-index: 1;
}
.btn-loading-dots .dot {
	width: 12rpx; height: 12rpx;
	border-radius: 50%;
	background: #fff;
	animation: dotBounce 0.6s ease-in-out infinite;
}
@keyframes dotBounce {
	0%, 100% { transform: translateY(0); opacity: 0.4; }
	50% { transform: translateY(-16rpx); opacity: 1; }
}

/* ── 游客入口卡片 ── */
.guest-card {
	display: flex; align-items: center; justify-content: space-between;
	margin-top: 28rpx;
	padding: 24rpx 28rpx;
	border-radius: 24rpx;
	background: rgba(255,255,255,0.06);
	border: 1rpx solid rgba(255,255,255,0.08);
	backdrop-filter: blur(12rpx);
	-webkit-backdrop-filter: blur(12rpx);
	transition: all 0.25s ease;
}
.guest-card:active {
	background: rgba(255,255,255,0.12);
	border-color: rgba(255,255,255,0.18);
	transform: scale(0.98);
}
.guest-card.disabled {
	opacity: 0.4; pointer-events: none;
}
.guest-left {
	display: flex; align-items: center; gap: 18rpx;
}
.guest-icon-wrap {
	width: 56rpx; height: 56rpx;
	border-radius: 18rpx;
	background: rgba(255,255,255,0.1);
	display: flex; align-items: center; justify-content: center;
}
.guest-icon { font-size: 30rpx; }
.guest-info { display: flex; flex-direction: column; }
.guest-title {
	font-size: 28rpx; font-weight: 600;
	color: rgba(255,255,255,0.85);
	margin-bottom: 4rpx;
}
.guest-desc {
	font-size: 22rpx;
	color: rgba(255,255,255,0.4);
}
.guest-arrow {
	font-size: 28rpx;
	color: rgba(255,255,255,0.3);
}

/* ── 安全提示栏 ── */
.safe-bar {
	display: flex; align-items: center; justify-content: center;
	gap: 12rpx;
	padding: 40rpx 0 24rpx;
}
.safe-dot-pulse {
	width: 10rpx; height: 10rpx;
	border-radius: 50%;
	background: #10b981;
	animation: safePulse 2s ease-in-out infinite;
	box-shadow: 0 0 8rpx rgba(16,185,129,0.5);
}
@keyframes safePulse {
	0%, 100% { opacity: 0.5; transform: scale(1); }
	50% { opacity: 1; transform: scale(1.5); }
}
.safe-text {
	font-size: 22rpx;
	color: rgba(255,255,255,0.3);
	letter-spacing: 2rpx;
}

/* ── 底部安全区 ── */
.safe-bottom { height: 60rpx; }
</style>
