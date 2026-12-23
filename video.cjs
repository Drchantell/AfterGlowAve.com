'use strict';

/*
 * Private, consent-based 1:1 video-date signaling for AfterGlowAve.
 * Media is encrypted peer-to-peer via WebRTC, never processed or recorded here.
 * Offers/answers/ICE are short-lived IN-MEMORY data, not stored in the SQLite DB.
 * Production requires a configured private TURN relay. Free participants use a timed demo.
 */
const crypto=require('node:crypto');

const INVITE_TTL=20*60*1000;
const CALL_TTL=90*60*1000;
const DEMO_TTL=60*1000;
const DEMO_CONNECT_TTL=30*1000;
const SIGNAL_TTL=2*60*1000;
const STATUSES=new Set(['invited','pending','approved','ended','expired','declined']);
const cleanCode=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{16,32}$/.test(v);
const cleanId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const h=v=>crypto.createHash('sha256').update(v).digest('hex');

function createVideoService({db,member,parse,reply,error,tierOf,verifiedVideoTier,gifts}){
 db.exec("CREATE TABLE IF NOT EXISTS video_calls(id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, host_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, guest_id INTEGER REFERENCES members(id) ON DELETE SET NULL, status TEXT NOT NULL, host_ready INTEGER NOT NULL DEFAULT 0, guest_ready INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, host_seen INTEGER NOT NULL, guest_seen INTEGER NOT NULL DEFAULT 0)");
 // Add timed demo fields without losing existing member invitations.
 const columns=new Set(db.prepare('PRAGMA table_info(video_calls)').all().map(c=>c.name));
 for(const field of ['demo','demo_started_at','demo_connect_by','host_connected','guest_connected']){
   if(!columns.has(field))db.exec('ALTER TABLE video_calls ADD COLUMN '+field+' INTEGER NOT NULL DEFAULT 0');
 }
 db.exec("CREATE INDEX IF NOT EXISTS video_host_idx ON video_calls(host_id,status)");
 db.exec("CREATE INDEX IF NOT EXISTS video_guest_idx ON video_calls(guest_id,status)");
 db.exec("CREATE TABLE IF NOT EXISTS video_blocks(member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, blocked_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(member_id,blocked_id))");
 db.exec("CREATE TABLE IF NOT EXISTS video_reports(id INTEGER PRIMARY KEY, call_id TEXT NOT NULL, reporter_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, reported_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, category TEXT NOT NULL, details TEXT NOT NULL, created_at INTEGER NOT NULL)");
 const eventBuffer=new Map(); // call ID -> recent ephemeral SDP/ICE, gone on restart/expiration
 let nextSignal=0;

 const dates=require('./date.cjs')(db,gifts);
 const pilot=process.env.NODE_ENV!=='production'&&process.env.AGA_VIDEO_PILOT==='true';
 const turnUrls=(process.env.VIDEO_TURN_URLS||'').split(',').map(x=>x.trim()).filter(x=>/^turns?:/.test(x)).slice(0,4);
 const turnSecret=process.env.VIDEO_TURN_SHARED_SECRET||'';
 const turnReady=Boolean(turnUrls.length&&turnSecret.length>=20);
 const production=process.env.NODE_ENV==='production';
 const enabled=pilot||turnReady;
 const canVideo=u=>Boolean(u&&enabled);
 const verifiedMode=async u=>pilot?'full':(typeof verifiedVideoTier==='function'&&['plus','vip'].includes(await verifiedVideoTier(u.id))?'full':'demo');
 const role=(r,id)=>id===r.host_id?'host':id===r.guest_id?'guest':null;

 function cleanUp(now){
   db.prepare("UPDATE video_calls SET status='expired' WHERE status IN ('invited','pending','approved') AND expires_at<=?").run(now);
   db.prepare("DELETE FROM video_calls WHERE status IN ('ended','expired','declined') AND expires_at<?").run(now-24*60*60*1000);
   for(const [key,events] of eventBuffer){
     const current=events.filter(v=>v.ts>now-SIGNAL_TTL);
     if(current.length)eventBuffer.set(key,current);
     else eventBuffer.delete(key);
   }
 }
 function load(callId,userId){
   if(!cleanId(callId))return null;
   const row=db.prepare('SELECT * FROM video_calls WHERE id=?').get(callId);
   if(!row||!role(row,userId))return null;
   if(row.expires_at<=Date.now()&&['invited','pending','approved'].includes(row.status)){
     db.prepare("UPDATE video_calls SET status='expired' WHERE id=?").run(callId);
     row.status='expired';eventBuffer.delete(callId);
   }
   return row;
 }
 function summary(row,userId){
   const myRole=role(row,userId),peerId=myRole==='host'?row.guest_id:row.host_id;
   const peer=peerId?db.prepare('SELECT display_name FROM members WHERE id=?').get(peerId):null;
   return {
     date:row.status==="approved"&&!row.demo?dates.view(row,myRole):null,
     callId:row.id,status:row.status,role:myRole,
     peerName:peer?.display_name||null,
     myReady:Boolean(myRole==='host'?row.host_ready:row.guest_ready),
     peerReady:Boolean(myRole==='host'?row.guest_ready:row.host_ready),
     bothReady:Boolean(row.host_ready&&row.guest_ready),
     peerOnline:Boolean(peerId&&(Date.now()-(myRole==='host'?row.guest_seen:row.host_seen)<25000)),
     demo:Boolean(row.demo),demoSeconds:row.demo?60:null,
     demoStartedAt:row.demo_started_at||null,demoConnectBy:row.demo_connect_by||null,
     demoEndsAt:row.demo_started_at?row.demo_started_at+DEMO_TTL:null,
     serverNow:Date.now(),expiresAt:row.expires_at
   };
 }
 function ending(row,reason='ended'){
   db.prepare('UPDATE video_calls SET status=?, host_ready=0,guest_ready=0 WHERE id=?').run(reason,row.id);
   eventBuffer.delete(row.id);
 }
 function blocked(a,b){
   return Boolean(db.prepare('SELECT 1 FROM video_blocks WHERE (member_id=? AND blocked_id=?) OR (member_id=? AND blocked_id=?)').get(a,b,b,a));
 }
 const publicConfig=(u)=>{
   const eligible=canVideo(u);
   const servers=[{urls:['stun:stun.l.google.com:19302']}];
   if(eligible&&turnReady){
     // coturn use-auth-secret temporary credentials, expiring automatically.
     const expires=Math.floor(Date.now()/1000)+3600,username=expires+':aga-'+u.id+'-'+crypto.randomBytes(4).toString('hex');
     const credential=crypto.createHmac('sha1',turnSecret).update(username).digest('base64');
     servers.unshift({urls:turnUrls,username,credential});
   }
   return {eligible,pilot:pilot&&!production,turnConfigured:turnReady,demoSeconds:60,mode:pilot||(u&&tierOf(u.id)!=='free')?'full':'demo',
      iceTransportPolicy:turnReady?'relay':'all',
      iceServers:eligible?servers:[],
      message:eligible?(turnReady?'Private video relay is configured.':'Local/test WebRTC mode: external networks may fail without TURN.'):
        'Video dates need a private TURN relay configured before activation.'};
 };
 function requireMember(req,res){
   const user=member(req);
   if(!user){error(res,401,'Log in to start a private video date');return null;}
   return user;
 }
 async function eligibleOrError(user,res,row){
   if(!canVideo(user)){error(res,403,publicConfig(user).message);return false;}
   if(row&&!row.demo&&await verifiedMode(user)!=='full'){
     error(res,403,'This full-length video date requires a verified Plus or VIP membership. Start a free demo instead.');return false;
   }
   return true;
 }
 function validSignal(kind,payload){
   if(!payload||typeof payload!=='object'||Array.isArray(payload))return false;
   const json=JSON.stringify(payload);
   if(json.length>12500)return false;
   if(kind==='offer'||kind==='answer')
     return payload.type===kind&&typeof payload.sdp==='string'&&payload.sdp.length>=30&&payload.sdp.length<=12000;
   if(kind==='candidate')
     return typeof payload.candidate==='string'&&payload.candidate.length<=4000
       &&(payload.sdpMid===null||payload.sdpMid===undefined||typeof payload.sdpMid==='string')
       &&(payload.sdpMLineIndex===null||payload.sdpMLineIndex===undefined||Number.isInteger(payload.sdpMLineIndex));
   return false;
 }

 async function handle(req,res,url){
   const route=url.pathname,method=req.method;
   const user=requireMember(req,res);
   if(!user)return;
   const now=Date.now();cleanUp(now);
   if(route==='/api/video/config'&&method==='GET'){
     const cfg=publicConfig(user);
     if(cfg.eligible){
       cfg.mode=await verifiedMode(user);
       if(cfg.mode==='demo')cfg.message='Your Free membership includes a 60-second live video demo with mutual consent.';
     }
     return reply(res,200,cfg);
   }
   if(route==='/api/video/create'&&method==='POST'){
     if(!await eligibleOrError(user,res))return;
     const active=db.prepare("SELECT id FROM video_calls WHERE (host_id=? OR guest_id=?) AND status IN ('invited','pending','approved') AND expires_at>? LIMIT 1").get(user.id,user.id,now);
     if(active)return error(res,409,'Please end your previous invitation before starting another.');
     const body=await parse(req),demo=body.mode==='demo'||await verifiedMode(user)==='demo';
     const id=crypto.randomBytes(16).toString('hex'),code=crypto.randomBytes(15).toString('base64url');
     db.prepare("INSERT INTO video_calls(id,code_hash,host_id,status,created_at,expires_at,host_seen,demo) VALUES(?, ?, ?,'invited',?,?,?,?)")
       .run(id,h(code),user.id,now,now+INVITE_TTL,now,demo?1:0);
     return reply(res,201,{...summary(load(id,user.id),user.id),inviteCode:code});
   }
   if(route==='/api/video/join'&&method==='POST'){
     if(!await eligibleOrError(user,res))return;
     const body=await parse(req);
     if(!cleanCode(body.code))return error(res,400,'Enter a valid private invitation code');
     const row=db.prepare("SELECT * FROM video_calls WHERE code_hash=? AND status IN ('invited','pending') AND expires_at>?").get(h(body.code),now);
     if(!row||row.host_id===user.id)return error(res,404,'This invitation is invalid or expired');
     if(blocked(row.host_id,user.id))return error(res,403,'This private invitation cannot be joined');
     if(row.guest_id&&row.guest_id!==user.id)return error(res,409,'This invitation already has a participant');
     if(!row.guest_id){
       const other=db.prepare("SELECT id FROM video_calls WHERE (host_id=? OR guest_id=?) AND status IN ('invited','pending','approved') AND expires_at>? LIMIT 1").get(user.id,user.id,now);
       if(other)return error(res,409,'End your current invitation before joining another.');
       const demo=row.demo||await verifiedMode(user)==='demo';
       db.prepare("UPDATE video_calls SET guest_id=?,status='pending',guest_seen=?,demo=? WHERE id=? AND guest_id IS NULL").run(user.id,now,demo?1:0,row.id);
     }else{
       db.prepare('UPDATE video_calls SET guest_seen=? WHERE id=?').run(now,row.id);
     }
     return reply(res,200,summary(load(row.id,user.id),user.id));
   }
   const body=method==='POST'?await parse(req):null;
   const callId=method==='GET'?url.searchParams.get('callId'):body?.callId;
   const row=load(callId,user.id);
   if(!row)return error(res,404,'Video invitation not found for this account');
   const myRole=role(row,user.id);
   if(route==='/api/video/call'&&method==='GET'){
     if(!['ended','expired','declined'].includes(row.status)){
       db.prepare('UPDATE video_calls SET '+(myRole==='host'?'host_seen':'guest_seen')+'=? WHERE id=?').run(now,row.id);
     }
     return reply(res,200,summary(load(row.id,user.id),user.id));
   }
   if(route==='/api/video/date'&&method==='POST'){
     if(row.status!=='approved'||row.demo||blocked(row.host_id,row.guest_id))return error(res,403,'An approved full-length date is required');
     try{
       const data=await dates.act(row,myRole,body);
       return data?reply(res,200,data):error(res,409,'Action unavailable. Check the current date or purchase status.');
     }catch{return error(res,502,'Could not confirm this action. Check PayPal before attempting another purchase.');}
   }
   if(route==='/api/video/accept'&&method==='POST'){
     if(!await eligibleOrError(user,res,row))return;
     if(myRole!=='host'||row.status!=='pending'||!row.guest_id)return error(res,409,'No member waiting for your approval');
     if(blocked(row.host_id,row.guest_id))return error(res,403,'Blocked connection');
     db.prepare("UPDATE video_calls SET status='approved',expires_at=?,host_seen=? WHERE id=?").run(now+(row.demo?INVITE_TTL:CALL_TTL),now,row.id);
     return reply(res,200,summary(load(row.id,user.id),user.id));
   }
   if(route==='/api/video/decline'&&method==='POST'){
     if(!['pending','invited'].includes(row.status))return error(res,409,'Invitation is no longer pending');
     ending(row,'declined');
     return reply(res,200,{status:'declined'});
   }
   if(route==='/api/video/end'&&method==='POST'){
     if(['invited','pending','approved'].includes(row.status))ending(row);
     return reply(res,200,{status:'ended'});
   }
   if(route==='/api/video/ready'&&method==='POST'){
     if(!await eligibleOrError(user,res,row))return;
     if(row.status!=='approved'||!row.guest_id)return error(res,409,'Both people must approve the invitation first');
     const key=myRole==='host'?'host_ready':'guest_ready';
     db.prepare('UPDATE video_calls SET '+key+'=?, '+(myRole==='host'?'host_seen':'guest_seen')+'=? WHERE id=?')
       .run(body.ready===true?1:0,now,row.id);
     const updated=load(row.id,user.id);
     if(updated.demo&&updated.status==='approved'&&updated.host_ready&&updated.guest_ready&&!updated.demo_connect_by){
       db.prepare('UPDATE video_calls SET demo_connect_by=?,expires_at=? WHERE id=? AND demo_connect_by=0').run(now+DEMO_CONNECT_TTL,now+DEMO_CONNECT_TTL,row.id);
     }
     return reply(res,200,summary(load(row.id,user.id),user.id));
   }
   if(route==='/api/video/connected'&&method==='POST'){
     if(!await eligibleOrError(user,res,row))return;
     if(row.status!=='approved'||!row.host_ready||!row.guest_ready)return error(res,409,'Both members must be ready first');
     if(!row.demo)return reply(res,200,summary(row,user.id));
     const key=myRole==='host'?'host_connected':'guest_connected';
     db.prepare('UPDATE video_calls SET '+key+'=1 WHERE id=?').run(row.id);
     const updated=load(row.id,user.id);
     if(updated.status==='approved'&&updated.host_connected&&updated.guest_connected&&!updated.demo_started_at){
       db.prepare('UPDATE video_calls SET demo_started_at=?,expires_at=? WHERE id=? AND demo_started_at=0').run(now,now+DEMO_TTL,row.id);
     }
     return reply(res,200,summary(load(row.id,user.id),user.id));
   }
   if(route==='/api/video/events'&&method==='GET'){
     if(row.status!=='approved'||!row.guest_id)return error(res,409,'Call is not approved');
     const after=Number(url.searchParams.get('after')||0);
     if(!Number.isSafeInteger(after)||after<0)return error(res,400,'Invalid cursor');
     const events=(eventBuffer.get(row.id)||[]).filter(x=>x.to===user.id&&x.id>after).slice(0,45);
     return reply(res,200,{events});
   }
   if(route==='/api/video/signal'&&method==='POST'){
     if(!await eligibleOrError(user,res,row))return;
     if(row.status!=='approved'||!row.host_ready||!row.guest_ready||!row.guest_id)
       return error(res,409,'Both members must enable their cameras before connecting');
     if(!validSignal(body.kind,body.payload))return error(res,400,'Invalid WebRTC signaling message');
     const target=myRole==='host'?row.guest_id:row.host_id;
     const events=eventBuffer.get(row.id)||[];
     events.push({id:++nextSignal,kind:body.kind,payload:body.payload,from:user.id,to:target,ts:now});
     eventBuffer.set(row.id,events.filter(x=>x.ts>now-SIGNAL_TTL).slice(-250));
     return reply(res,202,{ok:true});
   }
   if(route==='/api/video/block'&&method==='POST'){
     const peerId=myRole==='host'?row.guest_id:row.host_id;
     if(!peerId)return error(res,409,'There is no other member to block');
     db.prepare('INSERT OR IGNORE INTO video_blocks(member_id,blocked_id,created_at) VALUES(?,?,?)').run(user.id,peerId,now);
     ending(row);
     return reply(res,200,{status:'blocked'});
   }
   if(route==='/api/video/report'&&method==='POST'){
     const peerId=myRole==='host'?row.guest_id:row.host_id;
     if(!peerId)return error(res,409,'No participant to report');
     if(!['harassment','sexual_content','spam','safety','other'].includes(body.category) ||
       typeof body.details!=='string'||body.details.trim().length<10||body.details.length>1000)
       return error(res,400,'Select a category and describe the concern (10–1000 characters)');
     db.prepare('INSERT INTO video_reports(call_id,reporter_id,reported_id,category,details,created_at) VALUES(?,?,?,?,?,?)')
       .run(row.id,user.id,peerId,body.category,body.details.trim(),now);
     ending(row);
     return reply(res,201,{status:'reported',message:'Report saved for platform review. This does not contact emergency services.'});
   }
   return error(res,404,'Video route not found');
 }
 return {handle,publicConfig,canVideo,clearEvents:id=>eventBuffer.delete(id)};
}
module.exports={createVideoService};
