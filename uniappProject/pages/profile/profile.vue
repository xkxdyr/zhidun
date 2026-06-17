<template>
	<view class="container">
		<!-- Profile header -->
		<view class="profile-header">
			<view class="profile-bg" :style="{ paddingTop: statusBarHeight + 'px' }">
				<view class="profile-bg-decor">
					<view class="pb-ring pb-ring-1"></view>
					<view class="pb-ring pb-ring-2"></view>
					<view class="pb-dot pb-dot-1"></view>
					<view class="pb-dot pb-dot-2"></view>
				</view>
			</view>
			<view class="profile-info">
				<view class="profile-avatar-wrap">
					<image class="profile-avatar" :src="user.avatar || '/static/logo.png'" mode="aspectFill"></image>
					<view class="profile-avatar-ring"></view>
				</view>
				<text class="profile-name">{{ user.nickname || user.username }}</text>
				<view class="profile-badges">
					<text class="profile-role-tag">{{ user.role === 'admin' ? '管理员' : '普通用户' }}</text>
					<text class="profile-lv-tag">Lv.{{ user.level || 1 }}</text>
				</view>
			</view>
			<view class="stats-row2">
				<view class="stat-item2" @click="goPoints">
					<text class="stat-num2 s-c-warning">{{ user.points || 0 }}</text>
					<text class="stat-label2">积分</text>
				</view>
				<view class="stat-divider"></view>
				<view class="stat-item2">
					<text class="stat-num2 s-c-primary">{{ user.chat_messages_count || 0 }}</text>
					<text class="stat-label2">对话</text>
				</view>
				<view class="stat-divider"></view>
				<view class="stat-item2">
					<text class="stat-num2 s-c-success">{{ user.streak_days || 0 }}</text>
					<text class="stat-label2">连续签到</text>
				</view>
			</view>
		</view>

		<!-- Level progress -->
		<view class="section" v-if="user.level >= 1">
			<view class="level-card">
				<view class="level-top">
					<text class="level-title">等级 Lv.{{ user.level || 1 }}</text>
					<text class="level-next">→ Lv.{{ (user.level || 1) + 1 }}</text>
				</view>
				<view class="level-bar-wrap">
					<view class="level-bar" :style="{ width: levelPercent + '%' }"></view>
				</view>
				<view class="level-meta">
					<text class="level-pts">{{ user.points || 0 }} / {{ nextLevelPoints }} 积分</text>
					<text class="level-tip">差 {{ nextLevelPoints - (user.points || 0) }} 分升级</text>
				</view>
			</view>
		</view>

		<!-- Daily check-in -->
		<view class="section">
			<view class="checkin-card">
				<view class="checkin-header">
					<text class="checkin-title">📅 每日签到</text>
					<text class="checkin-sub" v-if="checkinCheckedIn">今日已签到</text>
					<text class="checkin-sub" v-else>签到领积分</text>
				</view>
				<!-- 7-day streak visualization -->
				<view class="checkin-week">
					<view
						v-for="d in 7"
						:key="d"
						:class="['checkin-day-item', dayStatus(d)]"
					>
						<text class="checkin-day-emoji" v-if="dayStatus(d) === 'completed'">✓</text>
						<text class="checkin-day-emoji" v-else-if="dayStatus(d) === 'today'">🎁</text>
						<text class="checkin-day-num" v-else>{{ d }}</text>
						<text class="checkin-day-label">{{ getDayLabel(d) }}</text>
						<text class="checkin-day-pts" v-if="dayStatus(d) === 'today' && !checkinCheckedIn">+{{ checkinNextPoints }}</text>
						<text class="checkin-day-pts done" v-else-if="dayStatus(d) === 'completed'">+{{ getDayPoints(d) }}</text>
					</view>
				</view>
				<!-- Check-in button -->
				<view class="checkin-action">
					<button
						:class="['checkin-btn', { disabled: checkinCheckedIn }]"
						:disabled="checkinCheckedIn || checkinLoading"
						@click="handleCheckin"
					>
						{{ checkinLoading ? '签到中...' : (checkinCheckedIn ? '今日已签到 ✓' : '🎁 立即签到') }}
					</button>
					<text class="checkin-hint" v-if="!checkinCheckedIn">
						连续签到第 {{ (checkinStreak || 0) + 1 }} 天可获 {{ checkinNextPoints }} 积分
					</text>
					<text class="checkin-hint done" v-else>
						已连续签到 {{ checkinStreak || 0 }} 天，明天继续加油！
					</text>
				</view>
			</view>
		</view>

		<!-- Data stats panel -->
		<view class="section">
			<text class="section-title">数据统计</text>
			<view class="data-grid">
				<view class="data-card">
					<text class="dc-icon">💬</text>
					<text class="dc-num">{{ user.chat_messages_count || 0 }}</text>
					<text class="dc-label">聊天消息</text>
				</view>
				<view class="data-card">
					<text class="dc-icon">📋</text>
					<text class="dc-num">{{ user.reported_items || 0 }}</text>
					<text class="dc-label">举报次数</text>
				</view>
				<view class="data-card">
					<text class="dc-icon">🎯</text>
					<text class="dc-num">{{ scenarioCount }}</text>
					<text class="dc-label">完成情景</text>
				</view>
				<view class="data-card">
					<text class="dc-icon">📚</text>
					<text class="dc-num">{{ knowledgeCount }}</text>
					<text class="dc-label">知识学习</text>
				</view>
			</view>
		</view>

		<!-- Badges -->
		<view class="section">
			<view class="section-header">
				<text class="section-title">我的勋章</text>
				<text class="section-more" @click="goBadges">查看全部 ›</text>
			</view>
			<view class="badge-list" v-if="badges.length > 0">
				<view class="badge-item" v-for="b in badges.slice(0, 5)" :key="b.id">
					<text class="badge-emoji">{{ b.emoji || '🎖' }}</text>
					<text class="badge-name">{{ b.name }}</text>
				</view>
			</view>
			<view class="empty-hint" v-else>完成更多任务获得勋章</view>
		</view>

		<!-- Menu list -->
		<view class="menu-section">
			<view class="menu-item" @click="goLeaderboard">
				<text class="menu-icon">🏆</text>
				<text class="menu-text">排行榜</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goShop">
				<text class="menu-icon">🎁</text>
				<text class="menu-text">积分商城</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goInvite">
				<text class="menu-icon">👥</text>
				<text class="menu-text">邀请好友</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goNotifications">
				<text class="menu-icon">🔔</text>
				<text class="menu-text">消息通知</text>
				<view class="menu-badge" v-if="unreadCount > 0">{{ unreadCount > 99 ? '99+' : unreadCount }}</view>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goReport">
				<text class="menu-icon">📋</text>
				<text class="menu-text">我要举报</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goDetect">
				<text class="menu-icon">🔍</text>
				<text class="menu-text">风险检测</text>
				<text class="menu-arrow">›</text>
			</view>
		</view>

		<!-- More features -->
		<view class="menu-section">
			<view class="menu-item" @click="goTasks">
				<text class="menu-icon">📋</text>
				<text class="menu-text">任务中心</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goBadgeWall">
				<text class="menu-icon">🏅</text>
				<text class="menu-text">勋章墙</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="goDataCenter">
				<text class="menu-icon">📊</text>
				<text class="menu-text">数据中心</text>
				<text class="menu-arrow">›</text>
			</view>
		</view>

		<!-- Edit profile -->
		<view class="menu-section">
			<view class="menu-item" @click="goEditProfile">
				<text class="menu-icon">✏️</text>
				<text class="menu-text">编辑资料</text>
				<text class="menu-arrow">›</text>
			</view>
			<view class="menu-item" @click="handleSetPassword" v-if="!user.has_password">
				<text class="menu-icon">🔐</text>
				<text class="menu-text">设置密码</text>
				<text class="menu-arrow">›</text>
			</view>
		</view>

		<!-- Logout -->
		<view class="logout-wrap">
			<button class="logout-btn" @click="handleLogout">退出登录</button>
		</view>
	</view>
</template>

<script>
import { state, actions } from '@/common/store.js'
import { getBadges, getUnreadCount, setPassword, checkIn, getCheckinStatus } from '@/common/api.js'

export default {
	data() {
		return {
			badges: [],
			unreadCount: 0,
			statusBarHeight: 0,
			checkinCheckedIn: false,
			checkinStreak: 0,
			checkinNextPoints: 0,
			checkinLoading: false,
		}
	},
	computed: {
		user() { return state.user || {} },
		nextLevelPoints() {
			const lv = this.user.level || 1
			return lv * 500 + 500 // Level 1→1000, 2→1500, 3→2000...
		},
		levelPercent() {
			if (!this.user.points) return 0
			const pct = ((this.user.points || 0) / this.nextLevelPoints) * 100
			return Math.min(pct, 100)
		},
		scenarioCount() {
			const completed = this.user.completed_scenarios
			if (Array.isArray(completed)) return completed.length
			return 0
		},
		knowledgeCount() {
			const viewed = this.user.knowledge_viewed
			if (Array.isArray(viewed)) return viewed.length
			return 0
		}
	},
	onLoad() {
		const systemInfo = uni.getSystemInfoSync()
		this.statusBarHeight = (systemInfo.statusBarHeight || 20) + 10
	},
	onShow() { this.loadData() },
	methods: {
		async loadData() {
			if (!state.user || !state.user.id) return
			try {
				const res = await getBadges(state.user.id)
				this.badges = res.data || []
			} catch (e) { /* ignore */ }
			try {
				const res2 = await getUnreadCount()
				this.unreadCount = res2.data?.count || 0
			} catch (e) { /* ignore */ }
			// 加载签到状态
			this.loadCheckinStatus()
		},
		async loadCheckinStatus() {
			if (!state.user || !state.user.id) return
			try {
				const res = await getCheckinStatus()
				if (res.data) {
					this.checkinCheckedIn = res.data.checked_in
					this.checkinStreak = res.data.streak_days || 0
					this.checkinNextPoints = res.data.next_checkin_points || 0
				}
			} catch (e) { /* ignore */ }
		},
		async handleCheckin() {
			if (this.checkinCheckedIn || this.checkinLoading) return
			this.checkinLoading = true
			try {
				const res = await checkIn()
				if (res.data) {
					if (res.data.checked_in) {
						// 新签到成功
						this.checkinCheckedIn = true
						this.checkinStreak = res.data.streak_days || 0
						uni.showToast({ title: res.message || '签到成功！', icon: 'none', duration: 2000 })
						// 更新全局 user 积分
						if (res.data.points != null && state.user) {
							state.user.points = res.data.points
							state.user.level = res.data.level || state.user.level
							state.user.streak_days = res.data.streak_days || state.user.streak_days
						}
						actions.saveUser(state.user)
						// 刷新签到状态
						this.loadCheckinStatus()
					} else {
						// 今日已签到（checked_in: false）
						this.checkinCheckedIn = true
						uni.showToast({ title: res.message || '今日已签到', icon: 'none' })
					}
				}
			} catch (e) {
				uni.showToast({ title: '签到失败，请稍后重试', icon: 'none' })
			} finally {
				this.checkinLoading = false
			}
		},
		dayStatus(day) {
			// day: 1-7. Returns 'completed', 'today', or 'upcoming'
			const todayIndex = this.checkinCheckedIn ? this.checkinStreak : (this.checkinStreak + 1)
			if (day < todayIndex) return 'completed'
			if (day === todayIndex) return 'today'
			return 'upcoming'
		},
		getDayLabel(day) {
			const labels = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
			// Simplify: show day number as label
			const map = { 1: '第1天', 2: '第2天', 3: '第3天', 4: '第4天', 5: '第5天', 6: '第6天', 7: '第7天' }
			return map[day] || ''
		},
		getDayPoints(day) {
			// Approximate: base 5 + streak bonus
			return 5 + Math.min(day * 2, 30)
		},
		goLeaderboard() { uni.navigateTo({ url: '/pages/leaderboard/leaderboard' }) },
		goShop() { uni.navigateTo({ url: '/pages/shop/shop' }) },
		goInvite() { uni.navigateTo({ url: '/pages/invite/invite' }) },
		goNotifications() { uni.navigateTo({ url: '/pages/notifications/notifications' }) },
		goReport() { uni.navigateTo({ url: '/pages/report/report' }) },
		goDetect() { uni.navigateTo({ url: '/pages/detect/detect' }) },
		goPoints() { uni.navigateTo({ url: '/pages/points-detail/points-detail' }) },
		goBadges() {
			uni.navigateTo({ url: '/pages/badge-wall/badge-wall' })
		},
		goEditProfile() { uni.navigateTo({ url: '/pages/edit-profile/edit-profile' }) },
		goTasks() { uni.navigateTo({ url: '/pages/tasks/tasks' }) },
		goBadgeWall() { uni.navigateTo({ url: '/pages/badge-wall/badge-wall' }) },
		goDataCenter() { uni.navigateTo({ url: '/pages/data-center/data-center' }) },
		async handleSetPassword() {
			uni.showModal({
				title: '设置密码',
				editable: true,
				placeholderText: '请输入至少6位密码',
				success: async (res) => {
					if (res.confirm && res.content && res.content.length >= 6) {
						try {
							await setPassword(res.content)
							uni.showToast({ title: '密码设置成功', icon: 'success' })
							state.user.has_password = true
						} catch (e) { /* ignore */ }
					} else if (res.confirm) {
						uni.showToast({ title: '密码至少6位', icon: 'none' })
					}
				}
			})
		},
		handleLogout() {
			uni.showModal({
				title: '确认退出',
				content: '确定要退出登录吗？',
				success: (res) => {
					if (res.confirm) actions.logout()
				}
			})
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 40rpx; animation: fadeIn 0.4s ease-out; }
.profile-header { position: relative; padding-bottom: 30rpx; }
.profile-bg {
	height: 300rpx;
	background: var(--color-primary-gradient);
	position: relative; overflow: hidden;
}
.profile-bg::before {
	content: ''; position: absolute; top: -20%; left: -15%;
	width: 320rpx; height: 320rpx; background: rgba(255,255,255,0.06);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out infinite;
}
.profile-bg::after {
	content: ''; position: absolute; bottom: -30rpx; right: -20rpx;
	width: 240rpx; height: 240rpx; background: rgba(255,255,255,0.04); border-radius: var(--radius-round);
	animation: hFloat 8s ease-in-out 3s infinite;
}
.profile-bg-decor { position: absolute; inset: 0; pointer-events: none; }
.profile-info { text-align: center; margin-top: -90rpx; position: relative; z-index: 1; }
.profile-avatar-wrap { position: relative; display: inline-block; }
.profile-avatar {
	width: 150rpx; height: 150rpx; border-radius: var(--radius-round);
	border: 6rpx solid var(--bg-card); box-shadow: var(--shadow-xl);
	background: var(--color-primary-light); display: block;
}
.profile-avatar-ring {
	position: absolute; inset: -8rpx; border-radius: var(--radius-round);
	border: 3rpx solid transparent;
	border-top-color: var(--color-primary);
	border-right-color: var(--color-primary);
	animation: spin 3s linear infinite; opacity: 0.3;
}
.profile-name { display: block; font-size: var(--fs-title); font-weight: 700; color: var(--text-title); margin-top: var(--space-sm); }
.profile-badges { display: flex; justify-content: center; gap: 12rpx; margin-top: 10rpx; }
.profile-role-tag {
	font-size: var(--fs-caption); padding: 4rpx 16rpx; border-radius: var(--radius-pill);
	background: var(--color-primary-light); color: var(--color-primary); font-weight: 600;
}
.profile-lv-tag {
	font-size: var(--fs-caption); padding: 4rpx 16rpx; border-radius: var(--radius-pill);
	background: var(--color-warning-light); color: var(--color-warning); font-weight: 600;
}
.profile-role { font-size: var(--fs-body); color: var(--text-hint); margin-top: 4rpx; }
.stats-row2 {
	display: flex; margin: 30rpx var(--space-md) 0;
	background: var(--glass-bg); backdrop-filter: blur(var(--glass-blur));
	-webkit-backdrop-filter: blur(var(--glass-blur));
	border-radius: var(--radius-xl); padding: var(--space-md);
	box-shadow: var(--shadow-md); border: 1rpx solid var(--glass-border);
}
.stat-item2 { flex: 1; text-align: center; }
.stat-num2 { font-size: 36rpx; font-weight: 800; color: var(--text-title); display: block; }
.s-c-warning { background: linear-gradient(135deg, #F59E0B, #EA580C); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
.s-c-primary { background: linear-gradient(135deg, #6366F1, #4F46E5); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
.s-c-success { background: linear-gradient(135deg, #10B981, #059669); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
.stat-divider { width: 2rpx; background: var(--border-light); align-self: stretch; }
.stat-label2 { font-size: var(--fs-body-sm); color: var(--text-hint); margin-top: 6rpx; font-weight: 500; }
.section { margin: 20rpx var(--space-md); }
.section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-sm); }
.section-title { font-size: var(--fs-heading); font-weight: 700; color: var(--text-title); }
.section-more { font-size: var(--fs-body); color: var(--color-primary); font-weight: 500; }
.level-card {
	background: var(--bg-card); border-radius: var(--radius-xl); padding: var(--space-md);
	box-shadow: var(--shadow-md); border: 1rpx solid var(--border-light);
}
.level-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14rpx; }
.level-title { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); }
.level-next { font-size: var(--fs-body-sm); color: var(--color-primary); font-weight: 600; background: var(--color-primary-light); padding: 4rpx 16rpx; border-radius: var(--radius-pill); }
.level-bar-wrap {
	height: 14rpx; background: var(--bg-input); border-radius: 7rpx;
	overflow: hidden; margin-bottom: 12rpx; position: relative;
}
.level-bar {
	height: 100%; background: linear-gradient(90deg, #6366F1, #4F46E5, #7C3AED);
	border-radius: 7rpx; transition: width 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
	position: relative;
}
.level-bar::after {
	content: ''; position: absolute; right: 0; top: 0; bottom: 0;
	width: 20rpx; background: rgba(255,255,255,0.4); border-radius: 50%;
}
.level-meta { display: flex; justify-content: space-between; }
.level-pts { font-size: var(--fs-body-sm); color: var(--text-secondary); }
.level-tip { font-size: var(--fs-body-sm); color: var(--color-warning); font-weight: 500; }
.checkin-card {
	background: linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 100%);
	border-radius: var(--radius-xl); padding: 28rpx var(--space-md);
	box-shadow: var(--shadow-md); border: 1rpx solid rgba(245,158,11,0.15);
	position: relative; overflow: hidden;
}
.checkin-card::before {
	content: ''; position: absolute; top: -40rpx; right: -40rpx;
	width: 120rpx; height: 120rpx; background: rgba(245,158,11,0.06);
	border-radius: var(--radius-round);
}
.checkin-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 22rpx; }
.checkin-title { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); }
.checkin-sub { font-size: var(--fs-body-sm); color: var(--color-warning); font-weight: 600; background: var(--color-warning-light); padding: 4rpx 14rpx; border-radius: var(--radius-pill); }
.checkin-week { display: flex; justify-content: space-between; margin-bottom: 22rpx; gap: 8rpx; }
.checkin-day-item {
	flex: 1; display: flex; flex-direction: column; align-items: center;
	padding: 12rpx 4rpx; border-radius: var(--radius-md); background: var(--bg-input);
	transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.checkin-day-item.completed { background: #ECFDF5; border: 2rpx solid #10B981; }
.checkin-day-item.today {
	background: linear-gradient(135deg, #FFFBEB, #FEF3C7);
	border: 2rpx solid var(--color-warning);
	transform: scale(1.06); box-shadow: 0 4rpx 16rpx rgba(245,158,11,0.2);
	animation: breathe 2s ease-in-out infinite;
}
.checkin-day-item.upcoming { background: var(--bg-input); }
.checkin-day-emoji { font-size: var(--fs-subtitle); }
.checkin-day-num { font-size: var(--fs-body); color: var(--text-disabled); font-weight: 700; }
.checkin-day-label { font-size: 16rpx; color: var(--text-hint); margin-top: 2rpx; }
.completed .checkin-day-label { color: #10B981; font-weight: 600; }
.today .checkin-day-label { color: var(--color-warning); font-weight: 600; }
.checkin-day-pts { font-size: 16rpx; margin-top: 2rpx; font-weight: 700; color: var(--color-warning); }
.checkin-day-pts.done { color: #10B981; }
.checkin-action { text-align: center; }
.checkin-btn {
	width: 80%; margin: 0 auto;
	background: linear-gradient(135deg, #F59E0B, #EA580C);
	color: #fff; font-size: 30rpx; font-weight: 700;
	border-radius: var(--radius-pill); padding: 24rpx 0; border: none;
	box-shadow: 0 6rpx 24rpx rgba(234,88,12,0.3);
	transition: all var(--transition-fast);
}
.checkin-btn:active { transform: scale(0.96); }
.checkin-btn.disabled { background: var(--border-medium); color: var(--text-hint); box-shadow: none; }
.checkin-hint { display: block; font-size: var(--fs-body-sm); color: var(--color-warning); margin-top: 14rpx; font-weight: 500; }
.checkin-hint.done { color: #10B981; }
.data-grid { display: flex; flex-wrap: wrap; margin: -6rpx; }
.data-card {
	width: calc(50% - 12rpx); background: var(--bg-card);
	border-radius: var(--radius-xl); padding: 24rpx 16rpx; text-align: center;
	margin: 6rpx; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
	transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.data-card:active { transform: scale(0.97); box-shadow: var(--shadow-md); }
.dc-icon {
	width: 64rpx; height: 64rpx; border-radius: var(--radius-lg);
	display: flex; align-items: center; justify-content: center;
	margin: 0 auto var(--space-xs); font-size: 32rpx;
	background: var(--color-primary-light);
}
.data-card:nth-child(2) .dc-icon { background: #FEF2F2; }
.data-card:nth-child(3) .dc-icon { background: #ECFDF5; }
.data-card:nth-child(4) .dc-icon { background: #EFF6FF; }
.dc-num { font-size: var(--fs-title); font-weight: 800; color: var(--text-title); display: block; }
.dc-label { font-size: var(--fs-caption); color: var(--text-hint); margin-top: 4rpx; display: block; font-weight: 500; }
.badge-list { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
.badge-item {
	background: var(--bg-card); border-radius: var(--radius-lg); padding: var(--space-sm) var(--space-md);
	display: flex; align-items: center; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
}
.badge-emoji {
	width: 40rpx; height: 40rpx; border-radius: var(--radius-round);
	display: flex; align-items: center; justify-content: center;
	background: var(--color-warning-light); font-size: 22rpx; margin-right: var(--space-xs);
}
.badge-name { font-size: var(--fs-body); color: var(--text-secondary); font-weight: 500; }
.empty-hint { text-align: center; color: var(--text-hint); font-size: var(--fs-body); padding: 30rpx; }
.menu-section { margin: 20rpx var(--space-md); background: var(--bg-card); border-radius: var(--radius-xl); overflow: hidden; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light); }
.menu-item {
	display: flex; align-items: center; padding: var(--space-md);
	border-bottom: 1rpx solid var(--border-light); transition: background var(--transition-fast);
}
.menu-item:active { background: var(--bg-hover); }
.menu-item:last-child { border-bottom: none; }
.menu-icon {
	width: 48rpx; height: 48rpx; border-radius: var(--radius-sm);
	display: flex; align-items: center; justify-content: center;
	margin-right: var(--space-sm); font-size: 22rpx;
	background: var(--color-primary-light);
}
.menu-item:nth-child(2) .menu-icon { background: #FFFBEB; }
.menu-item:nth-child(3) .menu-icon { background: #ECFDF5; }
.menu-item:nth-child(4) .menu-icon { background: #FEF2F2; }
.menu-item:nth-child(5) .menu-icon { background: #FFF7ED; }
.menu-item:nth-child(6) .menu-icon { background: #EFF6FF; }
.menu-text { flex: 1; font-size: var(--fs-subtitle); color: var(--text-primary); font-weight: 500; }
.menu-badge {
	background: var(--color-danger); color: #fff; font-size: var(--fs-caption);
	min-width: 36rpx; height: 36rpx; border-radius: 18rpx; font-weight: 600;
	display: flex; align-items: center; justify-content: center;
	padding: 0 10rpx; margin-right: 8rpx;
}
.menu-arrow { font-size: var(--fs-heading); color: var(--text-disabled); font-weight: 300; }
.logout-wrap { padding: 30rpx var(--space-md); }
.logout-btn {
	width: 100%; background: var(--bg-card); color: var(--color-danger); font-size: 30rpx;
	border-radius: var(--radius-xl); padding: var(--space-md) 0; border: 1rpx solid var(--border-light);
	box-shadow: var(--shadow-sm); transition: all var(--transition-fast); font-weight: 600;
}
.logout-btn:active { background: var(--color-danger-light); transform: scale(0.98); }
</style>
