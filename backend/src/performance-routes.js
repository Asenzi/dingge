module.exports = function register(app,pool,auth,singer) {
 const resultSql = "CASE WHEN b.status IN ('cancelled','refunding','refunded') THEN 'cancelled' WHEN a.id IS NOT NULL THEN 'selected' WHEN b.status='open' THEN 'pending' ELSE 'not_selected' END"
 app.get('/api/singer/applications',auth,singer,async(req,res)=>{
  const [items]=await pool.execute(
   `SELECT a.singer_id,b.id,b.title,b.region,b.style,b.service_time,b.service_end_time,b.amount_cents,b.performer_count,${resultSql} AS result
    FROM performance_applications p JOIN custom_requests b ON b.id=p.request_id
    LEFT JOIN booking_assignments a ON a.request_id=b.id AND a.singer_id=p.singer_id
    WHERE p.singer_id=? ORDER BY p.id DESC LIMIT 200`,[req.singerId])
  res.json({items})
 })
 app.get('/api/singer/performances/:id',auth,singer,async(req,res)=>{
  const [[item]]=await pool.execute(
   "SELECT b.id,b.title,b.region,b.address,b.description,b.contact_name,b.contact_phone,b.service_time,b.service_end_time,a.status,a.net_cents FROM booking_assignments a JOIN custom_requests b ON b.id=a.request_id WHERE b.id=? AND a.singer_id=?",
   [req.params.id,req.singerId])
  if(!item)return res.status(404).json({message:'演出安排不存在'})
  res.json({item})
 })
 app.post('/api/singer/performances/:id/actions',auth,singer,async(req,res)=>{
  try{
   await require('./booking-business').transaction(pool,async db=>{
    const [[booking]]=await db.execute("SELECT * FROM custom_requests WHERE id=? FOR UPDATE",[req.params.id])
    const [[assignment]]=await db.execute("SELECT * FROM booking_assignments WHERE request_id=? AND singer_id=? FOR UPDATE",[req.params.id,req.singerId])
    if(!booking||booking.status!=='assigned'||!assignment)throw Error('当前演出不可操作')
    const transitions={arrive:['assigned','arrived'],start:['arrived','performing'],finish:['performing','submitted']}
    const transition=transitions[req.body?.action]
    if(!transition)throw Error('操作无效')
    if(assignment.status===transition[1])return
    if(assignment.status!==transition[0])throw Error('状态已变化，请刷新')
    if(req.body.action==='arrive'&&new Date(booking.service_time)-Date.now()>2*3600000)throw Error('开演前两小时内可以确认到场')
    if(req.body.action==='start'&&new Date(booking.service_time)>new Date())throw Error('尚未到演出开始时间')
    if(req.body.action==='finish'&&new Date(booking.service_end_time)>new Date())throw Error('演出结束后可以提交完成')
    await db.execute('UPDATE booking_assignments SET status=? WHERE id=?',[transition[1],assignment.id])
   })
   res.json({message:'演出进度已更新'})
  }catch(error){res.status(409).json({message:error.message})}
 })
}
