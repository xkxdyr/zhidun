<template>
	<view class="container">
		<view class="header">
			<text class="header-title">🏆 排行榜</text>
			<text class="header-sub">看看谁是反诈达人</text>
		</view>

		<!-- Tab: global / campus -->
		<view class="tab-row">
			<view :class="['tab-item', { active: tab === 'global' }]" @click="tab = 'global'; loadData()">全站排行</view>
			<view :class="['tab-item', { active: tab === 'campus' }]" @click="tab = 'campus'; loadCampusData()">校园排行</view>
		</view>

		<!-- Campus info bar -->
		<view class="campus-bar" v-if="tab === 'campus'">
			<template v-if="myCampus">
				<view class="campus-info-display">
					<view class="campus-dot" :style="{background: myCampus.cover_color || '#4F6EF7'}"></view>
					<text class="campus-name">{{ myCampus.name }}</text>
					<text class="campus-members">{{ myCampus.member_count }}人</text>
				</view>
				<text class="campus-leave" @click="handleLeaveCampus">退出</text>
			</template>
			<template v-else>
				<view class="campus-search">
					<input class="campus-search-input" v-model="searchKeyword" placeholder="搜索校园..." @confirm="searchCampusList" />
					<text class="campus-search-btn" @click="searchCampusList">搜索</text>
				</view>
			</template>
		</view>

		<!-- Campus search results -->
		<view class="campus-list" v-if="tab === 'campus' && !myCampus && campusList.length > 0">
			<view class="campus-item" v-for="c in campusList" :key="c.id">
				<view class="campus-dot" :style="{background: c.cover_color || '#4F6EF7'}"></view>
				<view class="campus-info">
					<text class="campus-name">{{ c.name }}</text>
					<text class="campus-desc">{{ c.description || '暂无简介' }}</text>
				</view>
				<text class="campus-join-btn" @click="handleJoinCampus(c.id)">加入</text>
			</view>
		</view>

		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view class="list-wrap" v-else>
			<!-- Top 3 -->
			<view class="top3-row" v-if="list.length >= 3">
				<view class="top3-item" v-if="list[1]">
					<image class="top3-avatar silver" :src="list[1].avatar || '/static/logo.png'" mode="aspectFill"></image>
					<text class="top3-rank">🥈</text>
					<text class="top3-name">{{ list[1].username }}</text>
					<text class="top3-points">{{ list[1].points }}分</text>
				</view>
				<view class="top3-item top1" v-if="list[0]">
					<image class="top3-avatar gold" :src="list[0].avatar || '/static/logo.png'" mode="aspectFill"></image>
					<text class="top3-rank">🥇</text>
					<text class="top3-name">{{ list[0].username }}</text>
					<text class="top3-points">{{ list[0].points }}分</text>
				</view>
				<view class="top3-item" v-if="list[2]">
					<image class="top3-avatar bronze" :src="list[2].avatar || '/static/logo.png'" mode="aspectFill"></image>
					<text class="top3-rank">🥉</text>
					<text class="top3-name">{{ list[2].username }}</text>
					<text class="top3-points">{{ list[2].points }}分</text>
				</view>
			</view>

			<!-- Full list -->
			<view class="rank-list">
				<view class="rank-item" v-for="(item, index) in list" :key="item.user_id">
					<text class="rank-num" :class="{ 'top-num': index <= 2 }">{{ index + 1 }}</text>
					<image class="rank-avatar" :src="item.avatar || '/static/logo.png'" mode="aspectFill"></image>
					<view class="rank-info">
						<text class="rank-name">{{ item.username }}</text>
						<text class="rank-detail">Lv.{{ item.level }} · {{ item.completed_scenarios }}个情景 · {{ item.reports }}举报</text>
					</view>
					<text class="rank-points">{{ item.points }}</text>
				</view>
			</view>

			<view class="empty-hint" v-if="list.length === 0">暂无数据</view>
		</view>
	</view>
</template>

<script>
import { getLeaderboard, searchCampuses, getMyCampus, joinCampus, leaveCampus, getCampusLeaderboard } from '@/common/api.js'

export default {
	data() {
		return {
			list: [], loading: true, tab: 'global',
			myCampus: null, campusList: [], searchKeyword: ''
		}
	},
	onShow() { this.loadData(); this.loadMyCampus() },
	onPullDownRefresh() {
		this.loadData().then(() => { uni.stopPullDownRefresh() })
	},
	methods: {
		async loadData() {
			this.loading = true
			try {
				if (this.tab === 'campus' && this.myCampus) {
					const res = await getCampusLeaderboard(this.myCampus.id)
					this.list = res.data?.leaderboard || []
				} else {
					const res = await getLeaderboard()
					this.list = res.data || []
				}
			} catch (e) {}
			finally { this.loading = false }
		},
		async loadCampusData() {
			if (this.myCampus) { this.loadData(); return }
			this.campusList = []
			await this.loadMyCampus()
			if (!this.myCampus) await this.searchCampusList()
		},
		async loadMyCampus() {
			try {
				const res = await getMyCampus()
				if (res.data) this.myCampus = res.data.campus || res.data
				else this.myCampus = null
			} catch (e) { this.myCampus = null }
		},
		async searchCampusList() {
			try {
				const res = await searchCampuses(this.searchKeyword)
				this.campusList = res.data || []
			} catch (e) {}
		},
		async handleJoinCampus(campusId) {
			try {
				await joinCampus(campusId)
				uni.showToast({ title: '加入成功', icon: 'success' })
				await this.loadMyCampus()
				this.loadData()
			} catch (e) {}
		},
		async handleLeaveCampus() {
			uni.showModal({
				title: '退出校园',
				content: '确定要退出当前校园吗？',
				success: async (r) => {
					if (!r.confirm) return
					try {
						await leaveCampus()
						this.myCampus = null
						this.tab = 'global'
						this.loadData()
					} catch (e) {}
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
	padding: 50rpx 30rpx 30rpx; text-align: center;
}
.header-title { color: #fff; font-size: 40rpx; font-weight: bold; }
.header-sub { color: rgba(255,255,255,0.7); font-size: var(--fs-body); margin-top: 6rpx; display: block; }
.tab-row { display: flex; background: var(--bg-card); margin: 0 20rpx 0; border-radius: var(--radius-md); overflow: hidden; box-shadow: var(--shadow-sm); position: sticky; top: 0; z-index: 10; }
.tab-item { flex: 1; text-align: center; padding: 22rpx 0; font-size: var(--fs-body-lg); color: var(--text-secondary); }
.tab-item.active { color: #ff5e3a; font-weight: bold; position: relative; }
.tab-item.active::after { content: ''; position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); width: 48rpx; height: 4rpx; background: #ff5e3a; border-radius: 2rpx; }
.campus-bar { background: var(--bg-card); margin: 0 20rpx; padding: 20rpx var(--space-md); border-radius: 0 0 var(--radius-md) var(--radius-md); box-shadow: var(--shadow-sm); }
.campus-info-display { display: flex; align-items: center; }
.campus-dot { width: 12rpx; height: 12rpx; border-radius: 50%; margin-right: 12rpx; }
.campus-name { font-size: var(--fs-subtitle); font-weight: bold; color: var(--text-primary); flex: 1; }
.campus-members { font-size: var(--fs-body-sm); color: var(--text-hint); }
.campus-leave { font-size: var(--fs-body-sm); color: var(--color-danger); margin-left: var(--space-sm); }
.campus-search { display: flex; align-items: center; }
.campus-search-input { flex: 1; background: var(--bg-page); border-radius: 30rpx; height: 60rpx; padding: 0 20rpx; font-size: var(--fs-body); }
.campus-search-btn { padding: 10rpx var(--space-md); background: #ff5e3a; color: #fff; font-size: var(--fs-body); border-radius: 30rpx; margin-left: 12rpx; }
.campus-list { margin: 0 20rpx var(--space-sm); background: var(--bg-card); border-radius: 0 0 var(--radius-md) var(--radius-md); overflow: hidden; }
.campus-item { display: flex; align-items: center; padding: 22rpx var(--space-md); border-bottom: 1rpx solid var(--border-light); }
.campus-item:last-child { border-bottom: none; }
.campus-info { flex: 1; }
.campus-desc { font-size: var(--fs-body-sm); color: var(--text-hint); margin-top: 4rpx; display: block; }
.campus-join-btn { padding: var(--space-xs) var(--space-md); background: #ff5e3a; color: #fff; font-size: var(--fs-body-sm); border-radius: var(--radius-xl); }
.loading-wrap { display: flex; justify-content: center; padding: 100rpx; }
.empty-hint { text-align: center; color: var(--text-disabled); font-size: var(--fs-subtitle); padding: 80rpx; }
.list-wrap { padding: 20rpx; }
.top3-row {
	display: flex; justify-content: center; align-items: flex-end;
	margin-bottom: 30rpx; gap: var(--space-sm);
}
.top3-item { text-align: center; flex: 1; }
.top3-item.top1 { margin-bottom: 12rpx; }
.top3-avatar {
	width: 100rpx; height: 100rpx; border-radius: var(--radius-round); margin: 0 auto 8rpx;
}
.top3-avatar.gold { width: 120rpx; height: 120rpx; border: 4rpx solid #ffd700; }
.top3-avatar.silver { border: 4rpx solid #c0c0c0; }
.top3-avatar.bronze { border: 4rpx solid #cd7f32; }
.top3-rank { font-size: var(--fs-title); display: block; }
.top3-name { font-size: var(--fs-body); color: var(--text-primary); display: block; font-weight: bold; }
.top3-points { font-size: var(--fs-caption); color: #ff5e3a; display: block; }
.rank-list { background: var(--bg-card); border-radius: var(--radius-lg); overflow: hidden; }
.rank-item {
	display: flex; align-items: center; padding: 22rpx var(--space-md);
	border-bottom: 1rpx solid var(--border-light);
}
.rank-num {
	width: 48rpx; text-align: center; font-size: var(--fs-subtitle);
	font-weight: bold; color: var(--text-hint);
}
.rank-num.top-num { color: var(--color-primary); font-size: var(--fs-heading); }
.rank-avatar { width: 68rpx; height: 68rpx; border-radius: var(--radius-round); margin: 0 var(--space-sm); }
.rank-info { flex: 1; }
.rank-name { font-size: var(--fs-subtitle); font-weight: bold; color: var(--text-primary); display: block; }
.rank-detail { font-size: var(--fs-body-sm); color: var(--text-hint); margin-top: 4rpx; display: block; }
.rank-points { font-size: var(--fs-subtitle); font-weight: bold; color: #ff5e3a; }
</style>
