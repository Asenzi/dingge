const groups = {
  unpaid: ['unpaid'], processing: ['open','paid','assigned','accepted','arrived','partial_refunding'],
  upcoming: ['assigned','accepted','arrived','performing','submitted'], completed: ['completed','partially_refunded'], closed: ['cancelled','refunding','refunded']
}
module.exports = async function listOrders(pool, req, res) {
  const singer = req.view === 'singer'
  const owner = singer ? req.singerId : req.user.id
  const filter = req.query.status || 'all'
  if (filter !== 'all' && !Object.hasOwn(groups,filter)) return res.status(400).json({message:'订单筛选无效'})
  const standardScope = singer
    ? "o.singer_id=? AND (o.status IN ('assigned','accepted','arrived','completed') OR (o.status IN ('cancelled','refunding','refunded') AND EXISTS (SELECT 1 FROM order_events e WHERE e.order_id=o.id AND e.to_status='assigned')))"
    : 'o.user_id=?'
  const sql = `
    SELECT * FROM (
      SELECT 'order' AS source,o.id,o.order_no,o.song_title,o.singer_name,o.service_type,
        o.service_time,o.service_end_time,o.address,o.contact_name,o.contact_phone,o.remark,
        ${singer ? 'NULL' : 'o.total_cents'} AS total_cents,o.status,o.created_at,NULL AS performer_count,NULL AS net_cents,NULL AS applicant_count
      FROM orders o WHERE ${standardScope}
      UNION ALL
      SELECT 'custom',b.id,b.trade_no,b.title,
        (SELECT GROUP_CONCAT(s.name ORDER BY ba.slot SEPARATOR '、') FROM booking_assignments ba JOIN singer_profiles s ON s.id=ba.singer_id WHERE ba.request_id=b.id),
        'custom',b.service_time,b.service_end_time,CONCAT_WS(' ',b.region,b.address),b.contact_name,b.contact_phone,b.description,
        ${singer ? 'NULL' : 'b.amount_cents'},${singer ? 'a.status' : 'b.status'},b.created_at,b.performer_count,${singer ? 'a.net_cents' : 'NULL'},
        (SELECT COUNT(*) FROM performance_applications pa JOIN singer_profiles sp ON sp.id=pa.singer_id WHERE pa.request_id=b.id AND sp.status='active' AND sp.user_id<>b.user_id)
      FROM custom_requests b ${singer ? 'JOIN booking_assignments a ON a.request_id=b.id WHERE a.singer_id=?' : 'WHERE b.user_id=?'}
    ) feed ${filter === 'all' ? '' : 'WHERE status IN (?)'}
    ORDER BY ${singer && filter === 'upcoming' ? 'service_time ASC' : 'created_at DESC'},source,id DESC LIMIT 21 OFFSET ?`
  const page = Math.max(1, Math.min(100000, parseInt(req.query.page) || 1))
  const args = [owner,owner]
  if (filter !== 'all') args.push(groups[filter])
  const [rows] = await pool.query(sql,[...args,(page-1)*20])
  res.json({orders:rows.slice(0,20),hasMore:rows.length>20})
}
