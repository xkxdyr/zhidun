<template>
	<view class="container">
		<view class="header">
			<text class="header-title">📋 举报诈骗</text>
			<text class="header-sub">你的每一次举报都在守护他人的安全</text>
		</view>

		<view class="form-wrap">
			<view class="form-group">
				<text class="form-label">举报类型</text>
				<view class="type-grid">
					<view
						v-for="t in types"
						:key="t.value"
						:class="['type-item', { active: form.type === t.value }]"
						@click="form.type = t.value"
					>
						<text class="type-emoji">{{ t.emoji }}</text>
						<text class="type-name">{{ t.label }}</text>
					</view>
				</view>
			</view>

			<view class="form-group">
				<text class="form-label">举报内容</text>
				<textarea class="form-textarea" v-model="form.content" placeholder="请详细描述你遇到的诈骗信息..." :maxlength="2000" />
			</view>

			<view class="form-group">
				<text class="form-label">可疑链接（选填）</text>
				<input class="form-input" v-model="form.url" placeholder="粘贴可疑链接" />
			</view>

			<view class="form-group">
				<text class="form-label">联系方式（选填）</text>
				<input class="form-input" v-model="form.contact" placeholder="诈骗方的电话/微信等" />
			</view>

			<button class="submit-btn" @click="handleSubmit" :disabled="submitting">
				{{ submitting ? '提交中...' : '提交举报' }}
			</button>
		</view>
	</view>
</template>

<script>
import { submitReport } from '@/common/api.js'
import { state } from '@/common/store.js'

export default {
	data() {
		return {
			types: [
				{ label: '电话诈骗', value: 'phone_fraud', emoji: '📞' },
				{ label: '短信诈骗', value: 'sms_fraud', emoji: '💬' },
				{ label: '网络诈骗', value: 'online_fraud', emoji: '🌐' },
				{ label: '虚假投资', value: 'fake_invest', emoji: '📈' },
				{ label: '冒充公检法', value: 'impersonate', emoji: '👮' },
				{ label: '其他', value: 'other', emoji: '📋' }
			],
			form: { type: 'phone_fraud', content: '', url: '', contact: '' },
			submitting: false
		}
	},
	methods: {
		async handleSubmit() {
			if (!this.form.content.trim()) {
				uni.showToast({ title: '请填写举报内容', icon: 'none' })
				return
			}
			if (!state.user?.id) {
				uni.showToast({ title: '请先登录', icon: 'none' })
				return
			}
			this.submitting = true
			try {
				const res = await submitReport(
					state.user.id,
					this.form.type,
					this.form.content,
					this.form.url,
					this.form.contact
				)
				uni.showToast({ title: '举报提交成功！', icon: 'success' })
				if (res.data?.points_earned) {
					setTimeout(() => {
						uni.showToast({ title: `+${res.data.points_earned} 积分`, icon: 'none' })
					}, 1500)
				}
				setTimeout(() => uni.navigateBack(), 2000)
			} catch (e) { /* ignore */ }
			finally { this.submitting = false }
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 40rpx; animation: fadeIn 0.3s ease-out; }
.header {
	background: linear-gradient(135deg, #10B981 0%, #059669 50%, #047857 100%);
	padding: 50rpx 30rpx 30rpx; text-align: center;
	position: relative; overflow: hidden;
}
.header::before {
	content: ''; position: absolute; top: -25%; right: -10%;
	width: 240rpx; height: 240rpx; background: rgba(255,255,255,0.06);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out infinite;
}
.header::after {
	content: ''; position: absolute; bottom: -15%; left: -10%;
	width: 160rpx; height: 160rpx; background: rgba(255,255,255,0.04);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out 3s infinite;
}
.header-title { color: var(--text-inverse); font-size: var(--fs-title); font-weight: 700; }
.header-sub { color: rgba(255,255,255,0.7); font-size: var(--fs-body); display: block; margin-top: 6rpx; }
.form-wrap { padding: 20rpx var(--space-md); }
.form-group { margin-bottom: 28rpx; }
.form-label { font-size: var(--fs-subtitle); font-weight: 700; color: var(--text-primary); display: block; margin-bottom: 12rpx; }
.type-grid { display: flex; flex-wrap: wrap; gap: 12rpx; }
.type-item {
	width: calc(33.33% - 8rpx); background: var(--bg-card);
	border-radius: var(--radius-md); padding: 20rpx 12rpx; text-align: center;
	border: 2rpx solid transparent; transition: all var(--transition-fast);
}
.type-item.active { border-color: var(--color-success); background: var(--color-success-light); }
.type-emoji { font-size: var(--fs-title); display: block; margin-bottom: 6rpx; }
.type-name { font-size: var(--fs-body); color: var(--text-primary); }
.form-textarea {
	width: 100%; min-height: 240rpx; background: var(--bg-card);
	border-radius: var(--radius-md); padding: 20rpx var(--space-md); font-size: var(--fs-subtitle);
	box-sizing: border-box; border: 1rpx solid var(--border-light);
}
.form-input {
	background: var(--bg-card); border-radius: var(--radius-md);
	padding: 22rpx var(--space-md); font-size: var(--fs-subtitle); width: 100%;
	box-sizing: border-box; border: 1rpx solid var(--border-light);
}
.submit-btn {
	width: 100%; background: linear-gradient(135deg, #10B981, #059669); color: var(--text-inverse); font-size: var(--fs-heading);
	border-radius: var(--radius-md); padding: var(--space-md) 0; border: none; margin-top: var(--space-sm);
	font-weight: 600; box-shadow: 0 4rpx 14rpx rgba(16,185,129,0.25);
	transition: all var(--transition-fast);
}
.submit-btn:active { transform: scale(0.98); }
.submit-btn[disabled] { background: var(--text-disabled); box-shadow: none; }
</style>
