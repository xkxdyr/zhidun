// API 请求封装 - 连接后端 FastAPI
// #ifdef H5
// H5 模式下通过 manifest.json 代理 /api 到后端，使用相对路径避免跨域
const BASE_URL = ''
// #endif
// #ifndef H5
// 原生 App/小程序模式下使用后端完整地址
const BASE_URL = 'http://47.107.129.82:2350'
// 注意：微信小程序体验版/正式版需要 HTTPS + 域名白名单（微信后台配置服务器域名）
// 目前 urlCheck:false 允许 HTTP 连接，如果微信升级限制需改成 HTTPS 域名
// #endif

// 全局 token 管理
let _token = ''
try {
	_token = uni.getStorageSync('token') || ''
} catch (e) {
	/* ignore */
}

export function setToken(token) {
	_token = token
	uni.setStorageSync('token', token)
}

export function getToken() {
	return _token
}

export function clearToken() {
	_token = ''
	uni.removeStorageSync('token')
}

function request(url, options = {}) {
	const {
		method = 'GET', data, header = {}, showLoading = false, loadingText = '加载中...'
	} = options

	if (showLoading) {
		uni.showLoading({
			title: loadingText,
			mask: true
		})
	}

	const headers = {
		'Content-Type': 'application/json',
		...header
	}
	if (_token) {
		headers['Authorization'] = `Bearer ${_token}`
	}

	return new Promise((resolve, reject) => {
		uni.request({
			url: BASE_URL + url,
			method,
			data,
			header: headers,
			timeout: 30000,
			success(res) {
				if (showLoading) uni.hideLoading()
				if (res.statusCode === 401) {
					clearToken()
					uni.reLaunch({
						url: '/pages/index/index'
					})
					reject(new Error('登录已过期'))
					return
				}
				if (res.statusCode >= 200 && res.statusCode < 300) {
					resolve(res.data)
				} else {
					const detail = res.data?.detail || '请求失败'
					uni.showToast({
						title: typeof detail === 'string' ? detail : '请求失败',
						icon: 'none'
					})
					reject(new Error(detail))
				}
			},
			fail(err) {
				if (showLoading) uni.hideLoading()
				uni.showToast({
					title: '网络异常，请稍后重试',
					icon: 'none'
				})
				reject(err)
			}
		})
	})
}

// Auth
export function login(username, password) {
	return request('/api/auth/login', {
		method: 'POST',
		data: {
			username,
			password
		},
		showLoading: true,
		loadingText: '登录中...'
	})
}

export function register(username, password, nickname = '', refCode = '') {
	return request('/api/auth/register', {
		method: 'POST',
		data: {
			username,
			password,
			nickname,
			ref_code: refCode
		},
		showLoading: true,
		loadingText: '注册中...'
	})
}

export function guestRegister(refCode = '') {
	const url = refCode ? `/api/auth/guest?ref_code=${refCode}` : '/api/auth/guest'
	return request(url, {
		method: 'POST',
		data: {},
		showLoading: true,
		loadingText: '进入中...'
	})
}

export function setPassword(password) {
	return request('/api/auth/set-password', {
		method: 'POST',
		data: {
			password
		}
	})
}

// User
export function getProfile(userId) {
	return request(`/api/user/profile/${userId}`)
}

export function updateProfile(userId, data) {
	return request(`/api/user/profile/${userId}`, {
		method: 'PUT',
		data
	})
}

export function getDashboard(userId) {
	return request(`/api/user/dashboard/${userId}`)
}

export function getBadges(userId) {
	return request(`/api/user/badges/${userId}`)
}

export function getAllBadges() {
	return request('/api/user/badges/all')
}

export function getPointsRecords(userId, page = 1, pageSize = 20) {
	return request(`/api/user/points/${userId}?page=${page}&page_size=${pageSize}`)
}

export function getLeaderboard(limit = 50) {
	return request(`/api/user/leaderboard?limit=${limit}`)
}

// Chat
export function sendChat(userId, message, sessionId = '', useAi = false, options = {}) {
	const {
		type = 'text', imageUrl = '', voiceUrl = '', voiceDuration = 0
	} = options
	return request(`/api/chat/${userId}`, {
		method: 'POST',
		data: {
			message,
			session_id: sessionId,
			type,
			use_ai: useAi,
			image_url: imageUrl,
			voice_url: voiceUrl,
			voice_duration: voiceDuration,
		}
	})
}

export function getChatSessions(userId, page = 1, pageSize = 20) {
	return request(`/api/chat/${userId}/sessions?page=${page}&page_size=${pageSize}`)
}

export function getChatSessionDetail(sessionId) {
	return request(`/api/chat/sessions/${sessionId}`)
}

// Knowledge
export function getFraudTypes() {
	return request('/api/knowledge/fraud-types')
}

export function getFraudTypeDetail(fraudId) {
	return request(`/api/knowledge/fraud-types/${fraudId}`)
}

export function getScenarios() {
	return request('/api/knowledge/scenarios')
}

export function getScenarioDetail(scenarioId) {
	return request(`/api/knowledge/scenarios/${scenarioId}`)
}

// Interaction
export function startScenario(scenarioId) {
	return request(`/api/scenario/start/${scenarioId}`, {
		method: 'POST'
	})
}

export function completeScenario(userId, scenarioId, points) {
	return request(`/api/scenario/complete/${userId}`, {
		method: 'POST',
		data: {
			scenario_id: scenarioId,
			points
		}
	})
}

export function recordKnowledgeView(userId, fraudTypeId) {
	return request(`/api/knowledge/view/${userId}`, {
		method: 'POST',
		data: {
			fraud_type_id: fraudTypeId
		}
	})
}

// Report
export function submitReport(userId, type, content, url = '', contact = '') {
	return request(`/api/report/${userId}`, {
		method: 'POST',
		data: {
			type,
			content,
			url,
			contact
		}
	})
}

// Shop
export function getPrizes(category = '') {
	const url = category ? `/api/shop/prizes?category=${category}` : '/api/shop/prizes'
	return request(url)
}

export function exchangePrize(prizeId) {
	return request('/api/shop/exchange', {
		method: 'POST',
		data: {
			prize_id: prizeId
		}
	})
}

export function getExchangeHistory(page = 1, pageSize = 10) {
	return request(`/api/shop/exchange-history?page=${page}&page_size=${pageSize}`)
}

// Invite
export function getInviteCode() {
	return request('/api/invite/my-code')
}

export function redeemInvite(refCode) {
	return request(`/api/invite/redeem?ref_code=${refCode}`, {
		method: 'POST'
	})
}

// Notifications
export function getNotifications(page = 1, pageSize = 20) {
	return request(`/api/notifications?page=${page}&page_size=${pageSize}`)
}

export function getUnreadCount() {
	return request('/api/notifications/unread-count')
}

export function markRead(notificationId) {
	return request(`/api/notifications/${notificationId}/read`, {
		method: 'PUT'
	})
}

export function markAllRead() {
	return request('/api/notifications/read-all', {
		method: 'PUT'
	})
}

// Detect
export function detectLink(url) {
	return request('/api/detect/link', {
		method: 'POST',
		data: {
			url,
			sandbox: true
		}
	})
}

export function detectContent(content) {
	return request('/api/detect/content', {
		method: 'POST',
		data: {
			content
		}
	})
}

export function detectImage(filePath) {
	// 图片检测 - 上传文件
	return new Promise((resolve, reject) => {
		uni.uploadFile({
			url: BASE_URL + '/api/detect/image',
			filePath: filePath,
			name: 'file',
			header: _token ? {
				'Authorization': `Bearer ${_token}`
			} : {},
			success(res) {
				try {
					const data = JSON.parse(res.data)
					if (res.statusCode === 401) {
						clearToken();
						uni.reLaunch({
							url: '/pages/index/index'
						});
						return
					}
					if (res.statusCode >= 200 && res.statusCode < 300) resolve(data)
					else {
						uni.showToast({
							title: data.detail || '检测失败',
							icon: 'none'
						});
						reject(new Error(data.detail || '检测失败'))
					}
				} catch (e) {
					reject(e)
				}
			},
			fail(err) {
				uni.showToast({
					title: '上传失败',
					icon: 'none'
				})
				reject(err)
			}
		})
	})
}

export function detectFile(filePath) {
	// 文件检测 - 上传文件
	return new Promise((resolve, reject) => {
		uni.uploadFile({
			url: BASE_URL + '/api/detect/file',
			filePath: filePath,
			name: 'file',
			header: _token ? {
				'Authorization': `Bearer ${_token}`
			} : {},
			success(res) {
				try {
					const data = JSON.parse(res.data)
					if (res.statusCode === 401) {
						clearToken();
						uni.reLaunch({
							url: '/pages/index/index'
						});
						return
					}
					if (res.statusCode >= 200 && res.statusCode < 300) resolve(data)
					else {
						uni.showToast({
							title: data.detail || '检测失败',
							icon: 'none'
						});
						reject(new Error(data.detail || '检测失败'))
					}
				} catch (e) {
					reject(e)
				}
			},
			fail(err) {
				uni.showToast({
					title: '上传失败',
					icon: 'none'
				})
				reject(err)
			}
		})
	})
}

// File upload for chat (image/voice)
export function uploadChatFile(userId, filePath, fileType = 'image') {
	return new Promise((resolve, reject) => {
		uni.uploadFile({
			url: BASE_URL + `/api/chat/upload/${userId}`,
			filePath: filePath,
			name: 'file',
			formData: {
				type: fileType
			},
			header: _token ? {
				'Authorization': `Bearer ${_token}`
			} : {},
			success(res) {
				try {
					const data = JSON.parse(res.data)
					if (res.statusCode === 401) {
						clearToken();
						uni.reLaunch({
							url: '/pages/index/index'
						});
						return
					}
					if (res.statusCode >= 200 && res.statusCode < 300) {
						// 将相对路径 URL 转为绝对路径（微信小程序播放音频需要完整 URL）
						if (data.data && data.data.url && data.data.url.startsWith('/')) {
							data.data.url = BASE_URL + data.data.url
						}
						resolve(data)
					}
					else {
						uni.showToast({
							title: data.detail || '上传失败',
							icon: 'none'
						});
						reject(new Error(data.detail || '上传失败'))
					}
				} catch (e) {
					reject(e)
				}
			},
			fail(err) {
				uni.showToast({
					title: '上传失败',
					icon: 'none'
				})
				reject(err)
			}
		})
	})
}

// ArrayBuffer → 字符串（兼容无 TextDecoder 的环境，如低版本微信小程序）
function _arrayBufferToStr(buffer) {
	if (!buffer) return ''
	if (typeof TextDecoder !== 'undefined') {
		return new TextDecoder().decode(buffer)
	}
	// 手动转换 fallback
	const bytes = new Uint8Array(buffer)
	let result = ''
	for (let i = 0; i < bytes.length; i++) {
		result += String.fromCharCode(bytes[i])
	}
	return result
}

// SSE streaming chat (uni-app 跨平台兼容)
export function streamChat(userId, message, sessionId, options = {}) {
	const {
		onChunk,
		onDone,
		onError,
		useAi = false,
		type = 'text',
		imageUrl = '',
		voiceUrl = '',
		voiceDuration = 0
	} = options
	let fullText = ''
	let lastProcessed = 0
	let _done = false // 防止 success + onChunkReceived 重复触发 done

	const finishDone = (data) => {
		if (_done) return
		_done = true
		if (typeof onDone === 'function') onDone(data)
	}
	const finishError = (err) => {
		if (_done) return
		_done = true
		if (typeof onError === 'function') onError(err)
	}

	const processChunkText = (chunkStr) => {
		if (!chunkStr) return
		fullText += chunkStr
		const newContent = fullText.substring(lastProcessed)
		const events = newContent.split('\n\n')
		for (const evt of events) {
			if (!evt.trim()) continue
			const lines = evt.split('\n')
			let currentEvent = ''
			for (const line of lines) {
				if (line.startsWith('event: ')) {
					currentEvent = line.slice(7).trim()
				} else if (line.startsWith('data: ')) {
					try {
						const parsed = JSON.parse(line.slice(6))
						switch (currentEvent) {
							case 'session':
								if (typeof onChunk === 'function') onChunk({
									__session: parsed.session_id
								})
								break
							case 'chunk':
								if (typeof onChunk === 'function') onChunk(parsed.text || '')
								break
							case 'done':
								finishDone(parsed)
								break
							case 'error':
								finishError(new Error(parsed.message || '未知错误'))
								break
						}
					} catch (e) {
						/* ignore */
					}
				}
			}
			lastProcessed += evt.length + 2
		}
	}

	const headers = {
		'Content-Type': 'application/json',
		...(_token ? {
			'Authorization': `Bearer ${_token}`
		} : {}),
	}

	// #ifdef H5
	// H5 环境：启用流式传输以支持逐字显示
	const task = uni.request({
		url: BASE_URL + `/api/chat/stream/${userId}`,
		method: 'POST',
		data: {
			message,
			session_id: sessionId || '',
			type,
			use_ai: useAi,
			image_url: imageUrl,
			voice_url: voiceUrl,
			voice_duration: voiceDuration
		},
		header: headers,
		enableChunked: true,
		responseType: 'text',
		timeout: 120000,
		success(res) {
			// H5 的 onChunkReceived 已处理；success 作兜底
			if (_done) return
			try {
				const text = typeof res.data === 'string' ? res.data : ''
				if (text) processChunkText(text)
				// 如果 processChunkText 没有触发 done（服务端提前关闭连接），手动结束
				if (!_done && typeof onDone === 'function') {
					finishDone({
						text: '',
						risk_level: 'none'
					})
				}
			} catch (e) {
				finishError(e)
			}
		},
		fail(err) {
			finishError(err)
		}
	})

	if (typeof task.onChunkReceived === 'function') {
		task.onChunkReceived((res) => {
			try {
				const chunk = typeof res.data === 'string' ? res.data : (res.data instanceof ArrayBuffer ?
					_arrayBufferToStr(res.data) : '')
				processChunkText(chunk)
			} catch (e) {
				/* ignore */
			}
		})
	}
	// #endif

	// #ifndef H5
	// 非 H5（微信小程序 / App）：接收完整 SSE 响应，模拟流式逐字显示
	const task = uni.request({
		url: BASE_URL + `/api/chat/stream/${userId}`,
		method: 'POST',
		data: {
			message,
			session_id: sessionId || '',
			type,
			use_ai: useAi,
			image_url: imageUrl,
			voice_url: voiceUrl,
			voice_duration: voiceDuration
		},
		header: headers,
		responseType: 'text',
		timeout: 120000,
		success(res) {
			if (_done) return
			try {
				const text = typeof res.data === 'string' ? res.data : ''
				if (!text) {
					if (!_done) finishDone({
						text: '',
						risk_level: 'none'
					})
					return
				}
				// 预解析所有 SSE 事件
				const segments = text.split('\n\n')
				const events = []
				for (const seg of segments) {
					if (!seg.trim()) continue
					const lines = seg.split('\n')
					let evtType = ''
					for (const line of lines) {
						if (line.startsWith('event: ')) {
							evtType = line.slice(7).trim()
						} else if (line.startsWith('data: ')) {
							try {
								events.push({
									type: evtType,
									data: JSON.parse(line.slice(6))
								})
							} catch (e) {
								/* ignore */
							}
						}
					}
				}
				if (events.length === 0) {
					if (!_done) finishDone({
						text: '',
						risk_level: 'none'
					})
					return
				}
				// 模拟流式输出：逐个事件延迟发送（~30ms 间隔）
				let idx = 0
				const emitNext = () => {
					if (_done) return
					if (idx >= events.length) {
						if (!_done) finishDone({
							text: '',
							risk_level: 'none'
						})
						return
					}
					const item = events[idx++]
					switch (item.type) {
						case 'session':
							if (typeof onChunk === 'function') onChunk({
								__session: item.data.session_id
							})
							break
						case 'chunk':
							if (typeof onChunk === 'function') onChunk(item.data.text || '')
							break
						case 'done':
							finishDone(item.data)
							return
						case 'error':
							finishError(new Error(item.data.message || '未知错误'))
							return
					}
					setTimeout(emitNext, 30)
				}
				emitNext()
			} catch (e) {
				finishError(e)
			}
		},
		fail(err) {
			finishError(err)
		}
	})
	// #endif

	return {
		abort: () => {
			if (task && typeof task.abort === 'function') task.abort()
		}
	}
}

// Campus
export function searchCampuses(q = '', limit = 20) {
	return request(`/api/campus/search?q=${encodeURIComponent(q)}&limit=${limit}`)
}

export function getMyCampus() {
	return request('/api/campus/my-campus')
}

export function joinCampus(campusId) {
	return request(`/api/campus/join/${campusId}`, {
		method: 'POST'
	})
}

export function leaveCampus() {
	return request('/api/campus/leave', {
		method: 'POST'
	})
}

export function getCampusLeaderboard(campusId, limit = 50) {
	return request(`/api/campus/${campusId}/leaderboard?limit=${limit}`)
}

// Checkin
export function checkIn() {
	return request('/api/auth/checkin', {
		method: 'POST'
	})
}

export function getCheckinStatus() {
	return request('/api/auth/checkin/status')
}

// ==================== 跨平台文件工具 ====================

// 将本地文件路径转为 base64 data URL（uni-app 跨平台兼容）
export function fileToBase64(filePath) {
	return new Promise((resolve, reject) => {
		// #ifdef H5
		// H5 端：用 fetch + blob 方式
		fetch(filePath)
			.then(res => res.blob())
			.then(blob => {
				const reader = new FileReader()
				reader.onloadend = () => resolve(reader.result)
				reader.onerror = reject
				reader.readAsDataURL(blob)
			})
			.catch(reject)
		// #endif
		// #ifndef H5
		// 原生 App/小程序：用文件系统 API
		const fs = uni.getFileSystemManager()
		try {
			fs.readFile({
				filePath: filePath,
				encoding: 'base64',
				success(res) {
					// 推断 mime 类型
					let mime = 'application/octet-stream'
					const ext = (filePath.split('.').pop() || '').toLowerCase()
					const mimeMap = {
						jpg: 'image/jpeg',
						jpeg: 'image/jpeg',
						png: 'image/png',
						gif: 'image/gif',
						webp: 'image/webp',
						bmp: 'image/bmp',
						mp3: 'audio/mpeg',
						wav: 'audio/wav',
						ogg: 'audio/ogg',
						m4a: 'audio/mp4',
						aac: 'audio/aac',
						amr: 'audio/amr',
						webm: 'audio/webm',
					}
					mime = mimeMap[ext] || mime
					resolve(`data:${mime};base64,${res.data}`)
				},
				fail(err) {
					reject(err)
				}
			})
		} catch (e) {
			reject(e)
		}
		// #endif
	})
}

// 压缩图片（uni-app 跨平台兼容）
export function compressImage(filePath, maxSize = 1920, quality = 75) {
	return new Promise((resolve, reject) => {
		// #ifdef H5
		// H5 端：用 canvas 压缩
		const img = new Image()
		img.onload = () => {
			let {
				width,
				height
			} = img
			if (width > maxSize || height > maxSize) {
				const ratio = Math.min(maxSize / width, maxSize / height)
				width = Math.round(width * ratio)
				height = Math.round(height * ratio)
			}
			const canvas = document.createElement('canvas')
			canvas.width = width
			canvas.height = height
			const ctx = canvas.getContext('2d')
			if (!ctx) {
				resolve(filePath);
				return
			}
			ctx.drawImage(img, 0, 0, width, height)
			canvas.toBlob(
				(blob) => {
					if (!blob) {
						resolve(filePath);
						return
					}
					const reader = new FileReader()
					reader.onloadend = () => resolve(reader.result)
					reader.onerror = () => resolve(filePath)
					reader.readAsDataURL(blob)
				},
				'image/jpeg',
				quality / 100
			)
		}
		img.onerror = () => resolve(filePath)
		img.src = filePath
		// #endif
		// #ifndef H5
		// 原生端：用 uni.compressImage
		uni.compressImage({
			src: filePath,
			quality: quality,
			success(res) {
				// 压缩后再转 base64
				fileToBase64(res.tempFilePath).then(resolve).catch(() => resolve(filePath))
			},
			fail() {
				// 压缩失败，直接返回原始路径的 base64
				fileToBase64(filePath).then(resolve).catch(reject)
			}
		})
		// #endif
	})
}