Component({
  data: { selected: 0, hidden: false },
  pageLifetimes: {
    show() {
      const pages = getCurrentPages()
      const route = pages.length ? pages[pages.length - 1].route : ''
      this.setData({ selected: route === 'pages/profile/profile' ? 1 : 0 })
    }
  },
  methods: {
    goHome() {
      this.setData({ selected: 0 })
      const pages = getCurrentPages()
      if (!pages.length || pages[pages.length - 1].route !== 'pages/index/index') wx.switchTab({ url: '/pages/index/index' })
      else wx.pageScrollTo({ scrollTop: 0, duration: 220 })
    },
    goProfile() {
      this.setData({ selected: 1 })
      wx.switchTab({ url: '/pages/profile/profile' })
    }
  }
})
