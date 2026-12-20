const {randomBytes,scryptSync,timingSafeEqual,createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const file=path.join(__dirname,'../.mysql/management-account.json')
let account
if(fs.existsSync(file))account=JSON.parse(fs.readFileSync(file,'utf8'))
else{const password=randomBytes(12).toString('base64url'),salt=randomBytes(16).toString('hex');account={username:'admin',salt,hash:scryptSync(password,salt,64).toString('hex')};fs.writeFileSync(file,JSON.stringify(account));fs.writeFileSync(path.join(__dirname,'../.mysql/management-login.txt'),'账号：admin\n密码：'+password+'\n')}
const TTL=8*3600000
const hash=token=>createHash('sha256').update(token).digest('hex')
const bearer=req=>(req.headers.authorization||'').replace(/^Bearer /,'')
// 会话存数据库（只存令牌摘要），后端重启不会让管理员掉线
module.exports=(app,pool)=>{
 const valid=async token=>{if(!/^[a-f0-9]{64}$/.test(token))return false;const [rows]=await pool.execute('SELECT 1 FROM management_sessions WHERE token_hash=? AND expires_at>UTC_TIMESTAMP()',[hash(token)]);return rows.length>0}
 const auth=async(req,res,next)=>{try{if(!await valid(bearer(req)))return res.status(401).json({code:401,msg:'请重新登录'});next()}catch(e){next(e)}}
 app.post('/api/management/login',require('express-rate-limit').rateLimit({windowMs:60000,limit:10}),async(req,res,next)=>{try{const b=req.body||{};if(typeof b.password!=='string'||b.password.length>128||b.username!==account.username||!timingSafeEqual(scryptSync(b.password,account.salt,64),Buffer.from(account.hash,'hex')))return res.json({code:400,msg:'账号或密码错误'});const token=randomBytes(32).toString('hex');await pool.execute('DELETE FROM management_sessions WHERE expires_at<=UTC_TIMESTAMP()');await pool.execute('INSERT INTO management_sessions(token_hash,username,expires_at) VALUES(?,?,?)',[hash(token),account.username,new Date(Date.now()+TTL)]);res.json({code:200,token})}catch(e){next(e)}})
 app.get('/api/management/captchaImage',(req,res)=>res.json({code:200,captchaEnabled:false}))
 app.get('/api/management/getInfo',auth,(req,res)=>res.json({code:200,user:{userId:1,userName:account.username,nickName:'管理员',avatar:''},roles:['admin'],permissions:['*:*:*']}))
 app.get('/api/management/getRouters',auth,(req,res)=>res.json({code:200,data:[]}))
 app.post('/api/management/logout',async(req,res,next)=>{try{await pool.execute('DELETE FROM management_sessions WHERE token_hash=?',[hash(bearer(req))]);res.json({code:200})}catch(e){next(e)}})
 // 管理会话有效时，换成内部管理员密钥交给 /api/admin 路由；密钥不下发浏览器
 app.use('/api/admin',async(req,res,next)=>{try{if(await valid(bearer(req)))req.headers.authorization='Bearer '+process.env.ADMIN_API_TOKEN;next()}catch(e){next(e)}})
}
