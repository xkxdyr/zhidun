<template>
	<view class="container">
		<view class="loading-wrap" v-if="loading">
			<view class="loading-spinner"></view>
		</view>

		<view class="error-state" v-else-if="loadError">
			<text class="error-icon">😵</text>
			<text class="error-title">加载失败</text>
			<text class="error-sub">情景数据获取失败，请检查网络</text>
			<view class="error-retry" @click="retryLoad">重新加载</view>
		</view>

		<view v-else-if="scenario">
			<!-- Progress bar -->
			<view class="progress-wrap">
				<view class="progress-bar">
					<view class="progress-fill" :style="{ width: progressPercent + '%' }"></view>
				</view>
				<text class="progress-text">{{ currentStep + 1 }} / {{ steps.length }}</text>
			</view>

			<!-- Step content -->
			<view class="step-wrap" v-if="currentStepData">
				<!-- Narrator -->
				<view class="narrator-bubble">
					<text class="narrator-icon">📢</text>
					<text class="narrator-text">{{ currentStepData.narrative }}</text>
				</view>

				<!-- Scammer message -->
				<view class="scammer-bubble" v-if="currentStepData.scammer_message">
					<text class="scammer-label">骗子发来消息：</text>
					<text class="scammer-text">{{ currentStepData.scammer_message }}</text>
				</view>

				<!-- Question -->
				<view class="question-card">
					<text class="question-text">{{ currentStepData.question }}</text>
				</view>

				<!-- Choices -->
				<view class="choices-wrap">
					<view
						v-for="(c, i) in currentStepData.choices"
						:key="c.id"
						class="choice-btn"
						:class="{ selected: selectedChoice === i, correct: showResult && c.is_correct, wrong: showResult && selectedChoice === i && !c.is_correct }"
						@click="selectChoice(i)"
						:disabled="showResult"
					>
						<text class="choice-label">{{ labels[i] }}</text>
						<text class="choice-text">{{ c.text }}</text>
					</view>
				</view>

				<!-- Feedback -->
				<view class="feedback-card" v-if="showResult && currentChoice">
					<view :class="['feedback-header', currentChoice.is_correct ? 'correct' : 'wrong']">
						<text class="feedback-icon">{{ currentChoice.is_correct ? '✅' : '❌' }}</text>
						<text class="feedback-title">{{ currentChoice.is_correct ? '回答正确！' : '回答错误' }}</text>
					</view>
					<text class="feedback-text">{{ currentChoice.feedback }}</text>
					<text class="feedback-points" v-if="currentChoice.is_correct">+{{ currentChoice.points }} 积分</text>
				</view>

				<!-- Next button -->
				<button class="next-btn" v-if="showResult" @click="goNext">
					{{ currentStep + 1 < steps.length ? '下一题' : '完成模拟' }}
				</button>
			</view>

			<!-- Completed -->
			<view class="completed-wrap" v-if="completed">
				<text class="completed-emoji">🎉</text>
				<text class="completed-title">情景模拟完成！</text>
				<text class="completed-msg">{{ scenario.completion_message || '恭喜你完成了反诈情景模拟！' }}</text>
				<text class="completed-points">获得 {{ totalPoints }} 积分</text>
				<button class="done-btn" @click="goBack">返回列表</button>
			</view>
		</view>
	</view>
</template>

<script>
import { getScenarioDetail, startScenario, completeScenario } from '@/common/api.js'
import { state } from '@/common/store.js'

const labels = ['A', 'B', 'C', 'D', 'E', 'F']

export default {
	data() {
		return {
			loading: true,
			loadError: false,
			scenario: null,
			steps: [],
			currentStep: 0,
			selectedChoice: -1,
			showResult: false,
			completed: false,
			totalPoints: 0
		}
	},
	computed: {
		currentStepData() { return this.steps[this.currentStep] || null },
		currentChoice() {
			if (!this.currentStepData || this.selectedChoice === -1) return null
			return this.currentStepData.choices[this.selectedChoice] || null
		},
		progressPercent() {
			if (this.steps.length === 0) return 0
			return Math.round((this.currentStep / this.steps.length) * 100)
		},
		labels() { return labels }
	},
	async onLoad(options) {
		const id = options.id
		if (!id) { this.loading = false; this.loadError = true; return }
		try {
			const res = await getScenarioDetail(id)
			this.scenario = res.data || null
			if (this.scenario && this.scenario.steps) {
				this.steps = this.scenario.steps
			}
			if (state.user?.id) {
				try { await startScenario(id) } catch (e) { /* ignore */ }
			}
		} catch (e) {
			this.loadError = true
		}
		this.loading = false
	},
	methods: {
		retryLoad() {
			this.loadError = false
			this.loading = true
			const pages = getCurrentPages()
			const page = pages[pages.length - 1]
			this.$options.onLoad.call(this, page.options || {})
		},
		selectChoice(index) {
			if (this.showResult) return
			this.selectedChoice = index
			this.showResult = true
			if (this.currentChoice && this.currentChoice.is_correct) {
				this.totalPoints += this.currentChoice.points || 0
			}
		},
		async goNext() {
			if (this.currentStep + 1 < this.steps.length) {
				this.currentStep++
				this.selectedChoice = -1
				this.showResult = false
			} else {
				// Complete
				this.completed = true
				if (state.user?.id && this.scenario?.id) {
					try {
						await completeScenario(state.user.id, this.scenario.id, this.totalPoints)
					} catch (e) { /* ignore */ }
				}
			}
		},
		goBack() {
			uni.navigateBack()
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 40rpx; }
.loading-wrap { display: flex; justify-content: center; padding: 120rpx; }
.progress-wrap { padding: 24rpx 30rpx; background: var(--bg-card); }
.progress-bar { height: 12rpx; background: var(--bg-input); border-radius: 6rpx; overflow: hidden; }
.progress-fill { height: 100%; background: linear-gradient(90deg, var(--color-primary), var(--color-primary-dark)); border-radius: 6rpx; transition: width 0.3s; }
.progress-text { display: block; text-align: right; font-size: 24rpx; color: var(--text-hint); margin-top: 8rpx; }
.step-wrap { padding: 20rpx; }
.narrator-bubble {
	background: var(--color-primary-light); border-radius: 16rpx; padding: 20rpx 24rpx;
	margin-bottom: 16rpx; display: flex;
}
.narrator-icon { font-size: 36rpx; margin-right: 12rpx; }
.narrator-text { flex: 1; font-size: 28rpx; color: var(--text-title); line-height: 1.6; }
.scammer-bubble {
	background: var(--color-warning-light); border-radius: 16rpx; padding: 20rpx 24rpx;
	margin-bottom: 16rpx;
}
.scammer-label { font-size: 24rpx; color: var(--color-danger); display: block; margin-bottom: 8rpx; }
.scammer-text { font-size: 28rpx; color: var(--risk-high); line-height: 1.6; }
.question-card {
	background: var(--bg-card); border-radius: 16rpx; padding: 24rpx;
	margin-bottom: 20rpx; border-left: 6rpx solid var(--color-primary);
	box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.04);
}
.question-text { font-size: 30rpx; color: var(--text-title); font-weight: bold; line-height: 1.6; }
.choices-wrap { display: flex; flex-direction: column; gap: 12rpx; }
.choice-btn {
	background: var(--bg-card); border-radius: 12rpx; padding: 22rpx 24rpx;
	display: flex; border: 2rpx solid var(--border-light); align-items: center;
	transition: all 0.2s;
}
.choice-btn.selected { border-color: var(--color-primary); }
.choice-btn.correct { border-color: var(--color-success); background: var(--color-success-light); }
.choice-btn.wrong { border-color: var(--color-danger); background: var(--color-danger-light); }
.choice-label {
	width: 48rpx; height: 48rpx; border-radius: 50%;
	background: var(--bg-input); color: var(--text-secondary); font-size: 24rpx;
	display: flex; align-items: center; justify-content: center;
	margin-right: 16rpx; flex-shrink: 0;
}
.choice-btn.selected .choice-label { background: var(--color-primary); color: var(--text-inverse); }
.choice-text { flex: 1; font-size: 26rpx; color: var(--text-title); line-height: 1.5; }
.feedback-card {
	background: var(--bg-card); border-radius: 16rpx; padding: 24rpx;
	margin-top: 20rpx; box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.04);
}
.feedback-header {
	display: flex; align-items: center; margin-bottom: 12rpx;
}
.feedback-header.correct { color: var(--color-success); }
.feedback-header.wrong { color: var(--color-danger); }
.feedback-icon { font-size: 32rpx; margin-right: 10rpx; }
.feedback-title { font-size: 30rpx; font-weight: bold; }
.feedback-text { font-size: 26rpx; color: var(--text-secondary); line-height: 1.6; display: block; }
.feedback-points { font-size: 26rpx; color: var(--color-primary); font-weight: bold; display: block; margin-top: 12rpx; }
.next-btn {
	width: 100%; background: var(--color-primary); color: var(--text-inverse); font-size: 30rpx;
	border-radius: 12rpx; padding: 24rpx 0; margin-top: 24rpx; border: none;
}
.completed-wrap {
	text-align: center; padding: 80rpx 30rpx;
}
.completed-emoji { font-size: 100rpx; display: block; margin-bottom: 20rpx; }
.completed-title { font-size: 40rpx; font-weight: bold; color: var(--text-title); display: block; }
.completed-msg { font-size: 28rpx; color: var(--text-secondary); display: block; margin: 16rpx 0; }
.completed-points { font-size: 36rpx; color: var(--color-primary); font-weight: bold; display: block; margin: 20rpx 0; }
.done-btn {
	width: 400rpx; background: var(--color-primary); color: var(--text-inverse); font-size: 30rpx;
	border-radius: 40rpx; padding: 22rpx 0; margin: 30rpx auto 0; border: none;
}
</style>
