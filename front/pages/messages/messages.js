const auth=require('../../utils/auth')
function readKey(){return 'dingge_read_messages_'+(auth.session()?.user.id||'guest')}
Page({
 data:{items:[],loading:false,error:''},
 onShow(){return this.load()},
 async load(){
  this.setData({loading:true,error:''})
  try{
   const role=wx.getStorageSync('dingge_active_role')==='singer'?'singer':'user'
   const {items}=await auth.request('/messages?view='+role)
   const read=wx.getStorageSync(readKey())||{}
   this.setData({items:items.map(item=>({...item,read:Boolean(read[item.key])}))})
  }catch(error){this.setData({error:error.message})}
  finally{this.setData({loading:false})}
 },
 open(event){
  const item=this.data.items.find(row=>row.key===event.currentTarget.dataset.key)
  if(!item)return
  const read=wx.getStorageSync(readKey())||{}
  read[item.key]=true;wx.setStorageSync(readKey(),read)
  wx.navigateTo({url:item.url})
 },
 readAll(){
  const read=wx.getStorageSync(readKey())||{}
  for(const item of this.data.items)read[item.key]=true
  wx.setStorageSync(readKey(),read)
  this.setData({items:this.data.items.map(item=>({...item,read:true}))})
 },
 onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())}
})
