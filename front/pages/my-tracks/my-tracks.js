const auth=require('../../utils/auth')
const empty=()=>({title:'',artist:'',style:'',description:''})
Page({
 data:{tracks:[],form:empty(),editingId:null,saving:false,loading:true,loadFailed:false},
 async onShow(){if(!auth.session()){wx.navigateTo({url:'/pages/login/login'});return}this.setData({loading:true,loadFailed:false});try{const result=await auth.request('/singer/tracks');this.setData({tracks:result.tracks})}catch(e){this.setData({loadFailed:true});wx.showToast({title:e.message,icon:'none'})}finally{this.setData({loading:false})}},
 onInput(e){this.setData({['form.'+e.currentTarget.dataset.field]:e.detail.value})},
 edit(e){const track=this.data.tracks.find(t=>t.id===Number(e.currentTarget.dataset.id));if(track){const {title,artist,style,description}=track;this.setData({editingId:track.id,form:{title,artist,style,description}});wx.pageScrollTo({scrollTop:0})}},
 cancel(){this.setData({editingId:null,form:empty()})},
 async save(){if(this.data.saving)return;if(!this.data.form.title.trim()||!this.data.form.artist.trim()){wx.showToast({title:'请填写歌名和原唱',icon:'none'});return}this.setData({saving:true});try{await auth.request('/singer/tracks'+(this.data.editingId?'/'+this.data.editingId:''),this.data.editingId?'PUT':'POST',this.data.form);this.cancel();await this.onShow();wx.showToast({title:'已提交审核',icon:'success'})}catch(e){wx.showToast({title:e.message,icon:'none'})}finally{this.setData({saving:false})}},
 remove(e){wx.showModal({title:'删除曲目',content:'确定删除这首曲目吗？',success:async r=>{if(!r.confirm)return;try{await auth.request('/singer/tracks/'+e.currentTarget.dataset.id,'DELETE');if(this.data.editingId===Number(e.currentTarget.dataset.id))this.cancel();this.onShow()}catch(error){wx.showToast({title:error.message,icon:'none'})}}})}
})
