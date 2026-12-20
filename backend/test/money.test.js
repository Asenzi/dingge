// 金额与状态规则的单元测试：只测纯计算和查库之前的校验，不连接数据库。
// 运行：npm test
const test = require('node:test')
const assert = require('node:assert/strict')
const business = require('../src/booking-business')
const policy = require('../src/cancellation-policy')

const HOUR = 3600000
const rules = { ...policy.defaults } // freeHours 5, lateHours 3, middle 10%, late 20%, service 8%, unassigned 5
const at = (hours, base = Date.now()) => new Date(base + hours * HOUR).toISOString()
// 任何查库都视为失败：用来证明校验发生在写库之前
const noDb = { execute: () => { throw Error('不应访问数据库') }, query: () => { throw Error('不应访问数据库') } }

test('share：多人分账总和不丢分，差额不超过 1 分', () => {
  for (const [total, count] of [[100, 3], [40000, 7], [1, 2], [0, 4], [99999, 1]]) {
    const parts = Array.from({ length: count }, (_, i) => business.share(total, count, i))
    assert.equal(parts.reduce((a, b) => a + b, 0), total, `${total}/${count}`)
    assert.ok(Math.max(...parts) - Math.min(...parts) <= 1)
  }
  assert.deepEqual([0, 1, 2].map(i => business.share(100, 3, i)), [34, 33, 33])
})

test('定制预约取消：按距开演时长分档扣费', () => {
  const now = Date.UTC(2026, 11, 13, 4)
  const booking = hours => ({ amount_cents: 40000, service_time: at(hours, now), policy: JSON.stringify(rules) })
  const calc = (hours, assigned = 1) => business.calculate(booking(hours), assigned, now)
  assert.deepEqual(calc(5.01), { percent: 0, compensation: 0, refund: 40000 }, '超过免费时限全退')
  assert.equal(calc(5).percent, 10, '恰好 5 小时适用第一档')
  assert.equal(calc(3).percent, 10, '恰好 3 小时仍按第一档')
  assert.deepEqual(calc(2.99), { percent: 20, compensation: 8000, refund: 32000 })
  assert.equal(calc(1, 0).percent, 0, '尚未派单不扣费')
  assert.equal(business.calculate(booking(1), 2, now, true).percent, 0, '系统自动关闭不扣费')
  assert.throws(() => calc(-0.5), /演出已经开始/)
  assert.doesNotThrow(() => business.calculate(booking(-0.5), 2, now, true))
})

test('定制预约取消：退款 + 补偿 = 实付', () => {
  const now = Date.UTC(2026, 11, 13, 4)
  for (const amount of [1, 3, 333, 40001, 123457])
    for (const hours of [10, 4, 1]) {
      const q = business.calculate({ amount_cents: amount, service_time: at(hours, now), policy: rules }, 1, now)
      assert.equal(q.refund + q.compensation, amount, `${amount} @ ${hours}h`)
      assert.ok(Number.isInteger(q.compensation) && q.compensation >= 0)
    }
})

test('点歌订单取消报价：同一套分档规则', () => {
  const now = Date.UTC(2026, 11, 13, 4)
  const order = (hours, status) => ({ total_cents: 50000, status, service_time: at(hours, now), cancellation_policy: JSON.stringify(rules) })
  assert.equal(policy.quote(order(6, 'assigned'), now).percent, 0)
  assert.equal(policy.quote(order(4, 'accepted'), now).percent, 10)
  const late = policy.quote(order(2, 'assigned'), now)
  assert.equal(late.percent, 20)
  assert.equal(late.refundCents + late.compensationCents, 50000)
  assert.equal(policy.quote(order(1, 'paid'), now).percent, 0, '未派单的已付订单全退')
  assert.throws(() => policy.quote(order(-1, 'assigned'), now), /服务已经开始/)
  assert.equal(policy.quote({ ...order(2, 'assigned'), cancellation_policy: null }, now).percent, 20, '缺快照时用默认规则')
})

test('取消：只允许指定状态，且在写库前拦截', async () => {
  for (const status of ['completed', 'refunding', 'refunded', 'cancelled'])
    await assert.rejects(business.cancel(noDb, { id: 1, status }), /不可取消/, status)
  for (const status of ['arrived', 'completed', 'refunding', 'cancelled'])
    await assert.rejects(policy.cancel(noDb, { id: 1, status }), /不可取消/, status)
})

test('派单：校验在写库前完成', async () => {
  const base = { id: 1, status: 'open', payment_id: 'TX1', performer_count: 2, policy: rules, service_time: at(24), service_end_time: at(25) }
  const assign = (over, ids = [1, 2]) => business.assign(noDb, { ...base, ...over }, ids)
  await assert.rejects(assign({ payment_id: 'DEMO_DISPLAY_1' }), /展示测试数据/)
  await assert.rejects(assign({ status: 'assigned' }), /仅已支付/)
  await assert.rejects(assign({ payment_id: null }), /仅已支付/)
  await assert.rejects(assign({ service_time: at(4) }), /接单截止/)
  await assert.rejects(assign({}, [1]), /人数相符/)
  await assert.rejects(assign({}, [3, 3]), /人数相符/, '重复歌手')
  await assert.rejects(assign({}, [1, 0]), /人数相符/, '非法编号')
  await assert.rejects(assign({}, [1, '2']), /人数相符/, '字符串编号')
  await assert.rejects(assign({}), /不应访问数据库/, '合法请求才会查库')
})

test('确认履约：演出结束前不能结算', async () => {
  await assert.rejects(business.complete(noDb, { status: 'assigned', service_end_time: at(1) }), /演出结束后/)
  await assert.rejects(business.complete(noDb, { status: 'open', service_end_time: at(-1) }), /演出结束后/)
})

test('支付回调：金额、商户、流水不符时拒绝入账', async () => {
  Object.assign(process.env, { WECHAT_PAY_MCH_ID: 'M1', WECHAT_APP_ID: 'A1' })
  const writes = []
  const record = { id: 7, trade_no: 'CR1', amount_cents: 40000, user_id: 3, status: 'unpaid', payment_id: null, policy: rules, service_time: at(48) }
  const pool = { getConnection: async () => ({
    query: async () => {}, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
    execute: async (sql, args) => {
      if (sql.startsWith('SELECT * FROM custom_requests')) return [[{ ...record }]]
      if (sql.startsWith('SELECT openid')) return [[{ openid: 'O1' }]]
      writes.push([sql, args]); return [{}]
    }
  }) }
  const ok = { trade_state: 'SUCCESS', mchid: 'M1', appid: 'A1', amount: { total: 40000 }, out_trade_no: 'CR1', transaction_id: 'TX9', payer: { openid: 'O1' } }
  for (const [name, bad] of [['金额', { amount: { total: 39999 } }], ['商户', { mchid: 'M2' }], ['应用', { appid: 'A2' }], ['状态', { trade_state: 'NOTPAY' }], ['单号', { out_trade_no: 'CR2' }], ['流水', { transaction_id: '' }]])
    await assert.rejects(business.confirmPayment(pool, 'CR1', { ...ok, ...bad }), /支付结果校验失败/, name)
  await assert.rejects(business.confirmPayment(pool, 'CR1', { ...ok, payer: { openid: 'O2' } }), /付款人不匹配/)
  assert.equal(writes.length, 0, '校验失败不写库')
  await business.confirmPayment(pool, 'CR1', ok)
  assert.equal(writes.length, 1)
  assert.match(writes[0][0], /SET status='open',payment_id=\?/)
  assert.deepEqual(writes[0][1], ['TX9', 7])
})
