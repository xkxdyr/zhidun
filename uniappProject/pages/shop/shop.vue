<template>
	<view class="container">
		<view class="header">
			<text class="header-title">积分商城</text>
			<view class="points-display">
				<text class="points-label">我的积分</text>
				<text class="points-value">{{ points }}</text>
			</view>
		</view>

		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view class="list-wrap" v-else>
			<!-- Category tabs -->
			<scroll-view class="cat-tabs" scroll-x>
				<view class="cat-tabs-inner">
					<view :class="['cat-tab', { active: activeCat === '' }]" @click="activeCat = ''; loadData()">全部</view>
					<view :class="['cat-tab', { active: activeCat === c }]" v-for="c in categories" :key="c" @click="activeCat = c; loadData()">
						{{ catLabel(c) }}
					</view>
				</view>
			</scroll-view>

			<!-- Prize list -->
			<view class="prize-card" v-for="p in prizes" :key="p.id">
				<view class="prize-top">
					<text class="prize-emoji">{{ p.emoji || '🎁' }}</text>
					<view class="prize-info">
						<text class="prize-name">{{ p.name }}</text>
						<text class="prize-desc">{{ p.description }}</text>
						<text class="prize-cat">#{{ catLabel(p.category) }}</text>
					</view>
				</view>
				<view class="prize-bottom">
					<view class="prize-cost">
						<text class="cost-num">{{ p.points_required }}</text>
						<text class="cost-label">积分</text>
					</view>
					<view class="prize-stock">库存：{{ p.stock > 0 ? p.stock - p.exchanged_count : '无限' }}</view>
					<button
						class="exchange-btn"
						:class="{ disabled: points < p.points_required }"
						:disabled="points < p.points_required || exchanging"
						@click="handleExchange(p)"
					>兑换</button>
				</view>
			</view>

			<view class="empty-hint" v-if="prizes.length === 0">暂无奖品</view>

			<!-- History section -->
			<view class="section-title" style="margin: 32rpx 0 16rpx;">兑换记录</view>
			<view class="history-card" v-for="h in historyList" :key="h.id">
				<text class="h-emoji">{{ h.prize_emoji || '🎁' }}</text>
				<view class="h-info">
					<text class="h-name">{{ h.prize_name }}</text>
					<text class="h-date">{{ h.created_at ? h.created_at.slice(0, 16).replace('T', ' ') : '' }}</text>
				</view>
				<text class="h-points">-{{ h.points_spent }}积分</text>
			</view>
			<view class="empty-hint" v-if="historyList.length === 0" style="padding: 40rpx;">暂无兑换记录</view>
		</view>
	</view>
</template>

<script>
import { getPrizes, exchangePrize, getExchangeHistory } from '@/common/api.js'
import { state, actions } from '@/common/store.js'

export default {
	data() {
		return {
			prizes: [], loading: true, exchanging: false, points: 0,
			activeCat: '', categories: ['physical', 'virtual', 'voucher', 'other'],
			historyList: []
		}
	},
	onShow() {
		this.points = state.user?.points || 0
		this.loadData()
		this.loadHistory()
	},
	onPullDownRefresh() {
		Promise.all([this.loadData(), this.loadHistory()]).then(() => { uni.stopPullDownRefresh() })
	},
	methods: {
		async loadData() {
			this.loading = true
			try {
				const res = await getPrizes(this.activeCat)
				this.prizes = res.data || []
			} catch (e) { /* ignore */ }
			finally { this.loading = false }
			return
		},
		async loadHistory() {
			try {
				const res = await getExchangeHistory()
				this.historyList = res.data?.list || []
			} catch (e) { /* ignore */ }
			return
		},
		catLabel(c) {
			const map = { physical: '实物', virtual: '虚拟', voucher: '兑换券', other: '其他' }
			return map[c] || c
		},
		async handleExchange(prize) {
			if (this.points < prize.points_required) return
			uni.showModal({
				title: '确认兑换',
				content: `确认使用 ${prize.points_required} 积分兑换「${prize.name}」？`,
				success: async (res) => {
					if (!res.confirm) return
					this.exchanging = true
					try {
						const result = await exchangePrize(prize.id)
						this.points = result.data?.remaining_points || this.points - prize.points_required
						if (state.user) state.user.points = this.points
						uni.showToast({ title: '兑换成功！', icon: 'success' })
					} catch (e) { /* ignore */ }
					finally { this.exchanging = false }
				}
			})
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); }
.header {
	background: linear-gradient(135deg, var(--color-warning), #ff5e3a);
	padding: 50rpx 30rpx 36rpx; text-align: center;
}
.header-title { color: #fff; font-size: var(--fs-title); font-weight: bold; }
.points-display { margin-top: 20rpx; }
.points-label { color: rgba(255,255,255,0.7); font-size: var(--fs-body); display: block; }
.points-value { color: #fff; font-size: 60rpx; font-weight: bold; display: block; }
.loading-wrap { display: flex; justify-content: center; padding: 100rpx; }
.list-wrap { padding: 20rpx; }
.cat-tabs { margin-bottom: var(--space-sm); white-space: nowrap; }
.cat-tabs-inner { display: flex; gap: 12rpx; }
.cat-tab {
	padding: 12rpx 28rpx; background: var(--bg-card); border-radius: 30rpx;
	font-size: var(--fs-body); color: var(--text-secondary); flex-shrink: 0;
}
.cat-tab.active { background: var(--color-warning); color: #fff; }
.prize-card {
	background: var(--bg-card); border-radius: var(--radius-lg); padding: var(--space-md);
	margin-bottom: var(--space-sm); box-shadow: var(--shadow-md);
}
.prize-cat { font-size: var(--fs-caption); color: var(--color-warning); margin-top: 4rpx; display: block; }
.history-card {
	display: flex; align-items: center; background: var(--bg-card);
	border-radius: var(--radius-md); padding: 20rpx var(--space-md); margin-bottom: 8rpx;
}
.h-emoji { font-size: var(--fs-title); margin-right: var(--space-sm); }
.h-info { flex: 1; }
.h-name { font-size: var(--fs-body-lg); color: var(--text-primary); display: block; }
.h-date { font-size: var(--fs-body-sm); color: var(--text-hint); margin-top: 2rpx; display: block; }
.h-points { font-size: var(--fs-body); color: #ff5e3a; font-weight: bold; }
.section-title { font-size: 30rpx; font-weight: bold; color: var(--text-primary); }
.prize-top { display: flex; align-items: center; margin-bottom: var(--space-sm); }
.prize-emoji { font-size: 48rpx; margin-right: var(--space-sm); }
.prize-info { flex: 1; }
.prize-name { font-size: 30rpx; font-weight: bold; color: var(--text-primary); display: block; }
.prize-desc { font-size: var(--fs-body); color: var(--text-hint); margin-top: 4rpx; display: block; }
.prize-bottom { display: flex; align-items: center; }
.prize-cost { flex: 1; }
.cost-num { font-size: var(--fs-heading); font-weight: bold; color: #ff5e3a; }
.cost-label { font-size: var(--fs-body-sm); color: var(--text-hint); margin-left: 6rpx; }
.prize-stock { font-size: var(--fs-body-sm); color: var(--text-hint); margin-right: var(--space-sm); }
.exchange-btn {
	background: var(--color-warning); color: #fff; font-size: var(--fs-body);
	border-radius: 30rpx; padding: 10rpx 28rpx; border: none;
}
.exchange-btn.disabled { background: var(--text-disabled); }
.empty-hint { text-align: center; color: var(--text-disabled); font-size: var(--fs-subtitle); padding: 80rpx; }
</style>
