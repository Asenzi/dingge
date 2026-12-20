module.exports=function(app,pool,auth){
 app.get('/api/custom-requests/:id/detail',auth,async(req,res)=>{
  const [[b]]=await pool.execute('SELECT b.*,u.nickname AS publisher_name FROM custom_requests b JOIN users u ON u.id=b.user_id WHERE b.id=?',[req.params.id])
  if(!b)return res.status(404).json({message:'需求不存在'})
  const [[s]]=await pool.execute("SELECT id FROM singer_profiles WHERE user_id=? AND status='active'",[req.user.id])
  const [[application]]=s?await pool.execute('SELECT id FROM performance_applications WHERE request_id=? AND singer_id=?',[b.id,s.id]):[[]]
  const [[assignment]]=s?await pool.execute('SELECT status FROM booking_assignments WHERE request_id=? AND singer_id=?',[b.id,s.id]):[[]]
  const owner=b.user_id===req.user.id
  const policy=typeof b.policy==='string'?JSON.parse(b.policy):b.policy
  const deadline=new Date(b.service_time).getTime()-(policy?.unassignedHours||5)*3600000
  const open=b.status==='open'&&Boolean(b.payment_id)&&deadline>Date.now()
  if(!owner&&!application&&!assignment&&!(s&&open))return res.status(403).json({message:'该需求暂不可查看'})
  const result=['cancelled','refunding','refunded'].includes(b.status)?'cancelled':assignment?'selected':application?(b.status==='open'?'pending':'not_selected'):'none'
  const [performers]=owner?await pool.execute('SELECT s.id,s.name,a.status FROM booking_assignments a JOIN singer_profiles s ON s.id=a.singer_id WHERE a.request_id=?',[b.id]):[[]]
  res.json({owner,applied:Boolean(application),result,canApply:Boolean(!owner&&s&&open&&!application&&!assignment),deadline:new Date(deadline).toISOString(),
   order:{id:b.id,title:b.title,service_time:b.service_time,service_end_time:b.service_end_time,region:b.region,style:b.style,description:b.description,performer_count:b.performer_count,amount_cents:b.amount_cents,status:b.status,publisher_avatar:(await pool.execute("SELECT user_id FROM user_profiles WHERE user_id=? AND avatar IS NOT NULL",[b.user_id]))[0].length?"/user-avatars/"+b.user_id:"",publisher_name:b.publisher_name,
    ...(owner?{address:b.address,contact_name:b.contact_name,contact_phone:b.contact_phone}:{}),performers}})
 })
}
