const auth = require('../../utils/auth')
Page({
  data: { reviewPending: false, frontPreview: '', backPreview: '', performerTypes: [], form: { name: '', phone: '', city: '', styles: '', bio: '', address: '', idFront: '', idBack: '' }, submitting: false, application: null, loading: false, loadFailed: false },
  async onLoad() {
    try {
      const { performerTypes } = await auth.request('/catalog/service-rates', 'GET', null, false)
      this.setData({ performerTypes })
    } catch (error) {
      wx.showToast({ title: error.message, icon: 'none' })
    }
  },
  selectPerformerType(event) {
    this.setData({ 'form.styles': this.data.performerTypes[Number(event.detail.value)] })
  },
  async onShow() {
    const userId = auth.session()?.user.id
    if (!userId) return
    if (this.loadedUserId === userId || this.data.loading) return
    this.setData({ loading: true, loadFailed: false })
    try { const { application } = await auth.request('/singer-applications/me'); this.setData({ application, reviewPending: Boolean(application && application.status === 'pending' && application.address && application.idFront && application.idBack) }); if (application) { const { name, phone, city, styles, bio, address, idFront, idBack } = application; this.setData({ form: { name, phone, city, styles, bio, address: address || '', idFront: idFront || '', idBack: idBack || '' }, frontPreview: '', backPreview: '' }); this.loadIdentityPreview(idFront,'idFront'); this.loadIdentityPreview(idBack,'idBack') } this.loadedUserId = userId }
    catch (error) { this.setData({ loadFailed: true }); wx.showToast({ title: error.message, icon: 'none' }) }
    finally { this.setData({ loading: false }) }
  },
  async loadIdentityPreview(id, side) {
    if (!id || !auth.session()) return
    const session = auth.session()
    wx.request({ url: require('../../utils/config').apiBaseUrl + '/singer-identity/' + id, responseType: 'arraybuffer', header: { Authorization: 'Bearer ' + session.token }, success: response => {
      if (response.statusCode !== 200) return
      const path = wx.env.USER_DATA_PATH + '/identity-' + side + '-' + id + '.jpg'
      wx.getFileSystemManager().writeFile({ filePath: path, data: response.data, success: () => { if (this.data.form[side] === id) this.setData({ [side === 'idFront' ? 'frontPreview' : 'backPreview']: path }) } })
    } })
  },
  async chooseIdentity(event) {
    if (!auth.session()) { wx.navigateTo({ url: '/pages/login/login' }); return }
    if (this.data.reviewPending || this.data.application?.status === 'approved') return
    const side = event.currentTarget.dataset.side
    if (this.uploadingIdentity) return
    this.uploadingIdentity = true
    try {
      const result = await new Promise((resolve, reject) => wx.chooseMedia({ count: 1, mediaType: ['image'], sizeType: ['compressed'], success: resolve, fail: reject }))
      const file = result.tempFiles[0]
      if (file.size > 4 * 1024 * 1024) throw new Error('请选择小于4MB的图片')
      wx.showLoading({ title: '上传中' })
      const data = wx.getFileSystemManager().readFileSync(file.tempFilePath, 'base64')
      const uploaded = await auth.request('/singer-identity', 'POST', { side, data })
      this.setData({ ['form.' + side]: uploaded.id, [side === 'idFront' ? 'frontPreview' : 'backPreview']: file.tempFilePath })
    } catch (error) { if (!/cancel/.test(error.errMsg || '')) wx.showToast({ title: error.message || '上传失败，请重试', icon: 'none' }) }
    finally { this.uploadingIdentity = false; wx.hideLoading() }
  },
  onInput(event) { this.setData({ ['form.' + event.currentTarget.dataset.field]: event.detail.value }) },
  async submit() {
    if (this.data.submitting || this.data.reviewPending) return
    if (!auth.session()) {
      wx.navigateTo({ url: '/pages/login/login' })
      return
    }
    const form = Object.fromEntries(Object.entries(this.data.form).map(([key, value]) => [key, String(value || '').trim()]))
    if (!form.address || !form.idFront || !form.idBack) { wx.showToast({ title: '请填写地址并上传身份证正反面', icon: 'none' }); return }
    if (!form.name || !form.city || !form.styles) { wx.showToast({ title: '请完善姓名、城市和演员类型', icon: 'none' }); return }
    if (!/^1[3-9]\d{9}$/.test(form.phone)) { wx.showToast({ title: '请输入正确的手机号', icon: 'none' }); return }
    this.setData({ submitting: true })
    try {
      await auth.request(this.data.application ? '/singer-applications/me' : '/singer-applications', this.data.application ? 'PUT' : 'POST', form)
      this.setData({ reviewPending: true, application: { ...form, status: 'pending' } })
      wx.showModal({ title: '申请已提交', content: '请等待管理员审核，请勿重复提交。', showCancel: false, success: () => wx.navigateBack() })
    } catch (error) { wx.showToast({ title: error.message, icon: 'none' }) }
    finally { this.setData({ submitting: false }) }
  }
})
