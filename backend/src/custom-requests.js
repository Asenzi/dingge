const business=require('./booking-business'),pay=require('./wechat-pay'),policies=require('./cancellation-policy'),{randomBytes,timingSafeEqual}=require('node:crypto')
exports.init=async pool=>{await business.init(pool)}
exports.register=(app,pool,auth)=>{
 const fail=(res,e)=>res.status(e.status||409).json({message:e.message})
 const singer=async(req,res,next)=>{const [[s]]=await pool.execute("SELECT id FROM singer_profiles WHERE user_id=? AND status='active'",[req.user.id]);if(!s)return res.status(403).json({message:'仅已入驻歌手可以使用'});req.singerId=s.id;next()}
 const admin=(req,res,next)=>{const a=Buffer.from(process.env.ADMIN_API_TOKEN||''),b=Buffer.from((req.headers.authorization||'').replace(/^Bearer /,''));if(!a.length||a.length!==b.length||!timingSafeEqual(a,b))return res.status(403).json({message:'无管理权限'});next()}

 require('./performance-routes')(app,pool,auth,singer)
 require('./message-routes')(app,pool,auth)
 require('./demand-detail-routes')(app,pool,auth)
 require('./user-profile-routes')(app,pool,auth)
 require('./refund-service').register(app,pool,admin)
 require('./order-refunds').register(app,pool,admin)
 app.get('/api/custom-requests/:id/applicants',auth,async(req,res)=>{
  const [[booking]]=await pool.execute("SELECT performer_count,status FROM custom_requests WHERE id=? AND user_id=?",[req.params.id,req.user.id])
  if(!booking)return res.status(404).json({message:'预约不存在'})
  const [items]=await pool.execute(
   "SELECT s.id,s.name,s.city,s.styles,s.bio FROM performance_applications a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=? AND s.status='active' AND s.user_id<>? ORDER BY a.id",
   [req.params.id,req.user.id])
  res.json({items,count:booking.performer_count,status:booking.status})
 })
 app.post('/api/custom-requests/:id/select',auth,async(req,res)=>{
  try{
   await business.transaction(pool,async db=>{
    const [[booking]]=await db.execute('SELECT * FROM custom_requests WHERE id=? AND user_id=? FOR UPDATE',[req.params.id,req.user.id])
    if(!booking)throw Error('预约不存在')
    const ids=req.body?.singerIds
    const [rows]=await db.execute('SELECT a.singer_id FROM performance_applications a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=? AND s.user_id<>?',[booking.id,req.user.id])
    const applicants=new Set(rows.map(row=>row.singer_id))
    if(!Array.isArray(ids)||ids.some(id=>!applicants.has(id)))throw Error('请选择本单已申请的歌手')
    await business.assign(db,booking,ids)
   })
   res.json({message:'已确认出演歌手'})
  }catch(e){fail(res,e)}
 })
 app.get('/api/custom-requests/:id/application',auth,singer,async(req,res)=>{
  const [[a]]=await pool.execute('SELECT id FROM performance_applications WHERE request_id=? AND singer_id=?',[req.params.id,req.singerId])
  res.json({applied:Boolean(a)})
 })
 app.post('/api/custom-requests/:id/apply',auth,singer,async(req,res)=>{
  try{
   await business.transaction(pool,async db=>{
    const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? FOR UPDATE',[req.params.id])
    if(!b||b.status!=='open'||!b.payment_id)throw Error('当前需求不可申请')
    if(b.user_id===req.user.id)throw Error('不能申请本人发布的预约')
    const p=business.parsePolicy(b.policy)
    if(new Date(b.service_time)-Date.now()<=p.unassignedHours*3600000)throw Error('已过申请截止时间')
    await db.execute('SELECT id FROM singer_profiles WHERE id=? FOR UPDATE',[req.singerId])
    if(await require('./availability').conflicts(db,req.singerId,b.service_time,b.service_end_time))throw Error('你的演出档期冲突')
    await db.execute('INSERT IGNORE INTO performance_applications(request_id,singer_id) VALUES(?,?)',[b.id,req.singerId])
   })
   res.json({applied:true,message:'申请已提交，等待发布者选择'})
  }catch(e){fail(res,e)}
 })
 app.get('/api/admin/custom-requests/:id/applicants',admin,async(req,res)=>{
  const [items]=await pool.execute('SELECT a.id,a.created_at,s.id AS singer_id,s.name,s.city FROM performance_applications a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=? ORDER BY a.id',[req.params.id])
  res.json({items})
 })
 app.get('/api/custom-requests/policy',async(req,res)=>res.json({policy:await policies.current(pool),paymentAvailable:pay.available()}))
 app.post('/api/custom-requests',auth,async(req,res)=>{try{const b=req.body||{};if(!Number.isInteger(b.performer_count)||b.performer_count<1||b.performer_count>100||!Number.isSafeInteger(b.amount_cents)||b.amount_cents<b.performer_count||b.amount_cents>10000000)throw Error('人数或金额无效');for(const [k,max] of Object.entries({title:80,region:120,address:200,style:60,description:1000,contact_name:40,contact_phone:11}))if(typeof b[k]!=='string'||!b[k].trim()||b[k].length>max)throw Error('请完善需求信息');const start=new Date(b.time),end=new Date(b.endTime),policy=await policies.current(pool);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end-start>86400000||start-Date.now()<=policy.unassignedHours*3600000||start-Date.now()>90*86400000||!/^1[3-9]\d{9}$/.test(b.contact_phone))throw Error('请检查手机号，预约开始时间需晚于接单截止时间');const key=req.headers['idempotency-key'];if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(key))throw Error('提交标识无效');const [[old]]=await pool.execute('SELECT id,status FROM custom_requests WHERE user_id=? AND submission_key=?',[req.user.id,key]);if(old)return res.json({id:old.id,status:old.status});const number='CR'+randomBytes(14).toString('hex');try{const [r]=await pool.execute("INSERT INTO custom_requests(user_id,title,service_time,service_end_time,region,address,style,description,contact_name,contact_phone,performer_count,amount_cents,status,policy,trade_no,submission_key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'unpaid',?,?,?)",[req.user.id,b.title.trim(),start,end,b.region,b.address.trim(),b.style,b.description.trim(),b.contact_name.trim(),b.contact_phone,b.performer_count,b.amount_cents,JSON.stringify(policy),number,key]);res.status(201).json({id:r.insertId,status:'unpaid'})}catch(e){if(e.code==='ER_DUP_ENTRY'){const [[old]]=await pool.execute('SELECT id,status FROM custom_requests WHERE user_id=? AND submission_key=?',[req.user.id,key]);if(old)return res.json({id:old.id,status:old.status})}throw e}}catch(e){fail(res,e)}})
 app.get('/api/custom-requests',auth,async(req,res)=>{if(req.query.view==='singer')return singer(req,res,async()=>{const [items]=await pool.query("SELECT id,title,service_time,service_end_time,region,style,description,status,performer_count,amount_cents,(SELECT nickname FROM users WHERE users.id=custom_requests.user_id) AS publisher_name FROM custom_requests WHERE status='open' AND payment_id IS NOT NULL AND TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),service_time)>3600*JSON_EXTRACT(policy,'$.unassignedHours') ORDER BY id DESC LIMIT 200");res.json({items})});const [items]=await pool.execute('SELECT * FROM custom_requests WHERE user_id=? ORDER BY id DESC LIMIT 200',[req.user.id]);res.json({items})})
 app.post('/api/custom-requests/:id/payment',auth,async(req,res)=>{try{const [[b]]=await pool.execute('SELECT * FROM custom_requests WHERE id=? AND user_id=?',[req.params.id,req.user.id]);if(!b||b.status!=='unpaid')throw Error('当前需求不可支付');const p=business.parsePolicy(b.policy),deadline=new Date(b.service_time).getTime()-p.unassignedHours*3600000;if(deadline<=Date.now()+60000)throw Error('已过接单截止时间，请重新选择时间');const [[u]]=await pool.execute('SELECT openid FROM users WHERE id=?',[req.user.id]);const params=await pay.prepay(b.trade_no,b.amount_cents,u.openid,b.title,new Date(Math.min(Date.now()+15*60000,deadline)));res.json(params)}catch(e){fail(res,e)}})
 app.post('/api/custom-requests/:id/sync-payment',auth,async(req,res)=>{try{const [[b]]=await pool.execute('SELECT * FROM custom_requests WHERE id=? AND user_id=?',[req.params.id,req.user.id]);if(!b)throw Error('需求不存在');if(b.status==='unpaid'){const result=await pay.query(b.trade_no);if(result.trade_state==='SUCCESS')await business.confirmPayment(pool,b.trade_no,result)}const [[updated]]=await pool.execute('SELECT status FROM custom_requests WHERE id=?',[b.id]);res.json(updated)}catch(e){fail(res,e)}})
 app.post('/api/payments/wechat/notify',async(req,res)=>{try{const result=pay.decode(req);await (result.out_trade_no?.startsWith('DG')?require('./order-payments').confirm(pool,result.out_trade_no,result):business.confirmPayment(pool,result.out_trade_no,result));res.status(204).end()}catch(e){res.status(400).json({code:'FAIL',message:'通知验证未通过'})}})
 app.get('/api/custom-requests/:id/cancel-quote',auth,async(req,res)=>{try{const [[b]]=await pool.execute('SELECT * FROM custom_requests WHERE id=? AND user_id=?',[req.params.id,req.user.id]);if(!b)throw Error('需求不存在');const [[count]]=await pool.execute('SELECT COUNT(*) AS n FROM booking_assignments WHERE request_id=?',[b.id]);res.json(b.status==='unpaid'?{refund:0,compensation:0,percent:0}:business.calculate(b,count.n))}catch(e){fail(res,e)}})
 app.post('/api/custom-requests/:id/cancel',auth,async(req,res)=>{try{const value=await business.transaction(pool,async db=>{const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? AND user_id=? FOR UPDATE',[req.params.id,req.user.id]);if(!b)throw Error('需求不存在');if(b.status==='unpaid'&&pay.available()){const r=await pay.query(b.trade_no);if(r.trade_state==='SUCCESS')throw Error('支付已成功，请刷新后按取消规则处理');if(!['CLOSED','REVOKED','PAYERROR','NOT_CREATED'].includes(r.trade_state))await pay.request('POST','/v3/pay/transactions/out-trade-no/'+b.trade_no+'/close',{mchid:process.env.WECHAT_PAY_MCH_ID})}return business.cancel(db,b,false,req.body?.expectedCompensation)});res.json(value)}catch(e){fail(res,e)}})
 app.get('/api/singer/custom-bookings',auth,singer,async(req,res)=>{const [items]=await pool.execute('SELECT b.*,a.id AS assignment_id,a.net_cents,a.gross_cents,a.fee_cents,a.status AS assignment_status FROM booking_assignments a JOIN custom_requests b ON b.id=a.request_id WHERE a.singer_id=? ORDER BY b.id DESC LIMIT 200',[req.singerId]);res.json({items})})
 require('./repayment-routes')(app,pool,admin)
 require('./performance-issues')(app,pool,auth,admin)
 require('./performance-settlement').register(app,pool,admin)
 app.get('/api/singer/wallet',auth,singer,async(req,res)=>{const balance=await business.balance(pool,req.singerId);const [entries]=await pool.execute('SELECT * FROM wallet_entries WHERE singer_id=? ORDER BY id DESC LIMIT 100',[req.singerId]);const [withdrawals]=await pool.execute('SELECT * FROM wallet_withdrawals WHERE singer_id=? ORDER BY id DESC LIMIT 100',[req.singerId]);res.json({...balance,entries,withdrawals})})
 app.post('/api/singer/withdrawals',auth,singer,async(req,res)=>{try{const key=req.body?.submissionKey;if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(key))throw Error('提现标识无效');const amount=req.body?.amount_cents;if(!Number.isSafeInteger(amount)||amount<=0)throw Error('提现金额无效');await business.transaction(pool,async db=>{await db.execute('SELECT id FROM singer_profiles WHERE id=? FOR UPDATE',[req.singerId]);const [[old]]=await db.execute('SELECT amount_cents FROM wallet_withdrawals WHERE singer_id=? AND submission_key=?',[req.singerId,key]);if(old){if(old.amount_cents!==amount)throw Error('请重新提交提现金额');return}const balance=await business.balance(db,req.singerId);if(balance.available<amount)throw Error('可提现余额不足');await db.execute('INSERT INTO wallet_withdrawals(singer_id,amount_cents,submission_key) VALUES(?,?,?)',[req.singerId,amount,key])});res.json({message:'提现申请已提交，等待平台处理'})}catch(e){fail(res,e)}})
 app.post('/api/admin/custom-requests/:id/assign',admin,async(req,res)=>{try{if(req.body?.phoneConfirmed!==true)throw Error('请先电话协商确认');await business.transaction(pool,async db=>{const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? FOR UPDATE',[req.params.id]);if(!b)throw Error('需求不存在');const [applications]=await db.execute('SELECT id FROM performance_applications WHERE request_id=? LIMIT 1',[b.id]);if(applications.length)throw Error('已有歌手申请，请由发布者选人');await business.assign(db,b,req.body.singerIds)});res.json({message:'派单成功'})}catch(e){fail(res,e)}})
 app.post('/api/custom-requests/:id/complete',auth,async(req,res)=>{try{await business.transaction(pool,async db=>{const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? AND user_id=? FOR UPDATE',[req.params.id,req.user.id]);if(!b)throw Error('需求不存在');await business.complete(db,b)});res.json({message:'演出已完成，歌手收入已结算'})}catch(e){fail(res,e)}})
 app.post('/api/admin/custom-requests/:id/complete',admin,async(req,res)=>{try{await business.transaction(pool,async db=>{const [[b]]=await db.execute('SELECT * FROM custom_requests WHERE id=? FOR UPDATE',[req.params.id]);if(!b)throw Error('需求不存在');await business.complete(db,b)});res.json({message:'已结算'})}catch(e){fail(res,e)}})
 app.get('/api/admin/booking-finance',admin,async(req,res)=>{const [refunds]=await pool.query('SELECT * FROM booking_refunds ORDER BY created_at DESC LIMIT 200');const [withdrawals]=await pool.query('SELECT w.*,s.name FROM wallet_withdrawals w JOIN singer_profiles s ON s.id=w.singer_id ORDER BY w.id DESC LIMIT 200');res.json({refunds,withdrawals})})
 app.post('/api/admin/withdrawals/:id/review',admin,async(req,res)=>{try{const b=req.body||{};if(!['processing','paid','rejected'].includes(b.status))throw Error('状态无效');await business.transaction(pool,async db=>{const [[owner]]=await db.execute('SELECT singer_id FROM wallet_withdrawals WHERE id=?',[req.params.id]);if(!owner)throw Error('提现不存在');await db.execute('SELECT id FROM singer_profiles WHERE id=? FOR UPDATE',[owner.singer_id]);const [[w]]=await db.execute('SELECT * FROM wallet_withdrawals WHERE id=? FOR UPDATE',[req.params.id]);if(!w)throw Error('提现不存在');if(b.status==='processing'&&w.status!=='pending'||b.status==='paid'&&w.status!=='processing'||b.status==='rejected'&&w.status!=='pending')throw Error('提现状态已变化');if(b.status==='paid'&&(typeof b.reference!=='string'||!b.reference.trim()||b.reference.length>100))throw Error('请录入实际打款流水号');if(b.status==='rejected'&&(typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>300))throw Error('请填写驳回原因');if(b.status==='processing'&&(await business.balance(db,w.singer_id)).available<0)throw Error('歌手余额不足，请先处理欠款');await db.execute('UPDATE wallet_withdrawals SET status=?,reference_no=?,reason=? WHERE id=?',[b.status,b.status==='paid'?b.reference.trim():null,b.status==='rejected'?b.reason:null,w.id])});res.json({message:'已更新'})}catch(e){fail(res,e)}})
}
