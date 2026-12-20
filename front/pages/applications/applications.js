const auth=require('../../utils/auth')
const labels={pending:'待选择',selected:'已入选',not_selected:'未入选',cancelled:'已取消'}
const stages={assigned:'待到场',arrived:'已到场',performing:'演出中',submitted:'待确认完成',completed:'已完成',cancelled:'已取消'}
const time=t=>t?new Date(new Date(t).getTime()+8*3600000).toISOString().slice(0,16).replace('T',' '):''
Page({
 data:{items:[],item:null,loading:false,error:'',busy:false,filter:'all',filters:[{key:'all',name:'全部'},{key:'pending',name:'待选择'},{key:'selected',name:'已入选'},{key:'not_selected',name:'未入选'},{key:'cancelled',name:'已取消'}]},
 onLoad(options){this.id=options.id;wx.setNavigationBarTitle({title:this.id?'演出详情':'我的申请'})},
 onShow(){return this.load()},
 async load(){
  this.setData({loading:true,error:''})
  try{
   if(this.id){
    const {item}=await auth.request('/singer/performances/'+this.id)
    this.setData({item:{...item,start:time(item.service_time),end:time(item.service_end_time),income:(item.net_cents/100).toFixed(2),statusText:stages[item.status]||item.status,
     action:{assigned:'arrive',arrived:'start',performing:'finish'}[item.status]||'',actionText:{assigned:'确认到场',arrived:'开始演出',performing:'提交完成'}[item.status]||''}})
   }else{
    const {items}=await auth.request('/singer/applications')
    this.rows=items.map(item=>({...item,statusText:labels[item.result],start:time(item.service_time)}));this.filter()
   }
  }catch(error){this.setData({error:error.message})}finally{this.setData({loading:false})}
 },
 filter(){this.setData({items:(this.rows||[]).filter(item=>this.data.filter==='all'||item.result===this.data.filter)})},
 select(e){this.setData({filter:e.currentTarget.dataset.key});this.filter()},
 open(e){const item=this.data.items.find(x=>x.id===Number(e.currentTarget.dataset.id));if(item.result==='selected')wx.navigateTo({url:'/pages/applications/applications?id='+item.id});else wx.navigateTo({url:'/pages/demand-detail/demand-detail?id='+item.id})},
 issues(){wx.navigateTo({url:'/pages/performance-issues/performance-issues?id='+this.id})},
 reportIssue(){
  if(this.data.busy)return
  wx.showActionSheet({itemList:['申请退出演出','报告其他异常'],success:choice=>{
   wx.showModal({title:'演出异常',editable:true,placeholderText:'请填写具体原因',success:async result=>{
    if(!result.confirm||!result.content?.trim())return
    this.setData({busy:true})
    try{await auth.request('/custom-requests/'+this.id+'/issues','POST',{singerId:this.data.item.singer_id,kind:choice.tapIndex===0?'withdraw':'other',reason:result.content});wx.showToast({title:'已提交平台处理'})}
    catch(e){wx.showToast({title:e.message,icon:'none'})}finally{this.setData({busy:false})}
   }})
  }})
 },
 call(){wx.makePhoneCall({phoneNumber:this.data.item.contact_phone})},
 act(){
  if(this.data.busy)return
  const item=this.data.item
  wx.showModal({title:item.actionText,content:'确认更新本场演出进度？',success:async r=>{
   if(!r.confirm)return;this.setData({busy:true})
   try{await auth.request('/singer/performances/'+this.id+'/actions','POST',{action:item.action});await this.load()}
   catch(error){wx.showToast({title:error.message,icon:'none'})}finally{this.setData({busy:false})}
  }})
 },
 onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())}
})
