const auth = require('../../utils/auth')
const profileKey = () => 'dingge_profile_' + (auth.session()?.user.id || 'guest')
const addressKey = () => 'dingge_address_' + (auth.session()?.user.id || 'guest')
const orderShortcuts = [
  { key: 'unpaid', label: '待付款', icon: '/assets/icons/profile/wallet.svg' },
  { key: 'processing', label: '进行中', icon: '/assets/icons/profile/clock.svg' },
  { key: 'completed', label: '已完成', icon: '/assets/icons/profile/calendar-check.svg' },
  { key: 'closed', label: '已关闭', icon: '/assets/icons/profile/circle-x.svg' }
]

Page({
  data: { loggedIn: false, isSinger: false, activeRole: 'user', applicationStatus: '', singerShortcuts: [{key:'upcoming',label:'待演出',icon:'/assets/icons/profile/clock.svg'},{key:'completed',label:'已完成',icon:'/assets/icons/profile/calendar-check.svg'},{key:'closed',label:'已取消',icon:'/assets/icons/profile/circle-x.svg'}], orderShortcuts, profile: {}, hasAddress: false, editing: false, draftAvatar: '', draftNickname: '' },
  onShow() {
    this.syncProfile()
    const profileUserId=auth.session()?.user.id
    if(profileUserId)auth.request("/auth/profile").then(p=>{if(auth.session()?.user.id!==profileUserId)return;const current=wx.getStorageSync(profileKey())||{};const avatar=p.avatar?require("../../utils/config").apiBaseUrl+p.avatar:"";wx.setStorageSync(profileKey(),{...current,avatar});wx.setStorageSync(addressKey(),p.address);this.syncProfile()}).catch(()=>{})
    const userId = auth.session()?.user.id
    if (userId) auth.request('/singer-applications/me').then(({ application }) => {
      if (auth.session()?.user.id === userId) { const approved = application?.status === 'approved'; this.setData({ applicationStatus: application?.status || '', isSinger: this.data.isSinger || approved, activeRole: (this.data.isSinger || approved) ? (wx.getStorageSync('dingge_active_role') || 'user') : 'user' }) }
    }).catch(() => {})
    if (auth.session()) auth.request('/singer/me').then(result => {
      const isSinger = Boolean(auth.session() && result.singer && result.singer.status === 'active'); const approved = this.data.applicationStatus === 'approved'; const canSwitchRole = isSinger || approved; this.setData({ isSinger: canSwitchRole, activeRole: canSwitchRole ? (wx.getStorageSync('dingge_active_role') || 'user') : 'user' })
    }).catch(() => this.setData({ isSinger: false }))
    if (auth.session()) auth.refresh().then(() => this.syncProfile()).catch(error => {
      this.syncProfile()
      wx.showToast({ title: error.message, icon: 'none' })
    })
    const tabBar = this.getTabBar && this.getTabBar()
    if (tabBar) tabBar.setData({ selected: 1 })
  },
  syncProfile() {
    const session = auth.session()
    if (!session) this.setData({ isSinger: false, applicationStatus: '' })
    const local = session ? wx.getStorageSync(profileKey()) || {} : {}
    this.setData({ loggedIn: Boolean(session), profile: session ? { ...local, nickname: session.user.nickname } : {}, hasAddress: Boolean(session && wx.getStorageSync(addressKey())), editing: false })
    this.setEditorVisible(false)
  },
  logout() {
    wx.showModal({ title: '退出登录', content: '确定退出当前账号吗？', success: async result => {
      if (!result.confirm) return
      try { await auth.logout(); this.syncProfile() }
      catch (error) { this.syncProfile(); wx.showToast({ title: error.message, icon: 'none' }) }
    } })
  },
  login() { wx.navigateTo({ url: '/pages/login/login' }) },
  goMessages(){if(this.requireLogin())wx.navigateTo({url:'/pages/messages/messages'})},
  goApplications(){if(this.requireLogin())wx.navigateTo({url:'/pages/applications/applications'})},
  goTracks() { if (this.requireLogin()) wx.navigateTo({ url: '/pages/my-tracks/my-tracks' }) },
  goWallet() { if(this.requireLogin()) wx.navigateTo({url:'/pages/wallet/wallet'}) },
  goSchedule() { if (this.requireLogin()) wx.navigateTo({ url: '/pages/schedule/schedule' }) },
  goJoinSinger() { wx.navigateTo({ url: '/pages/join-singer/join-singer' }) },
  toggleRole() { const activeRole = this.data.activeRole === 'singer' ? 'user' : 'singer'; wx.setStorageSync('dingge_active_role', activeRole); this.setData({ activeRole }) },
  setEditorVisible(editing) {
    this.setData({ editing })
    const tabBar = this.getTabBar && this.getTabBar()
    if (tabBar) tabBar.setData({ hidden: editing })
  },
  onHide() { this.setEditorVisible(false) },
  requireLogin() {
    if (auth.session()) return true
    this.syncProfile()
    wx.showModal({ title: '请先登录', content: '登录后即可使用个人服务', confirmText: '去登录', success: result => { if (result.confirm) this.login() } })
    return false
  },
  goOrders(event) {
    if (!this.requireLogin()) return
    const filter = event?.currentTarget.dataset.filter || 'all'
    wx.navigateTo({ url: '/pages/orders/orders?view=' + (this.data.isSinger && this.data.activeRole === 'singer' ? 'singer' : 'user') + '&filter=' + encodeURIComponent(filter) })
  },
  openSettings() {
    if (!this.requireLogin()) return
    wx.showActionSheet({ itemList: ['退出登录'], success: () => this.logout() })
  },
  editProfile() { if (!this.data.loggedIn) { this.login(); return }; this.setData({ draftAvatar: this.data.profile.avatar || '', draftNickname: this.data.profile.nickname || '' }); this.setEditorVisible(true) },
  closeEditor() { this.setEditorVisible(false) },
  stopTap() {},
  chooseAvatar(event) { this.setData({ draftAvatar: event.detail.avatarUrl }) },
  onNickname(event) { this.setData({ draftNickname: event.detail.value }) },
  async saveProfile() {
    if (!this.requireLogin()) return
    const nickname = this.data.draftNickname.trim()
    if (!nickname) { wx.showToast({ title: '请填写昵称', icon: 'none' }); return }
    let avatar = this.data.draftAvatar
    if (avatar && avatar !== this.data.profile.avatar) {
      try {
        const image=await new Promise((resolve,reject)=>wx.getFileSystemManager().readFile({filePath:avatar,encoding:'base64',success:r=>resolve(r.data),fail:reject}))
        const result=await auth.request('/auth/avatar','PUT',{image})
        avatar=require('../../utils/config').apiBaseUrl+result.avatar+'?v='+Date.now()
      }catch(error){wx.showToast({title:error.message||'头像上传失败',icon:'none'});return}

    }
    const profile = { nickname, avatar }
    try { await auth.updateProfile(nickname) }
    catch (error) { this.syncProfile(); wx.showToast({ title: error.message, icon: 'none' }); return }
    wx.setStorageSync(profileKey(), profile)
    this.setData({ profile, editing: false })
    this.setEditorVisible(false)
    wx.showToast({ title: '已保存', icon: 'success' })
  },
  editAddress() {
    if (!this.requireLogin()) return
    wx.showModal({ title: '常用地址', editable: true, content: wx.getStorageSync(addressKey()) || '', placeholderText: '请输入详细地址', success: async result => {
      if (!result.confirm) return
      const address = (result.content || '').trim()
      if (!address) { wx.showToast({ title: '请填写详细地址', icon: 'none' }); return }
      try{await auth.request('/auth/profile','PUT',{address})}catch(error){wx.showToast({title:error.message,icon:'none'});return}
      wx.setStorageSync(addressKey(), address)
      this.setData({ hasAddress: true })
      wx.showToast({ title: '地址已保存', icon: 'success' })
    } })
  },
  showHelp() { wx.showModal({ title: '使用帮助', content: '选择歌手与歌曲，填写上门地址和时间后提交订单。可在“我的订单”查看订单进度和已订阅的歌曲。', showCancel: false }) },
  showAbout() { wx.showModal({ title: '关于订歌', content: '订歌，为相聚增添一场现场演唱。\n发现喜欢的歌手，预约属于你的音乐时刻。', showCancel: false }) }
})
