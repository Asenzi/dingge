<template>
 <div class="app-container">
  <el-card shadow="never">
   <template #header><div class="heading"><strong>活动管理</strong><div><el-button type="primary" @click="visible=true">发布活动</el-button><el-button @click="load">刷新</el-button></div></div></template>
   <el-table v-loading="loading" :data="items">
    <el-table-column prop="title" label="活动"/>
    <el-table-column label="开始时间" min-width="160"><template #default="{row}">{{time(row.starts_at)}}</template></el-table-column>
    <el-table-column prop="address" label="地点" min-width="180" show-overflow-tooltip/>
    <el-table-column prop="capacity" label="人数上限"/>
    <el-table-column label="状态"><template #default="{row}"><el-tag :type="row.status==='published'?'success':'info'">{{row.status==='published'?'报名中':'已取消'}}</el-tag></template></el-table-column>
    <el-table-column label="操作"><template #default="{row}"><el-button v-if="row.status==='published'" link type="danger" @click="cancel(row)">取消活动</el-button></template></el-table-column>
   </el-table>
  </el-card>
  <el-dialog v-model="visible" title="发布活动" width="560px" @closed="reset">
   <el-form label-width="90px">
    <el-form-item label="标题"><el-input v-model="form.title" maxlength="80" show-word-limit/></el-form-item>
    <el-form-item label="开始时间"><el-date-picker v-model="form.starts_at" type="datetime" placeholder="选择时间" :disabled-date="d=>d<new Date(new Date().toDateString())"/></el-form-item>
    <el-form-item label="地点"><el-input v-model="form.address" maxlength="300"/></el-form-item>
    <el-form-item label="人数上限"><el-input-number v-model="form.capacity" :min="1" :max="10000"/></el-form-item>
    <el-form-item label="介绍"><el-input v-model="form.description" type="textarea" :rows="5" maxlength="5000" show-word-limit/></el-form-item>
   </el-form>
   <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" :loading="saving" @click="create">发布</el-button></template>
  </el-dialog>
 </div>
</template>
<script setup>
import {ref,onMounted} from 'vue'
import {getToken} from '@/utils/auth'
import {ElMessage,ElMessageBox} from 'element-plus'
const items=ref([]),loading=ref(false),visible=ref(false),saving=ref(false)
const blank=()=>({title:'',starts_at:null,address:'',capacity:20,description:''})
const form=ref(blank())
const time=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
async function api(path,method='GET',data){const r=await fetch('/business-api/admin/'+path,{method,headers:{Authorization:'Bearer '+getToken(),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const v=await r.json();if(!r.ok)throw Error(v.message||'请求失败');return v}
async function load(){loading.value=true;try{items.value=(await api('activities')).items}catch(e){ElMessage.error(e.message)}finally{loading.value=false}}
function reset(){form.value=blank()}
async function create(){
 const f=form.value
 if(!f.title.trim()||!f.address.trim()||!f.starts_at){ElMessage.warning('请填写标题、时间和地点');return}
 if(new Date(f.starts_at)<=new Date()){ElMessage.warning('开始时间需晚于现在');return}
 saving.value=true
 try{await api('activities','POST',{...f,title:f.title.trim(),address:f.address.trim(),starts_at:new Date(f.starts_at).toISOString()});visible.value=false;await load();ElMessage.success('活动已发布')}catch(e){ElMessage.error(e.message)}finally{saving.value=false}
}
async function cancel(row){
 try{await ElMessageBox.confirm('取消后用户将无法再报名，已报名用户不会收到自动通知。确定取消「'+row.title+'」？','取消活动',{type:'warning'})}catch(_){return}
 try{await api('activities/'+row.id+'/cancel','PATCH');await load();ElMessage.success('已取消')}catch(e){ElMessage.error(e.message)}
}
onMounted(load)
</script>
<style scoped>.heading{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}</style>
