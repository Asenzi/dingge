module.exports=function(app,pool,authenticate){
 const fail=(res,status,message)=>res.status(status).json({message})
 const transitions={accept:['assigned','accepted'],arrive:['accepted','arrived'],complete:['arrived','completed'],cancel:['unpaid','cancelled']}
 async function context(req,res,next){
  req.view=req.query.view==='singer'?'singer':'user'
  if(req.view==='singer'){const [rows]=await pool.execute("SELECT id FROM singer_profiles WHERE user_id=? AND status='active'",[req.user.id]);if(!rows.length)return fail(res,403,'仅歌手可查看演出订单');req.singerId=rows[0].id}next()
 }
 app.get('/api/orders',authenticate,context,async(req,res)=>{
  if(req.query.include==='custom')return require('./order-feed')(pool,req,res)
  const page=Math.max(1,Math.min(100000,parseInt(req.query.page)||1));const where=[req.view==='singer'?'singer_id=?':'user_id=?'];const params=[req.view==='singer'?req.singerId:req.user.id]
  if(req.view==='singer')where.push("(status IN ('assigned','accepted','arrived','completed') OR (status IN ('cancelled','refunding','refunded') AND EXISTS(SELECT 1 FROM order_events e WHERE e.order_id=orders.id AND e.to_status='assigned')))")
  const groups={unpaid:['unpaid'],processing:['paid','assigned','accepted','arrived'],pending:['assigned'],upcoming:['assigned','accepted','arrived'],completed:['completed'],closed:['cancelled','refunding','refunded']}
  if(req.query.status&&req.query.status!=='all'){const group=groups[req.query.status];if(!group)return fail(res,400,'订单筛选无效');where.push('status IN ('+group.map(()=>'?').join(',')+')');params.push(...group)}
  const [rows]=await pool.query('SELECT id,order_no,song_title,singer_name,service_type,service_time,address,contact_name,contact_phone,remark,total_cents,status,created_at FROM orders WHERE '+where.join(' AND ')+' ORDER BY id DESC LIMIT 21 OFFSET ?', [...params,(page-1)*20])
  res.json({orders:rows.slice(0,20).map(row=>({...row,...(req.view==='singer'?{total_cents:undefined}:{})})),hasMore:rows.length>20})
 })
 app.get('/api/orders/:id/cancel-quote',authenticate,async(req,res)=>{const [[o]]=await pool.execute('SELECT * FROM orders WHERE id=? AND user_id=?',[req.params.id,req.user.id]);if(!o)return fail(res,404,'订单不存在');try{res.json(require('./cancellation-policy').quote(o))}catch(e){fail(res,409,e.message)}})
 app.post('/api/orders/:id/actions',authenticate,context,async(req,res)=>{
  const action=req.body?.action;const transition=transitions[action]
  if(!/^[1-9]\d{0,9}$/.test(req.params.id)||!transition)return fail(res,400,'操作无效')
  if((req.view==='singer'&&action==='cancel')||(req.view==='user'&&action!=='cancel'))return fail(res,403,'没有操作权限')
  const db=await pool.getConnection();try{await db.beginTransaction();const [rows]=await db.execute('SELECT * FROM orders WHERE id=? FOR UPDATE',[req.params.id]);const order=rows[0];if(!order||(req.view==='singer'?order.singer_id!==req.singerId:order.user_id!==req.user.id)){await db.rollback();return fail(res,404,'订单不存在')}
   if(action==='cancel'){try{await require('./order-payments').beforeCancel(db,order);if(order.status==='refunding'){await db.commit();return res.json({status:'refunding'})}const q=await require('./cancellation-policy').cancel(db,order,'user','user_cancel');await db.commit();return res.json({status:order.status==='unpaid'?'cancelled':'refunding',...q})}catch(e){await db.rollback();return fail(res,409,e.message)}}
   if(!(action==='arrive'&&req.view==='singer'&&order.status==='assigned')&&order.status!==transition[0]){await db.rollback();return fail(res,409,'订单状态已变化，请刷新后重试')}
   const start=new Date(order.service_time).getTime()
   const end=order.service_end_time?new Date(order.service_end_time).getTime():start+3600000
   if(action==='arrive'&&Date.now()<start-2*3600000){await db.rollback();return fail(res,409,'开演前两小时内可以确认到场')}
   if(action==='complete'&&Date.now()<end){await db.rollback();return fail(res,409,'演出结束后才能确认完成')}
   await db.execute('UPDATE orders SET status=? WHERE id=?',[transition[1],order.id]);await db.execute('INSERT INTO order_events(order_id,actor_user_id,actor_type,from_status,to_status) VALUES(?,?,?,?,?)',[order.id,req.user.id,req.view,order.status,transition[1]]);await db.commit();res.json({status:transition[1]})
  }catch(e){await db.rollback();throw e}finally{db.release()}
 })
}
