const pay=require('./wechat-pay'),business=require('./booking-business')
exports.deadline=o=>{
 const p=typeof o.cancellation_policy==='string'?JSON.parse(o.cancellation_policy):o.cancellation_policy
 return new Date(o.service_time).getTime()-(o.service_type==='now'?0:(p?.unassignedHours||5)*3600000)
}
async function applyPayment(db,o,result){
 const [[u]]=await db.execute('SELECT openid FROM users WHERE id=?',[o.user_id])
 if(result.trade_state!=='SUCCESS'||result.appid!==process.env.WECHAT_APP_ID||result.mchid!==process.env.WECHAT_PAY_MCH_ID||result.out_trade_no!==o.order_no||result.amount?.total!==o.total_cents||result.payer?.openid!==u.openid||typeof result.transaction_id!=='string'||!result.transaction_id)throw Error('支付结果校验失败')
 const [[saved]]=await db.execute('SELECT transaction_id FROM order_payments WHERE order_id=?',[o.id])
 if(saved?.transaction_id){if(saved.transaction_id!==result.transaction_id)throw Error('支付流水不匹配');return}
 if(!['unpaid','cancelled'].includes(o.status))throw Error('订单状态与支付结果不符')
 await db.execute('INSERT INTO order_payments(order_id,transaction_id,checked_at) VALUES(?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE transaction_id=VALUES(transaction_id),checked_at=UTC_TIMESTAMP()',[o.id,result.transaction_id])
 const cancelled=o.status==='cancelled'
 await db.execute("UPDATE orders SET status='paid' WHERE id=?",[o.id])
 await db.execute("INSERT INTO order_events(order_id,actor_type,from_status,to_status) VALUES(?,'admin',?,'paid')",[o.id,o.status])
 o.status='paid'
 if(cancelled||exports.deadline(o)<=Date.now()){await require('./cancellation-policy').cancel(db,o,'system','late_payment');o.status='refunding'}
}
exports.confirm=(pool,number,result)=>business.transaction(pool,async db=>{
 const [[o]]=await db.execute('SELECT * FROM orders WHERE order_no=? FOR UPDATE',[number])
 if(!o)throw Error('订单不存在')
 await applyPayment(db,o,result)
})
exports.beforeCancel=async(db,o)=>{
 if(o.status!=='unpaid')return
 const [[payment]]=await db.execute('SELECT initiated_at FROM order_payments WHERE order_id=?',[o.id])
 if(!payment?.initiated_at)return
 const result=await pay.query(o.order_no)
 if(result.trade_state==='SUCCESS'){
  await applyPayment(db,o,result)
  return
 }
 if(!['CLOSED','REVOKED','PAYERROR','NOT_CREATED'].includes(result.trade_state))
  await pay.request('POST','/v3/pay/transactions/out-trade-no/'+o.order_no+'/close',{mchid:process.env.WECHAT_PAY_MCH_ID})
}
exports.register=function(app,pool,auth){
 app.post('/api/orders/:id/payment',auth,async(req,res)=>{
  try{
   const params=await business.transaction(pool,async db=>{
    const [[o]]=await db.execute('SELECT * FROM orders WHERE id=? AND user_id=? FOR UPDATE',[req.params.id,req.user.id])
    if(!o||o.status!=='unpaid')throw Error('当前订单不可支付，请刷新')
    const cutoff=exports.deadline(o)
    if(cutoff<=Date.now()+60000)throw Error('已过付款及派单截止时间，请重新预约')
    if(!pay.available()){const error=Error('微信支付参数未配置完整，订单已保留');error.status=503;throw error}
    const [[u]]=await db.execute('SELECT openid FROM users WHERE id=?',[req.user.id])
    await db.execute('INSERT INTO order_payments(order_id,initiated_at) VALUES(?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE initiated_at=UTC_TIMESTAMP()',[o.id])
    // Persist the attempt before calling WeChat, including ambiguous network outcomes.
    return {o,u,cutoff}
   })
   const result=await pay.prepay(params.o.order_no,params.o.total_cents,params.u.openid,params.o.song_title,new Date(Math.min(Date.now()+15*60000,params.cutoff)))
   res.json(result)
  }catch(e){res.status(e.status||409).json({message:e.message})}
 })
 app.post('/api/orders/:id/sync-payment',auth,async(req,res)=>{
  try{
   const [[o]]=await pool.execute('SELECT * FROM orders WHERE id=? AND user_id=?',[req.params.id,req.user.id])
   if(!o)return res.status(404).json({message:'订单不存在'})
   if(o.status==='unpaid'){
    const result=await pay.query(o.order_no)
    if(result.trade_state==='SUCCESS')await exports.confirm(pool,o.order_no,result)
   }
   const [[fresh]]=await pool.execute('SELECT status FROM orders WHERE id=?',[o.id])
   res.json(fresh)
  }catch(e){res.status(e.status||409).json({message:e.message})}
 })
}
exports.tick=async pool=>{
 const [expired]=await pool.query("SELECT o.id FROM orders o LEFT JOIN order_payments p ON p.order_id=o.id WHERE o.status='unpaid' AND p.initiated_at IS NULL AND TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),o.service_time)<=IF(o.service_type='now',0,COALESCE(JSON_EXTRACT(o.cancellation_policy,'$.unassignedHours'),5)*3600) ORDER BY o.service_time LIMIT 200")
 for(const row of expired)await business.transaction(pool,async db=>{
  const [[o]]=await db.execute("SELECT o.*,p.initiated_at FROM orders o LEFT JOIN order_payments p ON p.order_id=o.id WHERE o.id=? FOR UPDATE",[row.id])
  if(o.status==='unpaid'&&!o.initiated_at&&exports.deadline(o)<=Date.now())await require('./cancellation-policy').cancel(db,o,'system','payment_timeout')
 })
 if(!pay.available())return
 const [rows]=await pool.query("SELECT o.* FROM order_payments p JOIN orders o ON o.id=p.order_id WHERE p.transaction_id IS NULL AND p.initiated_at IS NOT NULL ORDER BY COALESCE(p.checked_at,p.initiated_at) LIMIT 100")
 for(const o of rows){
  try{
   await pool.execute('UPDATE order_payments SET checked_at=UTC_TIMESTAMP() WHERE order_id=?',[o.id])
   const r=await pay.query(o.order_no)
   if(r.trade_state==='SUCCESS')await exports.confirm(pool,o.order_no,r)
   else if(exports.deadline(o)<=Date.now())await business.transaction(pool,async db=>{
    const [[fresh]]=await db.execute('SELECT * FROM orders WHERE id=? FOR UPDATE',[o.id])
    if(fresh.status!=='unpaid')return
    await exports.beforeCancel(db,fresh)
    if(fresh.status==='unpaid')await require('./cancellation-policy').cancel(db,fresh,'system','payment_timeout')
   })
  }catch(e){console.error('普通订单支付对账待重试',o.id)}
 }
}
exports.start=pool=>{
 let busy=false
 const run=async()=>{if(busy)return;busy=true;try{await exports.tick(pool);await require('./order-refunds').tick(pool)}catch(e){console.error('普通订单资金任务异常',e.code||e.message)}finally{busy=false}}
 run();setInterval(run,60000).unref()
}
