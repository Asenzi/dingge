const auth=require('./auth')
async function payOrder(id){
 const params=await auth.request('/orders/'+id+'/payment','POST')
 let paymentError
 try{
  await new Promise((resolve,reject)=>wx.requestPayment({...params,success:resolve,fail:reject}))
 }catch(error){paymentError=error}
 try{
  const result=await auth.request('/orders/'+id+'/sync-payment','POST')
  if(result.status!=='unpaid'&&result.status!=='cancelled')return result
 }catch(error){
  if(!paymentError)throw Error('支付结果正在确认，请刷新订单查看')
 }
 throw Error(paymentError&&/cancel/i.test(paymentError.errMsg||'')?'已取消支付':'支付结果待确认，请查看订单状态')
}
module.exports={payOrder}
