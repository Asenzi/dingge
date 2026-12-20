const auth = require('../../utils/auth')

Page({
  data: { singer: null, rateGroups: [], loading: true, error: '', followed: false, navTop: 44 },
  onLoad(options) {
    this.id = options.id
    const capsule = wx.getMenuButtonBoundingClientRect()
    if (capsule.top > 0) this.setData({ navTop: capsule.top })
    this.setData({ followed: this.savedState('followed') })
    this.load()
  },
  savedState(key) { return wx.getStorageSync('singer_' + key + '_' + this.id) === true },
  toggle(e) {
    const key = e.currentTarget.dataset.key
    const value = !this.data[key]
    wx.setStorageSync('singer_' + key + '_' + this.id, value)
    this.setData({ [key]: value })
  },
  async load() {
    this.setData({ loading: true, error: '' })
    try {
      const [{ singer }, { services }] = await Promise.all([
        auth.request('/catalog/singers/' + this.id, 'GET', null, false),
        auth.request('/catalog/service-rates', 'GET', null, false)
      ])
      const groups = new Map()
      for (const service of services) {
        const key = `${service.priceCents}:${service.note}`
        if (!groups.has(key)) groups.set(key, { id: service.id, names: [], price: service.priceCents / 100, note: service.note })
        groups.get(key).names.push(service.name)
      }
      const rateGroups = Array.from(groups.values(), group => ({ ...group, title: group.names.join('、') }))
      const fmt=t=>new Date(new Date(t).getTime()+8*3600000).toISOString().slice(0,16).replace('T',' ')
      const bookedRanges=(singer.bookings||[]).map(b=>fmt(b.start)+' 至 '+fmt(b.end))
      this.setData({ singer, rateGroups, bookedRanges })
    } catch (e) {
      this.setData({ error: e.message })
    } finally {
      this.setData({ loading: false })
    }
  },
  back() {
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.switchTab({ url: '/pages/index/index' })
  },
  order(e) {
    const { id } = e.currentTarget.dataset
    if (!id) return
    wx.navigateTo({ url: '/pages/order/order?sid=' + this.id + '&serviceId=' + encodeURIComponent(id) })
  }
})
