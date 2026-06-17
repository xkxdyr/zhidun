<template>
	<view class="container">
		<view class="form-wrap">
			<view class="form-group">
				<text class="form-label">头像</text>
				<view class="avatar-row">
					<image class="avatar-preview" :src="form.avatar || '/static/logo.png'" mode="aspectFill"></image>
					<text class="avatar-hint">点击更换头像（使用DiceBear随机生成）</text>
				</view>
				<button class="random-avatar-btn" @click="randomAvatar">随机生成头像</button>
			</view>

			<view class="form-group">
				<text class="form-label">昵称</text>
				<input class="form-input" v-model="form.nickname" placeholder="输入新昵称" />
			</view>

			<view class="form-group">
				<text class="form-label">手机号</text>
				<input class="form-input" v-model="form.phone" type="number" maxlength="11" placeholder="输入手机号" />
			</view>

			<view class="form-group">
				<text class="form-label">邮箱</text>
				<input class="form-input" v-model="form.email" placeholder="输入邮箱" />
			</view>

			<button class="save-btn" @click="handleSave" :disabled="saving">
				{{ saving ? '保存中...' : '保存修改' }}
			</button>
		</view>
	</view>
</template>

<script>
import { updateProfile } from '@/common/api.js'
import { state, actions } from '@/common/store.js'

export default {
	data() {
		return {
			form: {
				nickname: '',
				avatar: '',
				phone: '',
				email: ''
			},
			saving: false
		}
	},
	onLoad() {
		const user = state.user || {}
		this.form.nickname = user.nickname || ''
		this.form.avatar = user.avatar || ''
		this.form.phone = user.phone || ''
		this.form.email = user.email || ''
	},
	methods: {
		randomAvatar() {
			const seed = Math.random().toString(36).substring(2, 10)
			this.form.avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`
		},
		async handleSave() {
			if (!state.user?.id) {
				uni.showToast({ title: '请先登录', icon: 'none' })
				return
			}
			this.saving = true
			try {
				await updateProfile(state.user.id, {
					nickname: this.form.nickname,
					avatar: this.form.avatar,
					phone: this.form.phone,
					email: this.form.email
				})
				// Update local state
				if (state.user) {
					state.user.nickname = this.form.nickname
					state.user.avatar = this.form.avatar
					state.user.phone = this.form.phone
					state.user.email = this.form.email
				}
				uni.showToast({ title: '保存成功', icon: 'success' })
				setTimeout(() => uni.navigateBack(), 1000)
			} catch (e) { /* ignore */ }
			finally { this.saving = false }
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); animation: fadeIn 0.3s ease-out; }
.form-wrap { padding: var(--space-md); }
.form-group { margin-bottom: 28rpx; }
.form-label { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); display: block; margin-bottom: 12rpx; }
.avatar-row { display: flex; align-items: center; margin-bottom: 16rpx; }
.avatar-preview { width: 100rpx; height: 100rpx; border-radius: var(--radius-round); margin-right: 20rpx; box-shadow: var(--shadow-sm); }
.avatar-hint { font-size: var(--fs-body); color: var(--text-hint); flex: 1; }
.random-avatar-btn {
	background: var(--color-primary-light); color: var(--color-primary); font-size: var(--fs-body);
	border-radius: var(--radius-pill); padding: 14rpx 0; border: none; width: 280rpx;
	font-weight: 600; transition: all var(--transition-fast);
}
.random-avatar-btn:active { transform: scale(0.96); }
.form-input {
	background: var(--bg-card); border-radius: var(--radius-md);
	padding: 22rpx var(--space-md); font-size: var(--fs-subtitle); width: 100%;
	box-sizing: border-box; border: 1rpx solid var(--border-light);
}
.save-btn {
	width: 100%; background: var(--color-primary-gradient); color: var(--text-inverse); font-size: var(--fs-heading);
	border-radius: var(--radius-md); padding: 24rpx 0; border: none; margin-top: 20rpx;
	font-weight: 600; box-shadow: var(--shadow-glow-primary);
	transition: all var(--transition-fast);
}
.save-btn:active { transform: scale(0.98); }
.save-btn[disabled] { background: var(--text-disabled); box-shadow: none; }
</style>
