<template>
	<view class="container">
		<!-- Loading skeleton -->
		<view class="list-wrap" v-if="loading">
			<view class="skeleton-card" v-for="i in 3" :key="i">
				<view class="skeleton" style="width:60rpx;height:60rpx;border-radius:50%;"></view>
				<view class="skeleton-body">
					<view class="skeleton" style="width:300rpx;height:32rpx;margin-bottom:12rpx;"></view>
					<view class="skeleton" style="width:450rpx;height:24rpx;"></view>
				</view>
			</view>
		</view>

		<!-- Error state -->
		<view class="error-state" v-else-if="loadError">
			<text class="error-icon">😵</text>
			<text class="error-title">加载失败</text>
			<text class="error-sub">情景数据获取失败，请检查网络</text>
			<view class="error-retry" @click="loadData()">重新加载</view>
		</view>

		<view class="list-wrap" v-else>
			<view class="scenario-card" v-for="s in list" :key="s.id" @click="goPlay(s)">
				<view class="sc-top">
					<text class="sc-emoji">{{ s.emoji || '🎭' }}</text>
					<view class="sc-info">
						<text class="sc-name">{{ s.title }}</text>
						<text class="sc-desc">{{ s.description }}</text>
					</view>
					<text class="sc-arrow">›</text>
				</view>
				<view class="sc-bottom">
					<view class="sc-tag" :class="'diff-' + s.difficulty">{{ s.difficulty === 'hard' ? '困难' : s.difficulty === 'medium' ? '中等' : '简单' }}</view>
					<view class="sc-stat">
						<text class="sc-stat-text">⭐ {{ s.total_points }}分</text>
						<text class="sc-stat-text">⏱ {{ s.estimated_minutes }}分钟</text>
						<text class="sc-stat-text">👥 {{ s.play_count || 0 }}人体验</text>
					</view>
				</view>
			</view>

			<view class="empty-state" v-if="list.length === 0">
				<text class="empty-icon">📭</text>
				<text class="empty-title">暂无情景模拟</text>
				<text class="empty-sub">稍后会有新的反诈情景上线</text>
			</view>
		</view>
	</view>
</template>

<script>
import { getScenarios } from '@/common/api.js'

export default {
	data() {
		return { list: [], loading: true, loadError: false }
	},
	onShow() { this.loadData() },
	onPullDownRefresh() {
		this.loadData().then(() => { uni.stopPullDownRefresh() })
	},
	methods: {
		async loadData() {
			this.loading = true
			this.loadError = false
			try {
				const res = await getScenarios()
				this.list = res.data || []
			} catch (e) { this.loadError = true }
			finally { this.loading = false }
			return
		},
		goPlay(s) {
			uni.navigateTo({ url: `/pages/scenario-play/scenario-play?id=${s.id}&title=${encodeURIComponent(s.title)}` })
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); }
.loading-wrap { display: flex; justify-content: center; padding: 120rpx; }
/* skeleton */
.skeleton-card {
	background: var(--bg-card); border-radius: var(--radius-lg); padding: var(--space-md);
	margin-bottom: var(--space-sm); display: flex; align-items: center; gap: 20rpx;
}
.skeleton-body { flex: 1; }
.list-wrap { padding: 20rpx; }
.scenario-card {
	background: var(--bg-card); border-radius: var(--radius-lg); padding: var(--space-md);
	margin-bottom: var(--space-sm); box-shadow: var(--shadow-md);
}
.sc-top { display: flex; align-items: center; margin-bottom: var(--space-sm); }
.sc-emoji { font-size: 48rpx; margin-right: var(--space-sm); }
.sc-info { flex: 1; }
.sc-name { font-size: 30rpx; font-weight: bold; color: var(--text-primary); display: block; }
.sc-desc { font-size: var(--fs-body); color: var(--text-hint); margin-top: 4rpx; display: block; }
.sc-arrow { font-size: 40rpx; color: var(--text-disabled); }
.sc-bottom { display: flex; align-items: center; justify-content: space-between; }
.sc-tag {
	font-size: var(--fs-body-sm); padding: 4rpx var(--space-sm); border-radius: var(--radius-xl);
	background: var(--color-primary-light); color: var(--color-primary);
}
.sc-tag.diff-hard { background: var(--color-danger-light); color: var(--color-danger); }
.sc-tag.diff-medium { background: var(--color-warning-light); color: #e65100; }
.sc-stat { display: flex; gap: var(--space-sm); }
.sc-stat-text { font-size: var(--fs-body-sm); color: var(--text-hint); }
.empty-hint { text-align: center; color: var(--text-disabled); font-size: var(--fs-subtitle); padding: 80rpx; }
</style>
