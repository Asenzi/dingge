const express = require('express')
const helmet = require('helmet')
const { rateLimit } = require('express-rate-limit')
const mysql = require('mysql2/promise')
const { randomBytes, createHash } = require('node:crypto')
const required = ['MYSQL_HOST', 'MYSQL_USER', 'MYSQL_DATABASE', 'WECHAT_APP_ID', 'WECHAT_APP_SECRET']
for (const key of required) if (!process.env[key]) throw new Error(`缺少配置：${key}`)
const pool = mysql.createPool({ host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306), user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD || '', database: process.env.MYSQL_DATABASE, timezone: 'Z', connectionLimit: 10 })
const app = express()
app.disable('x-powered-by')
app.use(helmet())
app.use('/admin', express.static(require('node:path').join(__dirname, '../admin')))
app.use(express.json({ limit: '6mb', verify:(req,res,buf)=>{req.rawBody=buf} }))
const hash = token => createHash('sha256').update(token).digest('hex')
const publicUser = row => ({ id: row.id, nickname: row.nickname })
const reject = (res, status, message) => res.status(status).json({ message })
app.post('/api/auth/wechat', rateLimit({ windowMs: 60000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: '操作过于频繁，请稍后重试' } }), async (req, res) => {
  const code = req.body && req.body.code
  if (typeof code !== 'string' || !code.trim() || code.length > 256) return reject(res, 400, '登录凭证无效')
  const url = new URL('https://api.weixin.qq.com/sns/jscode2session')
  url.search = new URLSearchParams({ appid: process.env.WECHAT_APP_ID, secret: process.env.WECHAT_APP_SECRET, js_code: code, grant_type: 'authorization_code' }).toString()
  let identity
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error('upstream')
    identity = await response.json()
  } catch (_) { return reject(res, 502, '微信登录暂时不可用，请稍后重试') }
  if (identity.errcode || !identity.openid) return reject(res, 400, '微信登录失败，请重新登录')
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    await connection.execute('INSERT INTO users (openid, unionid, last_login_at) VALUES (?, ?, UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE unionid = COALESCE(VALUES(unionid), unionid), last_login_at = UTC_TIMESTAMP()', [identity.openid, identity.unionid || null])
    const [rows] = await connection.execute('SELECT id, nickname, status FROM users WHERE openid = ?', [identity.openid])
    if (rows[0].status !== 1) { await connection.rollback(); return reject(res, 403, '账号已停用') }
    await connection.execute('DELETE FROM user_sessions WHERE user_id = ? AND expires_at <= UTC_TIMESTAMP()', [rows[0].id])
    await connection.execute('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [hash(token), rows[0].id, expiresAt])
    await connection.commit()
    res.json({ token, expiresAt: expiresAt.getTime(), user: publicUser(rows[0]) })
  } catch (error) { await connection.rollback(); throw error } finally { connection.release() }
})
async function authenticate(req, res, next) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')
  if (!match) return reject(res, 401, '请先登录')
  const tokenHash = hash(match[1])
  const [rows] = await pool.execute('SELECT u.id, u.nickname, u.status FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()', [tokenHash])
  if (!rows.length || rows[0].status !== 1) return reject(res, 401, '登录已失效，请重新登录')
  req.user = rows[0]
  req.tokenHash = tokenHash
  next()
}
app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }))
app.patch('/api/auth/me', authenticate, async (req, res) => {
  const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : ''
  if (!nickname || [...nickname].length > 20) return reject(res, 400, '昵称需为1至20个字符')
  await pool.execute('UPDATE users SET nickname = ? WHERE id = ?', [nickname, req.user.id])
  res.json({ user: { id: req.user.id, nickname } })
})
app.post('/api/auth/logout', authenticate, async (req, res) => {
  await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [req.tokenHash])
  res.status(204).end()
})
app.get('/api/singer-identity/:id', authenticate, async (req,res) => {
  const [rows]=await pool.execute('SELECT content FROM singer_identity_files WHERE id=? AND user_id=?',[req.params.id,req.user.id])
  if(!rows.length)return reject(res,404,'图片不存在')
  res.type('application/octet-stream').send(rows[0].content)
})
app.post('/api/singer-identity', authenticate, express.json({ limit: '6mb' }), async (req,res) => {
  const {side,data}=req.body || {}
  if (!['idFront','idBack'].includes(side) || typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return reject(res,400,'图片无效')
  const bytes=Buffer.from(data,'base64')
  if(bytes.length>4*1024*1024 || !(bytes.subarray(0,3).equals(Buffer.from([255,216,255])) || bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))) return reject(res,400,'请上传4MB以内的JPG或PNG图片')
  const id=randomBytes(24).toString('hex')
  await pool.execute('INSERT INTO singer_identity_files(id,user_id,side,content) VALUES(?,?,?,?)',[id,req.user.id,side,bytes])
  res.json({id})
})
app.post('/api/singer-applications', authenticate, async (req, res) => {
  const form = {}
  for (const [key, limit] of Object.entries({ name: 30, phone: 11, city: 40, styles: 60, bio: 300 })) {
    const value = typeof req.body?.[key] === 'string' ? req.body[key].trim() : ''
    if ((key !== 'bio' && !value) || [...value].length > limit) return reject(res, 400, '请填写完整且有效的申请信息')
    form[key] = value
  }
  if (!/^1[3-9]\d{9}$/.test(form.phone)) return reject(res, 400, '请输入正确的手机号')
  const details=await require('./singer-identity').validate(pool,req,res);if(!details)return
  const db=await pool.getConnection()
  try {
    await db.beginTransaction()
    const [result]=await db.execute('INSERT INTO singer_applications (user_id, name, phone, city, styles, bio) VALUES (?, ?, ?, ?, ?, ?)', [req.user.id, form.name, form.phone, form.city, form.styles, form.bio])
    await db.execute('INSERT INTO singer_identity_details(user_id,address,idFront,idBack) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE address=VALUES(address),idFront=VALUES(idFront),idBack=VALUES(idBack)',[req.user.id,details.address,details.idFront,details.idBack])
    await db.commit()
  } catch (error) {
    await db.rollback()
    if (error.code === 'ER_DUP_ENTRY') return reject(res, 409, '你已提交申请，请联系管理员了解审核进度')
    throw error
  } finally { db.release() }
  res.status(201).json({ message: '申请已提交', status: 'pending' })
})
require('./admin-auth')(app, pool)
require('./singer-routes')(app, pool, authenticate)
require('./order-routes')(app, pool, authenticate)
require('./platform-routes')(app, pool, authenticate)
require('./catalog-routes')(app, pool, authenticate)
require('./banner-routes').register(app,pool)
require('./custom-requests').register(app,pool,authenticate)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return reject(res, 400, '请求格式错误')
  if (err.type === 'entity.too.large') return reject(res, 413, '请求内容过大')
  console.error('请求处理失败', { code: err.code || 'INTERNAL_ERROR' })
  reject(res, 500, '服务暂时不可用，请稍后重试')
})
pool.query('SELECT 1').then(() => app.listen(Number(process.env.PORT || 3000), () => (console.log('订歌服务已启动'),require('./cancellation-policy').start(pool),require('./booking-business').start(pool),require('./order-payments').start(pool)))).catch(() => { console.error('数据库连接失败，请检查配置并导入 schema.sql'); process.exitCode = 1 })
