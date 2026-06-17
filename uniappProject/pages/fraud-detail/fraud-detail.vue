<template>
	<view class="container">
		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view v-else-if="data">
			<!-- Type header -->
			<view class="type-header" :style="{ backgroundColor: data.color || '#1a73e8' }">
				<text class="type-emoji">{{ data.emoji || '⚠️' }}</text>
				<text class="type-name">{{ data.name }}</text>
				<view class="type-level" :class="'rl-' + data.risk_level">{{ riskLabel(data.risk_level) }}</view>
			</view>

			<view class="content-wrap">
				<!-- Description -->
				<view class="info-card">
					<text class="card-title">📖 诈骗介绍</text>
					<text class="card-text">{{ data.description }}</text>
				</view>

				<!-- Characteristics -->
				<view class="info-card" v-if="data.characteristics && data.characteristics.length">
					<text class="card-title">🎯 诈骗特征</text>
					<view class="bullet-list">
						<view class="bullet-item" v-for="(item, i) in data.characteristics" :key="i">
							<text class="bullet-num">{{ i + 1 }}.</text>
							<text class="bullet-text">{{ item }}</text>
						</view>
					</view>
				</view>

				<!-- Red flags -->
				<view class="info-card" v-if="data.red_flags && data.red_flags.length">
					<text class="card-title">🚩 风险信号</text>
					<view class="bullet-list">
						<view class="bullet-item" v-for="(item, i) in data.red_flags" :key="i">
							<text class="bullet-icon">⚠️</text>
							<text class="bullet-text">{{ item }}</text>
						</view>
					</view>
				</view>

				<!-- Prevention -->
				<view class="info-card" v-if="data.prevention && data.prevention.length">
					<text class="card-title">🛡️ 防范措施</text>
					<view class="bullet-list">
						<view class="bullet-item" v-for="(item, i) in data.prevention" :key="i">
							<text class="bullet-icon">✅</text>
							<text class="bullet-text">{{ item }}</text>
						</view>
					</view>
				</view>

				<!-- Typical script -->
				<view class="info-card" v-if="data.typical_script && data.typical_script.length">
					<text class="card-title">💬 典型话术</text>
					<view class="script-item" v-for="(item, i) in data.typical_script" :key="i">
						<text class="script-text">"{{ item }}"</text>
					</view>
				</view>

				<!-- Legal -->
				<view class="info-card" v-if="data.legal_reference">
					<text class="card-title">⚖️ 法律依据</text>
					<text class="card-text">{{ data.legal_reference }}</text>
				</view>

				<!-- Hotline -->
				<view class="hotline-card" v-if="data.hotline">
					<text class="card-title">📞 举报热线</text>
					<text class="hotline-num">{{ data.hotline }}</text>
					<button class="call-btn" @click="callHotline(data.hotline)">一键拨打</button>
				</view>

				<!-- Cases -->
				<view class="info-card" v-if="data.cases && data.cases.length">
					<text class="card-title">📋 相关案例 ({{ data.cases.length }})</text>
					<view class="case-item" v-for="c in data.cases" :key="c.id">
						<text class="case-title">{{ c.title }}</text>
						<text class="case-summary">{{ c.summary }}</text>
						<text class="case-loss" v-if="c.loss">损失：{{ c.loss }}</text>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
import { getFraudTypeDetail, recordKnowledgeView } from '@/common/api.js'
import { state } from '@/common/store.js'

export default {
	data() {
		return { loading: true, data: null }
	},
	async onLoad(options) {
		const id = options.id
		if (id) {
			try {
				const res = await getFraudTypeDetail(id)
				this.data = res.data
				// Record view
				if (state.user?.id) {
					try { await recordKnowledgeView(state.user.id, id) } catch (e) { /* ignore */ }
				}
			} catch (e) { /* ignore */ }
		}
		this.loading = false
	},
	methods: {
		riskLabel(level) {
			const labels = { critical: '极高风险', high: '高风险', medium: '中风险' }
			return labels[level] || '未知'
		},
		callHotline(num) {
			uni.makePhoneCall({ phoneNumber: num })
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); }
.loading-wrap { display: flex; justify-content: center; padding: 120rpx; }
.type-header { text-align: center; padding: 50rpx 30rpx 40rpx; }
.type-emoji { font-size: 72rpx; display: block; margin-bottom: 12rpx; }
.type-name { color: var(--text-inverse); font-size: 40rpx; font-weight: bold; display: block; }
.type-level {
	margin: 16rpx auto 0; display: inline-block;
	padding: 6rpx 24rpx; border-radius: 20rpx;
	font-size: 22rpx; color: var(--text-inverse);
	background: rgba(255,255,255,0.25);
}
.content-wrap { padding: 20rpx; }
.info-card {
	background: var(--bg-card); border-radius: 16rpx; padding: 24rpx;
	margin-bottom: 16rpx; box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.04);
}
.card-title { font-size: 30rpx; font-weight: bold; color: var(--text-title); display: block; margin-bottom: 16rpx; }
.card-text { font-size: 26rpx; color: var(--text-secondary); line-height: 1.7; }
.bullet-list { margin-top: 8rpx; }
.bullet-item { display: flex; margin-bottom: 12rpx; align-items: flex-start; }
.bullet-num { font-size: 26rpx; color: var(--color-primary); margin-right: 8rpx; width: 36rpx; }
.bullet-icon { margin-right: 8rpx; font-size: 24rpx; }
.bullet-text { flex: 1; font-size: 26rpx; color: var(--text-secondary); line-height: 1.5; }
.script-item {
	background: var(--bg-input); border-radius: 10rpx; padding: 16rpx 20rpx;
	margin-bottom: 10rpx;
}
.script-text { font-size: 26rpx; color: var(--color-danger); font-style: italic; }
.hotline-card {
	background: linear-gradient(135deg, var(--color-warning-light), var(--bg-input));
	border-radius: 16rpx; padding: 24rpx; margin-bottom: 16rpx;
	text-align: center;
}
.hotline-num { font-size: 44rpx; font-weight: bold; color: var(--color-danger); display: block; margin: 12rpx 0; }
.call-btn {
	background: var(--color-danger); color: var(--text-inverse); font-size: 28rpx;
	border-radius: 30rpx; padding: 16rpx 40rpx; border: none;
	margin: 16rpx auto 0; width: 280rpx;
}
.case-item {
	border-bottom: 1rpx solid var(--border-light); padding: 16rpx 0;
}
.case-item:last-child { border-bottom: none; }
.case-title { font-size: 28rpx; font-weight: bold; color: var(--text-title); display: block; }
.case-summary { font-size: 24rpx; color: var(--text-secondary); margin-top: 6rpx; display: block; }
.case-loss { font-size: 24rpx; color: var(--color-danger); margin-top: 6rpx; display: block; }
</style>
