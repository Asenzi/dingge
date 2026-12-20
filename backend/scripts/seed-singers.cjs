const mysql = require('mysql2/promise')
const names = ['次仁央金','洛桑嘉措','卓玛拉姆','丹增曲扎','白玛央宗','扎西平措','索朗德吉','尼玛次仁','格桑梅朵','普布扎西','林小夏','陈墨','安可','周远','苏晴','许知南','沈念','陆川','唐语','顾北']
const styles = ['藏语民歌、民族','藏语流行、弹唱','民谣、治愈','流行、摇滚','爵士、蓝调']
const songs = [['小幸运','田馥甄'],['晴天','周杰伦'],['成都','赵雷'],['平凡之路','朴树'],['后来','刘若英'],['稻香','周杰伦'],['如愿','王菲'],['南山南','马頔'],['青藏高原','李娜'],['天路','韩红'],['蓝莲花','许巍'],['夜空中最亮的星','逃跑计划']]
async function main() {
 const db = await mysql.createConnection({host:process.env.MYSQL_HOST,port:Number(process.env.MYSQL_PORT),user:process.env.MYSQL_USER,password:process.env.MYSQL_PASSWORD,database:process.env.MYSQL_DATABASE})
 try {
  await db.beginTransaction()
  for (let i=0;i<names.length;i++) {
   const openid='mock_dingge_singer_'+String(i+1).padStart(2,'0')
   await db.execute('INSERT INTO users(openid,nickname) VALUES(?,?) ON DUPLICATE KEY UPDATE openid=VALUES(openid)',[openid,names[i]])
   const [[user]]=await db.execute('SELECT id FROM users WHERE openid=?',[openid])
   const bio=`${names[i]}，常驻拉萨，擅长${styles[i%styles.length]}。可承接聚会、生日和小型现场演出。（演示资料，非真实艺人）`
   await db.execute("INSERT INTO singer_applications(user_id,name,phone,city,styles,bio,status) VALUES(?,?,'00000000000','拉萨市',?,?,'approved') ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)",[user.id,names[i],styles[i%styles.length],bio])
   const [[application]]=await db.execute('SELECT id FROM singer_applications WHERE user_id=?',[user.id])
   await db.execute('INSERT INTO singer_profiles(user_id,application_id,name,city,styles,bio) VALUES(?,?,?,\'拉萨市\',?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)',[user.id,application.id,names[i],styles[i%styles.length],bio])
   const [[singer]]=await db.execute('SELECT id FROM singer_profiles WHERE user_id=?',[user.id])
   for(let j=0;j<4;j++) {
    const song=songs[(i+j*3)%songs.length]
    const [[existing]]=await db.execute('SELECT id FROM singer_tracks WHERE singer_id=? AND title=? LIMIT 1',[singer.id,song[0]])
    if(!existing)await db.execute("INSERT INTO singer_tracks(singer_id,title,artist,style,description,price_cents,status) VALUES(?,?,?,?,?,?,'published')",[singer.id,song[0],song[1],styles[i%styles.length],j%2?'适合聚会氛围的现场演唱版本':'轻柔弹唱版本，适合生日和小型聚会', (99+(i%5)*50+j*20)*100])
   }
  }
  await db.commit()
  const [[count]]=await db.execute("SELECT COUNT(*) AS singers FROM singer_profiles s JOIN users u ON u.id=s.user_id WHERE u.openid LIKE 'mock_dingge_singer_%'")
  console.log('演示歌手数量：'+count.singers+'；每人4首已发布曲目。')
 } catch(e) {await db.rollback();throw e} finally {await db.end()}
}
main().catch(e=>{console.error('导入失败',e.code||e.message);process.exitCode=1})
