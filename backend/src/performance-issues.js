const business=require('./booking-business')
module.exports=function(app,pool,auth,admin){
 app.get('/api/custom-requests/:id/issues',auth,async(req,res)=>{
  const [[b]]=await pool.execute('SELECT id,user_id FROM custom_requests WHERE id=?',[req.params.id])
  if(!b)return res.status(404).json({message:'预约不存在'})
  const [mine]=await pool.execute('SELECT id FROM singer_profiles WHERE user_id=?',[req.user.id])
  const singerIds=mine.map(s=>s.id)
  const owner=b.user_id===req.user.id
  const [performers]=await pool.execute('SELECT a.singer_id,s.name,a.status FROM booking_assignments a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=?',[b.id])
  if(!owner&&!performers.some(s=>singerIds.includes(s.singer_id))){
   const [[reported]]=await pool.execute('SELECT id FROM performance_issues WHERE request_id=? AND reporter_id=? LIMIT 1',[b.id,req.user.id])
   if(!reported)return res.status(403).json({message:'无权查看此预约'})
  }
  const [items]=await pool.execute(
   'SELECT i.id,i.singer_id,s.name,i.kind,i.reason,i.status,i.resolution,i.created_at,i.resolved_at,n.name AS replacement_name FROM performance_issues i JOIN singer_profiles s ON s.id=i.singer_id LEFT JOIN singer_profiles n ON n.id=i.replacement_id WHERE i.request_id=?'+(owner?'':' AND (i.reporter_id=? OR i.singer_id IN (SELECT id FROM singer_profiles WHERE user_id=?))')+' ORDER BY i.id DESC',
   owner?[b.id]:[b.id,req.user.id,req.user.id])
  const [[settlement]]=await pool.execute('SELECT details,refund_cents,note FROM performance_settlements WHERE request_id=?',[b.id]);if(settlement&&!owner){let details=typeof settlement.details==='string'?JSON.parse(settlement.details):settlement.details;settlement.details=details.filter(d=>singerIds.includes(d.singerId));settlement.refund_cents=settlement.details.reduce((sum,d)=>sum+d.refund,0)}res.json({settlement:settlement||null,items,performers:owner?performers:performers.filter(s=>singerIds.includes(s.singer_id))})
 })
 app.post('/api/custom-requests/:id/issues',auth,async(req,res)=>{
  try{
   const {singerId,kind,reason}=req.body||{}
   if(!['withdraw','absence','other'].includes(kind)||typeof reason!=='string'||!reason.trim()||reason.length>500)throw Error('请填写异常类型和原因')
   await business.transaction(pool,async db=>{
    const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? FOR UPDATE',[req.params.id])
    const [[a]]=await db.execute('SELECT a.*,s.user_id FROM booking_assignments a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=? AND a.singer_id=?',[req.params.id,singerId])
    if(!b||b.status!=='assigned'||!a||(b.user_id!==req.user.id&&a.user_id!==req.user.id))throw Error('无权报告该演出异常')
    const [[old]]=await db.execute("SELECT id FROM performance_issues WHERE request_id=? AND singer_id=? AND status='pending'",[b.id,singerId])
    if(old)return
    await db.execute('INSERT INTO performance_issues(request_id,singer_id,reporter_id,kind,reason) VALUES(?,?,?,?,?)',[b.id,singerId,req.user.id,kind,reason.trim()])
   })
   res.json({message:'异常已提交，等待平台处理'})
  }catch(e){res.status(409).json({message:e.message})}
 })
 app.get('/api/admin/performance-issues',admin,async(req,res)=>{
  const [items]=await pool.query('SELECT i.*,b.title,b.service_time,s.name FROM performance_issues i JOIN custom_requests b ON b.id=i.request_id JOIN singer_profiles s ON s.id=i.singer_id ORDER BY i.id DESC LIMIT 200')
  res.json({items})
 })
 app.post('/api/admin/performance-issues/:id/resolve',admin,async(req,res)=>{
  try{
   const {action,note,replacementId}=req.body||{}
   if(!['dismiss','replace'].includes(action)||typeof note!=='string'||!note.trim()||note.length>500)throw Error('请填写处理方式与原因')
   await business.transaction(pool,async db=>{
    const [[ref]]=await db.execute('SELECT request_id FROM performance_issues WHERE id=?',[req.params.id])
    if(!ref)throw Error('异常记录不存在')
    const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? FOR UPDATE',[ref.request_id])
    const [[issue]]=await db.execute('SELECT * FROM performance_issues WHERE id=? FOR UPDATE',[req.params.id])
    if(issue.status!=='pending')throw Error('异常已处理')
    if(action==='replace'){
     if(b.status!=='assigned'||new Date(b.service_time)<=new Date())throw Error('开演后需人工协调履约与退款，无法直接替换')
     if(!Number.isSafeInteger(replacementId)||replacementId===issue.singer_id)throw Error('请选择其他歌手')
     for(const id of [issue.singer_id,replacementId].sort((a,b)=>a-b))await db.execute('SELECT id FROM singer_profiles WHERE id=? FOR UPDATE',[id])
     const [[next]]=await db.execute("SELECT * FROM singer_profiles WHERE id=? AND status='active' AND user_id<>?",[replacementId,b.user_id])
     if(!next)throw Error('替换歌手不可用')
     const [[used]]=await db.execute('SELECT id FROM wallet_entries WHERE singer_id=? AND request_id=? LIMIT 1',[replacementId,b.id])
     if(used)throw Error('该歌手已参与过本单，请选择其他歌手')
     if(await require('./availability').conflicts(db,replacementId,b.service_time,b.service_end_time))throw Error('替换歌手档期冲突')
     const [rest]=await db.execute('SELECT id FROM singer_schedule WHERE singer_id=? AND day BETWEEN DATE(DATE_ADD(?,INTERVAL 8 HOUR)) AND DATE(DATE_ADD(?,INTERVAL 8 HOUR))',[replacementId,b.service_time,b.service_end_time])
     if(rest.length)throw Error('替换歌手已登记休息')
     const [[old]]=await db.execute('SELECT * FROM booking_assignments WHERE request_id=? AND singer_id=? FOR UPDATE',[b.id,issue.singer_id])
     if(!old||old.status!=='assigned')throw Error('原歌手已开始履约，不能直接替换')
     await db.execute("INSERT INTO wallet_entries(singer_id,request_id,kind,amount_cents) VALUES(?,?,'replacement_out',?)",[old.singer_id,b.id,-old.net_cents])
     await db.execute("INSERT INTO wallet_entries(singer_id,request_id,kind,amount_cents) VALUES(?,?,'performance',?)",[replacementId,b.id,old.net_cents])
     await db.execute("UPDATE booking_assignments SET singer_id=? WHERE id=?",[replacementId,old.id])
     const balance=await business.balance(db,old.singer_id)
     if(balance.available<0)await db.execute("UPDATE wallet_withdrawals SET status='rejected',reason='演出替换后余额不足' WHERE singer_id=? AND status='pending'",[old.singer_id])
    }
    await db.execute('UPDATE performance_issues SET status=?,resolution=?,replacement_id=?,resolved_at=UTC_TIMESTAMP() WHERE id=?',[action==='replace'?'replaced':'dismissed',note.trim(),action==='replace'?replacementId:null,issue.id])
   })
   res.json({message:'异常已处理'})
  }catch(e){res.status(409).json({message:e.message})}
 })
}
