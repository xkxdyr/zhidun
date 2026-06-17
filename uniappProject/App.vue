<script>
	import { actions, state } from '@/common/store.js'

	export default {
		onLaunch: function() {
			console.log('智盾反诈 App Launch')
			// 从本地存储恢复登录状态
			actions.loadFromStorage()

			// 如果没有 token，跳转到登录页
			const token = uni.getStorageSync('token')
			if (!token) {
				// 延迟跳转，确保 onLaunch 完成
				setTimeout(() => {
					const pages = getCurrentPages()
					if (pages.length === 0) {
						uni.reLaunch({ url: '/pages/index/index' })
					}
				}, 100)
			}
		},
		onShow: function() {
			console.log('App Show')
		},
		onHide: function() {
			console.log('App Hide')
		}
	}
</script>

<style>
	/* ===== 现代设计 Token 系统 v2.0 ===== */
	page {
		/* ── 主色系 (Indigo Violet - 对齐 React 端) ── */
		--color-primary: #4F6EF7;
		--color-primary-dark: #3A52DE;
		--color-primary-light: #EEF2FF;
		--color-primary-gradient: linear-gradient(135deg, #7B93FF 0%, #4F6EF7 35%, #3A52DE 100%);
		--color-primary-glow: rgba(79,110,247,0.25);

		/* ── 语义色 (对齐 React 端) ── */
		--color-success: #10b981;
		--color-success-light: #ECFDF5;
		--color-success-glow: rgba(16,185,129,0.2);
		--color-warning: #f59e0b;
		--color-warning-light: #FFFBEB;
		--color-warning-glow: rgba(245,158,11,0.2);
		--color-danger: #ef4444;
		--color-danger-light: #FEF2F2;
		--color-danger-glow: rgba(239,68,68,0.2);
		--color-info: #06b6d4;

		/* ── 风险等级色 (对齐 React 端) ── */
		--risk-critical: #dc2626;
		--risk-critical-bg: #FEF2F2;
		--risk-high: #ef4444;
		--risk-high-bg: #FFF7ED;
		--risk-medium: #f59e0b;
		--risk-medium-bg: #FEFCE8;
		--risk-low: #059669;
		--risk-low-bg: #F0FDF4;

		/* ── 中性色 - 文字 ── */
		--text-title: #0F172A;
		--text-primary: #1E293B;
		--text-secondary: #64748B;
		--text-hint: #94A3B8;
		--text-placeholder: #CBD5E1;
		--text-disabled: #E2E8F0;
		--text-inverse: #FFFFFF;

		/* ── 中性色 - 背景 ── */
		--bg-page: #F8FAFC;
		--bg-card: #FFFFFF;
		--bg-input: #F1F5F9;
		--bg-hover: #F8FAFC;
		--bg-glass: rgba(255,255,255,0.72);

		/* ── 中性色 - 边框 ── */
		--border-light: #E2E8F0;
		--border-medium: #CBD5E1;

		/* ── 间距系统（8rpx 基准） ── */
		--space-xs: 8rpx;
		--space-sm: 16rpx;
		--space-md: 24rpx;
		--space-lg: 32rpx;
		--space-xl: 48rpx;

		/* ── 圆角系统 ── */
		--radius-xs: 6rpx;
		--radius-sm: 10rpx;
		--radius-md: 14rpx;
		--radius-lg: 20rpx;
		--radius-xl: 24rpx;
		--radius-xxl: 32rpx;
		--radius-round: 50%;
		--radius-pill: 100rpx;

		/* ── 阴影系统 (多层阴影，更真实) ── */
		--shadow-xs: 0 1rpx 2rpx rgba(0,0,0,0.04);
		--shadow-sm: 0 1rpx 3rpx rgba(0,0,0,0.06), 0 1rpx 2rpx rgba(0,0,0,0.04);
		--shadow-md: 0 4rpx 6rpx -1rpx rgba(0,0,0,0.06), 0 2rpx 4rpx -2rpx rgba(0,0,0,0.04);
		--shadow-lg: 0 10rpx 15rpx -3rpx rgba(0,0,0,0.08), 0 4rpx 6rpx -4rpx rgba(0,0,0,0.04);
		--shadow-xl: 0 20rpx 25rpx -5rpx rgba(0,0,0,0.1), 0 8rpx 10rpx -6rpx rgba(0,0,0,0.04);
		--shadow-glow-primary: 0 0 24rpx var(--color-primary-glow);
		--shadow-glow-success: 0 0 20rpx var(--color-success-glow);

		/* ── 字体大小 ── */
		--fs-caption: 20rpx;
		--fs-body-sm: 22rpx;
		--fs-body: 24rpx;
		--fs-body-lg: 26rpx;
		--fs-subtitle: 28rpx;
		--fs-heading: 32rpx;
		--fs-title: 36rpx;
		--fs-display: 44rpx;

		/* ── 触摸目标 ── */
		--touch-min: 88rpx;

		/* ── 过渡动画 (弹性缓动) ── */
		--transition-fast: 0.15s cubic-bezier(0.4, 0, 0.2, 1);
		--transition-normal: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
		--transition-slow: 0.4s cubic-bezier(0.4, 0, 0.2, 1);
		--transition-spring: 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);

		/* ── 毛玻璃 ── */
		--glass-bg: rgba(255,255,255,0.65);
		--glass-border: rgba(255,255,255,0.3);
		--glass-blur: 20rpx;

		/* ── 应用全局默认值 ── */
		background-color: var(--bg-page);
		font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
		font-size: var(--fs-body);
		color: var(--text-primary);
	}
	view, text, image, input, button, textarea, scroll-view {
		box-sizing: border-box;
	}

	/* ===== 安全区域适配 ===== */
	.safe-area-bottom {
		padding-bottom: constant(safe-area-inset-bottom);
		padding-bottom: env(safe-area-inset-bottom);
	}
	.safe-area-top {
		padding-top: constant(safe-area-inset-top);
		padding-top: env(safe-area-inset-top);
	}

	/* ===== 毛玻璃卡片 ===== */
	.card {
		background: var(--bg-card);
		border-radius: var(--radius-xl);
		padding: var(--space-md);
		box-shadow: var(--shadow-md);
		border: 1rpx solid var(--border-light);
	}
	.card-glass {
		background: var(--glass-bg);
		backdrop-filter: blur(var(--glass-blur));
		-webkit-backdrop-filter: blur(var(--glass-blur));
		border-radius: var(--radius-xl);
		padding: var(--space-md);
		border: 1rpx solid var(--glass-border);
		box-shadow: var(--shadow-sm);
	}
	.card-flat {
		background: var(--bg-card);
		border-radius: var(--radius-xl);
		padding: var(--space-md);
	}

	/* ===== 通用按钮 ===== */
	.btn {
		display: inline-flex; align-items: center; justify-content: center;
		min-height: var(--touch-min); padding: var(--space-xs) var(--space-lg);
		border-radius: var(--radius-lg); font-size: var(--fs-subtitle);
		font-weight: 600; border: none; transition: all var(--transition-fast);
		position: relative; overflow: hidden;
	}
	.btn::after {
		content: ''; position: absolute; inset: 0;
		background: rgba(255,255,255,0); transition: background var(--transition-fast);
	}
	.btn:active { transform: scale(0.97); }
	.btn:active::after { background: rgba(255,255,255,0.15); }
	.btn[disabled], .btn.disabled { opacity: 0.45; pointer-events: none; }
	.btn-primary { background: var(--color-primary-gradient); color: #fff; box-shadow: var(--shadow-glow-primary); }
	.btn-warning { background: linear-gradient(135deg, var(--color-warning), var(--risk-high)); color: #fff; box-shadow: var(--shadow-glow-primary); }
	.btn-danger { background: linear-gradient(135deg, var(--color-danger), var(--risk-critical)); color: #fff; box-shadow: var(--shadow-glow-primary); }
	.btn-success { background: linear-gradient(135deg, #10b981, #059669); color: #fff; box-shadow: 0 0 20rpx rgba(16,185,129,0.25); }
	.btn-ghost { background: var(--bg-card); color: var(--color-primary); border: 1rpx solid var(--color-primary); }
	.btn-outline { background: transparent; color: var(--text-primary); border: 1rpx solid var(--border-medium); }
	.btn-sm { min-height: 64rpx; padding: var(--space-xs) var(--space-md); font-size: var(--fs-body); border-radius: var(--radius-pill); }
	.btn-lg { min-height: 96rpx; padding: var(--space-sm) var(--space-xl); font-size: var(--fs-heading); }
	.btn-pill { border-radius: var(--radius-pill); }
	.btn-round { border-radius: var(--radius-round); width: var(--touch-min); height: var(--touch-min); padding: 0; }

	/* ===== 通用输入框 ===== */
	.input {
		width: 100%; min-height: var(--touch-min); background: var(--bg-input);
		border-radius: var(--radius-md); padding: 0 var(--space-md);
		font-size: var(--fs-body-lg); color: var(--text-primary);
	}
	.input-fill { background: var(--bg-card); border: 1rpx solid var(--border-medium); }
	.textarea {
		width: 100%; min-height: 240rpx; background: var(--bg-card);
		border-radius: var(--radius-md); padding: var(--space-md);
		font-size: var(--fs-subtitle); color: var(--text-primary);
	}

	/* ===== 页面 Header 渐变背景 ===== */
	.header-gradient {
		background: var(--color-primary-gradient);
		color: #fff; position: relative; overflow: hidden;
	}
	.header-gradient::before {
		content: ''; position: absolute; top: -30%; right: -20%;
		width: 320rpx; height: 320rpx; background: rgba(255,255,255,0.06);
		border-radius: 50%; animation: hFloat 8s ease-in-out infinite;
	}
	.header-gradient::after {
		content: ''; position: absolute; bottom: -10%; left: -10%;
		width: 200rpx; height: 200rpx; background: rgba(255,255,255,0.04);
		border-radius: 50%; animation: hFloat 8s ease-in-out 3s infinite;
	}
	@keyframes hFloat {
		0%, 100% { transform: translate(0,0) scale(1); }
		33% { transform: translate(16rpx, -12rpx) scale(1.05); }
		66% { transform: translate(-12rpx, 8rpx) scale(0.95); }
	}

	/* ===== Loading ===== */
	.loading-spinner {
		width: 60rpx; height: 60rpx;
		border: 3rpx solid var(--border-light);
		border-top-color: var(--color-primary);
		border-radius: var(--radius-round);
		animation: spin 0.7s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
	.loading-wrap { display: flex; justify-content: center; padding: var(--space-xl) 0; }

	/* ===== 骨架屏 (升级版) ===== */
	@keyframes shimmer {
		0% { background-position: -400rpx 0; }
		100% { background-position: 400rpx 0; }
	}
	.skeleton {
		background: linear-gradient(105deg, var(--border-light) 8%, var(--bg-input) 18%, var(--border-light) 33%);
		background-size: 800rpx 100%;
		animation: shimmer 1.8s ease-in-out infinite;
		border-radius: var(--radius-sm);
	}
	.skeleton-text { height: 28rpx; margin-bottom: var(--space-sm); border-radius: var(--radius-xs); }
	.skeleton-text-sm { height: 22rpx; width: 60%; }
	.skeleton-card { height: 160rpx; border-radius: var(--radius-xl); }
	.skeleton-avatar { width: 88rpx; height: 88rpx; border-radius: var(--radius-round); }
	.skeleton-circle { border-radius: var(--radius-round); }
	.skeleton-line { height: 16rpx; border-radius: var(--radius-xs); width: 100%; }

	/* ===== 空状态 ===== */
	.empty-state {
		display: flex; flex-direction: column; align-items: center; justify-content: center;
		padding: var(--space-xl) var(--space-lg); text-align: center;
	}
	.empty-state .empty-icon { font-size: 80rpx; margin-bottom: var(--space-md); }
	.empty-state .empty-title { font-size: var(--fs-subtitle); color: var(--text-secondary); font-weight: 500; margin-bottom: var(--space-xs); }
	.empty-state .empty-sub { font-size: var(--fs-body); color: var(--text-hint); margin-bottom: var(--space-lg); max-width: 480rpx; }
	.empty-state .empty-retry {
		padding: var(--space-sm) var(--space-xl); background: var(--color-primary); color: #fff;
		border-radius: var(--radius-pill); font-size: var(--fs-body-lg); box-shadow: var(--shadow-md);
	}

	/* ===== 动画系统 ===== */
	@keyframes fadeIn {
		from { opacity: 0; transform: translateY(24rpx); }
		to { opacity: 1; transform: translateY(0); }
	}
	@keyframes fadeInUp {
		from { opacity: 0; transform: translateY(48rpx); }
		to { opacity: 1; transform: translateY(0); }
	}
	@keyframes fadeInScale {
		from { opacity: 0; transform: scale(0.92); }
		to { opacity: 1; transform: scale(1); }
	}
	@keyframes slideUp {
		from { transform: translateY(100%); }
		to { transform: translateY(0); }
	}
	@keyframes slideInRight {
		from { opacity: 0; transform: translateX(40rpx); }
		to { opacity: 1; transform: translateX(0); }
	}
	@keyframes pulse {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.5; }
	}
	@keyframes breathe {
		0%, 100% { transform: scale(1); }
		50% { transform: scale(1.04); }
	}
	.fade-in { animation: fadeIn var(--transition-slow); }
	.fade-in-up { animation: fadeInUp 0.5s cubic-bezier(0.4, 0, 0.2, 1); }
	.fade-in-scale { animation: fadeInScale 0.35s cubic-bezier(0.4, 0, 0.2, 1); }
	.slide-in-right { animation: slideInRight 0.35s cubic-bezier(0.4, 0, 0.2, 1); }

	/* ===== 点击反馈 ===== */
	.tap-active:active { opacity: 0.75; transform: scale(0.97); transition: all var(--transition-fast); }
	.tap-highlight:active { background: var(--bg-hover); }
	.tap-scale:active { transform: scale(0.96); transition: transform var(--transition-fast); }
	.tap-sink:active { transform: translateY(2rpx); transition: transform var(--transition-fast); }

	/* ===== 文本截断 ===== */
	.text-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.text-ellipsis-2 { overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
	.text-ellipsis-3 { overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }

	/* ===== 分隔线 ===== */
	.divider { height: 1rpx; background: var(--border-light); margin: var(--space-sm) 0; }
	.divider-lg { margin: var(--space-md) 0; }

	/* ===== 通用 Section 头部 ===== */
	.section-header-row {
		display: flex; align-items: center; justify-content: space-between;
		margin-bottom: var(--space-sm);
	}
	.section-title-text { font-size: var(--fs-heading); font-weight: 700; color: var(--text-title); }
	.section-more-text { font-size: var(--fs-body); color: var(--color-primary); font-weight: 500; }

	/* ===== 通用徽标 ===== */
	.badge-dot {
		width: 12rpx; height: 12rpx; border-radius: var(--radius-round);
		background: var(--color-danger); display: inline-block;
	}
	.badge-pill {
		display: inline-flex; align-items: center; padding: 4rpx 14rpx;
		border-radius: var(--radius-pill); font-size: var(--fs-caption); font-weight: 600;
	}
</style>
