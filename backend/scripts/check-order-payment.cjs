const assert=require('node:assert/strict'),mysql=require('mysql2/promise'),payments=require('../src/order-payments'),pay=require('../src/wechat-pay')
;(async()=>{
const db=await mysql.createConnection({host:process.env.MYSQL_HOST,port:+process.env.MYSQL_PORT,user:process.env.MYSQL_USER,password:process.env.MYSQL_PASSWORD,database:process.env.MYSQL_DATABASE,timezone:'Z'})
try{
await db.beginTransaction()
const [[u]]=await db.query('SELECT id,openid FROM users LIMIT 1')
const [[s]]=await db.query('SELECT id,name FROM singer_profiles LIMIT 1')
const no='DGrollback'+Date.now()
const [r]=await db.execute("INSERT INTO orders(order_no,user_id,singer_id,song_title,singer_name,service_type,service_time,address,contact_name,contact_phone,total_cents,cancellation_policy) VALUES(?,?,?,?,?,'reserve',UTC_TIMESTAMP()+INTERVAL 20 DAY,'test','test','00000000000',40000,?)",[no,u.id,s.id,'test',s.name,JSON.stringify(require('../src/cancellation-policy').defaults)])
const wrapper={execute:db.execute.bind(db),query:async()=>{},beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}}
const pool={getConnection:async()=>wrapper}
const result={trade_state:'SUCCESS',appid:process.env.WECHAT_APP_ID,mchid:process.env.WECHAT_PAY_MCH_ID,out_trade_no:no,amount:{total:40000},payer:{openid:u.openid},transaction_id:'rollbacktxn'+Date.now()}
await payments.confirm(pool,no,result);await payments.confirm(pool,no,result)
const [[event]]=await db.execute("SELECT COUNT(*) AS n FROM order_events WHERE order_id=? AND to_status='paid'",[r.insertId]);assert.equal(event.n,1)
await assert.rejects(()=>payments.confirm(pool,no,{...result,amount:{total:1}}))
const [[o]]=await db.execute('SELECT * FROM orders WHERE id=?',[r.insertId])
await require('../src/cancellation-policy').cancel(db,o,'user','user_cancel')
pay.available=()=>true
let attempts=0
pay.processRefund=async()=>{attempts++;if(attempts===1)throw Error('test timeout');return {status:'SUCCESS',out_refund_no:'RF'+no,amount:{refund:40000}}}
const refunds=require('../src/order-refunds')
await refunds.process(pool,o.id)
let [[record]]=await db.execute('SELECT refund_status FROM cancellation_records WHERE order_id=?',[o.id]);assert.equal(record.refund_status,'failed')
await refunds.process(pool,o.id,true);await refunds.process(pool,o.id,true);assert.equal(attempts,2)
const [[finished]]=await db.execute('SELECT status FROM orders WHERE id=?',[o.id]);assert.equal(finished.status,'refunded')
console.log('PASS payment verification, callback idempotency, cancellation, refund retry and refunded status')
}finally{await db.rollback();await db.end()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
