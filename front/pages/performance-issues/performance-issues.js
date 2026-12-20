const auth=require('../../utils/auth')
const types={withdraw:'申请退出',absence:'歌手缺席',other:'其他异常'}
const statuses={pending:'平台处理中',replaced:'已更换歌手',dismissed:'已核实关闭',settled:'已按实际履约核算'}
const time=t=>t?new Date(new Date(t).getTime()+8*3600000).toISOString().slice(0,16).replace('T',' '):''
Page({
 data:{items:[],performers:[],loading:false,busy:false,error:''},
 onLoad(options){this.id=options.id},
 onShow(){return this.load()},
 async load(){
  this.setData({loading:true,error:''})
  try{
   const r=await auth.request('/custom-requests/'+this.id+'/issues')
   const settlement=r.settlement;const details=settlement?(typeof settlement.details==='string'?JSON.parse(settlement.details):settlement.details):[]
   this.setData({settlement:settlement?{...settlement,refund:(settlement.refund_cents/100).toFixed(2),details:details.map(d=>({...d,refund:(d.refund/100).toFixed(2)}))}:null,performers:r.performers.filter(s=>!['completed','cancelled'].includes(s.status)),items:r.items.map(i=>({...i,typeText:types[i.kind],statusText:statuses[i.status],createdText:time(i.created_at),resolvedText:time(i.resolved_at)}))})
  }catch(e){this.setData({error:e.message})}finally{this.setData({loading:false})}
 },
 report(){
  if(this.data.busy||!this.data.performers.length)return
  wx.showActionSheet({itemList:this.data.performers.map(p=>p.name),success:choice=>{
   const singer=this.data.performers[choice.tapIndex]
   wx.showActionSheet({itemList:['歌手缺席','其他履约问题'],success:type=>{
    wx.showModal({title:'报告演出异常',editable:true,placeholderText:'填写实际情况，提交后由平台核实',success:async result=>{
     if(!result.confirm)return
     if(!result.content?.trim()){wx.showToast({title:'请填写异常情况',icon:'none'});return}
     this.setData({busy:true})
     try{
      await auth.request('/custom-requests/'+this.id+'/issues','POST',{singerId:singer.singer_id,kind:type.tapIndex===0?'absence':'other',reason:result.content})
      await this.load();wx.showToast({title:'已提交平台处理'})
     }catch(e){wx.showToast({title:e.message,icon:'none'})}finally{this.setData({busy:false})}
    }})
   }})
  }})
 },
 onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())}
})
