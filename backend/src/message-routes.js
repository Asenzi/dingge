module.exports = function register(app,pool,auth) {
 app.get('/api/messages',auth,async(req,res)=>{
  const singerMode=req.query.view==='singer'
  const items=[]
  if(singerMode){
   const [rows]=await pool.execute(
    "SELECT b.id,b.title,b.status,a.status AS assignment_status FROM performance_applications p JOIN singer_profiles s ON s.id=p.singer_id JOIN custom_requests b ON b.id=p.request_id LEFT JOIN booking_assignments a ON a.request_id=b.id AND a.singer_id=s.id WHERE s.user_id=? ORDER BY b.id DESC LIMIT 200",[req.user.id])
   for(const row of rows){
    const cancelled=['cancelled','refunding','refunded'].includes(row.status)
    const result=cancelled?'cancelled':row.assignment_status?(['completed','partially_refunded','partial_refunding'].includes(row.status)?'completed':'selected'):row.status==='open'?'pending':'not_selected'
    if(result==='pending')continue
    const text={cancelled:'预约已取消',completed:'演出已确认完成',selected:'你已入选本场演出',not_selected:'本场演出未入选'}[result]
    items.push({key:'singer-'+row.id+'-'+result,title:text,description:row.title,
      url:row.assignment_status?'/pages/applications/applications?id='+row.id:'/pages/applications/applications'})
   }
  }else{
   const [rows]=await pool.execute(
    "SELECT b.id,b.title,b.status,b.service_time,b.policy,b.performer_count,(SELECT COUNT(*) FROM performance_applications p JOIN singer_profiles s ON s.id=p.singer_id WHERE p.request_id=b.id AND s.status='active' AND s.user_id<>b.user_id) AS applicants FROM custom_requests b WHERE b.user_id=? ORDER BY b.id DESC LIMIT 200",[req.user.id])
   for(const row of rows){
    const policy=typeof row.policy==='string'?JSON.parse(row.policy):row.policy
    const deadline=new Date(row.service_time).getTime()-(policy?.unassignedHours||5)*3600000
    let title
    if(row.status==='open'&&deadline>Date.now())title=row.applicants?row.applicants+' 位歌手申请，请挑选 '+row.performer_count+' 位出演':'等待歌手申请，请在截止前确认出演人员'
    else title={unpaid:'预约待付款',assigned:'出演歌手已确认',completed:'预约已完成',refunding:'预约退款处理中',refunded:'预约已退款',partial_refunding:'实际履约已核算，部分退款处理中',partially_refunded:'实际履约已核算，退款已完成',cancelled:'预约已取消'}[row.status]
    if(title)items.push({key:'user-'+row.id+'-'+row.status+'-'+row.applicants,title,description:row.title,url:'/pages/orders/orders?view=user&filter='+(['open','assigned'].includes(row.status)?'processing':'all')})
   }
  }
  res.json({items})
 })
}
