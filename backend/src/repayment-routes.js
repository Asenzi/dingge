const business=require('./booking-business')
module.exports=function(app,pool,admin){
 app.get('/api/admin/wallet-debts',admin,async(req,res)=>{
  const [items]=await pool.query("SELECT s.id,s.name,COALESCE(e.value,0)+COALESCE(r.value,0)-COALESCE(w.value,0) AS balance FROM singer_profiles s LEFT JOIN (SELECT singer_id,SUM(amount_cents) AS value FROM wallet_entries GROUP BY singer_id)e ON e.singer_id=s.id LEFT JOIN (SELECT singer_id,SUM(amount_cents) AS value FROM wallet_repayments GROUP BY singer_id)r ON r.singer_id=s.id LEFT JOIN (SELECT singer_id,SUM(amount_cents) AS value FROM wallet_withdrawals WHERE status IN ('pending','processing','paid') GROUP BY singer_id)w ON w.singer_id=s.id HAVING balance<0")
  const [repayments]=await pool.query('SELECT r.*,s.name FROM wallet_repayments r JOIN singer_profiles s ON s.id=r.singer_id ORDER BY r.id DESC LIMIT 200')
  res.json({items,repayments})
 })
 app.post('/api/admin/wallet-debts/:id/repay',admin,async(req,res)=>{
  try{
   const b=req.body||{}
   if(!Number.isSafeInteger(b.amount_cents)||b.amount_cents<=0||typeof b.reference!=='string'||!b.reference.trim()||b.reference.length>100||typeof b.note!=='string'||!b.note.trim()||b.note.length>300)throw Error('请填写实际收款金额、流水号和备注')
   await business.transaction(pool,async db=>{
    const [[s]]=await db.execute('SELECT id FROM singer_profiles WHERE id=? FOR UPDATE',[req.params.id])
    if(!s)throw Error('歌手不存在')
    const [[old]]=await db.execute('SELECT * FROM wallet_repayments WHERE reference_no=?',[b.reference.trim()])
    if(old){if(old.singer_id!==s.id||old.amount_cents!==b.amount_cents)throw Error('该流水号已被使用');return}
    const balance=await business.balance(db,s.id)
    if(b.amount_cents>balance.debt)throw Error('登记金额超过当前欠款')
    await db.execute('INSERT INTO wallet_repayments(singer_id,amount_cents,reference_no,note) VALUES(?,?,?,?)',[s.id,b.amount_cents,b.reference.trim(),b.note.trim()])
   })
   res.json({message:'实际还款已登记'})
  }catch(error){res.status(409).json({message:error.code==='ER_DUP_ENTRY'?'收款流水号已登记':error.message})}
 })
}
