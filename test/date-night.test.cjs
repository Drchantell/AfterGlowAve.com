'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const rules=require('../play/arcade.js');
test('Chess validates movement and ends on Fool’s Mate',()=>{
 let s=rules.create(3);
 const move=(from,id)=>rules.move(3,s,{from,id,piece:'Q'});
 assert.equal(move(52,20),undefined);
 for(const pair of [[53,45],[12,28],[54,38],[3,39]])s=move(...pair);
 assert.match(s.note,/Checkmate/);
 assert.equal(move(52,44),undefined);
});
test('Tunk keeps stock and rival cards private and enforces the draw',()=>{
 const s=rules.create(1);
 const v=rules.view(1,s,1);
 assert.deepEqual(v.hands,[s.hands[1]]);
 assert.deepEqual(v.stock,{length:41});
 assert.equal(rules.move(1,s,{action:'drop',id:s.hands[0][0]}),undefined);
 const next=rules.move(1,s,{action:'pile'});
 assert.equal(rules.move(1,next,{action:'drop',id:next.picked}),undefined);
});
test('Backgammon forbids rolling twice, preserves pieces after a move',()=>{
 let s=rules.move(2,rules.create(2),{action:'roll'});
 assert.equal(rules.move(2,s,{action:'roll'}),undefined);
 s=rules.move(2,s,{action:'move',id:0});
 assert.equal(s.board.reduce((n,x)=>n+Math.abs(x),0)+s.bar[0]+s.bar[1],30);
});
test('City requires mutual consent. Gift requires correct merchant, amount, sender and completed capture',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE video_calls(id TEXT PRIMARY KEY); INSERT INTO video_calls VALUES('x')");
 let captures=0,amount='1.00';
 const id='ORDER123456789',row={id:'x',host_id:3,guest_id:7};
 const service=require('../date.cjs')(db,{client:'test',merchant:'M',mode:'sandbox',call:async path=>{
  if(path.endsWith('/capture'))captures++;
  const total={value:amount,currency_code:'USD'};
  return {id,status:captures?'COMPLETED':'APPROVED',purchase_units:[{payee:{merchant_id:'M'},amount:total,payments:{captures:[{id:'C',amount:total,status:'COMPLETED'}]}}]};
 }});
 const act=(role,action,extra={})=>service.act(row,role,{action,...extra});
 await act('guest','suggest',{city:'brooklyn',place:'lounge',version:0});
 assert.equal(await act('guest','accept',{version:1}),undefined);
 await act('host','accept',{version:1});
 assert.equal(service.view(row,'guest').stop.city,'brooklyn');
 await act('host','order',{drink:1});
 assert.equal(await act('host','capture',{id}),undefined);
 amount='1.99';
 assert.equal(await act('guest','capture',{id}),undefined);
 assert.equal(service.view(row,'guest').gift,null);
 await act('host','capture',{id});await act('host','capture',{id});
 assert.equal(captures,1);
 assert.equal(service.view(row,'guest').gift.sent,false);
 db.close();
});
test('Private game requires both members, version checks and an active call when embedded',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE video_blocks(member_id INTEGER,blocked_id INTEGER); CREATE TABLE video_calls(id TEXT, host_id INTEGER,guest_id INTEGER,status TEXT, expires_at INTEGER)');
 const call='a'.repeat(32);
 db.prepare('INSERT INTO video_calls VALUES(?,1,2,?,?)').run(call,'approved',Date.now()+60000);
 const table=require('../tables.cjs')({db,member:req=>({id:req.uid}),parse:req=>req.body,
  reply:(_,status,data)=>({status,data}),error:(_,status)=>({status})});
 const play=(uid,op,more={})=>table({method:'POST',uid,body:{call,op,...more}},null);
 const start=await play(1,'create',{game:3});
 assert.equal(start.data.ready,false);
 assert.equal((await play(3,'join')).status,403);
 assert.equal((await play(2,'join')).data.version,1);
 const move={version:1,from:52,id:36,piece:'Q'};
 assert.equal((await play(2,'move',move)).status,409);
 assert.equal((await play(1,'move',move)).status,200);
 assert.equal((await play(1,'move',move)).status,409);
 assert.equal((await play(2,'sync')).data.position.board[36],'P');
 db.exec("UPDATE video_calls SET status='ended'");
 assert.equal((await play(2,'sync')).status,403);
 db.close();
});
test('Word Rush awards the first correct claim once and rejects stale rounds',()=>{
 const s=rules.create(4),round=s.round;
 let win;
 for(let from=0;from<49&&!win;from++)for(let id=0;id<49;id++){
  const b={from,id,round};
  win=rules.move(4,s,b,1);
  if(win){
   assert.deepEqual(win.score,[0,1]);
   assert.equal(rules.move(4,win,b,0),undefined);
   assert.equal(rules.move(4,s,{...b,round:'old'},0),undefined);
   break;
  }
 }
 assert.ok(win);
});
test('Shared sudoku hides answers and accepts distinct contributions',()=>{
 let s=rules.create(6);
 assert.equal(rules.view(6,s,0).answer,undefined);
 for(const cell of [1,2]){
  const b={cell,id:s.answer[cell],round:s.round};
  s=rules.move(6,s,b,cell%2);
  assert.equal(s.values[cell],b.id);
  assert.equal(rules.move(6,s,b,0),undefined);
 }
});
