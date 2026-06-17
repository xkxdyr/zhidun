<template>
	<view class="container">
		<view class="header">
			<text class="header-title">积分明细</text>
			<text class="header-total">{{ headerPoints }} 积分</text>
		</view>

		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view class="list-wrap" v-else>
			<view class="record-item" v-for="r in records" :key="r.id">
				<view class="rec-left">
					<view :class="['rec-icon', isPlus(r.amount) ? 'plus' : 'minus']">
						{{ r.amount >= 0 ? '+' : '' }}{{ r.amount }}
					</view>
				</view>
				<view class="rec-info">
					<text class="rec-desc">{{ r.description }}</text>
					<text class="rec-time">{{ formatTime(r.created_at) }}</text>
				</view>
				<text class="rec-type">{{ typeLabel(r.type) }}</text>
			</view>

			<view class="empty-hint" v-if="records.length === 0">暂无积分记录</view>
		</view>
	</view>
</template>

<script>
import { getPointsRecords } from '@/common/api.js'
import { state } from '@/common/store.js'

export default {
	data() {
		return { records: [], loading: true }
	},
	computed: {
		headerPoints() {
			return (state.user && state.user.points) || 0
		}
	},
	onShow() { this.loadData() },
	methods: {
		async loadData() {
			if (!state.user || !state.user.id) return
			this.loading = true
			try {
				const res = await getPointsRecords(state.user.id)
				this.records = res.data?.list || []
			} catch (e) { /* ignore */ }
			finally { this.loading = false }
		},
		isPlus(amount) {
			return amount >= 0
		},
		typeLabel(type) {
			const labels = { bonus: '奖励', earn: '赚取', spend: '消耗', daily: '每日' }
			return labels[type] || '其他'
		},
		formatTime(t) {
			if (!t) return ''
			return t.slice(0, 16).replace('T', ' ')
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); }
.header {
	background: linear-gradient(135deg, var(--color-warning), var(--color-danger));
	padding: 50rpx 30rpx 30rpx; text-align: center;
}
.header-title { color: var(--text-inverse); font-size: 32rpx; display: block; }
.header-total { color: var(--text-inverse); font-size: 56rpx; font-weight: bold; display: block; margin-top: 12rpx; }
.loading-wrap { display: flex; justify-content: center; padding: 100rpx; }
.list-wrap { padding: 16rpx 0; }
.record-item {
	display: flex; align-items: center; background: var(--bg-card);
	padding: 22rpx 24rpx; margin-bottom: 1rpx;
}
.rec-left { margin-right: 16rpx; }
.rec-icon {
	width: 72rpx; height: 72rpx; border-radius: 50%;
	display: flex; align-items: center; justify-content: center;
	font-size: 22rpx; font-weight: bold; color: var(--text-inverse);
}
.rec-icon.plus { background: var(--color-success); }
.rec-icon.minus { background: var(--color-warning); }
.rec-info { flex: 1; }
.rec-desc { font-size: 28rpx; color: var(--text-title); display: block; }
.rec-time { font-size: 22rpx; color: var(--text-placeholder); margin-top: 4rpx; display: block; }
.rec-type { font-size: 22rpx; color: var(--text-hint); background: var(--bg-input); padding: 4rpx 14rpx; border-radius: 10rpx; }
.empty-hint { text-align: center; color: var(--text-placeholder); font-size: 28rpx; padding: 100rpx; }
</style>
