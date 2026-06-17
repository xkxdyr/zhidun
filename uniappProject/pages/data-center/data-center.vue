<template>
	<view class="container">
		<view class="header">
			<text class="header-title">📊 数据中心</text>
			<text class="header-sub">反诈数据一目了然</text>
		</view>
		<view class="loading-wrap" v-if="loading"><view class="loading-spinner"></view></view>
		<template v-else>
			<view class="overview-row">
				<view class="ov-card"><text class="ov-num">{{ stats.chat_count||0 }}</text><text class="ov-label">对话次数</text><text class="ov-icon">💬</text></view>
				<view class="ov-card"><text class="ov-num">{{ stats.completed_scenarios||0 }}</text><text class="ov-label">完成情景</text><text class="ov-icon">🎯</text></view>
				<view class="ov-card"><text class="ov-num">{{ stats.report_count||0 }}</text><text class="ov-label">举报次数</text><text class="ov-icon">📋</text></view>
				<view class="ov-card"><text class="ov-num">{{ stats.knowledge_viewed||0 }}</text><text class="ov-label">知识学习</text><text class="ov-icon">📚</text></view>
			</view>
			<view class="section">
				<view class="section-title">📈 能力雷达</view>
				<view class="radar-card">
					<view class="radar-item" v-for="d in radarData" :key="d.label">
						<text class="radar-label">{{ d.label }}</text>
						<view class="radar-track"><view class="radar-fill" :style="{width:d.value+'%',background:d.color}"></view></view>
						<text class="radar-val">{{ d.value }}%</text>
					</view>
				</view>
			</view>
			<view class="section">
				<view class="section-title">⭐ 反诈等级</view>
				<view class="level-card">
					<view class="level-top">
						<text class="level-badge">Lv.{{ currentLevel }}</text>
						<text class="level-name">{{ levelName }}</text>
					</view>
					<view class="level-bar-wrap">
						<view class="level-bar"><view class="level-fill" :style="{width:levelProgress+'%'}"></view></view>
						<text class="level-note">{{ userPoints }} 积分 · 距升级还需 {{ pointsNeeded }} 积分</text>
					</view>
				</view>
			</view>
			<view class="section">
				<view class="section-title">🔥 签到记录</view>
				<view class="streak-card">
					<text class="streak-big">{{ stats.streak_days||0 }}</text>
					<text class="streak-label">连续签到天数</text>
					<view class="streak-week">
						<view v-for="d in 7" :key="d" :class="['streak-day',{active:d<=(stats.streak_days||0)}]">
							<text>{{ d<=(stats.streak_days||0)?'✓':d }}</text>
						</view>
					</view>
				</view>
			</view>
			<view class="section">
				<view class="section-title">📋 统计详情</view>
				<view class="stats-list">
					<view class="sr-item"><text class="sr-label">总场景数</text><text class="sr-value">{{ stats.total_scenarios||0 }}</text></view>
					<view class="sr-item"><text class="sr-label">知识库类型</text><text class="sr-value">{{ stats.total_fraud_types||0 }}</text></view>
					<view class="sr-item"><text class="sr-label">勋章数量</text><text class="sr-value">{{ badgeCount }}</text></view>
					<view class="sr-item"><text class="sr-label">累计积分</text><text class="sr-value highlight">{{ userPoints }}</text></view>
				</view>
			</view>
		</template>
	</view>
</template>

<script>
import { getDashboard, getBadges } from '@/common/api.js'
import { state } from '@/common/store.js'

export default {
	data() {
		return { loading: true, stats: {}, userPoints: 0, badgeCount: 0, currentLevel: 1 }
	},
	computed: {
		levelName() {
			const n = ['','反诈新手','反诈学徒','反诈卫士','反诈专家','反诈大师','传说']
			return n[this.currentLevel] || '反诈达人'
		},
		levelProgress() {
			const perLevel = 100
			const base = (this.currentLevel - 1) * perLevel
			const needed = this.currentLevel * perLevel
			return Math.min(100, Math.max(0, Math.round(((this.userPoints - base) / perLevel) * 100)))
		},
		pointsNeeded() {
			return Math.max(0, this.currentLevel * 100 - this.userPoints)
		},
		radarData() {
			const s = this.stats
			return [
				{ label:'反诈对话', value:Math.min(100,((s.chat_count||0)/50)*100), color:'#4facfe' },
				{ label:'情景模拟', value:((s.completed_scenarios||0)/Math.max(s.total_scenarios||10,1))*100, color:'#43e97b' },
				{ label:'知识学习', value:Math.min(100,((s.knowledge_viewed||0)/10)*100), color:'#fa709a' },
				{ label:'举报贡献', value:Math.min(100,((s.report_count||0)/10)*100), color:'#f093fb' },
				{ label:'持续活跃', value:Math.min(100,((s.streak_days||0)/7)*100), color:'#ffd700' }
			].map(d => ({...d, value:Math.round(d.value)}))
		}
	},
	onShow() { this.loadData() },
	methods: {
		async loadData() {
			this.loading = true
			this.userPoints = state.user?.points || 0
			this.currentLevel = state.user?.level || 1
			if (!state.user || !state.user.id) { this.loading = false; return }
			try {
				const [dr, br] = await Promise.all([getDashboard(state.user.id), getBadges(state.user.id)])
				if (dr.data) {
					this.stats = dr.data.stats || {}
					if (dr.data.user) { this.userPoints = dr.data.user.points||0; this.currentLevel = dr.data.user.level||1 }
				}
				this.badgeCount = (br.data||[]).length
			} catch (e) {}
			finally { this.loading = false }
		}
	}
}
</script>

<style scoped>
.container { min-height:100vh; background:var(--bg-page); padding-bottom:20rpx; }
.header { background:var(--color-primary-gradient); padding:60rpx 30rpx 30rpx; text-align:center; }
.header-title { color:var(--text-inverse); font-size:38rpx; font-weight:bold; }
.header-sub { color:rgba(255,255,255,.7); font-size:24rpx; margin-top:6rpx; display:block; }
.loading-wrap { display:flex; justify-content:center; padding:100rpx; }
.overview-row { display:flex; flex-wrap:wrap; padding:0 24rpx; margin:-10rpx 0 16rpx; }
.ov-card { width:calc(50% - 16rpx); background:var(--bg-card); border-radius:16rpx; padding:28rpx 24rpx; margin:8rpx; position:relative; box-shadow:0 2rpx 12rpx rgba(0,0,0,.04); }
.ov-num { font-size:40rpx; font-weight:bold; color:var(--color-primary); display:block; }
.ov-label { font-size:24rpx; color:var(--text-hint); margin-top:4rpx; display:block; }
.ov-icon { position:absolute; top:20rpx; right:20rpx; font-size:36rpx; opacity:.3; }
.section { padding:0 24rpx; margin-bottom:24rpx; }
.section-title { font-size:30rpx; font-weight:bold; color:var(--text-title); margin-bottom:16rpx; }
.radar-card { background:var(--bg-card); border-radius:16rpx; padding:28rpx 24rpx; }
.radar-item { display:flex; align-items:center; margin-bottom:18rpx; }
.radar-item:last-child { margin-bottom:0; }
.radar-label { width:120rpx; font-size:24rpx; color:var(--text-secondary); flex-shrink:0; }
.radar-track { flex:1; height:16rpx; background:var(--bg-input); border-radius:8rpx; overflow:hidden; margin:0 12rpx; }
.radar-fill { height:100%; border-radius:8rpx; transition:width .6s; min-width:8rpx; }
.radar-val { width:64rpx; font-size:22rpx; color:var(--text-hint); text-align:right; }
.level-card { background:var(--bg-card); border-radius:16rpx; padding:28rpx 24rpx; }
.level-top { display:flex; align-items:center; margin-bottom:16rpx; }
.level-badge { background:linear-gradient(135deg,var(--color-warning),var(--color-danger)); color:var(--text-inverse); font-size:24rpx; font-weight:bold; padding:6rpx 20rpx; border-radius:20rpx; }
.level-name { font-size:28rpx; font-weight:bold; color:var(--text-title); margin-left:16rpx; }
.level-bar-wrap { }
.level-bar { height:12rpx; background:var(--bg-input); border-radius:6rpx; overflow:hidden; margin-bottom:10rpx; }
.level-fill { height:100%; background:linear-gradient(90deg,var(--color-warning),var(--color-danger)); border-radius:6rpx; transition:width .6s; }
.level-note { font-size:22rpx; color:var(--text-hint); }
.streak-card { background:var(--bg-card); border-radius:16rpx; padding:28rpx 24rpx; text-align:center; }
.streak-big { font-size:80rpx; font-weight:bold; color:var(--color-danger); display:block; }
.streak-label { font-size:24rpx; color:var(--text-hint); display:block; margin-top:4rpx; }
.streak-week { display:flex; justify-content:center; gap:12rpx; margin-top:20rpx; }
.streak-day { width:64rpx; height:64rpx; border-radius:50%; background:var(--bg-input); display:flex; align-items:center; justify-content:center; font-size:24rpx; color:var(--text-hint); }
.streak-day.active { background:var(--color-danger); color:var(--text-inverse); font-weight:bold; }
.stats-list { background:var(--bg-card); border-radius:16rpx; overflow:hidden; }
.sr-item { display:flex; align-items:center; padding:24rpx; border-bottom:1rpx solid var(--bg-page); }
.sr-item:last-child { border-bottom:none; }
.sr-label { flex:1; font-size:28rpx; color:var(--text-title); }
.sr-value { font-size:28rpx; font-weight:bold; color:var(--color-primary); }
.sr-value.highlight { color:var(--color-danger); }
</style>
