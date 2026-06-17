<template>
	<view class="container">
		<!-- Header -->
		<view class="header">
			<view class="header-bg-decor">
				<view class="h-orb h-orb-1"></view>
				<view class="h-orb h-orb-2"></view>
			</view>
			<view class="header-content">
				<view class="header-title-row">
					<text class="header-icon">📖</text>
					<view>
						<text class="header-title">反诈知识库</text>
						<text class="header-sub">了解各类诈骗手法，增强防范意识</text>
					</view>
				</view>
				<view class="search-bar">
					<text class="search-icon">🔍</text>
					<input class="search-input" type="text" :value="searchText"
						placeholder="搜索诈骗类型名称或关键词..."
						@input="onSearchInput" placeholder-style="color:rgba(255,255,255,0.4)" />
					<text class="search-clear" v-if="searchText" @click="clearSearch">✕</text>
				</view>
			</view>
		</view>

		<!-- Filter chips -->
		<view class="filter-bar">
			<scroll-view scroll-x show-scrollbar="false">
				<view class="filter-inner">
					<view v-for="(f, i) in filters" :key="f.key"
						:class="['filter-chip', { active: activeFilter === f.key }]"
						:style="{ animationDelay: (0.05+i*0.03)+'s' }"
						@click="switchFilter(f.key)">
						<text class="fc-icon" v-if="f.icon">{{ f.icon }}</text>
						<text>{{ f.label }}</text>
						<view class="fc-count" v-if="activeFilter === f.key">{{ filteredList.length }}</view>
					</view>
				</view>
			</scroll-view>
		</view>

		<!-- Stats bar -->
		<view class="stats-bar">
			<view class="stats-inner">
				<text class="stats-text">共 <text class="stats-num">{{ fullList.length }}</text> 种诈骗类型</text>
				<text class="stats-filter" v-if="searchText || activeFilter !== 'all'">已筛选 {{ filteredList.length }} 条</text>
			</view>
		</view>

		<!-- Loading -->
		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<!-- Error state -->
		<view class="error-state" v-else-if="loadError">
			<text class="error-icon">😵</text>
			<text class="error-title">加载失败</text>
			<text class="error-sub">知识库数据获取失败，请检查网络</text>
			<view class="error-retry" @click="loadData()">重新加载</view>
		</view>

		<!-- Fraud type list -->
		<view class="list-wrap" v-else-if="filteredList.length > 0">
			<view class="fraud-card card-in" v-for="(item, i) in filteredList" :key="item.id"
				:style="{ animationDelay: (0.08 + i * 0.04) + 's' }"
				@click="goDetail(item)">
				<view class="fraud-card-left">
					<view class="fraud-emoji-wrap" :style="{ background: getRiskBg(item.risk_level) }">
						<text class="fraud-emoji">{{ item.emoji || '⚠️' }}</text>
					</view>
				</view>
				<view class="fraud-card-body">
					<view class="fraud-card-top">
						<text class="fraud-name">{{ item.name }}</text>
						<view class="fraud-level" :class="'level-' + item.risk_level">
							<text>{{ getRiskLabel(item.risk_level) }}</text>
						</view>
					</view>
					<text class="fraud-desc">{{ item.description || '暂无描述' }}</text>
					<view class="fraud-tags" v-if="item.characteristics && item.characteristics.length">
						<text class="fraud-tag" v-for="(tag, i) in item.characteristics.slice(0,3)" :key="i">{{ tag }}</text>
					</view>
					<view class="fraud-stats">
						<text class="fs-item">📊 {{ item.case_count || 0 }} 案例</text>
						<text class="fs-item">👁 {{ item.view_count || 0 }} 浏览</text>
						<text class="fs-item fs-arrow">详情 →</text>
					</view>
				</view>
			</view>
		</view>

		<!-- Empty -->
		<view class="empty-state" v-else-if="!loading">
			<text class="empty-icon">📭</text>
			<text class="empty-title">没有匹配的诈骗类型</text>
			<text class="empty-sub">试试其他筛选条件或关键词</text>
		</view>

		<!-- Bottom actions -->
		<view class="bottom-actions">
			<view class="action-btn2" @click="goScenarios">
				<view class="act-icon-wrap" style="background:rgba(245,158,11,0.08)">
					<text class="act-icon">🎭</text>
				</view>
				<view class="act-info">
					<text class="act-title">情景模拟训练</text>
					<text class="act-sub">沉浸式反诈演练</text>
				</view>
				<text class="act-arrow">→</text>
			</view>
			<view class="action-btn2" @click="goDetect">
				<view class="act-icon-wrap" style="background:rgba(239,68,68,0.08)">
					<text class="act-icon">🔍</text>
				</view>
				<view class="act-info">
					<text class="act-title">风险检测工具</text>
					<text class="act-sub">一键识别诈骗信息</text>
				</view>
				<text class="act-arrow">→</text>
			</view>
		</view>
	</view>
</template>

<script>
import { getFraudTypes } from '@/common/api.js'

export default {
	data() {
		return {
			fullList: [],
			loading: true,
			loadError: false,
			searchText: '',
			activeFilter: 'all',
			filters: [
				{ key: 'all', label: '全部', icon: '📋' },
				{ key: 'critical', label: '极高风险', icon: '🔴' },
				{ key: 'high', label: '高风险', icon: '🟠' },
				{ key: 'medium', label: '中风险', icon: '🟡' },
				{ key: 'low', label: '低风险', icon: '🟢' }
			]
		}
	},
	computed: {
		filteredList() {
			let list = this.fullList
			// Filter by risk level
			if (this.activeFilter !== 'all') {
				list = list.filter(f => f.risk_level === this.activeFilter)
			}
			// Filter by search text
			if (this.searchText) {
				const q = this.searchText.toLowerCase()
				list = list.filter(f => {
					const name = (f.name || '').toLowerCase()
					const short = (f.short_name || '').toLowerCase()
					const desc = (f.description || '').toLowerCase()
					const keywords = (f.keywords || []).join(' ').toLowerCase()
					const chars = (f.characteristics || []).join(' ').toLowerCase()
					return name.indexOf(q) !== -1
						|| short.indexOf(q) !== -1
						|| desc.indexOf(q) !== -1
						|| keywords.indexOf(q) !== -1
						|| chars.indexOf(q) !== -1
				})
			}
			return list
		}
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
				const res = await getFraudTypes()
				this.fullList = res.data || []
			} catch (e) { this.loadError = true }
			finally { this.loading = false }
			return
		},
		onSearchInput(e) { this.searchText = e.detail.value || '' },
		clearSearch() { this.searchText = '' },
		switchFilter(key) { this.activeFilter = key },
		getRiskLabel(level) {
			const m = { critical: '极高', high: '高危', medium: '中危', low: '低危' }
			return m[level] || level || '未知'
		},
		getRiskBg(level) {
			const m = { critical: 'rgba(220,38,38,0.08)', high: 'rgba(234,88,12,0.08)', medium: 'rgba(202,138,4,0.08)', low: 'rgba(16,185,129,0.08)' }
			return m[level] || 'rgba(99,102,241,0.08)'
		},
		getColorByRisk(level) {
			const m = { critical: '#ff3b30', high: '#ff9500', medium: '#ffcc00', low: '#4caf50' }
			return m[level] || '#1a73e8'
		},
		goDetail(item) {
			uni.navigateTo({ url: `/pages/fraud-detail/fraud-detail?id=${item.id}&name=${encodeURIComponent(item.name)}` })
		},
		goScenarios() { uni.navigateTo({ url: '/pages/scenario-list/scenario-list' }) },
		goDetect() { uni.navigateTo({ url: '/pages/detect/detect' }) }
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 20rpx; }

/* ===== Header ===== */
.header {
	background: var(--color-primary-gradient);
	padding: var(--space-xl) var(--space-md) 24rpx;
	position: relative; overflow: hidden;
}
.header-bg-decor { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.h-orb { position: absolute; border-radius: 50%; background: radial-gradient(circle, rgba(255,255,255,0.1), transparent); animation: orbFloat 6s ease-in-out infinite; }
.h-orb-1 { width: 220rpx; height: 220rpx; top: -80rpx; right: -60rpx; }
.h-orb-2 { width: 140rpx; height: 140rpx; bottom: -40rpx; left: -40rpx; animation-delay: 3s; }
@keyframes orbFloat { 0%,100% { transform: translate(0,0) scale(1); opacity: 0.5; } 50% { transform: translate(20rpx,-16rpx) scale(1.15); opacity: 0.8; } }
.header-content { position: relative; z-index: 1; }
.header-title-row { display: flex; align-items: center; gap: 14rpx; margin-bottom: 16rpx; }
.header-icon { font-size: 48rpx; }
.header-title { color: #fff; font-size: var(--fs-title); font-weight: 800; display: block; letter-spacing: 1rpx; }
.header-sub { color: rgba(255,255,255,0.65); font-size: var(--fs-body); margin-top: 4rpx; display: block; }

/* Search */
.search-bar { display: flex; align-items: center; background: rgba(255,255,255,0.15); border-radius: 36rpx; padding: 0 20rpx; height: 68rpx; border: 1rpx solid rgba(255,255,255,0.2); backdrop-filter: blur(10rpx); transition: all var(--transition-normal); }
.search-bar:focus-within { background: rgba(255,255,255,0.25); border-color: rgba(255,255,255,0.35); }
.search-icon { font-size: 26rpx; margin-right: 10rpx; }
.search-input { flex: 1; color: #fff; font-size: var(--fs-body-lg); height: 68rpx; }
.search-clear { color: rgba(255,255,255,0.7); font-size: 26rpx; padding: 8rpx; }

/* Filter */
.filter-bar { padding: 16rpx 0; }
.filter-inner { display: flex; padding: 0 var(--space-md); gap: 10rpx; }
.filter-chip {
	display: flex; align-items: center; gap: 6rpx;
	padding: 12rpx 24rpx; border-radius: var(--radius-pill);
	font-size: var(--fs-body); background: var(--bg-card); color: var(--text-secondary);
	box-shadow: var(--shadow-sm); flex-shrink: 0; white-space: nowrap;
	transition: all var(--transition-fast); animation: fadeIn 0.3s ease-out both;
}
.filter-chip.active { background: var(--color-primary); color: #fff; box-shadow: var(--shadow-glow-primary); }
.fc-icon { font-size: 20rpx; }
.fc-count {
	font-size: var(--fs-caption); background: rgba(255,255,255,0.25);
	padding: 2rpx 10rpx; border-radius: var(--radius-pill); font-weight: 600;
}

/* Stats */
.stats-bar { padding: 0 var(--space-md) 12rpx; }
.stats-inner { display: flex; align-items: center; gap: 16rpx; }
.stats-text { font-size: var(--fs-body-sm); color: var(--text-secondary); }
.stats-num { color: var(--color-primary); font-weight: 700; }
.stats-filter { font-size: var(--fs-caption); color: var(--text-hint); background: var(--bg-input); padding: 2rpx 14rpx; border-radius: var(--radius-pill); }

/* Loading */
.loading-wrap { display: flex; justify-content: center; padding: 120rpx; }

/* Error */
.error-state { text-align: center; padding: 100rpx 40rpx; }
.error-icon { font-size: 80rpx; display: block; margin-bottom: 20rpx; }
.error-title { font-size: var(--fs-heading); color: var(--color-danger); font-weight: 600; display: block; margin-bottom: 8rpx; }
.error-sub { font-size: var(--fs-body); color: var(--text-hint); display: block; margin-bottom: 24rpx; }
.error-retry { padding: 14rpx 48rpx; background: var(--color-danger); color: #fff; border-radius: var(--radius-pill); font-size: var(--fs-subtitle); display: inline-block; }

/* Empty */
.empty-state { text-align: center; padding: 100rpx 40rpx; }

/* ===== Cards ===== */
.list-wrap { padding: 0 var(--space-md); }
.fraud-card {
	background: var(--bg-card); border-radius: var(--radius-xl);
	padding: 24rpx; display: flex; align-items: flex-start; margin-bottom: 16rpx;
	box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
	transition: all var(--transition-fast);
}
.fraud-card:active { transform: translateY(2rpx); box-shadow: var(--shadow-md); }
.fraud-card-left { margin-right: 16rpx; flex-shrink: 0; }
.fraud-emoji-wrap {
	width: 80rpx; height: 80rpx; border-radius: var(--radius-xl);
	display: flex; align-items: center; justify-content: center;
}
.fraud-emoji { font-size: 40rpx; }
.fraud-card-body { flex: 1; min-width: 0; }
.fraud-card-top { display: flex; align-items: center; margin-bottom: 8rpx; gap: 8rpx; }
.fraud-name { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-title); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fraud-level { font-size: var(--fs-caption); padding: 4rpx 14rpx; border-radius: var(--radius-pill); font-weight: 600; flex-shrink: 0; }
.level-critical { background: var(--risk-critical-bg); color: var(--risk-critical); }
.level-high { background: var(--risk-high-bg); color: var(--risk-high); }
.level-medium { background: var(--risk-medium-bg); color: var(--risk-medium); }
.level-low { background: var(--risk-low-bg); color: var(--risk-low); }
.fraud-desc { font-size: var(--fs-body); color: var(--text-secondary); line-height: 1.5; display: block; margin-bottom: 10rpx; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.fraud-tags { display: flex; flex-wrap: wrap; gap: 6rpx; margin-bottom: 10rpx; }
.fraud-tag { font-size: var(--fs-caption); color: var(--color-primary); background: var(--color-primary-light); padding: 3rpx 14rpx; border-radius: var(--radius-pill); }
.fraud-stats { display: flex; gap: 16rpx; align-items: center; }
.fs-item { font-size: var(--fs-caption); color: var(--text-hint); }
.fs-arrow { color: var(--color-primary); font-weight: 500; margin-left: auto; }

/* ===== Bottom actions ===== */
.bottom-actions { padding: 20rpx var(--space-md); display: flex; gap: 16rpx; }
.action-btn2 {
	flex: 1; background: var(--bg-card); border-radius: var(--radius-xl);
	padding: 24rpx; display: flex; align-items: center; gap: 14rpx;
	box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
	transition: all var(--transition-fast);
}
.action-btn2:active { transform: translateY(2rpx); box-shadow: var(--shadow-md); }
.act-icon-wrap {
	width: 72rpx; height: 72rpx; border-radius: var(--radius-xl);
	display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.act-icon { font-size: 34rpx; }
.act-info { flex: 1; display: flex; flex-direction: column; }
.act-title { font-size: var(--fs-subtitle); color: var(--text-title); font-weight: 600; }
.act-sub { font-size: var(--fs-caption); color: var(--text-hint); margin-top: 2rpx; }
.act-arrow { font-size: var(--fs-subtitle); color: var(--text-hint); flex-shrink: 0; }

/* Card enter animation */
.card-in { animation: cardIn 0.4s cubic-bezier(0.4,0,0.2,1) both; }
@keyframes cardIn { from { opacity: 0; transform: translateY(28rpx); } to { opacity: 1; transform: translateY(0); } }
</style>
