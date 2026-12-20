const auth = require('../../utils/auth')
const money = value => (Math.abs(Number(value)) / 100).toFixed(2)
const signed = cents => (cents < 0 ? '-' : '+') + money(cents)
const time = t => { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` }
const kinds = { replacement_out:'演出替换冲回',partial_adjust:'实际履约收入调整',order_income:'点歌接单收入',order_reversal:'点歌取消冲回',order_compensation:'点歌取消补偿',performance: '接单收入', reversal: '取消预约冲回', compensation: '取消补偿' }
const statuses = { pending: '待处理', processing: '打款中', paid: '已打款', rejected: '已退回' }
Page({
  data: { balance: '', amount: '', entries: [], withdrawals: [], busy: false, loading: false, error: '' },
  async onShow() {
    this.setData({ loading: true })
    try {
      const result = await auth.request('/singer/wallet')
      this.setData({
        debt:(Number(result.debt||0)/100).toFixed(2),balance: (Number(result.available) / 100).toFixed(2), error: '',
        entries: result.entries.map(x => ({ ...x, label: kinds[x.kind] || x.kind, amount: signed(x.amount_cents), negative: x.amount_cents < 0, time: time(x.created_at) })),
        withdrawals: result.withdrawals.map(x => ({ ...x, label: statuses[x.status] || x.status, amount: money(x.amount_cents), time: time(x.created_at) }))
      })
    } catch (e) { this.setData({ balance: '', error: e.message }) }
    finally { this.setData({ loading: false }) }
  },
  input(e) { this.setData({ amount: e.detail.value }) },
  fillAll() { if (Number(this.data.balance) > 0) this.setData({ amount: this.data.balance }) },
  async withdraw() {
    if (this.data.busy) return
    const amount = this.data.amount
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > Number(this.data.balance)) {
      wx.showToast({ title: '请填写可提现范围内的金额', icon: 'none' }); return
    }
    this.setData({ busy: true })
    try {
      // 同一金额重复提交沿用同一标识，后端按标识去重
      if (!this.key || this.lastAmount !== amount) { this.key = 'withdraw_' + Date.now() + '_' + Math.random().toString(36).slice(2); this.lastAmount = amount }
      await auth.request('/singer/withdrawals', 'POST', { amount_cents: Math.round(Number(amount) * 100), submissionKey: this.key })
      this.key = ''; this.setData({ amount: '' }); wx.showToast({ title: '已提交提现申请' })
    } catch (e) { wx.showToast({ title: e.message, icon: 'none' }) }
    finally { await this.onShow(); this.setData({ busy: false }) }
  }
})
