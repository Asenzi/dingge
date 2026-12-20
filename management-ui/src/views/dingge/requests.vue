<template>
 <div class="app-container">
  <el-card shadow="never">
   <template #header><strong>定制预约需求</strong><el-button link @click="load">刷新</el-button></template>
   <el-table :data="items">
    <el-table-column prop="title" label="需求"/><el-table-column label="开始时间" min-width="155"><template #default="{row}">{{time(row.service_time)}}</template></el-table-column>
    <el-table-column prop="region" label="区域"/><el-table-column prop="address" label="地址"/><el-table-column prop="style" label="类型"/>
    <el-table-column prop="description" label="要求"/><el-table-column prop="contact_name" label="联系人"/><el-table-column prop="contact_phone" label="电话"/>
    <el-table-column prop="performer_count" label="人数"/><el-table-column label="金额"><template #default="{row}">¥{{money(row.amount_cents)}}</template></el-table-column>
    <el-table-column label="状态"><template #default="{row}">{{labels[row.status]}}</template></el-table-column>
    <el-table-column label="操作"><template #default="{row}"><el-button link @click="applicants(row)">申请歌手</el-button><el-button v-if="row.status==='open'" link type="primary" @click="select(row)">安排歌手</el-button><el-button v-if="row.status==='assigned'" link @click="finish(row)">确认履约</el-button></template></el-table-column>
   </el-table>
  </el-card>
  <el-card shadow="never">
   <template #header><strong>定制预约退款</strong><el-button link @click="load">刷新进度</el-button></template>
   <el-table :data="refunds">
    <el-table-column prop="title" label="预约" min-width="160"/>
    <el-table-column prop="refund_no" label="退款单号" min-width="220"/>
    <el-table-column label="退款金额"><template #default="{row}">¥{{money(row.refund_cents)}}</template></el-table-column>
    <el-table-column label="进度"><template #default="{row}">{{refundLabels[row.status]||row.status}}</template></el-table-column>
    <el-table-column prop="provider_status" label="微信状态"/>
    <el-table-column prop="last_error" label="失败原因" min-width="240"/>
    <el-table-column prop="attempts" label="处理次数"/>
    <el-table-column label="上次处理" min-width="170"><template #default="{row}">{{row.last_attempt_at?time(row.last_attempt_at):'尚未处理'}}</template></el-table-column>
    <el-table-column label="操作" min-width="180"><template #default="{row}">
     <el-button link @click="refundHistory(row)">处理记录</el-button>
     <el-button v-if="!['success','closed'].includes(row.status)" link type="primary" :disabled="retrying!==null" @click="retryRefund(row)">{{row.status==='processing'?'查询进度':'重新处理'}}</el-button>
    </template></el-table-column>
   </el-table>
  </el-card>
  <el-card shadow="never"><template #header>演出异常</template>
   <el-table :data="issues"><el-table-column prop="title" label="预约"/><el-table-column prop="name" label="歌手"/><el-table-column prop="kind" label="类型"/><el-table-column prop="reason" label="原因"/><el-table-column prop="status" label="处理状态"/><el-table-column prop="resolution" label="处理说明"/><el-table-column label="操作"><template #default="{row}"><el-button link @click="openSettlement(row)">按实际履约结算</el-button><el-button v-if="row.status==='pending'" link @click="resolveIssue(row,'replace')">更换歌手</el-button><el-button v-if="row.status==='pending'" link @click="resolveIssue(row,'dismiss')">核实后关闭</el-button></template></el-table-column></el-table>
  </el-card>
  <el-card shadow="never"><template #header>歌手欠款处理</template>
   <el-table :data="debts"><el-table-column prop="name" label="歌手"/><el-table-column label="欠款"><template #default="{row}">¥{{money(-row.balance)}}</template></el-table-column><el-table-column label="操作"><template #default="{row}"><el-button link type="primary" @click="repay(row)">登记实际还款</el-button></template></el-table-column></el-table>
   <el-table :data="repayments"><el-table-column prop="name" label="还款歌手"/><el-table-column label="金额"><template #default="{row}">¥{{money(row.amount_cents)}}</template></el-table-column><el-table-column prop="reference_no" label="收款流水"/><el-table-column prop="note" label="备注"/></el-table>
  </el-card>
  <el-card shadow="never"><template #header>歌手提现</template>
   <el-table :data="withdrawals"><el-table-column prop="name" label="歌手"/><el-table-column label="金额"><template #default="{row}">¥{{money(row.amount_cents)}}</template></el-table-column>
    <el-table-column label="状态"><template #default="{row}">{{labels[row.status]}}</template></el-table-column>
    <el-table-column prop="reference_no" label="打款流水"/><el-table-column prop="reason" label="退回原因"/>
    <el-table-column label="操作"><template #default="{row}"><el-button v-if="row.status==='pending'" link @click="review(row,'processing')">受理</el-button><el-button v-if="row.status==='pending'" link @click="review(row,'rejected')">退回</el-button><el-button v-if="row.status==='processing'" link @click="review(row,'paid')">登记打款</el-button></template></el-table-column>
   </el-table>
  </el-card>
  <el-dialog v-model="settling" title="实际演唱时长核算" width="680px">
   <p>缺席填写0分钟，完整演出填写约定时长。退款按该歌手原费用乘以未履约时长比例计算，金额四舍五入到分。</p>
   <el-table :data="settlementRows"><el-table-column prop="name" label="歌手"/><el-table-column label="实际分钟"><template #default="{row}"><el-input-number v-model="row.actualMinutes" :min="0" :max="scheduledMinutes" :precision="0"/></template></el-table-column><el-table-column label="约定分钟"><template #default>{{scheduledMinutes}}</template></el-table-column><el-table-column label="预计退款"><template #default="{row}">¥{{money(Math.round(row.gross_cents*(scheduledMinutes-row.actualMinutes)/scheduledMinutes))}}</template></el-table-column></el-table>
   <el-input v-model="settlementNote" type="textarea" maxlength="500" placeholder="填写与用户、歌手核实的实际履约情况"/>
   <template #footer><el-button type="primary" :loading="settlementBusy" @click="saveSettlement">确认核算并发起退款</el-button></template>
  </el-dialog>
  <el-dialog v-model="visible" title="安排演出歌手" width="480px"><p>{{current?.title}} · 需 {{current?.performer_count}} 位歌手</p>
   <el-select v-model="ids" multiple filterable placeholder="选择已电话确认的歌手"><el-option v-for="s in singers" :key="s.id" :value="s.id" :label="[s.name,s.city,s.phone].filter(Boolean).join(' · ')"/></el-select>
   <template #footer><el-button type="primary" :disabled="ids.length!==current?.performer_count || busy" @click="assign">已电话确认，派单</el-button></template>
  </el-dialog>
 </div>
</template>
<script setup>
import {ref,onMounted} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {getToken} from '@/utils/auth'
const settling=ref(false),settlementRows=ref([]),scheduledMinutes=ref(0),settlementId=ref(null),settlementNote=ref(""),settlementBusy=ref(false)
const issues=ref([])
const debts=ref([]),repayments=ref([])
const refunds=ref([]),retrying=ref(null)
const refundLabels={pending:"待处理",processing:"退款中",failed:"处理失败",success:"已退款",closed:"已关闭"}
const items=ref([]),withdrawals=ref([]),singers=ref([]),current=ref(null),visible=ref(false),ids=ref([]),busy=ref(false)
const labels={unpaid:'待付款',open:'待派单',partial_refunding:'部分退款中',partially_refunded:'已完成 · 部分退款',assigned:'待演出',completed:'已完成',refunding:'退款中',refunded:'已退款',cancelled:'已取消',pending:'待处理',processing:'打款中',paid:'已打款',rejected:'已退回'}
const money=n=>(n/100).toFixed(2)
const time=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
async function api(path,data){
 const response=await fetch('/business-api/admin/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+getToken(),'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})
 const value=await response.json()
 if(!response.ok)throw Error(value.message||'请求失败')
 return value
}
async function load(){
 try{const [requests,finance,artists,refundResult,debtResult,issueResult]=await Promise.all([api('custom-requests'),api('booking-finance'),api('dispatch-singers'),api('refunds'),api('wallet-debts'),api('performance-issues')])
 issues.value=issueResult.items;refunds.value=refundResult.items;debts.value=debtResult.items;repayments.value=debtResult.repayments
 items.value=requests.items;withdrawals.value=finance.withdrawals;singers.value=artists.singers}catch(e){ElMessage.error(e.message)}
}
function select(row){current.value=row;ids.value=[];visible.value=true}
async function assign(){
 busy.value=true
 try{await api('custom-requests/'+current.value.id+'/assign',{singerIds:ids.value,phoneConfirmed:true});visible.value=false;await load()}catch(e){ElMessage.error(e.message)}finally{busy.value=false}
}
async function applicants(row){
 try{const {items}=await api('custom-requests/'+row.id+'/applicants');await ElMessageBox.alert(items.length?items.map(s=>s.name+' · '+s.city+' · ID '+s.singer_id).join('；'):'暂无歌手申请','申请出演的歌手')}catch(e){if(e.message)ElMessage.error(e.message)}
}
async function finish(row){
 try{await ElMessageBox.confirm('确认本场演出已经结束？');await api('custom-requests/'+row.id+'/complete',{});await load()}catch(e){if(e.message)ElMessage.error(e.message)}
}
async function review(row,status){
 try{
 const data={status}
 if(status==='processing')await ElMessageBox.confirm('确认受理这笔提现？')
 else {const paid=status==='paid';const result=await ElMessageBox.prompt(paid?'请填写已实际打款的流水号':'请填写退回原因');data[paid?'reference':'reason']=result.value}
 await api('withdrawals/'+row.id+'/review',data);await load()
 }catch(e){if(e.message)ElMessage.error(e.message)}
}
async function retryRefund(row){
 try{
  await ElMessageBox.confirm('将使用原退款单号向微信查询或重试。确认继续？','处理退款')
  retrying.value=row.request_id
  const result=await api('refunds/'+row.request_id+'/retry',{})
  await load()
  ElMessage.info(result.message)
 }catch(e){if(e.message)ElMessage.error(e.message)}
 finally{retrying.value=null}
}
async function refundHistory(row){
 try{
  const {items}=await api('refunds/'+row.request_id+'/history')
  await ElMessageBox.alert(items.length?items.map(i=>time(i.created_at)+' '+(i.source==='admin'?'管理员':'自动任务')+' '+(refundLabels[i.status]||i.status)+' '+(i.message||'')).join('\n'):'暂无处理记录','退款处理记录',{customStyle:{whiteSpace:'pre-wrap'}})
 }catch(e){if(e.message)ElMessage.error(e.message)}
}
async function repay(row){
 try{
  const amount=await ElMessageBox.prompt('填写已实际收到的还款金额（元）','登记还款')
  if(!/^\d+(\.\d{1,2})?$/.test(amount.value))throw Error('金额格式无效')
  const reference=await ElMessageBox.prompt('填写实际收款流水号','登记还款')
  const note=await ElMessageBox.prompt('填写还款说明','登记还款')
  await api('wallet-debts/'+row.id+'/repay',{amount_cents:Math.round(Number(amount.value)*100),reference:reference.value,note:note.value})
  await load()
 }catch(e){if(e.message)ElMessage.error(e.message)}
}
async function resolveIssue(row,action){
 try{
  let replacementId
  if(action==='replace'){
   const candidates=singers.value.filter(s=>s.id!==row.singer_id)
   const value=await ElMessageBox.prompt(candidates.map(s=>s.id+' '+s.name+' '+(s.city||'')).join('；'),'填写已协商确认的替换歌手ID')
   replacementId=Number(value.value)
  }
  const note=await ElMessageBox.prompt('填写核实结果、与发布者及歌手的协商情况','异常处理说明')
  await api('performance-issues/'+row.id+'/resolve',{action,replacementId,note:note.value})
  await load()
 }catch(e){if(e.message)ElMessage.error(e.message)}
}
async function openSettlement(row){
 try{
  const r=await api('custom-requests/'+row.request_id+'/settlement')
  if(r.settlement)throw Error('本单已核算，可在退款列表查看进度')
  scheduledMinutes.value=r.minutes;settlementId.value=row.request_id;settlementNote.value=''
  settlementRows.value=r.items.map(a=>({...a,actualMinutes:r.minutes}))
  settling.value=true
 }catch(e){ElMessage.error(e.message)}
}
async function saveSettlement(){
 if(settlementBusy.value)return
 try{
  await ElMessageBox.confirm('请确认全部歌手的实际时长和核实说明，提交后将调整歌手收入并原路退款。')
  settlementBusy.value=true
  await api('custom-requests/'+settlementId.value+'/settlement',{performers:settlementRows.value.map(a=>({singerId:a.singer_id,actualMinutes:a.actualMinutes})),note:settlementNote.value})
  settling.value=false;await load();ElMessage.success('核算已提交')
 }catch(e){if(e.message)ElMessage.error(e.message)}finally{settlementBusy.value=false}
}
onMounted(load)
</script>
<style scoped>.el-card+.el-card{margin-top:18px}</style>
