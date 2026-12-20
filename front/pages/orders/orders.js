const auth = require('../../utils/auth')
const userFilters = [['all','全部'],['unpaid','待付款'],['processing','进行中'],['completed','已完成'],['closed','已关闭']]
const singerFilters = [['all','全部'],['upcoming','待演出'],['completed','已完成'],['closed','已取消']]
const labels = {unpaid:'待付款',paid:'待安排',open:'待选歌手',assigned:'待演出',accepted:'待演出',arrived:'已到场',performing:'演出中',submitted:'待确认完成',completed:'已完成',cancelled:'已取消',refunding:'退款中',refunded:'已退款',partial_refunding:'部分退款中',partially_refunded:'已完成 · 部分退款'}
const money = cents => (Number(cents)/100).toFixed(2)
function format(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(+date) ? new Date(+date+8*3600000).toISOString().slice(0,16).replace('T',' ') : ''
}
function card(o,singer) {
  const custom = o.source==='custom'
  const end = format(o.service_end_time), start = format(o.service_time)
  const timeText = start + (end ? ' 至 '+(start.slice(0,10)===end.slice(0,10)?end.slice(11):end) : '')
  const active = ['assigned','accepted','arrived','performing','submitted'].includes(o.status)
  return {...o,key:o.source+'-'+o.id,custom,timeText,active,
    typeText:custom?'定制预约':o.service_type==='reserve'?'提前预约':'即时点歌',
    statusText:singer&&!active&&o.status!=='completed'?'已取消':labels[o.status]||o.status,
    amount:o.total_cents==null?'':money(o.total_cents),
    income:o.net_cents!=null&&o.status!=='cancelled'?money(o.net_cents):'',
    canPay:!singer&&custom&&o.status==='unpaid',
    canCancel:!singer&&custom&&(o.status==='unpaid'||(['open','assigned'].includes(o.status)&&new Date(o.service_time)>new Date())),
    canConfirm:!singer&&custom&&o.status==='assigned'&&new Date(o.service_end_time)<=Date.now(),
    stage:singer&&!custom&&active?(o.status==='arrived'?'complete':'arrive'):''
  }
}
const confirm = (title,content) => new Promise(resolve=>wx.showModal({title,content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
Page({
  data:{view:'user',orders:[],filters:[],filter:'all',loggedIn:false,loading:false,failed:false,acting:false,hasMore:false},
  onLoad(options){this.initialFilter=options.filter;this.initialView=options.view},
  onShow(){
    const view=(this.initialView||wx.getStorageSync('dingge_active_role'))==='singer'?'singer':'user'
    const filters=(view==='singer'?singerFilters:userFilters).map(([key,text])=>({key,text}))
    const selected=this.initialFilter||this.data.filter
    this.initialFilter=''
    this.setData({view,filters,filter:filters.some(f=>f.key===selected)?selected:'all',loggedIn:Boolean(auth.session())})
    wx.setNavigationBarTitle({title:view==='singer'?'我的演出':'我的订单'})
    return this.load()
  },
  async load(more=false){
    const version=this.version=(this.version||0)+1
    if(!auth.session()){this.setData({loggedIn:false,orders:[],loading:false,hasMore:false});return}
    const page=more?this.page+1:1
    this.setData({loading:true,failed:false,...(more?{}:{orders:[],hasMore:false})})
    try{
      const r=await auth.request('/orders?include=custom&view='+this.data.view+'&status='+this.data.filter+'&page='+page)
      if(version!==this.version)return
      const rows=r.orders.map(o=>card(o,this.data.view==='singer'))
      this.page=page
      this.setData({orders:more?this.data.orders.concat(rows):rows,hasMore:r.hasMore})
    }catch(e){if(version===this.version)this.setData({failed:true,error:e.message,loggedIn:Boolean(auth.session())})}
    finally{if(version===this.version)this.setData({loading:false})}
  },
  retry(){return this.load()}, onPullDownRefresh(){this.onShow().finally(()=>wx.stopPullDownRefresh())},
  onReachBottom(){if(this.data.hasMore&&!this.data.loading&&!this.data.failed)this.load(true)},
  filterOrders(e){this.setData({filter:e.currentTarget.dataset.key});this.load()},
  login(){wx.navigateTo({url:'/pages/login/login'})},
  call(e){wx.makePhoneCall({phoneNumber:e.currentTarget.dataset.phone})},
  copy(e){wx.setClipboardData({data:e.currentTarget.dataset.value})},
  customDetail(e){wx.navigateTo({url:'/pages/demand-detail/demand-detail?id='+e.currentTarget.dataset.id})},
  issues(e){wx.navigateTo({url:'/pages/performance-issues/performance-issues?id='+e.currentTarget.dataset.id})},
  performanceDetail(e){wx.navigateTo({url:'/pages/applications/applications?id='+e.currentTarget.dataset.id})},
  detail(e){wx.navigateTo({url:'/pages/order-detail/order-detail?id='+e.currentTarget.dataset.id+'&view='+this.data.view})},
  async chooseSingers(e){
    if(this.data.acting)return
    const id=Number(e.currentTarget.dataset.id)
    const base='/custom-requests/'+id
    this.setData({acting:true})
    try{
      const result=await auth.request(base+'/applicants')
      if(result.status!=='open')throw Error('订单状态已变化，请刷新')
      const candidates=result.items.map(s=>({...s,styles:Array.isArray(s.styles)?s.styles.join('、'):s.styles,selected:false}))
      this.setData({choosing:id,candidates,needed:result.count,chosen:0})
    }catch(error){wx.showToast({title:error.message,icon:'none'})}
    finally{this.setData({acting:false})}
  },
  selectCandidate(e){
    if(this.data.acting)return
    const index=e.currentTarget.dataset.index
    const candidate=this.data.candidates[index]
    if(!candidate.selected&&this.data.chosen>=this.data.needed){
      wx.showToast({title:'已选满，请先取消一位',icon:'none'})
      return
    }
    const selected=!candidate.selected
    this.setData({['candidates['+index+'].selected']:selected,chosen:this.data.chosen+(selected?1:-1)})
  },
  async saveCast(){
    if(this.data.acting)return
    const selected=this.data.candidates.filter(s=>s.selected)
    if(selected.length!==this.data.needed)return
    const id=this.data.choosing
    this.setData({acting:true})
    try{
      if(!await confirm('确认出演歌手',selected.map(s=>s.name).join('、')+'。确认后将锁定档期并结算接单收入。'))return
      await auth.request('/custom-requests/'+id+'/select','POST',{singerIds:selected.map(s=>s.id)})
      this.setData({choosing:null})
      await this.load()
      wx.showToast({title:'已安排演出'})
    }catch(error){wx.showModal({title:'选人未完成',content:error.message,showCancel:false})}
    finally{this.setData({acting:false})}
  },
  async act(e){
    if(this.data.acting)return
    const {key,action}=e.currentTarget.dataset
    const o=this.data.orders.find(row=>row.key===key)
    if(!o)return
    this.setData({acting:true})
    const base='/custom-requests/'+o.id
    try{
      if(action==='pay'){
        const params=await auth.request(base+'/payment','POST')
        await new Promise((resolve,reject)=>wx.requestPayment({...params,success:resolve,fail:reject}))
        await auth.request(base+'/sync-payment','POST')
      }else if(action==='cancel'){
        const q=await auth.request(base+'/cancel-quote')
        if(!await confirm('取消预约',o.status==='unpaid'?'确定取消这笔待付款预约？':'预计退款 ¥'+money(q.refund)+'，补偿歌手 ¥'+money(q.compensation)+'。'))return
        await auth.request(base+'/cancel','POST',{expectedCompensation:q.compensation})
      }else if(action==='confirm'){
        if(!await confirm('确认履约','确认演出已完成并结算歌手收入？'))return
        await auth.request(base+'/complete','POST')
      }else if(o.stage){
        if(!await confirm(o.stage==='arrive'?'确认到场':'完成演出','确认更新本场演出状态？'))return
        await auth.request('/orders/'+o.id+'/actions?view=singer','POST',{action:o.stage})
      }
    }catch(error){wx.showToast({title:error.message||(/cancel/.test(error.errMsg||'')?'已取消支付':'操作失败，请刷新重试'),icon:'none'})}
    finally{this.setData({acting:false});await this.load()}
  }
})
