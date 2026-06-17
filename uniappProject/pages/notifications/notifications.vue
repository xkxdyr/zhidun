<template>
	<view class="container">
		<view class="header">
			<text class="header-title">消息通知</text>
			<text class="mark-all" @click="handleMarkAll">全部已读</text>
		</view>

		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view class="list-wrap" v-else>
			<view
				class="noti-card"
				:class="{ unread: !item.read }"
				v-for="item in list"
				:key="item.id"
				@click="handleRead(item)"
			>
				<view class="noti-dot" v-if="!item.read"></view>
				<view class="noti-content">
					<view class="noti-top">
						<text class="noti-title">{{ item.title }}</text>
						<view class="noti-type" :class="'type-' + item.type">{{ typeLabel(item.type) }}</view>
					</view>
					<text class="noti-text">{{ item.content }}</text>
					<text class="noti-time">{{ formatTime(item.createdAt) }}</text>
				</view>
			</view>

			<view class="empty-hint" v-if="list.length === 0">暂无通知</view>
		</view>
	</view>
</template>

<script>
import { getNotifications, markRead, markAllRead } from '@/common/api.js'

export default {
	data() {
		return { list: [], loading: true }
	},
	onShow() { this.loadData() },
	onPullDownRefresh() {
		this.loadData().then(() => { uni.stopPullDownRefresh() })
	},
	methods: {
		async loadData() {
			this.loading = true
			try {
				const res = await getNotifications()
				this.list = res.data?.list || []
			} catch (e) { /* ignore */ }
			finally { this.loading = false }
			return
		},
		async handleRead(item) {
			if (!item.read) {
				try { await markRead(item.id) } catch (e) { /* ignore */ }
				item.read = true
			}
			if (item.link === '/chat') {
				uni.switchTab({ url: '/pages/chat/chat' })
			}
		},
		async handleMarkAll() {
			try { await markAllRead() } catch (e) { /* ignore */ }
			this.list.forEach(n => n.read = true)
			uni.showToast({ title: '已全部标记已读', icon: 'none' })
		},
		typeLabel(type) {
			const labels = { alert: '告警', warning: '提醒', success: '成功', info: '通知' }
			return labels[type] || '通知'
		},
		formatTime(t) {
			if (!t) return ''
			return t.slice(0, 16).replace('T', ' ')
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); animation: fadeIn 0.3s ease-out; }
.header {
	display: flex; align-items: center; justify-content: space-between;
	padding: var(--space-md); background: var(--bg-card);
	border-bottom: 1rpx solid var(--border-light);
}
.header-title { font-size: var(--fs-heading); font-weight: 700; color: var(--text-title); }
.mark-all { font-size: var(--fs-body); color: var(--color-primary); font-weight: 600; }
.loading-wrap { display: flex; justify-content: center; padding: 100rpx; }
.list-wrap { padding: 16rpx 0; }
.noti-card {
	display: flex; background: var(--bg-card); padding: var(--space-md);
	margin-bottom: 1rpx; position: relative;
	transition: background var(--transition-fast);
}
.noti-card:active { background: var(--bg-hover); }
.noti-card.unread { background: var(--color-primary-light); }
.noti-dot {
	width: 12rpx; height: 12rpx; border-radius: var(--radius-round);
	background: var(--color-danger); position: absolute; top: 28rpx; left: 16rpx;
	animation: pulse 2s ease-in-out infinite;
}
.noti-content { flex: 1; padding-left: 10rpx; }
.noti-top { display: flex; align-items: center; margin-bottom: 8rpx; }
.noti-title { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); flex: 1; }
.noti-type {
	font-size: var(--fs-caption); padding: 2rpx 12rpx; border-radius: var(--radius-pill);
	background: var(--bg-input); color: var(--text-secondary); font-weight: 500;
}
.noti-type.type-alert { background: var(--color-danger-light); color: var(--color-danger); }
.noti-type.type-warning { background: var(--color-warning-light); color: var(--color-warning); }
.noti-type.type-success { background: var(--color-success-light); color: var(--color-success); }
.noti-type.type-info { background: #EFF6FF; color: var(--color-info); }
.noti-text { font-size: var(--fs-body); color: var(--text-secondary); display: block; line-height: 1.5; }
.noti-time { font-size: var(--fs-caption); color: var(--text-hint); margin-top: 8rpx; display: block; }
.empty-hint { text-align: center; color: var(--text-hint); font-size: var(--fs-subtitle); padding: 100rpx; }
</style>
