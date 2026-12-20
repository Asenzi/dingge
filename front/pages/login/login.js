const auth = require('../../utils/auth')
Page({
  data: { loggingIn: false },
  async login() {
    if (this.data.loggingIn) return
    this.setData({ loggingIn: true })
    try { await auth.login(); this.goBack() }
    catch (error) { wx.showToast({ title: error.message, icon: 'none' }) }
    finally { this.setData({ loggingIn: false }) }
  },
  goBack() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/profile/profile' })
  }
})
