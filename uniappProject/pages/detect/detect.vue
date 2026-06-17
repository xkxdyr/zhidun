<template>
	<view class="container">
		<view class="header">
			<text class="header-title">风险检测</text>
			<text class="header-sub">全面检测各类安全风险</text>
		</view>

		<!-- Tabs -->
		<view class="tab-bar">
			<view v-for="tab in tabs" :key="tab.key"
				:class="['tab-item',{active:activeTab===tab.key}]"
				@click="switchTab(tab.key)">
				<text class="tab-icon">{{ tab.icon }}</text>
				<text class="tab-label">{{ tab.label }}</text>
			</view>
		</view>

		<!-- Link detect -->
		<view class="tab-body" v-if="activeTab==='link'">
			<view class="section">
				<view class="input-row">
					<input class="detect-input" v-model="linkUrl" placeholder="粘贴可疑链接..." />
					<button class="detect-btn" @click="handleLinkDetect" :disabled="linkChecking">
						{{ linkChecking?'检测中':'检测' }}
					</button>
				</view>
				<!-- Link result -->
				<view class="result-card" v-if="linkResult" :class="'risk-'+linkResult.risk_level">
					<view class="result-header">
						<text class="result-level">{{ riskLabel(linkResult.risk_level) }}</text>
						<text class="result-score">风险分数: {{ linkResult.risk_score }}/100</text>
					</view>
					<view class="result-reasons" v-if="linkResult.reasons && linkResult.reasons.length">
						<text v-for="(r,i) in linkResult.reasons" :key="i" class="reason-item">• {{ r }}</text>
					</view>
					<!-- Sandbox report -->
					<view class="sandbox-report" v-if="linkResult.sandbox">
						<text class="sandbox-title">🏖️ 沙箱访问报告</text>
						<view class="sb-row">
							<text class="sb-label">访问状态</text>
							<text class="sb-value">{{ getAccessStatus(linkResult.sandbox) }}</text>
						</view>
						<view class="sb-row" v-if="linkResult.sandbox.status_code">
							<text class="sb-label">HTTP状态码</text>
							<text class="sb-value">{{ linkResult.sandbox.status_code }}</text>
						</view>
						<view class="sb-row" v-if="linkResult.sandbox.response_time_ms">
							<text class="sb-label">响应时间</text>
							<text class="sb-value">{{ linkResult.sandbox.response_time_ms }}ms</text>
						</view>
						<view class="sb-row" v-if="linkResult.sandbox.redirect_count > 0">
							<text class="sb-label">重定向次数</text>
							<text class="sb-value">{{ linkResult.sandbox.redirect_count }}次</text>
						</view>
						<view class="sb-row" v-if="linkResult.sandbox.page_title">
							<text class="sb-label">页面标题</text>
							<text class="sb-value">{{ linkResult.sandbox.page_title }}</text>
						</view>
					</view>
					<view class="result-suggestions" v-if="linkResult.suggestions && linkResult.suggestions.length">
						<text class="sug-title">🛡️ 建议</text>
						<text v-for="(s,i) in linkResult.suggestions" :key="i" class="sug-item">{{ s }}</text>
					</view>
				</view>
			</view>
		</view>

		<!-- Content detect -->
		<view class="tab-body" v-if="activeTab==='content'">
			<view class="section">
				<textarea class="detect-textarea" v-model="contentText" placeholder="粘贴可疑文本内容..." :maxlength="2000" />
				<button class="detect-btn-full" @click="handleContentDetect" :disabled="contentChecking">
					{{ contentChecking?'检测中...':'开始检测' }}
				</button>
				<view class="result-card" v-if="contentResult" :class="'risk-'+contentResult.risk_level">
					<view class="result-header">
						<text class="result-level">{{ riskLabel(contentResult.risk_level) }}</text>
						<text class="result-score">风险分数: {{ contentResult.risk_score }}/100</text>
					</view>
					<view class="result-keywords" v-if="contentResult.matched_keywords && contentResult.matched_keywords.length">
						<text class="kw-label">匹配关键词：</text>
						<text class="kw-item" v-for="(k,i) in contentResult.matched_keywords" :key="i">{{ k }}</text>
					</view>
					<view class="result-fraud" v-if="contentResult.fraud_types && contentResult.fraud_types.length">
						<text class="kw-label">识别的诈骗类型：</text>
						<text class="kw-item fraud" v-for="(f,i) in contentResult.fraud_types" :key="i">{{ f }}</text>
					</view>
				</view>
			</view>
		</view>

		<!-- Image detect -->
		<view class="tab-body" v-if="activeTab==='image'">
			<view class="section">
				<view class="upload-area" @click="pickImage">
					<view v-if="imagePath" class="upload-preview-wrap">
						<image :src="imagePath" mode="aspectFit" class="upload-preview"></image>
						<text class="upload-change">点击更换图片</text>
					</view>
					<view v-else class="upload-placeholder">
						<text class="up-icon">📷</text>
						<text class="up-text">点击选择图片</text>
						<text class="up-sub">支持 jpg/png/bmp/gif/webp</text>
					</view>
				</view>
				<button class="detect-btn-full" v-if="imagePath" @click="handleImageDetect" :disabled="imageChecking">
					{{ imageChecking?'检测中...':'开始检测' }}
				</button>
				<view class="result-card" v-if="imageResult" :class="'risk-'+imageResult.risk_level">
					<view class="result-header">
						<text class="result-level">{{ riskLabel(imageResult.risk_level) }}</text>
						<text class="result-score">风险分数: {{ imageResult.risk_score }}/100</text>
					</view>
					<view class="result-keywords" v-if="imageResult.extracted_text">
						<text class="kw-label">OCR提取文本：</text>
						<text class="ocr-text">{{ imageResult.extracted_text }}</text>
					</view>
					<view class="result-keywords" v-if="imageResult.matched_keywords && imageResult.matched_keywords.length">
						<text class="kw-label">命中关键词：</text>
						<text class="kw-item" v-for="(k,i) in imageResult.matched_keywords" :key="i">{{ k }}</text>
					</view>
				</view>
			</view>
		</view>

		<!-- File detect -->
		<view class="tab-body" v-if="activeTab==='file'">
			<view class="section">
				<view class="upload-area" @click="pickFile">
					<view v-if="filePath" class="upload-file-info">
						<text class="uf-icon">📄</text>
						<text class="uf-name">{{ fileName }}</text>
						<text class="upload-change">点击更换文件</text>
					</view>
					<view v-else class="upload-placeholder">
						<text class="up-icon">📄</text>
						<text class="up-text">点击选择文件</text>
						<text class="up-sub">支持 txt/pdf/doc/docx/log/md</text>
					</view>
				</view>
				<button class="detect-btn-full" v-if="filePath" @click="handleFileDetect" :disabled="fileChecking">
					{{ fileChecking?'检测中...':'开始检测' }}
				</button>
				<view class="result-card" v-if="fileResult" :class="'risk-'+fileResult.risk_level">
					<view class="result-header">
						<text class="result-level">{{ riskLabel(fileResult.risk_level) }}</text>
						<text class="result-score">风险分数: {{ fileResult.risk_score }}/100</text>
					</view>
					<view class="result-keywords" v-if="fileResult.extracted_text">
						<text class="kw-label">提取文本：</text>
						<text class="ocr-text">{{ fileResult.extracted_text }}</text>
					</view>
					<view class="result-keywords" v-if="fileResult.matched_keywords && fileResult.matched_keywords.length">
						<text class="kw-label">命中关键词：</text>
						<text class="kw-item" v-for="(k,i) in fileResult.matched_keywords" :key="i">{{ k }}</text>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
import { detectLink, detectContent, detectImage, detectFile } from '@/common/api.js'

export default {
	data() {
		return {
			activeTab: 'link',
			tabs: [
				{ key: 'link', label: '链接', icon: '🔗' },
				{ key: 'content', label: '内容', icon: '📝' },
				{ key: 'image', label: '图片', icon: '📷' },
				{ key: 'file', label: '文件', icon: '📄' }
			],
			// Link
			linkUrl: '', linkChecking: false, linkResult: null,
			// Content
			contentText: '', contentChecking: false, contentResult: null,
			// Image
			imagePath: '', imageChecking: false, imageResult: null,
			// File
			filePath: '', fileName: '', fileChecking: false, fileResult: null
		}
	},
	methods: {
		switchTab(key) { this.activeTab = key },
		async handleLinkDetect() {
			const url = this.linkUrl.trim()
			if (!url) { uni.showToast({ title: '请输入链接', icon: 'none' }); return }
			this.linkChecking = true
			try { const res = await detectLink(url); this.linkResult = res.data } catch (e) { /* ignore */ }
			finally { this.linkChecking = false }
		},
		async handleContentDetect() {
			const text = this.contentText.trim()
			if (!text) { uni.showToast({ title: '请输入内容', icon: 'none' }); return }
			this.contentChecking = true
			try { const res = await detectContent(text); this.contentResult = res.data } catch (e) { /* ignore */ }
			finally { this.contentChecking = false }
		},
		pickImage() {
			uni.chooseImage({
				count: 1, sizeType: ['compressed'],
				sourceType: ['album', 'camera'],
				success: (res) => { this.imagePath = res.tempFilePaths[0]; this.imageResult = null }
			})
		},
		async handleImageDetect() {
			if (!this.imagePath) { uni.showToast({ title: '请选择图片', icon: 'none' }); return }
			this.imageChecking = true
			try { const res = await detectImage(this.imagePath); this.imageResult = res.data } catch (e) { /* ignore */ }
			finally { this.imageChecking = false }
		},
		pickFile() {
			// #ifdef H5
			uni.showToast({ title: 'H5暂不支持本地文件上传', icon: 'none' })
			return
			// #endif
			// #ifdef MP-WEIXIN
			try {
				const wxApi = (typeof wx !== 'undefined') ? wx : null
				if (!wxApi || typeof wxApi.chooseMessageFile !== 'function') {
					console.error('wx.chooseMessageFile 不可用')
					uni.showToast({ title: '当前环境不支持选择文件', icon: 'none' })
					return
				}
				wxApi.chooseMessageFile({
					count: 1,
					type: 'all',
					success: (res) => {
						if (res.tempFiles && res.tempFiles.length > 0) {
							const f = res.tempFiles[0]
							const ext = (f.name || '').split('.').pop().toLowerCase()
							const allowed = ['txt', 'pdf', 'doc', 'docx', 'log', 'md']
							if (allowed.includes(ext)) {
								this.filePath = f.path
								this.fileName = f.name
								this.fileResult = null
							} else {
								uni.showToast({ title: '不支持该文件格式：.' + ext, icon: 'none' })
							}
						}
					},
					fail: (err) => {
						console.error('chooseMessageFile 失败:', JSON.stringify(err))
						uni.showToast({ title: '选择文件失败，请重试', icon: 'none' })
					}
				})
			} catch (e) {
				console.error('pickFile 异常:', e)
				uni.showToast({ title: '文件选择异常，请重试', icon: 'none' })
			}
			// #endif
			// #ifndef MP-WEIXIN
			uni.chooseFile({
				count: 1, extension: ['txt', 'pdf', 'doc', 'docx', 'log', 'md'],
				success: (res) => {
					if (res.tempFiles.length > 0) {
						this.filePath = res.tempFiles[0].path
						this.fileName = res.tempFiles[0].name
						this.fileResult = null
					}
				},
				fail: (err) => {
					console.error('chooseFile 失败:', JSON.stringify(err))
					uni.showToast({ title: '选择文件失败，请重试', icon: 'none' })
				}
			})
			// #endif
		},
		async handleFileDetect() {
			if (!this.filePath) { uni.showToast({ title: '请选择文件', icon: 'none' }); return }
			this.fileChecking = true
			try { const res = await detectFile(this.filePath); this.fileResult = res.data } catch (e) { /* ignore */ }
			finally { this.fileChecking = false }
		},
		riskLabel(level) {
			const l = { dangerous:'🚨 高危', critical:'🚨 严重', high:'⚠️ 高风险', suspicious:'⚠️ 可疑', medium:'ℹ️ 中风险', safe:'✅ 安全' }
			return l[level] || '未知'
		},
		getAccessStatus(sandbox) {
			if (sandbox.error) return '❌ ' + sandbox.error
			return sandbox.accessible ? '✅ 成功访问' : '❌ 不可访问'
		}
	}
}
</script>

<style scoped>
.container { min-height: 100vh; background: var(--bg-page); padding-bottom: 40rpx; animation: fadeIn 0.3s ease-out; }
.header {
	background: linear-gradient(135deg, #EF4444 0%, #DC2626 50%, #B91C1C 100%);
	padding: 50rpx 30rpx 30rpx; text-align: center;
	position: relative; overflow: hidden;
}
.header::before {
	content: ''; position: absolute; top: -25%; right: -15%;
	width: 280rpx; height: 280rpx; background: rgba(255,255,255,0.06);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out infinite;
}
.header::after {
	content: ''; position: absolute; bottom: -15%; left: -10%;
	width: 180rpx; height: 180rpx; background: rgba(255,255,255,0.04);
	border-radius: var(--radius-round); animation: hFloat 8s ease-in-out 3s infinite;
}
.header-title { color: var(--text-inverse); font-size: var(--fs-title); font-weight: 700; }
.header-sub { color: rgba(255,255,255,0.7); font-size: var(--fs-body); display: block; margin-top: 6rpx; }

/* Tabs */
.tab-bar {
	display: flex; margin: 20rpx var(--space-md); background: var(--bg-card);
	border-radius: var(--radius-xl); padding: 8rpx; box-shadow: var(--shadow-sm); border: 1rpx solid var(--border-light);
}
.tab-item {
	flex: 1; text-align: center; padding: 16rpx 0; border-radius: var(--radius-md);
	transition: all 0.2s ease;
}
.tab-item.active { background: linear-gradient(135deg, #EF4444, #DC2626); }
.tab-icon { font-size: var(--fs-heading); display: block; margin-bottom: 4rpx; }
.tab-label { font-size: var(--fs-caption); color: var(--text-secondary); display: block; }
.tab-item.active .tab-icon,.tab-item.active .tab-label { color: var(--text-inverse); }

/* Sections */
.section { padding: 0 var(--space-md); margin-bottom: 20rpx; }
.input-row { display: flex; gap: 12rpx; }
.detect-input {
	flex: 1; background: var(--bg-card); border-radius: var(--radius-md);
	padding: 22rpx var(--space-md); font-size: var(--fs-subtitle);
	border: 1rpx solid var(--border-light);
}
.detect-btn {
	background: linear-gradient(135deg, #EF4444, #DC2626); color: var(--text-inverse); font-size: var(--fs-body);
	border-radius: var(--radius-md); padding: 22rpx 24rpx; border: none;
	font-weight: 600; box-shadow: 0 4rpx 12rpx rgba(239,68,68,0.25);
	transition: all var(--transition-fast);
}
.detect-btn:active { transform: scale(0.96); }
.detect-btn[disabled] { background: var(--border-medium); color: var(--text-hint); box-shadow: none; }
.detect-textarea {
	width: 100%; min-height: 200rpx; background: var(--bg-card);
	border-radius: var(--radius-md); padding: 20rpx var(--space-md); font-size: var(--fs-subtitle);
	margin-bottom: 16rpx; box-sizing: border-box; border: 1rpx solid var(--border-light);
}
.detect-btn-full {
	width: 100%; background: linear-gradient(135deg, #EF4444, #DC2626); color: var(--text-inverse); font-size: var(--fs-subtitle);
	border-radius: var(--radius-md); padding: 22rpx 0; border: none;
	font-weight: 600; box-shadow: 0 4rpx 14rpx rgba(239,68,68,0.25);
	transition: all var(--transition-fast);
}
.detect-btn-full:active { transform: scale(0.98); }
.detect-btn-full[disabled] { background: var(--border-medium); color: var(--text-hint); box-shadow: none; }

/* Upload area */
.upload-area {
	background: var(--bg-card); border: 2rpx dashed var(--border-medium); border-radius: var(--radius-xl);
	padding: 50rpx 20rpx; text-align: center; margin-bottom: 16rpx;
	transition: border-color var(--transition-fast);
}
.upload-area:active { border-color: var(--color-danger); }
.upload-placeholder { }
.up-icon { font-size: 64rpx; display: block; margin-bottom: 12rpx; }
.up-text { font-size: var(--fs-subtitle); color: var(--text-primary); display: block; }
.up-sub { font-size: var(--fs-caption); color: var(--text-hint); display: block; margin-top: 8rpx; }
.upload-preview-wrap { position: relative; }
.upload-preview { width: 260rpx; height: 260rpx; border-radius: var(--radius-md); }
.upload-change {
	display: block; font-size: var(--fs-caption); color: var(--color-danger); margin-top: 10rpx;
}
.upload-file-info { }
.uf-icon { font-size: 64rpx; display: block; margin-bottom: 12rpx; }
.uf-name { font-size: var(--fs-subtitle); color: var(--text-primary); display: block; word-break: break-all; }

/* Results */
.result-card { margin-top: 20rpx; border-radius: var(--radius-xl); padding: var(--space-md); animation: fadeInScale 0.3s ease-out; }
.result-card.risk-dangerous,.result-card.risk-critical { background: var(--risk-critical-bg); border: 2rpx solid var(--risk-critical); }
.result-card.risk-suspicious,.result-card.risk-high { background: var(--risk-high-bg); border: 2rpx solid var(--risk-high); }
.result-card.risk-medium { background: var(--risk-medium-bg); border: 2rpx solid var(--risk-medium); }
.result-card.risk-safe { background: var(--risk-low-bg); border: 2rpx solid var(--risk-low); }
.result-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12rpx; }
.result-level { font-size: var(--fs-subtitle); font-weight: 700; }
.result-score { font-size: var(--fs-body); color: var(--text-secondary); }
.reason-item { font-size: var(--fs-body); color: var(--text-secondary); line-height: 1.8; display: block; }

/* Sandbox report */
.sandbox-report {
	margin-top: 16rpx; padding: 16rpx; background: var(--bg-input);
	border-radius: var(--radius-md);
}
.sandbox-title { font-size: var(--fs-body); font-weight: 700; color: var(--text-primary); display: block; margin-bottom: 10rpx; }
.sb-row { display: flex; justify-content: space-between; padding: 6rpx 0; }
.sb-label { font-size: var(--fs-caption); color: var(--text-hint); }
.sb-value { font-size: var(--fs-caption); color: var(--text-primary); font-weight: 700; }

.sug-title { font-size: var(--fs-body); font-weight: 700; color: var(--text-primary); display: block; margin-top: 16rpx; margin-bottom: 8rpx; }
.sug-item { font-size: var(--fs-body); color: var(--text-secondary); line-height: 1.8; display: block; padding-left: 16rpx; }
.result-keywords { margin-top: 12rpx; }
.kw-label { font-size: var(--fs-body); color: var(--text-secondary); display: block; margin-bottom: 8rpx; }
.kw-item {
	display: inline-block; background: var(--color-danger-light);
	color: var(--color-danger); font-size: var(--fs-caption); padding: 6rpx 16rpx;
	border-radius: var(--radius-pill); margin: 4rpx 8rpx 4rpx 0; font-weight: 500;
}
.kw-item.fraud { background: var(--color-primary-light); color: var(--color-primary); }
.ocr-text {
	font-size: var(--fs-body); color: var(--text-secondary); line-height: 1.6; display: block;
	background: var(--bg-input); padding: 12rpx 16rpx; border-radius: var(--radius-sm);
}
</style>
