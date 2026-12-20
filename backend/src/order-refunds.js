const pay=require('./wechat-pay'),business=require('./booking-business')
exports.process=async(pool,id,manual=false)=>{
 const db=await pool.getConnection(),lock='dingge_order_refund_'+id
 let acquired=false
 try{
  const [[l]]=await db.execute('SELECT GET_LOCK(?,0) AS acquired',[lock]);acquired=Boolean(l.acquired)
  if(!acquired)return {message:'退款正在处理'}
  const [[r]]=await db.execute('SELECT c.*,o.order_no,p.transaction_id FROM cancellation_records c JOIN orders o ON o.id=c.order_id LEFT JOIN order_payments p ON p.order_id=o.id WHERE c.order_id=?',[id])
  if(!r)throw Error('退款不存在')
  if(r.refund_status==='success')return {message:'退款已成功'}
  if(r.refund_status==='closed')throw Error('退款已关闭，请核查商户平台')
  if(r.refund_status==='failed'&&!manual)return
  await db.execute('UPDATE cancellation_records SET attempts=attempts+1 WHERE order_id=?',[id])
  try{
   if(!r.transaction_id)throw Error('缺少已核验的支付流水，请核查历史订单')
   if(!pay.available()&&r.refund_cents>0)throw Error('微信支付参数未配置完整')
   const result=r.refund_cents===0?{status:'SUCCESS',out_refund_no:'RF'+r.order_no,amount:{refund:0}}:await pay.processRefund(r.order_no,'RF'+r.order_no,r.total_cents,r.refund_cents)
   if(result.out_refund_no!=='RF'+r.order_no||result.amount?.refund!==r.refund_cents)throw Error('退款响应校验失败')
   const status={SUCCESS:'success',PROCESSING:'processing',ABNORMAL:'failed',CLOSED:'closed'}[result.status]
   if(!status)throw Error('未知退款状态')
   await db.beginTransaction()
   await db.execute('UPDATE cancellation_records SET refund_status=?,provider_status=?,last_error=? WHERE order_id=?',[status,result.status,['failed','closed'].includes(status)?'请核查微信商户平台退款状态':null,id])
   if(status==='success'){
    const [updated]=await db.execute("UPDATE orders SET status='refunded' WHERE id=? AND status='refunding'",[id])
    if(updated.affectedRows)await db.execute("INSERT INTO order_events(order_id,actor_type,from_status,to_status) VALUES(?,'admin','refunding','refunded')",[id])
   }
   await db.commit()
   return {message:status==='success'?'退款成功':status==='processing'?'退款处理中':'请核查退款异常'}
  }catch(e){
   await db.rollback()
   await db.execute("UPDATE cancellation_records SET refund_status='failed',last_error=? WHERE order_id=?",[String(e.message).slice(0,500),id])
   return {message:e.message}
  }
 }finally{if(acquired)await db.execute('SELECT RELEASE_LOCK(?)',[lock]);db.release()}
}
exports.tick=async pool=>{
 const [rows]=await pool.query("SELECT order_id FROM cancellation_records WHERE refund_status IN ('pending','processing') LIMIT 100")
 for(const r of rows)await exports.process(pool,r.order_id)
}
exports.register=(app,pool,admin)=>{
 app.post('/api/admin/order-refunds/:id/retry',admin,async(req,res)=>{
  try{res.json(await exports.process(pool,req.params.id,true))}
  catch(e){res.status(409).json({message:e.message})}
 })
}
