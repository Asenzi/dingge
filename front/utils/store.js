// utils/store.js
// 本地存储：点播订单 + 歌曲订阅。后端接入后替换为接口 + 服务端持久化。
const auth = require('./auth')
const ordersKey = () => 'dingge_orders_' + (auth.session()?.user.id || 'guest')
const subsKey = () => 'dingge_subs_' + (auth.session()?.user.id || 'guest')

function getOrders() {
  return wx.getStorageSync(ordersKey()) || []
}

function addOrder(order) {
  const list = getOrders()
  list.unshift(order)
  wx.setStorageSync(ordersKey(), list)
  return order
}

function getOrder(id) {
  return getOrders().find(o => o.id === id) || null
}

function getSubs() {
  return wx.getStorageSync(subsKey()) || []
}

function isSub(singerId, songId) {
  return getSubs().some(s => s.singerId === singerId && s.songId === songId)
}

// 返回 true=已订阅，false=已取消
function toggleSub(singerId, songId, songTitle, singerName) {
  const list = getSubs()
  const idx = list.findIndex(s => s.singerId === singerId && s.songId === songId)
  if (idx >= 0) {
    list.splice(idx, 1)
    wx.setStorageSync(subsKey(), list)
    return false
  }
  list.unshift({ singerId, songId, songTitle, singerName, at: Date.now() })
  wx.setStorageSync(subsKey(), list)
  return true
}

module.exports = { getOrders, addOrder, getOrder, getSubs, isSub, toggleSub }
