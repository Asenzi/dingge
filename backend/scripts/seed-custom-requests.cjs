const mysql = require('mysql2/promise')
const {randomBytes} = require('node:crypto')
async function main() {
 const db = await mysql.createConnection({host:process.env.MYSQL_HOST,port:Number(process.env.MYSQL_PORT),user:process.env.MYSQL_USER,password:process.env.MYSQL_PASSWORD,database:process.env.MYSQL_DATABASE,timezone:'Z'})
 try {
  await db.beginTransaction()
  await db.execute("INSERT INTO users(openid,nickname) VALUES('mock_custom_customer','定制预约演示用户') ON DUPLICATE KEY UPDATE openid=VALUES(openid)")
  const [[user]] = await db.execute("SELECT id FROM users WHERE openid='mock_custom_customer'")
  const policy = await require('../src/cancellation-policy').current(db)
  const scenes = ['生日宴藏歌助唱','婚礼迎宾演唱','公司团建音乐会','餐厅店庆驻唱','家庭聚餐助兴','机场接机迎宾曲','藏式茶馆民乐演奏','非遗文艺展示','朋友聚会弹唱','周年庆民族美声']
  const regions = ['城关区','堆龙德庆区','达孜区','曲水县']
  const styles = ['藏族流行歌曲','民族美声','传统乐曲','非遗文艺']
  let inserted = 0
  for (let i=0;i<20;i++) {
   const key='mock_custom_request_v1_'+String(i+1).padStart(2,'0')
   const [[old]]=await db.execute('SELECT id FROM custom_requests WHERE user_id=? AND submission_key=?',[user.id,key])
   if(old)continue
   const day=new Date(Date.now()+(i+2)*86400000)
   const localDay=new Date(+day+8*3600000).toISOString().slice(0,10)
   const start=new Date(localDay+'T'+(i%2?'12':'19')+':00:00+08:00')
   const end=new Date(+start+(i%3+1)*3600000)
   const count=i%4+1
   await db.execute("INSERT INTO custom_requests(user_id,title,service_time,service_end_time,region,address,style,description,contact_name,contact_phone,performer_count,amount_cents,status,policy,trade_no,submission_key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'unpaid',?,?,?)",
    [user.id,'【演示】'+scenes[i%scenes.length],start,end,'西藏自治区 拉萨市 '+regions[i%4],'演示场地 '+(i+1)+'号包厢',styles[i%4],'演示预约资料。需 '+count+' 位演员，演唱 '+(i%3+1)+' 小时，请提前沟通曲目及设备安排。','演示联系人'+(i+1),'00000000000',count,count*(i%3===2?50000:40000),JSON.stringify(policy),'CR'+randomBytes(14).toString('hex'),key])
   inserted++
  }
  await db.commit()
  const [[result]]=await db.execute("SELECT COUNT(*) AS total FROM custom_requests WHERE user_id=?",[user.id])
  console.log(JSON.stringify({inserted,total:result.total,status:'unpaid',owner:'定制预约演示用户'}))
 } catch(error) {await db.rollback();throw error}
 finally {await db.end()}
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
