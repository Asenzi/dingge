// Real HTTP routes + local MySQL, isolated transaction; all fixtures roll back.
const assert=require('node:assert/strict'),express=require('express'),mysql=require('mysql2/promise')
const business=require('../src/booking-business'),pay=require('../src/wechat-pay')
;(async()=>{
 const db=await mysql.createConnection({host:process.env.MYSQL_HOST,port:+process.env.MYSQL_PORT,user:process.env.MYSQL_USER,password:process.env.MYSQL_PASSWORD,database:process.env.MYSQL_DATABASE,timezone:'Z'})
 let server;let passed=0
 try{
 await db.beginTransaction()
 const [singers]=await db.query("SELECT id,user_id FROM singer_profiles WHERE status='active' LIMIT 3")
 assert.equal(singers.length,3)
 const [u]=await db.execute('INSERT INTO users(openid,nickname) VALUES(?,?)',['api_test_'+Date.now(),'接口测试用户'])
 const owner=u.insertId
 const wrapper={execute:db.execute.bind(db),query:db.query.bind(db),beginTransaction:()=>db.query('SAVEPOINT api_action'),commit:async()=>{},rollback:()=>db.query('ROLLBACK TO SAVEPOINT api_action'),release(){}}
 const pool={execute:db.execute.bind(db),query:db.query.bind(db),getConnection:async()=>({...wrapper,query:async(sql,args)=>sql.startsWith('SET TRANSACTION')?[[]]:db.query(sql,args)})}
 const app=express();app.use(express.json())
 // Local test identity adapter only; no production tokens or auth changes.
 const auth=(req,res,next)=>{if(!req.headers['x-test-user'])return res.status(401).end();req.user={id:Number(req.headers['x-test-user'])};next()}
 require('../src/custom-requests').register(app,pool,auth)
 app.use((e,req,res,next)=>res.status(500).json({message:e.message}))
 server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
 const base='http://127.0.0.1:'+server.address().port
 async function call(path,user,body,expected=200,headers={}){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(user?{'x-test-user':String(user)}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});const text=await r.text();let data;try{data=JSON.parse(text)}catch{data=text}assert.equal(r.status,expected,path+': '+text);passed++;return data}
 const start=new Date(Date.now()+50*86400000),end=new Date(+start+3600000)
 const form={title:'接口事务测试',time:start.toISOString(),endTime:end.toISOString(),region:'拉萨',address:'本地测试',style:'民族美声',description:'回滚测试',contact_name:'测试',contact_phone:'13800000000',performer_count:2,amount_cents:80000}
 await call('/api/custom-requests',null,undefined,401)
 const key='api_test_'+Date.now()
 const created=await call('/api/custom-requests',owner,form,201,{'idempotency-key':key})
 const id=created.id
 assert.equal((await call('/api/custom-requests',owner,form,200,{'idempotency-key':key})).id,id)
 await call(`/api/custom-requests/${id}/apply`,singers[0].user_id,{},409)
 const [[b]]=await db.execute('SELECT trade_no FROM custom_requests WHERE id=?',[id])
 const [[customer]]=await db.execute('SELECT openid FROM users WHERE id=?',[owner])
 const paid={trade_state:'SUCCESS',appid:process.env.WECHAT_APP_ID,mchid:process.env.WECHAT_PAY_MCH_ID,out_trade_no:b.trade_no,amount:{total:80000},payer:{openid:customer.openid},transaction_id:'TEST_'+Date.now()}
 await assert.rejects(()=>business.confirmPayment(pool,b.trade_no,{...paid,amount:{total:1}}))
 await business.confirmPayment(pool,b.trade_no,paid);await business.confirmPayment(pool,b.trade_no,paid)
 for(const s of singers)await call(`/api/custom-requests/${id}/apply`,s.user_id,{})
 await call(`/api/custom-requests/${id}/apply`,singers[0].user_id,{})
 assert.equal((await call(`/api/custom-requests/${id}/applicants`,owner)).items.length,3)
 await call(`/api/custom-requests/${id}/applicants`,singers[0].user_id,undefined,404)
 await call(`/api/custom-requests/${id}/select`,owner,{singerIds:[singers[0].id]},409)
 await call(`/api/custom-requests/${id}/select`,owner,{singerIds:singers.slice(0,2).map(s=>s.id)})
 assert.equal((await call('/api/custom-requests',owner,form,200,{'idempotency-key':key})).status,'assigned')
 assert.equal(await require('../src/availability').conflicts(db,singers[0].id,new Date(+end+4*3600000),new Date(+end+5*3600000)),true)
 assert.equal(await require('../src/availability').conflicts(db,singers[0].id,new Date(+end+6*3600000),new Date(+end+7*3600000)),false)
 await call(`/api/custom-requests/${id}/select`,owner,{singerIds:singers.slice(0,2).map(s=>s.id)},409)
 await call(`/api/singer/performances/${id}`,singers[2].user_id,undefined,404)
 for(const s of singers.slice(0,2)){
 const wallet=await call('/api/singer/wallet',s.user_id);assert.ok(wallet.entries.some(e=>e.request_id===id&&e.amount_cents===36800))
 await call(`/api/singer/performances/${id}/actions`,s.user_id,{action:'start'},409)
 await call(`/api/singer/performances/${id}/actions`,s.user_id,{action:'arrive'},409)
 }
 await call(`/api/custom-requests/${id}/complete`,owner,{},409)
 await db.execute('UPDATE custom_requests SET service_time=UTC_TIMESTAMP()-INTERVAL 2 HOUR,service_end_time=UTC_TIMESTAMP()-INTERVAL 1 HOUR WHERE id=?',[id])
 for(const s of singers.slice(0,2))for(const action of ['arrive','arrive','start','finish','finish'])await call(`/api/singer/performances/${id}/actions`,s.user_id,{action})
 await call(`/api/custom-requests/${id}/complete`,owner,{})
 const [[done]]=await db.execute('SELECT status FROM custom_requests WHERE id=?',[id]);assert.equal(done.status,'completed')
 const [[entries]]=await db.execute("SELECT COUNT(*) AS n FROM wallet_entries WHERE request_id=? AND kind='performance'",[id]);assert.equal(entries.n,2)
 // Accepted cancellation: 4 hours -> 10%, entirely credited as compensation.
 const other=await call('/api/custom-requests',owner,{...form,time:new Date(+start+4*86400000).toISOString(),endTime:new Date(+end+4*86400000).toISOString()},201,{'idempotency-key':key+'_cancel'})
 await db.execute("UPDATE custom_requests SET status='open',payment_id='LOCAL_TEST_PAID' WHERE id=?",[other.id])
 for(const s of singers.slice(0,2))await call(`/api/custom-requests/${other.id}/apply`,s.user_id,{})
 await call(`/api/custom-requests/${other.id}/select`,owner,{singerIds:singers.slice(0,2).map(s=>s.id)})
 await db.execute('UPDATE custom_requests SET service_time=UTC_TIMESTAMP()+INTERVAL 4 HOUR,service_end_time=UTC_TIMESTAMP()+INTERVAL 5 HOUR WHERE id=?',[other.id])
 const quote=await call(`/api/custom-requests/${other.id}/cancel-quote`,owner);assert.equal(quote.compensation,8000);assert.equal(quote.refund,72000)
 const cancelled=await call(`/api/custom-requests/${other.id}/cancel`,owner,{expectedCompensation:8000});assert.equal(cancelled.refund,72000)
 await call(`/api/custom-requests/${other.id}/cancel`,owner,{},409)
 const [[comp]]=await db.execute("SELECT SUM(amount_cents) AS total FROM wallet_entries WHERE request_id=? AND kind='compensation'",[other.id]);assert.equal(Number(comp.total),8000)
 const [[net]]=await db.execute('SELECT SUM(amount_cents) AS total FROM wallet_entries WHERE request_id=?',[other.id]);assert.equal(Number(net.total),8000)
 console.log(`PASS ${passed} HTTP checks: publish/payment verification/apply/select/ownership/wallet/perform; all fixtures rolled back`)
 }finally{if(server)await new Promise(r=>server.close(r));await db.rollback();await db.end()}
})().catch(e=>{console.error(e);process.exitCode=1})
