const business=require('./booking-business')
exports.calculate=function(assignment,actualMinutes,scheduledMinutes,percent){
 if(!Number.isInteger(actualMinutes)||actualMinutes<0||actualMinutes>scheduledMinutes)throw Error('实际分钟数应为0至约定时长的整数')
 const refund=Math.round(assignment.gross_cents*(scheduledMinutes-actualMinutes)/scheduledMinutes)
 const earned=assignment.gross_cents-refund
 const fee=Math.round(earned*percent/100)
 return {singerId:assignment.singer_id,scheduledMinutes,actualMinutes,original:assignment.gross_cents,refund,earned,fee,net:earned-fee}
}
exports.register=function(app,pool,admin){
 app.get('/api/admin/custom-requests/:id/settlement',admin,async(req,res)=>{
  const [[booking]]=await pool.execute('SELECT * FROM custom_requests WHERE id=?',[req.params.id])
  if(!booking)return res.status(404).json({message:'预约不存在'})
  const [items]=await pool.execute('SELECT a.*,s.name FROM booking_assignments a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=? ORDER BY a.slot',[booking.id])
  const [[settlement]]=await pool.execute('SELECT * FROM performance_settlements WHERE request_id=?',[booking.id])
  res.json({items,settlement: settlement||null,minutes:Math.round((new Date(booking.service_end_time)-new Date(booking.service_time))/60000)})
 })
 app.post('/api/admin/custom-requests/:id/settlement',admin,async(req,res)=>{
  try{
   await business.transaction(pool,async db=>{
    const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? FOR UPDATE',[req.params.id])
    const [[existing]]=await db.execute('SELECT request_id FROM performance_settlements WHERE request_id=?',[req.params.id])
    if(existing)throw Error('本单已处理，请勿重复结算')
    if(!b||b.status!=='assigned'||new Date(b.service_end_time)>new Date())throw Error('演出结束后才能核算')
    if((b.payment_id||'').startsWith('DEMO_DISPLAY_'))throw Error('展示测试数据无法进行资金结算')
    const [[refund]]=await db.execute('SELECT request_id FROM booking_refunds WHERE request_id=?',[b.id])
    if(refund)throw Error('本单已有退款记录，请先核查')
    const body=req.body||{}
    if(typeof body.note!=='string'||!body.note.trim()||body.note.length>500)throw Error('请填写实际履约核实说明')
    const [assignments]=await db.execute('SELECT a.*,s.name FROM booking_assignments a JOIN singer_profiles s ON s.id=a.singer_id WHERE request_id=? ORDER BY slot FOR UPDATE',[b.id])
    if(!Array.isArray(body.performers)||assignments.length!==b.performer_count||body.performers.length!==assignments.length||new Set(body.performers.map(s=>s.singerId)).size!==assignments.length)throw Error('请逐一核对全部演员的实际演唱时长')
    const minutes=Math.round((new Date(b.service_end_time)-new Date(b.service_time))/60000)
    const policy=business.parsePolicy(b.policy)
    const details=assignments.map(a=>{
     const input=body.performers.find(p=>p.singerId===a.singer_id)
     if(!input)throw Error('演员名单已变化，请刷新')
     return {...exports.calculate(a,input.actualMinutes,minutes,policy.servicePercent),name:a.name}
    })
    for(const a of [...assignments].sort((x,y)=>x.singer_id-y.singer_id)){
     await db.execute('SELECT id FROM singer_profiles WHERE id=? FOR UPDATE',[a.singer_id])
     const d=details.find(d=>d.singerId===a.singer_id)
     await db.execute("INSERT INTO wallet_entries(singer_id,request_id,kind,amount_cents) VALUES(?,?,'partial_adjust',?)",[a.singer_id,b.id,d.net-a.net_cents])
     await db.execute("UPDATE booking_assignments SET net_cents=?,fee_cents=?,status='completed' WHERE id=?",[d.net,d.fee,a.id])
     if((await business.balance(db,a.singer_id)).available<0)await db.execute("UPDATE wallet_withdrawals SET status='rejected',reason='履约退款调整后余额不足' WHERE singer_id=? AND status='pending'",[a.singer_id])
    }
    const refundTotal=details.reduce((sum,d)=>sum+d.refund,0)
    await db.execute('INSERT INTO performance_settlements(request_id,details,refund_cents,note) VALUES(?,?,?,?)',[b.id,JSON.stringify(details),refundTotal,body.note.trim()])
    if(refundTotal)await db.execute("INSERT INTO booking_refunds(request_id,refund_no,refund_cents,compensation_cents,reason) VALUES(?,?,?,0,'partial_performance')",[b.id,'RF'+b.trade_no,refundTotal])
    await db.execute('UPDATE custom_requests SET status=? WHERE id=?',[refundTotal?'partial_refunding':'completed',b.id])
    await db.execute("UPDATE performance_issues SET status='settled',resolution=?,resolved_at=UTC_TIMESTAMP() WHERE request_id=? AND status='pending'",[body.note.trim(),b.id])
   })
   res.json({message:'已核算实际履约，退款将按原支付渠道处理'})
  }catch(e){res.status(409).json({message:e.message})}
 })
}
