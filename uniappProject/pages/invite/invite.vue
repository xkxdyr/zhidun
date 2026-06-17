<template>
	<view class="container">
		<view class="header">
			<text class="header-title">👥 邀请好友</text>
			<text class="header-sub">邀请好友注册，双方各得 30 积分</text>
		</view>

		<!-- Invite code card -->
		<view class="code-card" v-if="loaded">
			<text class="code-label">我的邀请码</text>
			<text class="code-value">{{ code }}</text>
			<view class="code-actions">
				<button class="cc-btn" @click="copyCode">复制邀请码</button>
			</view>
		</view>

		<!-- Stats -->
		<view class="stats-row" v-if="loaded">
			<view class="stat-card">
				<text class="stat-num">{{ inviteCount }}</text>
				<text class="stat-label">已邀请</text>
			</view>
			<view class="stat-card">
				<text class="stat-num">{{ totalPoints }}</text>
				<text class="stat-label">已获积分</text>
			</view>
		</view>

		<!-- Redeem -->
		<view class="redeem-section">
			<text class="section-title">我有邀请码</text>
			<view class="redeem-row">
				<input class="redeem-input" v-model="refCode" placeholder="输入好友邀请码" maxlength="8" />
				<button class="redeem-btn" @click="handleRedeem">绑定</button>
			</view>
		</view>

		<!-- Invited users -->
		<view class="invited-section" v-if="invitedUsers.length > 0">
			<text class="section-title">已邀请好友</text>
			<view class="invited-item" v-for="u in invitedUsers" :key="u.id">
				<image class="inv-avatar" :src="u.avatar || '/static/logo.png'" mode="aspectFill"></image>
				<text class="inv-name">{{ u.username }}</text>
				<text class="inv-time">{{ formatTime(u.created_at) }}</text>
			</view>
		</view>
	</view>
</template>

<script>
import { getInviteCode, redeemInvite } from '@/common/api.js'

export default {
	data() {
		return {
			loaded: false,
			code: '',
			inviteCount: 0,
			totalPoints: 0,
			refCode: '',
			invitedUsers: []
		}
	},
	onShow() { this.loadData() },
	methods: {
		async loadData() {
			try {
				const res = await getInviteCode()
				const d = res.data || {}
				this.code = d.ref_code || ''
				this.inviteCount = d.invite_count || 0
				this.totalPoints = d.total_points_earned || 0
				this.invitedUsers = d.invited_users || []
			} catch (e) { /* ignore */ }
			this.loaded = true
		},
		copyCode() {
			uni.setClipboardData({ data: this.code, success: () => {
				uni.showToast({ title: '邀请码已复制', icon: 'success' })
			}})
		},
		async handleRedeem() {
			const code = this.refCode.trim()
			if (!code) {
				uni.showToast({ title: '请输入邀请码', icon: 'none' })
				return
			}
			try {
				const res = await redeemInvite(code)
				uni.showToast({ title: res.message || '绑定成功', icon: 'success' })
				this.refCode = ''
				this.loadData()
			} catch (e) { /* ignore */ }
		},
		formatTime(t) {
			if (!t) return ''
			return t.slice(0, 10)
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); animation: fadeIn 0.3s ease-out; }
.header {
	background: var(--color-primary-gradient);
	padding: 50rpx 30rpx 30rpx; text-align: center;
	position: relative; overflow: hidden;
}
.header::before {
	content: ''; position: absolute; top: -20%; right: -15%;
	width: 240rpx; height: 240rpx; background: rgba(255,255,255,0.06);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out infinite;
}
.header::after {
	content: ''; position: absolute; bottom: -10%; left: -10%;
	width: 150rpx; height: 150rpx; background: rgba(255,255,255,0.04);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out 3s infinite;
}
.header-title { color: var(--text-inverse); font-size: var(--fs-title); font-weight: 700; }
.header-sub { color: rgba(255,255,255,0.7); font-size: var(--fs-body); display: block; margin-top: 6rpx; }
.code-card {
	background: var(--bg-card); margin: -30rpx var(--space-md) 20rpx; border-radius: var(--radius-xl);
	padding: 36rpx; text-align: center; box-shadow: var(--shadow-lg); border: 1rpx solid var(--border-light);
}
.code-label { font-size: var(--fs-body); color: var(--text-hint); display: block; }
.code-value {
	font-size: var(--fs-display); font-weight: 800;
	background: linear-gradient(135deg, #6366F1, #7C3AED);
	-webkit-background-clip: text; -webkit-text-fill-color: transparent;
	letter-spacing: 8rpx; display: block; margin: 16rpx 0;
}
.cc-btn {
	background: var(--color-primary-gradient); color: var(--text-inverse); font-size: var(--fs-subtitle);
	border-radius: var(--radius-pill); padding: 16rpx 40rpx; border: none;
	box-shadow: var(--shadow-glow-primary); font-weight: 600;
	transition: all var(--transition-fast);
}
.cc-btn:active { transform: scale(0.96); }
.stats-row { display: flex; padding: 0 var(--space-md); margin-bottom: 20rpx; gap: 16rpx; }
.stat-card {
	flex: 1; background: var(--bg-card); border-radius: var(--radius-xl); padding: var(--space-md);
	text-align: center; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
}
.stat-num { font-size: var(--fs-display); font-weight: 800; color: var(--color-primary); display: block; }
.stat-label { font-size: var(--fs-body); color: var(--text-hint); margin-top: 4rpx; }
.redeem-section { margin: 0 var(--space-md) 20rpx; }
.section-title { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-title); margin-bottom: 16rpx; display: block; }
.redeem-row { display: flex; align-items: center; gap: 16rpx; }
.redeem-input {
	flex: 1; background: var(--bg-card); border-radius: var(--radius-md);
	padding: 22rpx var(--space-md); font-size: var(--fs-subtitle);
	border: 1rpx solid var(--border-light);
}
.redeem-btn {
	background: var(--color-primary-gradient); color: var(--text-inverse); font-size: var(--fs-subtitle);
	border-radius: var(--radius-md); padding: 22rpx 32rpx; border: none;
	font-weight: 600; box-shadow: var(--shadow-glow-primary);
	transition: all var(--transition-fast);
}
.redeem-btn:active { transform: scale(0.96); }
.invited-section { margin: 0 var(--space-md); }
.invited-item {
	display: flex; align-items: center; background: var(--bg-card);
	padding: 20rpx var(--space-md); margin-bottom: 8rpx; border-radius: var(--radius-md);
	box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
}
.inv-avatar { width: 64rpx; height: 64rpx; border-radius: var(--radius-round); margin-right: 16rpx; }
.inv-name { flex: 1; font-size: var(--fs-subtitle); color: var(--text-primary); font-weight: 500; }
.inv-time { font-size: var(--fs-body); color: var(--text-hint); }
</style>
