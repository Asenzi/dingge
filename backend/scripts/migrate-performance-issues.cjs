const mysql=require('mysql2/promise'),fs=require('fs')
;(async()=>{const db=await mysql.createConnection({...JSON.parse(fs.readFileSync('.mysql/admin.json')),database:process.env.MYSQL_DATABASE});try{
await db.query("CREATE TABLE IF NOT EXISTS performance_issues(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,request_id INT UNSIGNED NOT NULL,singer_id INT UNSIGNED NOT NULL,reporter_id INT UNSIGNED NOT NULL,kind VARCHAR(20) NOT NULL,reason VARCHAR(500) NOT NULL,status VARCHAR(20) NOT NULL DEFAULT 'pending',resolution VARCHAR(500),replacement_id INT UNSIGNED,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,resolved_at DATETIME,INDEX(request_id,status))")
}finally{await db.end()}})().catch(e=>{console.error(e.message);process.exitCode=1})
