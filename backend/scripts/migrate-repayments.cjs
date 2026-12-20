const mysql=require('mysql2/promise'),fs=require('fs')
;(async()=>{const db=await mysql.createConnection({...JSON.parse(fs.readFileSync('.mysql/admin.json')),database:process.env.MYSQL_DATABASE});try{
await db.query("CREATE TABLE IF NOT EXISTS wallet_repayments(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,singer_id INT UNSIGNED NOT NULL,amount_cents INT NOT NULL,reference_no VARCHAR(100) NOT NULL UNIQUE,note VARCHAR(300) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)")
}finally{await db.end()}})().catch(e=>{console.error(e.message);process.exitCode=1})
