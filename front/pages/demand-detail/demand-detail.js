const auth = require('../../utils/auth')
const format = value => value ? new Date(new Date(value).getTime()+8*3600000).toISOString().slice(0,16).replace('T',' ') : '待确认'
Page({
  data:{loading:true,error:'',order:null,applied:false,submitting:false},
  onLoad(options){this.id=Number(options.id)},
  onShow(){this.load()},
  async load(){
    this.setData({loading:true,error:''})
    try{
      const response=await auth.request('/custom-requests/'+this.id+'/detail')
      const order=response.order
      if(order.publisher_avatar)order.publisher_avatar=require("../../utils/config").apiBaseUrl+order.publisher_avatar
      const labels={unpaid:'待付款',open:'待选择歌手',assigned:'待演出',completed:'已完成',cancelled:'已取消',refunding:'退款中',refunded:'已退款',partial_refunding:'部分退款中',partially_refunded:'已完成 · 部分退款'}
      const results={pending:'已申请，等待选择',selected:'已入选，查看演出',not_selected:'本场演出未入选',cancelled:'预约已取消',none:'申请出演'}
      this.setData({owner:response.owner,applied:response.applied,canApply:response.canApply,result:response.result,buttonText:results[response.result],deadline:format(response.deadline),
        order:{...order,statusText:labels[order.status]||order.status,amount:(order.amount_cents/100).toFixed(2),start:format(order.service_time),end:format(order.service_end_time)}})

    }catch(error){this.setData({error:error.message,order:null})}
    finally{this.setData({loading:false})}
  },
  async apply(){
    if(this.data.owner){wx.navigateTo({url:'/pages/orders/orders?view=user'});return}
    if(this.data.result==='selected'){wx.navigateTo({url:'/pages/applications/applications?id='+this.id});return}
    if(this.data.submitting||!this.data.canApply)return
    this.setData({submitting:true})
    try{await auth.request('/custom-requests/'+this.id+'/apply','POST');await this.load();wx.showToast({title:'申请已提交'})}
    catch(error){wx.showToast({title:error.message,icon:'none'})}
    finally{this.setData({submitting:false})}
  },
  login(){wx.navigateTo({url:'/pages/login/login'})},
  performances(){wx.navigateTo({url:'/pages/orders/orders?view=singer'})},
  onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())}
})
