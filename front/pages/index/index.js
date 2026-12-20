const auth=require('../../utils/auth')
const legacyStyles = { 藏语流行: '藏族流行歌曲', 藏语民歌: '传统乐曲' }
const shortcuts = [
  { key: 'reserve', label: '预约演唱', icon: '/assets/icons/profile/calendar-days.svg' },
  { key: 'join', label: '歌手入驻', icon: '/assets/icons/profile/user-round-plus.svg' }
]
Page({
  openShortcut(event) {
    const { key } = event.currentTarget.dataset
    if (key === 'join') {
      wx.navigateTo({ url: '/pages/join-singer/join-singer' })
      return
    }
    if (key === 'songs') {
      this.setData({ searchFocused: true })
      return
    }
    if (key === 'reserve') wx.navigateTo({ url:'/pages/reserve/reserve' })
  },
  async loadBanners() { try { const { banners } = await auth.request('/catalog/banners','GET',null,false); const base=require('../../utils/config').apiBaseUrl; this.setData({ banners:banners.map(b=>({...b,image:base+b.image})) }) } catch (_) { this.setData({banners:[]}) } },
  async loadDemands(){
    if(!this.data.singerMode)return
    const version=this.demandVersion=(this.demandVersion||0)+1
    this.setData({demandLoading:true,demandError:''})
    try{
      const result=await auth.request('/custom-requests?view=singer')
      if(version!==this.demandVersion)return
      const format=value=>new Date(new Date(value).getTime()+8*3600000).toISOString().slice(0,16).replace('T',' ')
      this.allDemands=result.items.map(item=>({...item,
        amountText:(item.amount_cents/100).toFixed(2),
        timeText:format(item.service_time),
        endText:item.service_end_time?format(item.service_end_time):'',
        expanded:false}))
      this.filterDemands()
    }catch(error){if(version===this.demandVersion)this.setData({demands:[],demandError:error.message})}
    finally{if(version===this.demandVersion)this.setData({demandLoading:false})}
  },
  filterDemands(){
    const {category,keyword,city}=this.data
    this.setData({demands:(this.allDemands||[]).filter(item=>
      (category==='全部'||item.style===category)&&
      (!city||(item.region||'').includes(city))&&
      (!keyword||[item.title,item.style,item.region,item.description].join(' ').includes(keyword.trim())))})
  },
  goDemand(event){wx.navigateTo({url:'/pages/demand-detail/demand-detail?id='+event.currentTarget.dataset.id})},
  toggleDemand(event){
    const id=Number(event.currentTarget.dataset.id)
    this.setData({demands:this.data.demands.map(item=>item.id===id?{...item,expanded:!item.expanded}:item)})
  },
  onPullDownRefresh(){Promise.resolve(this.data.singerMode?this.loadDemands():this.load()).finally(()=>wx.stopPullDownRefresh())},
  blurSearch() { this.setData({ searchFocused: false }) },
  data:{singerMode:false,demands:[],demandLoading:false,demandError:"",banners:[],shortcuts,searchFocused:false,categories:['全部','藏族流行歌曲','民族美声','传统乐曲','非遗文艺'],category:'全部',city:'拉萨市',region:['西藏自治区','拉萨市','城关区'],navTop:44,navRight:100,navHeight:88,navRowHeight:32,keyword:'',visibleSingers:[],loading:false,error:''},onLoad(){const info=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync();const capsule=wx.getMenuButtonBoundingClientRect();const top=capsule.top||info.statusBarHeight+6;const height=capsule.height||32;this.setData({navTop:top,navRight:Math.max(96,info.windowWidth-capsule.left+8),navHeight:top+height+12,navRowHeight:height});const saved=wx.getStorageSync('dingge_region');if(Array.isArray(saved)&&saved.length===3)this.setData({region:saved,city:saved[1]})},changeCity(e){const region=e.detail.value;this.setData({region,city:region[1]});wx.setStorageSync('dingge_region',region);this.load()},onShow(){this.setData({singerMode:wx.getStorageSync('dingge_active_role')==='singer'});this.loadDemands();if(!this.data.singerMode)this.loadBanners();const tab=this.getTabBar&&this.getTabBar();if(tab)tab.setData({selected:0});this.load()},onUnload(){clearTimeout(this.timer)},onSearch(e){this.setData({keyword:e.detail.value});clearTimeout(this.timer);this.timer=setTimeout(()=>this.load(),300)},clearSearch(){this.setData({keyword:''});this.load()},selectCategory(e){this.setData({category:e.currentTarget.dataset.category});this.load()},resetFilters(){this.setData({category:'全部'});this.clearSearch()},async load(){if(this.data.singerMode){this.filterDemands();return}const n=this.sequence=(this.sequence||0)+1;this.setData({loading:true,error:''});try{const r=await auth.request('/catalog/singers?q='+encodeURIComponent(this.data.keyword),'GET',null,false);if(n===this.sequence)this.setData({visibleSingers:r.singers.filter(singer => {
      const { city, category } = this.data
      const tags = singer.tags || []
      return singer.city === city && (category === '全部' || tags.some(tag => tag.trim() === category || legacyStyles[tag.trim()] === category))
    })})}catch(e){if(n===this.sequence)this.setData({error:e.message,visibleSingers:[]})}finally{if(n===this.sequence)this.setData({loading:false})}},goSinger(e){wx.navigateTo({url:'/pages/singer/singer?id='+e.currentTarget.dataset.id})}})
