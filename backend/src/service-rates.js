const performerTypes = ['藏族流行歌曲', '民族美声', '传统乐曲', '非遗文艺']
const standard = { priceCents: 40000, note: '每位演员演出不超过 1 小时' }
const services = [
  ...['聚餐', '生日宴', '婚庆', '店庆', '团建', '酒吧驻唱'].map((name, index) => ({
    id: 'standard-' + (index + 1), name, ...standard
  })),
  { id: 'private', name: '包场', priceCents: 50000, note: '每个客人唱两遍' },
  { id: 'airport', name: '机场接机', priceCents: 50000, note: '献哈达、敬切玛、迎宾曲' }
]
module.exports = { performerTypes, services }
