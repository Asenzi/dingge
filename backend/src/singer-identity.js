exports.init=async pool=>{
 await pool.query("CREATE TABLE IF NOT EXISTS singer_identity_files (id CHAR(48) PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,side VARCHAR(10) NOT NULL,content MEDIUMBLOB NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)")
 await pool.query("CREATE TABLE IF NOT EXISTS singer_identity_details (user_id BIGINT UNSIGNED PRIMARY KEY,address VARCHAR(200) NOT NULL,idFront CHAR(48) NOT NULL,idBack CHAR(48) NOT NULL)")
}
exports.validate=async(pool,req,res)=>{
 const {address,idFront,idBack}=req.body||{}
 if(typeof address!=='string'||!address.trim()||address.length>200){res.status(400).json({message:'请填写详细地址'});return false}
 const [files]=await pool.execute('SELECT id,side FROM singer_identity_files WHERE user_id=? AND id IN (?,?)',[req.user.id,idFront||'',idBack||''])
 if(!files.some(f=>f.id===idFront&&f.side==='idFront')||!files.some(f=>f.id===idBack&&f.side==='idBack')){res.status(400).json({message:'请上传本人身份证正反面'});return false}
 return {address:address.trim(),idFront,idBack}
}

exports.save=async(pool,req,res)=>{const details=await exports.validate(pool,req,res);if(!details)return false;await pool.execute('INSERT INTO singer_identity_details(user_id,address,idFront,idBack) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE address=VALUES(address),idFront=VALUES(idFront),idBack=VALUES(idBack)',[req.user.id,details.address,details.idFront,details.idBack]);return true}
