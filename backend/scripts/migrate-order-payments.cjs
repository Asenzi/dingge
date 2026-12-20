const mysql=require('mysql2/promise'),fs=require('fs')
;(async()=>{const db=await mysql.createConnection({...JSON.parse(fs.readFileSync('.mysql/admin.json')),database:process.env.MYSQL_DATABASE});try{
await db.query("CREATE TABLE IF NOT EXISTS order_payments(order_id INT UNSIGNED PRIMARY KEY,transaction_id VARCHAR(64) UNIQUE,initiated_at DATETIME NULL,checked_at DATETIME NULL)")
const [fields]=await db.query('SHOW COLUMNS FROM cancellation_records')
for(const [name,type] of Object.entries({last_error:'VARCHAR(500) NULL',attempts:'INT NOT NULL DEFAULT 0',provider_status:'VARCHAR(30) NULL'}))if(!fields.some(f=>f.Field===name))await db.query('ALTER TABLE cancellation_records ADD '+name+' '+type)
}finally{await db.end()}})().catch(e=>{console.error(e.message);process.exitCode=1})
