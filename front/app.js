const auth = require('./utils/auth')
App({
  onLaunch() { wx.removeStorageSync('dingge_login'); auth.session() },
  globalData: { userInfo: null }
})
