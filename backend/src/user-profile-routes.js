module.exports=function(app,pool,auth){
 app.get('/api/auth/profile',auth,async(req,res)=>{
  const [[p]]=await pool.execute("SELECT address,avatar IS NOT NULL AS has_avatar FROM user_profiles WHERE user_id=?",[req.user.id])
  res.json({address:p?.address||'',avatar:p?.has_avatar?'/user-avatars/'+req.user.id:''})
 })
 app.put('/api/auth/profile',auth,async(req,res)=>{
  const b=req.body||{}
  if(typeof b.address!=='string'||b.address.length>300)return res.status(400).json({message:'地址长度不能超过300字'})
  await pool.execute('INSERT INTO user_profiles(user_id,address) VALUES(?,?) ON DUPLICATE KEY UPDATE address=VALUES(address)',[req.user.id,b.address.trim()])
  res.json({message:'地址已保存'})
 })
 app.put('/api/auth/avatar',auth,async(req,res)=>{
  const value=req.body?.image
  if(typeof value!=='string'||value.length>2800000||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return res.status(400).json({message:'请选择2MB以内的图片'})
  const bytes=Buffer.from(value,'base64')
  const mime=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':null
  if(!mime||bytes.length>2*1024*1024)return res.status(400).json({message:'头像仅支持2MB以内的PNG或JPEG'})
  await pool.execute('INSERT INTO user_profiles(user_id,avatar,mime) VALUES(?,?,?) ON DUPLICATE KEY UPDATE avatar=VALUES(avatar),mime=VALUES(mime)',[req.user.id,bytes,mime])
  res.json({avatar:'/user-avatars/'+req.user.id})
 })
 app.get('/api/user-avatars/:id',async(req,res)=>{
  const [[p]]=await pool.execute('SELECT avatar,mime FROM user_profiles WHERE user_id=?',[req.params.id])
  if(!p?.avatar)return res.status(404).end()
  res.set('Cross-Origin-Resource-Policy','cross-origin').set('Cache-Control','no-cache').type(p.mime).send(p.avatar)
 })
}
