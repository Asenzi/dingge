const m=require('mysql2/promise'),fs=require('fs')
;(async()=>{const db=await m.createConnection({...JSON.parse(fs.readFileSync('.mysql/admin.json')),database:process.env.MYSQL_DATABASE});try{
await db.query("CREATE TABLE IF NOT EXISTS user_profiles(user_id INT UNSIGNED PRIMARY KEY,avatar MEDIUMBLOB NULL,mime VARCHAR(30),address VARCHAR(300) NOT NULL DEFAULT '')")
}finally{await db.end()}})().catch(e=>{console.error(e.message);process.exitCode=1})
