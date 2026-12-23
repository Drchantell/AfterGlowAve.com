'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {createVideoService}=require('../video.cjs');

test('private video date requires two signed-in members, host approval, readiness, and owner-only signaling',async()=>{
 const previous={mode:process.env.NODE_ENV,pilot:process.env.AGA_VIDEO_PILOT,turn:process.env.VIDEO_TURN_URLS,secret:process.env.VIDEO_TURN_SHARED_SECRET};
 process.env.NODE_ENV='test';process.env.AGA_VIDEO_PILOT='true';
 delete process.env.VIDEO_TURN_URLS;delete process.env.VIDEO_TURN_SHARED_SECRET;
 const db=new DatabaseSync(':memory:');
 try{
  db.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(id INTEGER PRIMARY KEY,display_name TEXT NOT NULL);INSERT INTO members VALUES(1,'Alex'),(2,'Jordan'),(3,'Taylor');");
  let lastReply=null;
  const reply=(_res,status,data)=>{lastReply={status,data};return lastReply;};
  const error=(_res,status,msg)=>reply(null,status,{error:msg});
  const member=req=>req.user?{id:req.user}:null;
  const service=createVideoService({db,member,parse:async req=>req.data||{},reply,error,tierOf:()=> 'free'});
  const act=async(route,method='GET',data={},user=1)=>{
    lastReply=null;
    return await service.handle({user,method,data},null,new URL('https://aga.example'+route))||lastReply;
  };
  assert.equal((await act('/api/video/config','GET',{},0)).status,401);
  const config=await act('/api/video/config');
  assert.equal(config.status,200);assert.equal(config.data.eligible,true);
  assert.equal(config.data.pilot,true);assert.equal(config.data.turnConfigured,false);
  const created=await act('/api/video/create','POST');
  assert.equal(created.status,201);
  const id=created.data.callId,code=created.data.inviteCode;
  assert.match(code,/^[A-Za-z0-9_-]{16,32}$/);
  assert.equal((await act('/api/video/create','POST')).status,409);
  assert.equal((await act('/api/video/join','POST',{code},1)).status,404);
  assert.equal((await act('/api/video/join','POST',{code:'not-the-code'},2)).status,400);
  assert.equal((await act('/api/video/call?callId='+id,'GET',{},3)).status,404);
  const joined=await act('/api/video/join','POST',{code},2);
  assert.equal(joined.status,200);assert.equal(joined.data.status,'pending');
  assert.equal(joined.data.peerName,'Alex');
  assert.equal((await act('/api/video/join','POST',{code},3)).status,409);
  assert.equal((await act('/api/video/accept','POST',{callId:id},2)).status,409);
  assert.equal((await act('/api/video/ready','POST',{callId:id,ready:true},2)).status,409);
  assert.equal((await act('/api/video/signal','POST',{callId:id,kind:'offer',payload:{type:'offer',sdp:'v=0 '.repeat(15)}},1)).status,409);
  assert.equal((await act('/api/video/accept','POST',{callId:id},1)).data.status,'approved');
  assert.equal((await act('/api/video/ready','POST',{callId:id,ready:true},1)).status,200);
  assert.equal((await act('/api/video/ready','POST',{callId:id,ready:true},2)).data.bothReady,true);
  const offer={type:'offer',sdp:'v=0\r\n'+ 'a=group:BUNDLE 0\r\n'.repeat(5)};
  assert.equal((await act('/api/video/signal','POST',{callId:id,kind:'offer',payload:offer},1)).status,202);
  assert.equal((await act('/api/video/signal','POST',{callId:id,kind:'offer',payload:{sdp:'unsafe'}},1)).status,400);
  const received=(await act('/api/video/events?callId='+id+'&after=0','GET',{},2)).data.events;
  assert.equal(received.length,1);assert.deepEqual(received[0].payload,offer);
  assert.equal((await act('/api/video/events?callId='+id+'&after='+received[0].id,'GET',{},2)).data.events.length,0);
  assert.equal((await act('/api/video/events?callId='+id+'&after=0','GET',{},1)).data.events.length,0);
  assert.equal((await act('/api/video/events?callId='+id+'&after=0','GET',{},3)).status,404);
  assert.equal((await act('/api/video/report','POST',{callId:id,category:'harassment',details:'Unwelcome threatening messages.'},2)).status,201);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM video_reports').get().count,1);
  assert.equal((await act('/api/video/call?callId='+id,'GET',{},1)).data.status,'ended');
  const next=await act('/api/video/create','POST',{},1);
  assert.equal(next.status,201);
  const nextId=next.data.callId;
  assert.equal((await act('/api/video/join','POST',{code:next.data.inviteCode},2)).status,200);
  assert.equal((await act('/api/video/block','POST',{callId:nextId},1)).data.status,'blocked');
  const afterBlock=await act('/api/video/create','POST',{},1);
  assert.equal(afterBlock.status,201);
  assert.equal((await act('/api/video/join','POST',{code:afterBlock.data.inviteCode},2)).status,403);
 }finally{
  db.close();
  for(const [name,key] of Object.entries({mode:'NODE_ENV',pilot:'AGA_VIDEO_PILOT',turn:'VIDEO_TURN_URLS',secret:'VIDEO_TURN_SHARED_SECRET'})){
   const val=previous[name];if(val===undefined)delete process.env[key];else process.env[key]=val;
  }
 }
});

test('private relay is required; free and mixed-tier dates receive a non-resettable sixty-second demo',async()=>{
 const previous={node:process.env.NODE_ENV,pilot:process.env.AGA_VIDEO_PILOT,urls:process.env.VIDEO_TURN_URLS,secret:process.env.VIDEO_TURN_SHARED_SECRET};
 process.env.NODE_ENV='production';process.env.AGA_VIDEO_PILOT='true';
 delete process.env.VIDEO_TURN_URLS;delete process.env.VIDEO_TURN_SHARED_SECRET;
 const db=new DatabaseSync(':memory:');
 try{
  db.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(id INTEGER PRIMARY KEY,display_name TEXT NOT NULL);INSERT INTO members VALUES(1,'Verified'),(2,'Free');");
  const args={db,member:req=>req.user,parse:async req=>req.data||{},reply:(_r,status,data)=>({status,data}),
    error:(_r,status,message)=>({status,data:{error:message}}),tierOf:id=>id===1?'plus':'free',verifiedVideoTier:async id=>id===1?'plus':'free'};
  const noTurn=createVideoService(args);
  assert.equal(noTurn.publicConfig({id:1}).eligible,false);
  assert.equal(noTurn.publicConfig({id:2}).eligible,false);
  process.env.VIDEO_TURN_URLS='turns:turn.example.test:5349';
  process.env.VIDEO_TURN_SHARED_SECRET='very-long-test-shared-secret-used-only-here';
  const production=createVideoService(args);
  assert.equal(production.publicConfig({id:1}).eligible,true);
  assert.equal(production.publicConfig({id:2}).eligible,true);
  assert.equal(production.publicConfig({id:1}).iceTransportPolicy,'relay');
  assert.equal(production.publicConfig({id:1}).iceServers[0].urls[0],'turns:turn.example.test:5349');
  const act=(route,method='GET',data={},id=1)=>production.handle({user:{id},method,data},null,new URL('https://aga.example'+route));
  const config=await act('/api/video/config','GET',{},2);
  assert.equal(config.data.mode,'demo');
  const created=await act('/api/video/create','POST',{},1);
  assert.equal(created.data.demo,false);
  const callId=created.data.callId;
  const joined=await act('/api/video/join','POST',{code:created.data.inviteCode},2);
  assert.equal(joined.data.demo,true);
  assert.equal((await act('/api/video/accept','POST',{callId})).data.demo,true);
  assert.equal((await act('/api/video/connected','POST',{callId})).status,409);
  await act('/api/video/ready','POST',{callId,ready:true},1);
  const ready=await act('/api/video/ready','POST',{callId,ready:true},2);
  assert.ok(ready.data.demoConnectBy>ready.data.serverNow);
  assert.equal((await act('/api/video/connected','POST',{callId},1)).data.demoStartedAt,null);
  const live=await act('/api/video/connected','POST',{callId},2);
  assert.ok(live.data.demoStartedAt);
  assert.equal(live.data.demoEndsAt-live.data.demoStartedAt,60000);
  assert.equal(live.data.expiresAt,live.data.demoEndsAt);
  const again=await act('/api/video/connected','POST',{callId},1);
  assert.equal(again.data.demoEndsAt,live.data.demoEndsAt);
  assert.equal((await act('/api/video/date','POST',{callId,action:'order'},2)).status,403);
  db.prepare('UPDATE video_calls SET expires_at=? WHERE id=?').run(Date.now()-1,callId);
  assert.equal((await act('/api/video/call?callId='+callId,'GET',{},2)).data.status,'expired');
  assert.equal((await act('/api/video/events?callId='+callId,'GET',{},2)).status,409);
  assert.equal((await act('/api/video/create','POST',{},2)).data.demo,true);
 }finally{
  db.close();for(const [name,key] of Object.entries({node:'NODE_ENV',pilot:'AGA_VIDEO_PILOT',urls:'VIDEO_TURN_URLS',secret:'VIDEO_TURN_SHARED_SECRET'})){
   const val=previous[name];if(val===undefined)delete process.env[key];else process.env[key]=val;
  }
 }
});
