const mysql=require('mysql2/promise'),fs=require('fs')
;(async()=>{
const db=await mysql.createConnection({...JSON.parse(fs.readFileSync('.mysql/admin.json')),database:process.env.MYSQL_DATABASE})
try{
const [fields]=await db.query('SHOW COLUMNS FROM booking_refunds')
for(const [name,definition] of Object.entries({attempts:'INT NOT NULL DEFAULT 0',last_attempt_at:'DATETIME NULL',last_error:'VARCHAR(500) NULL',provider_status:'VARCHAR(30) NULL'})){
 if(!fields.some(f=>f.Field===name))await db.query('ALTER TABLE booking_refunds ADD '+name+' '+definition)
}
await db.query("CREATE TABLE IF NOT EXISTS refund_attempts(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,request_id INT UNSIGNED NOT NULL,status VARCHAR(20) NOT NULL,message VARCHAR(500),source VARCHAR(20) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX(request_id))")
}finally{await db.end()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
