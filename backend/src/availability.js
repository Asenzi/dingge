const windows = `
 SELECT id, singer_id, service_time, COALESCE(service_end_time,DATE_ADD(service_time,INTERVAL 1 HOUR)) AS service_end_time,
   COALESCE(JSON_EXTRACT(cancellation_policy,'$.bufferHours'),5)*60 AS minutes,'order' AS source
 FROM orders WHERE singer_id=? AND status IN ('assigned','accepted','arrived','completed') AND id<>?
 UNION ALL
 SELECT b.id,a.singer_id,b.service_time,b.service_end_time,COALESCE(JSON_EXTRACT(b.policy,'$.bufferHours'),5)*60,'custom'
 FROM booking_assignments a JOIN custom_requests b ON b.id=a.request_id WHERE a.singer_id=? AND a.status IN ('assigned','arrived','performing','submitted','completed')`
const periods = `SELECT CONCAT(source,'-',id) AS id,service_time,service_end_time,
 DATE_SUB(service_time,INTERVAL minutes MINUTE) AS blocked_start,DATE_ADD(service_end_time,INTERVAL minutes MINUTE) AS blocked_end FROM (${windows}) slots`
exports.conflicts = async (db,id,start,end,exclude=0) => {
 const [rows]=await db.execute(`SELECT 1 FROM (${periods}) p WHERE ?<=blocked_end AND ?>=blocked_start LIMIT 1`,[id,exclude,id,start,end])
 return rows.length>0
}
exports.list = async (db,id) => {
 const [rows]=await db.execute(`SELECT * FROM (${periods}) p WHERE blocked_end>=UTC_TIMESTAMP() ORDER BY service_time`,[id,0,id])
 return rows
}
