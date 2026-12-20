const { payOrder } = require('../../utils/payment')
const auth=require('../../utils/auth')
Page({
  toggleFees() { this.setData({ showFees: !this.data.showFees }) },
  data:{showFees:false,singer:null,song:null,services:[],paymentAvailable:false,serviceIndex:0,error:'',loading:true,type:'reserve',day:'',time:'19:00',endTime:'20:00',address:'',contactName:'',contactPhone:'',remark:'',saving:false},onLoad(o){this.options=o;if(o.day&&o.time)this.setData({day:o.day,time:o.time,type:'reserve'});if(o.type==='now')this.setData({type:'now'});this.load()},async load(){this.setData({loading:true,error:''});try{const [{singer},{services,paymentAvailable}]=await Promise.all([auth.request('/catalog/singers/'+this.options.sid,'GET',null,false),auth.request('/catalog/service-rates','GET',null,false)]);const song=singer.songs.find(s=>String(s.id)===this.options.songId);if(this.options.songId&&!song)throw Error('曲目已下架，请返回重新选择');const selected=services.find(service=>service.id===this.options.serviceId);if(this.options.serviceId&&!selected)throw Error('演出场景已下架');if(!services.length)throw Error('暂无可预约服务');const options=selected?services.filter(service=>service.priceCents===selected.priceCents&&service.note===selected.note):services;this.setData({singer,paymentAvailable:paymentAvailable===true,song:song||null,serviceIndex:selected?options.findIndex(service=>service.id===selected.id):0,services:options.map(service=>({...service,price:service.priceCents/100}))})}catch(e){this.setData({error:e.message})}finally{this.setData({loading:false})}},selectService(e){this.setData({serviceIndex:Number(e.detail.value)})},input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value})},type(e){this.setData({type:e.currentTarget.dataset.type})},async submit(){if(this.data.saving)return;if(!auth.session()){wx.navigateTo({url:'/pages/login/login'});return}const d=this.data;const service=d.services[d.serviceIndex];if(!service)return;if(!d.contactName.trim()||!/^1[3-9]\d{9}$/.test(d.contactPhone)||!d.address.trim()){wx.showToast({title:'请完善联系人、手机号和地址',icon:'none'});return}if(d.type==='reserve'&&(!d.day||Date.parse(d.day+'T'+d.time+':00+08:00')<=Date.now())){wx.showToast({title:'请选择未来的预约时间',icon:'none'});return}this.setData({saving:true});try{if(!this.createdOrderId){const r=await auth.request('/orders','POST',{singerId:d.singer.id,...(d.song?{trackId:d.song.id}:{}),serviceId:service.id,type:d.type,time:d.day+'T'+d.time+':00+08:00',endTime:d.type==='reserve'?d.day+'T'+d.endTime+':00+08:00':undefined,address:d.address,contactName:d.contactName,contactPhone:d.contactPhone,remark:d.remark});this.createdOrderId=r.id}
      let paymentError
      try {
        if (d.paymentAvailable) await payOrder(this.createdOrderId)
      } catch (error) {
        paymentError = error.message
      }
      wx.redirectTo({
        url: '/pages/order-detail/order-detail?id=' + this.createdOrderId,
        success: () => {
          if (paymentError) wx.showToast({ title: paymentError, icon: 'none' })
        },
        fail: () => wx.showToast({ title: paymentError || '请在我的订单查看支付状态', icon: 'none' })
      })}catch(e){wx.showToast({title:e.message,icon:'none'})}finally{this.setData({saving:false})}}})
