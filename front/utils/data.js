// utils/data.js
// 本地歌手 mock 数据。
// 后端接入后：把这里换成对管理后台接口的调用（歌手列表、歌手详情、歌曲价格均由管理员维护）。
const singers = [
  {
    id: 's1',
    name: '林小夏',
    photo: '/assets/singers/s1.jpg',
    hero: '', // 详情页回退到与首页相同的歌手照片
    badge: '人气推荐',
    verified: true, // 认证歌手
    rating: 4.9,
    reviewCount: 286, // 评价数
    orderCount: 285,
    city: '杭州市',
    door: true, // 可上门
    shows: '200+', // 演出场次
    years: '3年', // 演出经验
    desc: '用温柔的歌声治愈生活的每一个间隙，擅长流行、民谣等多种风格，现场感染力强，总有一首为你而唱。',
    tags: ['流行', '民谣', '治愈', '轻音乐'],
    stage: '转角 Live House',
    songs: [
      { id: 's1-1', title: '晴天', artist: '周杰伦', price: 199, duration: '4:29', color: '#7FB8E8', cover: '/assets/covers/c1.jpg' },
      { id: 's1-2', title: '小幸运', artist: '田馥甄', price: 199, duration: '4:01', color: '#F5A6C8', cover: '/assets/covers/order-xiaoxingyun.png' },
      { id: 's1-3', title: '后来', artist: '刘若英', price: 199, duration: '4:29', color: '#B9A8E8', cover: '/assets/covers/c3.jpg' },
      { id: 's1-4', title: '岁月神偷', artist: '金玟岐', price: 199, duration: '3:58', color: '#F0B37E', cover: '/assets/covers/c4.jpg' },
      { id: 's1-5', title: '安和桥', artist: '宋冬野', price: 199, duration: '4:50', color: '#8FBF9F', cover: '/assets/covers/c5.jpg' }
    ]
  },
  {
    id: 's2',
    name: '陈墨',
    photo: '/assets/singers/s2.jpg',
    hero: '',
    badge: '',
    verified: true,
    rating: 4.8,
    reviewCount: 182,
    orderCount: 182,
    city: '杭州市',
    door: true,
    shows: '120+',
    years: '5年',
    desc: '磁性嗓音，擅长流行与摇滚，现场氛围感十足',
    tags: ['流行', '摇滚', '驻场'],
    stage: '屋顶摇滚酒吧',
    songs: [
      { id: 's2-1', title: '夜空中最亮的星', artist: '逃跑计划', price: 299, duration: '4:12', color: '#6C7BD1' },
      { id: 's2-2', title: '海阔天空', artist: 'Beyond', price: 329, duration: '5:20', color: '#5A8FC2' },
      { id: 's2-3', title: '存在', artist: '汪峰', price: 319, duration: '4:40', color: '#C26B6B' }
    ]
  },
  {
    id: 's3',
    name: '安可',
    photo: '/assets/singers/s3.jpg',
    hero: '',
    badge: '',
    verified: true,
    rating: 4.9,
    reviewCount: 320,
    orderCount: 320,
    city: '杭州市',
    door: true,
    shows: '150+',
    years: '4年',
    desc: '用歌声记录生活，擅长民谣与轻音乐',
    tags: ['民谣', '流行', '治愈'],
    stage: '江畔音乐餐吧',
    songs: [
      { id: 's3-1', title: '晴天', artist: '周杰伦', price: 199, duration: '4:29', color: '#7FB8E8' },
      { id: 's3-2', title: '小幸运', artist: '田馥甄', price: 239, duration: '4:01', color: '#F5A6C8' },
      { id: 's3-3', title: '起风了', artist: '买辣椒也用券', price: 269, duration: '5:11', color: '#9FD1C8' }
    ]
  },
  {
    id: 's4',
    name: '老周',
    photo: '/assets/singers/s4.jpg',
    hero: '',
    badge: '',
    verified: false,
    rating: 4.7,
    reviewCount: 87,
    orderCount: 96,
    city: '杭州市',
    door: false, // 仅驻场
    shows: '300+',
    years: '12年',
    desc: '慵懒爵士嗓，微醺夜晚的氛围担当',
    tags: ['爵士', '蓝调', '老歌'],
    stage: '地下爵士俱乐部',
    songs: [
      { id: 's4-1', title: '月亮代表我的心', artist: '邓丽君', price: 359, duration: '3:40', color: '#D1A06B' },
      { id: 's4-2', title: 'Fly Me To The Moon', artist: 'Frank Sinatra', price: 399, duration: '3:15', color: '#8E9BB8' },
      { id: 's4-3', title: '春风沉醉的晚上', artist: '腰乐队', price: 369, duration: '4:00', color: '#A88FBF' }
    ]
  }
]

// 用户评价 mock（后端接入后换成评价接口）
const reviews = [
  { id: 'r1', user: '小柚子', avatar: '', rating: 5, date: '2026-10-10', content: '唱得超级好听！现场氛围感拉满，朋友生日订的，大家都很惊喜，下次还会再来～' },
  { id: 'r2', user: '阿澜', avatar: '', rating: 5, date: '2026-10-06', content: '提前预约上门演出，准时到场，态度也很好，点了三首歌都很稳，性价比很高。' },
  { id: 'r3', user: 'Leon', avatar: '', rating: 4, date: '2026-09-28', content: '声音条件和录音里一样，民谣特别有味道，就是现场人多的时候稍微有点吵，整体很满意。' }
]

// 列表卡片用：算出「¥xx 起」的起价（歌单里最低价）
singers.forEach(s => {
  s.priceFrom = Math.min.apply(null, s.songs.map(g => g.price))
})

function getSinger(id) {
  return singers.find(s => s.id === id) || null
}

function getSong(singerId, songId) {
  const s = getSinger(singerId)
  if (!s) return null
  return s.songs.find(g => g.id === songId) || null
}

function getReviews() {
  return reviews
}

module.exports = { singers, getSinger, getSong, getReviews }
