// 全局状态管理 (Vue 2)
import Vue from 'vue'

const state = Vue.observable({
  user: null,
  token: '',
  unreadCount: 0
})

let pollTimer = null
const POLL_INTERVAL = 30000 // 30秒轮询

const mutations = {
  setUser(user) {
    state.user = user
  },
  setToken(token) {
    state.token = token
  },
  setUnreadCount(count) {
    state.unreadCount = count
  },
  clearUser() {
    state.user = null
    state.token = ''
    state.unreadCount = 0
  }
}

const actions = {
  login(user, token) {
    mutations.setUser(user)
    mutations.setToken(token)
    startNotificationPolling()
    // 持久化用户数据到本地存储，确保重启后自动恢复登录
    try {
      uni.setStorageSync('user', JSON.stringify(user))
    } catch (e) { /* ignore */ }
  },
  logout() {
    stopNotificationPolling()
    mutations.clearUser()
    try {
      uni.removeStorageSync('token')
      uni.removeStorageSync('user')
    } catch (e) { /* ignore */ }
    uni.reLaunch({ url: '/pages/index/index' })
  },
  saveUser(user) {
    mutations.setUser(user)
    try {
      uni.setStorageSync('user', JSON.stringify(user))
    } catch (e) { /* ignore */ }
  },
  loadFromStorage() {
    try {
      const token = uni.getStorageSync('token')
      const user = uni.getStorageSync('user')
      if (token) {
        mutations.setToken(token)
        const { setToken } = require('./api.js')
        setToken(token)
        startNotificationPolling()
      }
      if (user) {
        try {
          mutations.setUser(JSON.parse(user))
        } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }
  }
}

/* ===== Notification polling ===== */
function startNotificationPolling() {
  if (pollTimer) return
  // 立即执行一次
  pollNotifications()
  // 定时轮询
  pollTimer = setInterval(pollNotifications, POLL_INTERVAL)
}

function stopNotificationPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function pollNotifications() {
  if (!state.token) return
  try {
    const { getUnreadCount } = require('./api.js')
    const res = await getUnreadCount()
    // ApiResponse: { success, message, data: { count } }
    if (res.data && typeof res.data.count === 'number') {
      mutations.setUnreadCount(res.data.count)
    }
  } catch (e) { /* ignore */ }
}

export { state, mutations, actions }
