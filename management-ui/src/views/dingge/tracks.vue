<template>
 <div class="app-container">
  <el-card shadow="never">
   <template #header><div class="heading"><strong>曲目定价审核</strong><div><el-radio-group v-model="filter" size="small"><el-radio-button value="pending">待审核</el-radio-button><el-radio-button value="all">全部</el-radio-button></el-radio-group><el-button style="margin-left:12px" @click="load">刷新</el-button></div></div></template>
   <el-table v-loading="loading" :data="shown">
    <el-table-column prop="singer_name" label="歌手"/>
    <el-table-column prop="title" label="歌名"/>
    <el-table-column prop="artist" label="原唱"/>
    <el-table-column prop="style" label="风格"/>
    <el-table-column prop="description" label="说明" min-width="180" show-overflow-tooltip/>
    <el-table-column label="价格（元）"><template #default="{row}">{{row.price_cents?(row.price_cents/100).toFixed(2):'未定价'}}</template></el-table-column>
    <el-table-column label="状态"><template #default="{row}"><el-tag :type="row.status==='published'?'success':row.status==='rejected'?'danger':'warning'">{{labels[row.status]}}</el-tag></template></el-table-column>
    <el-table-column label="操作" width="120"><template #default="{row}"><el-button link type="primary" @click="open(row)">{{row.status==='pending'?'定价审核':'修改'}}</el-button></template></el-table-column>
   </el-table>
  </el-card>
  <el-dialog v-model="visible" title="曲目定价" width="420px">
   <template v-if="selected">
    <p>{{selected.singer_name}} · {{selected.title}}（{{selected.artist}}）</p>
    <el-form label-width="90px">
     <el-form-item label="价格（元）"><el-input-number v-model="price" :min="0.01" :max="100000" :precision="2" :step="10"/></el-form-item>
    </el-form>
   </template>
   <template #footer><el-button @click="visible=false">取消</el-button><el-button type="danger" :loading="saving" @click="save('rejected')">驳回</el-button><el-button type="primary" :loading="saving" :disabled="!price" @click="save('published')">定价并上架</el-button></template>
  </el-dialog>
 </div>
</template>
<script setup>
import {ref,computed,onMounted} from 'vue'
import {getToken} from '@/utils/auth'
import {ElMessage} from 'element-plus'
const items=ref([]),loading=ref(false),visible=ref(false),saving=ref(false),selected=ref(null),price=ref(null),filter=ref('pending')
const labels={pending:'待审核',published:'已上架',rejected:'已驳回'}
const shown=computed(()=>filter.value==='all'?items.value:items.value.filter(t=>t.status==='pending'))
async function api(path,method='GET',data){const r=await fetch('/business-api/admin/'+path,{method,headers:{Authorization:'Bearer '+getToken(),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const v=await r.json();if(!r.ok)throw Error(v.message||'请求失败');return v}
async function load(){loading.value=true;try{items.value=(await api('tracks')).tracks}catch(e){ElMessage.error(e.message)}finally{loading.value=false}}
function open(row){selected.value=row;price.value=row.price_cents?row.price_cents/100:null;visible.value=true}
async function save(status){
 // 驳回不需要价格；上架必须定价
 const cents=price.value?Math.round(price.value*100):null
 if(status==='published'&&!cents){ElMessage.warning('请填写价格');return}
 saving.value=true
 try{await api('tracks/'+selected.value.id,'PATCH',status==='published'?{status,price_cents:cents}:{status});visible.value=false;await load();ElMessage.success(status==='published'?'已上架':'已驳回')}catch(e){ElMessage.error(e.message)}finally{saving.value=false}
}
onMounted(load)
</script>
<style scoped>.heading{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}</style>
