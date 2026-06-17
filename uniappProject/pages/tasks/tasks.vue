<template>
	<view class="container">
		<view class="header">
			<view class="header-bg-decor"></view>
			<text class="header-title">📋 任务中心</text>
			<text class="header-sub">完成任务赚取积分，提升反诈等级</text>
		</view>

		<!-- Points summary -->
		<view class="points-card">
			<view class="points-left">
				<text class="points-label">当前积分</text>
				<text class="points-value">{{ userPoints }}</text>
			</view>
			<view class="points-right">
				<text class="today-label">今日获得</text>
				<text class="today-value">+{{ todayEarned }}</text>
			</view>
		</view>

		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<template v-else>
			<!-- Daily tasks -->
			<view class="section">
				<view class="section-title">
					<text>🔥 每日任务</text>
					<text class="section-sub">{{ completedDaily }}/{{ tasks.length }} 已完成</text>
				</view>
				<view
					v-for="t in tasks"
					:key="t.id"
					:class="['task-card', { done: t.done }]"
					@click="goTask(t)"
				>
					<view class="task-icon-wrap" :style="{ background: t.color }">
						<text class="task-icon">{{ t.emoji }}</text>
						<view class="task-check" v-if="t.done">✓</view>
					</view>
					<view class="task-info">
						<text class="task-name">{{ t.name }}</text>
						<text class="task-desc">{{ t.desc }}</text>
						<view class="task-progress" v-if="!t.done && t.max > 1">
							<view class="task-progress-bar">
								<view class="task-progress-fill" :style="{ width: (t.current / t.max * 100) + '%' }"></view>
							</view>
							<text class="task-progress-text">{{ t.current }}/{{ t.max }}</text>
						</view>
					</view>
					<view class="task-reward">
						<text class="reward-num">+{{ t.points }}</text>
						<text class="reward-label">积分</text>
					</view>
				</view>
			</view>

			<!-- Achievement tasks -->
			<view class="section">
				<view class="section-title">
					<text>🎯 成就任务</text>
				</view>
				<view
					v-for="a in achievements"
					:key="a.id"
					:class="['task-card', { done: a.done }]"
				>
					<view class="task-icon-wrap" :style="{ background: a.done ? '#10B981' : '#E2E8F0' }">
						<text class="task-icon">{{ a.emoji }}</text>
					</view>
					<view class="task-info">
						<text class="task-name">{{ a.name }}</text>
						<text class="task-desc">{{ a.desc }}</text>
						<view class="task-progress" v-if="!a.done">
							<view class="task-progress-bar">
								<view class="task-progress-fill" :style="{ width: (a.current / a.max * 100) + '%' }"></view>
							</view>
							<text class="task-progress-text">{{ a.current }}/{{ a.max }}</text>
						</view>
					</view>
					<view class="task-reward" v-if="!a.done">
						<text class="reward-num">+{{ a.points }}</text>
						<text class="reward-label">积分</text>
					</view>
				</view>
			</view>
		</template>
	</view>
</template>

<script>
import { getDashboard } from '@/common/api.js'
import { state } from '@/common/store.js'

export default {
	data() {
		return {
			loading: true,
			stats: {},
			userPoints: 0,
			todayEarned: 0
		}
	},
	computed: {
		tasks() {
			const s = this.stats
			return [
				{
					id: 'chat', name: '智能对话', desc: '与AI进行一次反诈对话',
					emoji: '💬', color: '#6366F1', points: 5,
					max: 1, current: (s.chat_count || 0) > 0 ? 1 : 0,
					done: (s.chat_count || 0) > 0,
					link: '/pages/chat/chat', isTab: true
				},
				{
					id: 'knowledge', name: '学习知识', desc: '浏览反诈知识库',
					emoji: '📚', color: '#10B981', points: 3,
					max: 3, current: Math.min(s.knowledge_viewed || 0, 3),
					done: (s.knowledge_viewed || 0) >= 3,
					link: '/pages/knowledge/knowledge', isTab: true
				},
				{
					id: 'scenario', name: '情景模拟', desc: '完成一次情景模拟训练',
					emoji: '🎭', color: '#EC4899', points: 10,
					max: 1, current: (s.completed_scenarios || 0) > 0 ? 1 : 0,
					done: (s.completed_scenarios || 0) > 0,
					link: '/pages/scenario-list/scenario-list', isTab: false
				},
				{
					id: 'report', name: '反诈举报', desc: '举报一个可疑诈骗信息',
					emoji: '📋', color: '#A855F7', points: 8,
					max: 1, current: (s.report_count || 0) > 0 ? 1 : 0,
					done: (s.report_count || 0) > 0,
					link: '/pages/report/report', isTab: false
				},
				{
					id: 'detect', name: '风险检测', desc: '使用风险检测功能',
					emoji: '🔍', color: '#F59E0B', points: 5,
					max: 1, current: 0,
					done: false,
					link: '/pages/detect/detect', isTab: false
				}
			]
		},
		completedDaily() {
			return this.tasks.filter(t => t.done).length
		},
		achievements() {
			const s = this.stats
			return [
				{
					id: 'chat_master', name: '反诈达人', desc: '累计进行50次对话',
					emoji: '🎯', points: 50,
					max: 50, current: Math.min(s.chat_count || 0, 50),
					done: (s.chat_count || 0) >= 50
				},
				{
					id: 'scenario_master', name: '模拟专家', desc: '完成所有情景模拟',
					emoji: '🏅', points: 100,
					max: s.total_scenarios || 10, current: Math.min(s.completed_scenarios || 0, s.total_scenarios || 10),
					done: (s.completed_scenarios || 0) >= (s.total_scenarios || 10)
				},
				{
					id: 'streak_king', name: '坚持不懈', desc: '连续7天登录',
					emoji: '🔥', points: 30,
					max: 7, current: Math.min(s.streak_days || 0, 7),
					done: (s.streak_days || 0) >= 7
				},
				{
					id: 'report_hero', name: '正义使者', desc: '累计举报10次',
					emoji: '🛡️', points: 80,
					max: 10, current: Math.min(s.report_count || 0, 10),
					done: (s.report_count || 0) >= 10
				}
			]
		}
	},
	onShow() { this.loadData() },
	methods: {
		async loadData() {
			this.loading = true
			this.userPoints = state.user?.points || 0
			if (!state.user || !state.user.id) { this.loading = false; return }
			try {
				const res = await getDashboard(state.user.id)
				if (res.data) {
					this.stats = res.data.stats || {}
					if (res.data.user) {
						this.userPoints = res.data.user.points || 0
					}
				}
			} catch (e) { /* ignore */ }
			finally { this.loading = false }
		},
		goTask(task) {
			if (task.isTab) {
				uni.switchTab({ url: task.link })
			} else {
				uni.navigateTo({ url: task.link })
			}
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 20rpx; animation: fadeIn 0.3s ease-out; }
.header {
	background: var(--color-primary-gradient);
	padding: 60rpx 30rpx 30rpx; text-align: center;
	position: relative; overflow: hidden;
}
.header::before {
	content: ''; position: absolute; top: -20%; right: -15%;
	width: 260rpx; height: 260rpx; background: rgba(255,255,255,0.06);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out infinite;
}
.header::after {
	content: ''; position: absolute; bottom: -10%; left: -10%;
	width: 160rpx; height: 160rpx; background: rgba(255,255,255,0.04);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out 3s infinite;
}
.header-bg-decor { position: absolute; inset: 0; pointer-events: none; }
.header-title { color: var(--text-inverse); font-size: var(--fs-heading); font-weight: 700; }
.header-sub { color: rgba(255,255,255,0.7); font-size: var(--fs-body); margin-top: 6rpx; display: block; }
.points-card {
	margin: -16rpx var(--space-md) 20rpx; background: var(--bg-card);
	border-radius: var(--radius-xl); padding: 28rpx; display: flex;
	box-shadow: var(--shadow-md); border: 1rpx solid var(--border-light);
}
.points-left { flex: 1; }
.points-label { font-size: var(--fs-body); color: var(--text-hint); display: block; }
.points-value {
	font-size: var(--fs-display); font-weight: 800;
	background: linear-gradient(135deg, #EA580C, #F59E0B);
	-webkit-background-clip: text; -webkit-text-fill-color: transparent;
	display: block; margin-top: 4rpx;
}
.points-right { text-align: right; }
.today-label { font-size: var(--fs-body); color: var(--text-hint); display: block; }
.today-value { font-size: var(--fs-heading); font-weight: 700; color: var(--color-success); display: block; margin-top: 4rpx; }
.loading-wrap { display: flex; justify-content: center; padding: 100rpx; }
.section { padding: 0 var(--space-md); margin-bottom: 24rpx; }
.section-title { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-title); margin-bottom: 16rpx; display: flex; align-items: center; }
.section-sub { font-size: var(--fs-body); color: var(--text-hint); font-weight: 500; margin-left: auto; }
.task-card {
	display: flex; align-items: center; background: var(--bg-card);
	border-radius: var(--radius-xl); padding: var(--space-md); margin-bottom: 12rpx;
	box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
	transition: all var(--transition-fast);
}
.task-card:active { transform: scale(0.98); }
.task-card.done { opacity: 0.55; }
.task-icon-wrap {
	width: 80rpx; height: 80rpx; border-radius: var(--radius-round);
	display: flex; align-items: center; justify-content: center;
	margin-right: 16rpx; position: relative; flex-shrink: 0;
	box-shadow: 0 4rpx 10rpx rgba(0,0,0,0.08);
}
.task-icon { font-size: 36rpx; }
.task-check {
	position: absolute; bottom: -4rpx; right: -4rpx;
	width: 32rpx; height: 32rpx; background: var(--color-success);
	border-radius: var(--radius-round); color: var(--text-inverse); font-size: 18rpx;
	display: flex; align-items: center; justify-content: center;
	border: 2rpx solid var(--bg-card);
}
.task-info { flex: 1; }
.task-name { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); display: block; }
.task-desc { font-size: var(--fs-body); color: var(--text-hint); margin-top: 4rpx; display: block; }
.task-reward { text-align: center; flex-shrink: 0; margin-left: 12rpx; }
.reward-num { font-size: var(--fs-subtitle); font-weight: 700; color: var(--color-warning); display: block; }
.reward-label { font-size: var(--fs-caption); color: var(--text-hint); }
.task-progress { display: flex; align-items: center; margin-top: 8rpx; }
.task-progress-bar { flex: 1; height: 8rpx; background: var(--bg-input); border-radius: 4rpx; overflow: hidden; margin-right: 10rpx; }
.task-progress-fill {
	height: 100%; background: linear-gradient(90deg, #6366F1, #4F46E5);
	border-radius: 4rpx; transition: width 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.task-progress-text { font-size: var(--fs-caption); color: var(--text-hint); white-space: nowrap; }
</style>
