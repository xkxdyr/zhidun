<template>
	<view class="container">
		<view class="header">
			<text class="header-title">🏅 勋章墙</text>
			<text class="header-sub">已解锁 {{ unlockedCount }} / {{ allBadges.length }} 枚勋章</text>
		</view>

		<view class="tab-row">
			<view :class="['tab-item', { active: tab === 'all' }]" @click="tab = 'all'">全部勋章</view>
			<view :class="['tab-item', { active: tab === 'unlocked' }]" @click="tab = 'unlocked'">已获得</view>
			<view :class="['tab-item', { active: tab === 'locked' }]" @click="tab = 'locked'">未获得</view>
		</view>

		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view class="badge-grid" v-else>
			<view
				v-for="b in filteredBadges"
				:key="b.id"
				:class="['badge-card', { locked: !b.unlocked }]"
			>
				<view class="badge-icon-wrap" :style="{ background: b.unlocked ? randomGradient(b.id) : '#e0e0e0' }">
					<text class="badge-emoji">{{ b.emoji || '🎖' }}</text>
					<view class="unlock-mark" v-if="b.unlocked">✓</view>
				</view>
				<text class="badge-name">{{ b.name }}</text>
				<text class="badge-desc">{{ b.description }}</text>
				<text class="badge-date" v-if="b.unlocked_at">{{ b.unlocked_at.slice(0, 10) }}</text>
				<view class="badge-progress-bar" v-else>
					<view class="progress-fill" :style="{ width: b.progress + '%' }"></view>
				</view>
			</view>

			<view class="empty-hint" v-if="filteredBadges.length === 0">暂无勋章</view>
		</view>
	</view>
</template>

<script>
import { getAllBadges, getBadges } from '@/common/api.js'
import { state } from '@/common/store.js'

const gradients = [
	'linear-gradient(135deg, #667eea, #764ba2)',
	'linear-gradient(135deg, #f093fb, #f5576c)',
	'linear-gradient(135deg, #4facfe, #00f2fe)',
	'linear-gradient(135deg, #43e97b, #38f9d7)',
	'linear-gradient(135deg, #fa709a, #fee140)',
	'linear-gradient(135deg, #a18cd1, #fbc2eb)',
	'linear-gradient(135deg, #fccb90, #d57eeb)',
	'linear-gradient(135deg, #96fbc4, #f9f586)',
]

export default {
	data() {
		return { allBadges: [], loading: true, tab: 'all' }
	},
	computed: {
		unlockedCount() {
			return this.allBadges.filter(b => b.unlocked).length
		},
		filteredBadges() {
			if (this.tab === 'unlocked') return this.allBadges.filter(b => b.unlocked)
			if (this.tab === 'locked') return this.allBadges.filter(b => !b.unlocked)
			return this.allBadges
		}
	},
	onShow() { this.loadData() },
	methods: {
		async loadData() {
			this.loading = true
			try {
				const [allRes, myRes] = await Promise.all([
					getAllBadges(),
					state.user ? getBadges(state.user.id) : Promise.resolve({ data: [] })
				])
				const all = allRes.data || []
				const mine = myRes.data || []
				const unlockedMap = {}
				mine.forEach(b => { unlockedMap[b.id] = b.unlocked_at })
				this.allBadges = all.map(b => ({
					...b,
					unlocked: !!unlockedMap[b.id],
					unlocked_at: unlockedMap[b.id] || null,
					progress: this.getProgress(b, unlockedMap[b.id])
				}))
				// Sort: unlocked first, then by sort_order
				this.allBadges.sort((a, b) => {
					if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1
					return (a.sort_order || 0) - (b.sort_order || 0)
				})
			} catch (e) { /* ignore */ }
			finally { this.loading = false }
		},
		getProgress(badge, unlockedAt) {
			if (unlockedAt) return 100
			const cv = parseInt(badge.condition_value) || 0
			if (cv <= 0) return 0
			// Estimate progress based on condition type
			const map = { chat_count: 0.3, scenario_count: 0.2, report_count: 0.4, streak: 0.1 }
			return Math.min(90, Math.round((map[badge.condition_type] || 0.2) * 100))
		},
		randomGradient(id) {
			let hash = 0
			for (let i = 0; i < id.length; i++) hash = ((hash << 5) - hash) + id.charCodeAt(i)
			return gradients[Math.abs(hash) % gradients.length]
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 20rpx; }
.header {
	background: var(--color-primary-gradient);
	padding: 60rpx 30rpx 30rpx; text-align: center;
}
.header-title { color: var(--text-inverse); font-size: 38rpx; font-weight: bold; }
.header-sub { color: rgba(255,255,255,0.7); font-size: 24rpx; margin-top: 8rpx; display: block; }
.tab-row {
	display: flex; background: var(--bg-card); margin: 0 20rpx 20rpx;
	border-radius: 12rpx; overflow: hidden; box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.04);
	position: sticky; top: 0; z-index: 10;
}
.tab-item {
	flex: 1; text-align: center; padding: 22rpx 0; font-size: 26rpx;
	color: var(--text-secondary); position: relative;
}
.tab-item.active { color: var(--color-primary); font-weight: bold; }
.tab-item.active::after {
	content: ''; position: absolute; bottom: 0; left: 50%;
	transform: translateX(-50%); width: 48rpx; height: 4rpx;
	background: var(--color-primary); border-radius: 2rpx;
}
.loading-wrap { display: flex; justify-content: center; padding: 100rpx; }
.badge-grid {
	display: flex; flex-wrap: wrap; padding: 0 20rpx;
}
.badge-card {
	width: calc(50% - 16rpx); margin: 8rpx;
	background: var(--bg-card); border-radius: 16rpx; padding: 28rpx 16rpx;
	text-align: center; box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.04);
	transition: opacity 0.3s;
}
.badge-card.locked { opacity: 0.55; }
.badge-icon-wrap {
	width: 96rpx; height: 96rpx; border-radius: 50%;
	display: flex; align-items: center; justify-content: center;
	margin: 0 auto 12rpx; position: relative;
}
.badge-emoji { font-size: 44rpx; }
.badge-card.locked .badge-icon-wrap { filter: grayscale(100%); }
.unlock-mark {
	position: absolute; bottom: -4rpx; right: -4rpx;
	width: 36rpx; height: 36rpx; background: var(--color-success);
	border-radius: 50%; color: var(--text-inverse); font-size: 20rpx;
	display: flex; align-items: center; justify-content: center;
	border: 3rpx solid var(--bg-card);
}
.badge-name {
	font-size: 26rpx; font-weight: bold; color: var(--text-title);
	display: block; margin-bottom: 4rpx;
}
.badge-desc { font-size: 22rpx; color: var(--text-hint); display: block; line-height: 1.4; }
.badge-date { font-size: 20rpx; color: var(--color-success); margin-top: 8rpx; display: block; }
.badge-progress-bar {
	margin-top: 10rpx; height: 8rpx; background: var(--bg-input);
	border-radius: 4rpx; overflow: hidden;
}
.progress-fill {
	height: 100%; background: var(--color-primary-gradient);
	border-radius: 4rpx; transition: width 0.5s;
}
.empty-hint { width: 100%; text-align: center; color: var(--text-placeholder); font-size: 28rpx; padding: 80rpx; }
</style>
