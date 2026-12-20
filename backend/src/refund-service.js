const pay = require('./wechat-pay')
exports.process = async function processRefund(pool,id,manual=false) {
 const db=await pool.getConnection()
 const lock='dingge_refund_'+id
 let acquired=false
 try{
  const [[l]]=await db.execute('SELECT GET_LOCK(?,0) AS acquired',[lock])
  acquired=Boolean(l.acquired)
  if(!acquired)return {message:'退款正在处理中'}
  const [[r]]=await db.execute('SELECT r.*,b.trade_no,b.amount_cents FROM booking_refunds r JOIN custom_requests b ON b.id=r.request_id WHERE r.request_id=?',[id])
  if(!r)throw Error('退款记录不存在')
  if(r.status==='success')return {message:'退款已成功'}
  if(r.status==='closed')throw Error('退款已关闭，请核查微信商户平台')
  if(r.status==='failed'&&!manual)return {message:'等待人工处理'}
  await db.execute("UPDATE booking_refunds SET attempts=attempts+1,last_attempt_at=UTC_TIMESTAMP(),last_error=NULL WHERE request_id=?",[id])
  try{
   if(!pay.available()&&r.refund_cents>0)throw Error('微信支付配置未完成，请完善后重新处理')
   const result=r.refund_cents===0?{status:'SUCCESS',amount:{refund:0},out_refund_no:r.refund_no}:await pay.processRefund(r.trade_no,r.refund_no,r.amount_cents,r.refund_cents)
   if(result.out_refund_no!==r.refund_no||result.amount?.refund!==r.refund_cents)throw Error('退款响应编号或金额校验失败')
   if(!['SUCCESS','PROCESSING','ABNORMAL','CLOSED'].includes(result.status))throw Error('退款渠道返回未知状态')
   const status={SUCCESS:'success',PROCESSING:'processing',ABNORMAL:'failed',CLOSED:'closed'}[result.status]
   const error=status==='failed'?'微信退款异常，请核查商户平台后重试':status==='closed'?'微信退款已关闭，请核查商户平台':null
   await db.beginTransaction()
   await db.execute('UPDATE booking_refunds SET status=?,provider_status=?,last_error=? WHERE request_id=?',[status,result.status,error,id])
   if(status==='success')await db.execute("UPDATE custom_requests SET status=CASE WHEN status='partial_refunding' THEN 'partially_refunded' ELSE 'refunded' END WHERE id=? AND status IN ('refunding','partial_refunding')",[id])
   await db.execute('INSERT INTO refund_attempts(request_id,status,message,source) VALUES(?,?,?,?)',[id,status,error||'渠道状态已更新',manual?'admin':'automatic'])
   await db.commit()
   return {message:status==='success'?'退款成功':status==='processing'?'微信退款处理中':error}
  }catch(error){
   await db.rollback()
   const message=String(error.message||'退款处理失败').slice(0,500)
   await db.execute("UPDATE booking_refunds SET status='failed',last_error=? WHERE request_id=?",[message,id])
   await db.execute("INSERT INTO refund_attempts(request_id,status,message,source) VALUES(?,'failed',?,?)",[id,message,manual?'admin':'automatic'])
   return {message}
  }
 }finally{
  if(acquired)await db.execute('SELECT RELEASE_LOCK(?)',[lock])
  db.release()
 }
}
exports.register=function(app,pool,admin){
 app.get('/api/admin/refunds',admin,async(req,res)=>{
  const [items]=await pool.query('SELECT r.*,b.title,b.trade_no FROM booking_refunds r JOIN custom_requests b ON b.id=r.request_id ORDER BY r.created_at DESC LIMIT 300')
  res.json({items})
 })
 app.get('/api/admin/refunds/:id/history',admin,async(req,res)=>{
  const [items]=await pool.execute('SELECT * FROM refund_attempts WHERE request_id=? ORDER BY id DESC LIMIT 100',[req.params.id])
  res.json({items})
 })
 app.post('/api/admin/refunds/:id/retry',admin,async(req,res)=>{
  try{res.json(await exports.process(pool,req.params.id,true))}
  catch(error){res.status(409).json({message:error.message})}
 })
}
