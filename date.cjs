'use strict';
const {cities}=require('./play/data.js');
const {randomUUID}=require('node:crypto');
const drinks=['Blackberry fizz','Ginger lime spritz','Skyline sparkle'];
const price='1.99';
module.exports=function(db,pay){
 db.exec(`CREATE TABLE IF NOT EXISTS date_plans(call_id TEXT PRIMARY KEY REFERENCES video_calls(id) ON DELETE CASCADE, plan TEXT);
 CREATE TABLE IF NOT EXISTS drink_orders(order_id TEXT PRIMARY KEY, mode TEXT, call_id TEXT, sender INTEGER, recipient INTEGER, drink INTEGER, capture TEXT UNIQUE, created INTEGER)`);
 const read=id=>JSON.parse(db.prepare('SELECT plan FROM date_plans WHERE call_id=?').get(id)?.plan||'{"version":0}');
 function view(row,role){
  const last=db.prepare('SELECT drink,sender FROM drink_orders WHERE call_id=? AND mode=? AND capture IS NOT NULL ORDER BY rowid DESC LIMIT 1').get(row.id,pay?.mode||'off');
  return {...read(row.id),drinks,price,client:pay?.client,mode:pay?.mode,
   gift:last?{name:drinks[last.drink],sent:last.sender===(role==='host'?row.host_id:row.guest_id)}:null};
 }
 async function act(row,role,b){
  const p=read(row.id);
  if(b.action==='order'||b.action==='capture'){
   if(!pay?.client)return;
   const [sender,recipient]=role==='host'?[row.host_id,row.guest_id]:[row.guest_id,row.host_id];
   const path='/v2/checkout/orders';
   if(b.action==='order'){
    if(!Number.isInteger(b.drink)||!drinks[b.drink])return;
    const result=await pay.call(path,{method:'POST',requestId:randomUUID(),body:{
     intent:'CAPTURE',purchase_units:[{description:'Virtual '+drinks[b.drink]+' • digital gift only',amount:{currency_code:'USD',value:price},payee:{merchant_id:pay.merchant}}],
     application_context:{shipping_preference:'NO_SHIPPING'}}});
    if(!/^[A-Z0-9]{10,30}$/.test(result.id))return;
    db.prepare('INSERT INTO drink_orders VALUES(?,?,?,?,?,?,NULL,?)').run(result.id,pay.mode,row.id,sender,recipient,b.drink,Date.now());
    return {id:result.id};
   }
   if(typeof b.id!=='string')return;
   const order=db.prepare('SELECT * FROM drink_orders WHERE order_id=? AND sender=? AND recipient=? AND call_id=? AND mode=?').get(b.id,sender,recipient,row.id,pay.mode);
   if(!order)return;
   if(!order.capture){
    const endpoint=path+'/'+b.id;
    const details=await pay.call(endpoint);
    const unit=details.purchase_units?.[0];
    const exact=a=>a?.currency_code==='USD'&&a.value===price;
    if(details.id!==b.id||details.purchase_units?.length!==1||unit?.payee?.merchant_id!==pay.merchant||!exact(unit.amount))return;
    if(details.status==='APPROVED')await pay.call(endpoint+'/capture',{method:'POST',body:{},requestId:'gift-'+b.id});
    const done=await pay.call(endpoint);
    const item=done.purchase_units?.[0],cap=item?.payments?.captures?.[0];
    if(done.id!==b.id||done.status!=='COMPLETED'||item?.payee?.merchant_id!==pay.merchant||!cap?.id||cap.status!=='COMPLETED'||!exact(cap.amount))return;
    db.prepare('UPDATE drink_orders SET capture=? WHERE order_id=? AND capture IS NULL').run(cap.id,b.id);
   }
   return {delivered:true};
  }
  if(b.version!==p.version)return;
  if(b.action==='suggest'){
   if(p.pending||typeof b.city!=='string'||!Object.hasOwn(cities,b.city)||!['hangout','arcade','lounge'].includes(b.place))return;
   p.pending={city:b.city,place:b.place,by:role};
  }else if(['accept','pass','cancel'].includes(b.action)){
   if(!p.pending||(p.pending.by===role)!==(b.action==='cancel'))return;
   if(b.action==='accept'){p.stop=p.pending;p.prompt=0;}
   delete p.pending;
  }else if(b.action==='prompt'&&p.stop)p.prompt=(p.prompt+1)%6;
  else if(['❤️','👏','🥂','😂'].includes(b.action))p.reaction={by:role,icon:b.action,time:Date.now()};
  else return;
  p.version++;
  db.prepare('INSERT OR REPLACE INTO date_plans VALUES(?,?)').run(row.id,JSON.stringify(p));
  return {ok:true};
 }
 return {view,act};
};
