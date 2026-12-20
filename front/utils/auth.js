const { apiBaseUrl } = require('./config')
const KEY = 'dingge_session'
function clear() { wx.removeStorageSync(KEY); wx.removeStorageSync('dingge_login'); wx.removeStorageSync('dingge_active_role') }
function session() {
  const value = wx.getStorageSync(KEY)
  if (!value || !value.token || value.expiresAt <= Date.now()) { clear(); return null }
  return value
}
function request(path, method = 'GET', data, authenticated = true, headers = {}) {
  const current = authenticated ? session() : null
  if (authenticated && !current) return Promise.reject(new Error('请先登录'))
  return new Promise((resolve, reject) => wx.request({
    url: apiBaseUrl + path, method, data, timeout: 15000,
    header: { ...headers, 'content-type': 'application/json', ...(current ? { Authorization: 'Bearer ' + current.token } : {}) },
    success: response => {
      if (response.statusCode === 401 && current && wx.getStorageSync(KEY)?.token === current.token) clear()
      if (response.statusCode >= 200 && response.statusCode < 300) resolve(response.data)
      else reject(new Error(response.data && response.data.message || '请求失败，请稍后重试'))
    },
    fail: () => reject(new Error('无法连接服务，请检查网络后重试'))
  }))
}
async function login() {
  const { code } = await new Promise((resolve, reject) => wx.login({ success: resolve, fail: () => reject(new Error('微信登录失败，请重试')) }))
  if (!code) throw new Error('微信登录失败，请重试')
  const result = await request('/auth/wechat', 'POST', { code }, false)
  if (!result.token || !result.user || !result.expiresAt) throw new Error('登录响应异常，请重试')
  wx.setStorageSync(KEY, result)
  wx.removeStorageSync('dingge_login')
  return result.user
}
async function refresh() {
  const current = session()
  if (!current) return null
  const result = await request('/auth/me')
  if (session() && session().token === current.token) wx.setStorageSync(KEY, { ...current, user: result.user })
  return result.user
}
async function updateProfile(nickname) {
  const current = session()
  const result = await request('/auth/me', 'PATCH', { nickname })
  if (current && session() && session().token === current.token) wx.setStorageSync(KEY, { ...current, user: result.user })
  return result.user
}
async function logout() { await request('/auth/logout', 'POST'); clear() }
module.exports = { session, login, refresh, clear, logout, updateProfile, request }
