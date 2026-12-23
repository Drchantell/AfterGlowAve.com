'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aga-test-'));
process.env.DATABASE_PATH=path.join(dir,'test.sqlite');
const {server,db}=require('../server.cjs');
let base='';
test.before(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;});
test.after(async()=>{await new Promise(r=>server.close(r));db.close();fs.rmSync(dir,{recursive:true,force:true});});
function api(route,method='GET',body,cookie=''){return fetch(base+route,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{'Cookie':cookie}:{})},body:body?JSON.stringify(body):undefined});}
test('health and frontend routes are reachable',async()=>{for(const route of ['/','/cities.html','/arcade.html','/account.html','/assets/aga-neon.webp','/api/health']){const r=await api(route);assert.equal(r.status,200,route);}});
test('accounts, saved cities, sign out and report workflow',async()=>{
 const email='test-'+Date.now()+'@example.test',person={displayName:'Test Member',email,password:'LongTestPassword123!',adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]};
 let r=await api('/api/register','POST',{...person,adultConfirmed:false});assert.equal(r.status,400);
 r=await api('/api/register','POST',person);assert.equal(r.status,201);
 const cookie=r.headers.get('set-cookie').split(';')[0];
 r=await api('/api/me','GET',null,cookie);assert.equal(r.status,200);assert.equal((await r.json()).member.email,email);
 r=await api('/api/saved-cities','POST',{city:'Charlotte'},cookie);assert.equal(r.status,200);
 r=await api('/api/saved-cities','GET',null,cookie);assert.deepEqual((await r.json()).cities,['Charlotte']);
 r=await api('/api/report','POST',{category:'spam',details:'Synthetic test submission'},cookie);assert.equal(r.status,201);
 r=await api('/api/saved-cities','DELETE',{city:'Charlotte'},cookie);assert.equal(r.status,200);
 r=await api('/api/logout','POST',{},cookie);assert.equal(r.status,200);
 r=await api('/api/me','GET',null,cookie);assert.equal(r.status,401);
 r=await api('/api/login','POST',{email,password:'incorrect'});assert.equal(r.status,401);
 r=await api('/api/login','POST',{email,password:person.password});assert.equal(r.status,200);
});
test('registration requires a real city interest and legacy accounts must complete onboarding',async()=>{
 const person={displayName:'City Onboarding',email:'onboard-'+Date.now()+'@example.test',password:'LongOnboardingPassword123!',adultConfirmed:true};
 assert.equal((await api('/api/register','POST',person)).status,400);
 assert.equal((await api('/api/register','POST',{...person,interests:[{country:'United States',region:'North Carolina',city:'Imaginary city'}]})).status,400);
 assert.equal((await api('/api/interest-locations')).status,200);
 const found=await api('/api/interest-locations?country=United%20States&region=North%20Carolina');
 assert.ok((await found.json()).cities.includes('Charlotte'));
 const interests=[{country:'United States',region:'North Carolina',city:'Charlotte'},{country:'United States',region:'New York',city:'New York City'}];
 const registered=await api('/api/register','POST',{...person,interests});assert.equal(registered.status,201);
 const cookie=registered.headers.get('set-cookie').split(';')[0];
 const profile=(await registered.json()).member;
 assert.equal((await (await api('/api/interests','GET',null,cookie)).json()).interests.length,2);
 assert.equal((await api('/api/interests','PUT',{interests:[]},cookie)).status,400);
 db.prepare('DELETE FROM member_interests WHERE member_id=?').run(profile.id);
 assert.equal((await (await api('/api/me','GET',null,cookie)).json()).interestsRequired,true);
 assert.equal((await api('/api/video/config','GET',null,cookie)).status,428);
 const gate=await fetch(base+'/play/',{headers:{Cookie:cookie},redirect:'manual'});assert.equal(gate.status,303);assert.equal(gate.headers.get('location'),'/account.html#interests');
 const saved=await api('/api/interests','PUT',{interests},cookie);assert.equal(saved.status,200);assert.equal((await saved.json()).required,false);
 assert.equal((await (await api('/api/me','GET',null,cookie)).json()).interestsRequired,false);
 assert.equal((await api('/api/video/config','GET',null,cookie)).status,200);
});
test('invalid routes and cities cannot be accessed',async()=>{
 assert.equal((await api('/server.cjs')).status,404);
 assert.equal((await api('/api/unknown')).status,404);
 assert.equal((await api('/api/cities')).status,200);
});

test('global city list includes all 42 interactive destinations and aliases',async()=>{
 const r=await api('/api/cities');
 assert.equal(r.status,200);
 const {cities}=await r.json();
 assert.equal(cities.length,44);
 for(const name of ['Charlotte','Manhattan','Mexico City','Rio de Janeiro','Bengaluru','Montréal','Montreal','New York City']){
   assert.ok(cities.includes(name),'Missing '+name);
 }
 const memberEmail='global-city-'+Date.now()+'@example.test';
 const register=await api('/api/register','POST',{displayName:'Global City Tester',email:memberEmail,password:'LongTestPassword123!',adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]});
 assert.equal(register.status,201);
 const cookie=register.headers.get('set-cookie').split(';')[0];
 const saved=await api('/api/saved-cities','POST',{city:'Bengaluru'},cookie);
 assert.equal(saved.status,200);
 const list=await api('/api/saved-cities','GET',null,cookie);
 assert.ok((await list.json()).cities.includes('Bengaluru'));
});
test('oversized JSON receives a 413 response without breaking the server',async()=>{
 const r=await api('/api/register','POST',{large:'x'.repeat(18000)});
 assert.equal(r.status,413);
 assert.equal((await api('/api/health')).status,200);
});
test('bare /play route redirects to the interactive experience',async()=>{
 const r=await fetch(base+'/play',{redirect:'manual'});
 assert.equal(r.status,308);
 assert.equal(r.headers.get('location'),'/play/');
 const page=await fetch(base+'/play/');
 assert.equal(page.status,200);
});

test('room capacity is balanced and a queued member is promoted automatically when a seat opens',async()=>{
 const members=[];
 for(let i=0;i<13;i++){
   const person={displayName:'Room Tester '+i,email:'room-test-'+Date.now()+'-'+i+'@example.test',password:'LongRoomTestPassword123!',adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]};
   const register=await api('/api/register','POST',person);
   assert.equal(register.status,201,'register room tester '+i);
   members.push(register.headers.get('set-cookie').split(';')[0]);
 }
 const rooms=[];
 for(let i=0;i<13;i++){
   const response=await api('/api/rooms/join','POST',{city:'Charlotte',community:'straight'},members[i]);
   assert.equal(response.status,200,'join '+i);
   rooms.push(await response.json());
 }
 const admitted=rooms.slice(0,12);
 assert.ok(admitted.every(v=>v.status==='admitted'));
 assert.deepEqual(admitted.at(-1).rooms.map(r=>r.occupied),[4,4,4]);
 assert.equal(rooms[12].status,'queued');
 assert.equal(rooms[12].queuePosition,1);
 const left=await api('/api/rooms/leave','POST',{},members[0]);
 assert.equal(left.status,200);
 const promoted=await api('/api/rooms?city=Charlotte&community=straight','GET',null,members[12]);
 assert.equal(promoted.status,200);
 const seat=await promoted.json();
 assert.equal(seat.status,'admitted');
 assert.equal(seat.room,1);
 assert.deepEqual(seat.rooms.map(r=>r.occupied),[4,4,4]);
 const general=await api('/api/rooms/join','POST',{city:'Charlotte',community:'all'},members[0]);
 assert.equal(general.status,200);
 assert.equal((await general.json()).room,1);
 const invalid=await api('/api/rooms/join','POST',{city:'Charlotte',community:'unknown'},members[0]);
 assert.equal(invalid.status,400);
 assert.equal((await api('/api/rooms?city=Charlotte&community=straight')).status,401);
});
test('room booking and music preview pages are reachable',async()=>{
 for(const route of ['/rooms.html','/play/assets/kingston-dub.mp3','/play/arcade.html']){
  const response=await api(route);
  assert.equal(response.status,200,route);
 }
});

test('billing routes fail closed without PayPal credentials and do not grant a paid tier',async()=>{
 const conf=await api('/api/billing/config');
 assert.equal(conf.status,200);
 const catalog=await conf.json();
 assert.equal(catalog.enabled,false);
 assert.equal(catalog.plans.plus_monthly.amount,'5.99');
 assert.equal(catalog.plans.plus_yearly.amount,'59.99');
 assert.equal(catalog.plans.vip_monthly.amount,'14.99');
 assert.equal((await api('/api/billing/me')).status,401);
 assert.equal((await api('/api/looks')).status,401);
 const email='billing-test-'+Date.now()+'@example.test';
 const register=await api('/api/register','POST',{displayName:'Billing Test Member',email,password:'LongTestPassword123!',adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]});
 assert.equal(register.status,201);
 const cookie=register.headers.get('set-cookie').split(';')[0];
 const status=await api('/api/billing/me','GET',null,cookie);
 assert.equal(status.status,200);
 assert.equal((await status.json()).tier,'free');
 const blocked=await api('/api/billing/checkout','POST',{planKey:'vip_monthly'},cookie);
 assert.equal(blocked.status,503);
 const stillFree=await api('/api/billing/me','GET',null,cookie);
 assert.equal((await stillFree.json()).tier,'free');
 let result=await api('/api/looks','POST',{look:0},cookie);assert.equal(result.status,200);
 result=await api('/api/looks','POST',{look:1},cookie);assert.equal(result.status,403);
 result=await api('/api/looks','GET',null,cookie);assert.deepEqual((await result.json()).looks,[0]);
 result=await api('/api/looks','DELETE',{look:0},cookie);assert.equal(result.status,200);
 result=await api('/api/looks','POST',{look:1},cookie);assert.equal(result.status,200);
 result=await api('/api/looks','POST',{look:99},cookie);assert.equal(result.status,400);
});

test('account deletion verifies password and billing, removes dates and revokes every session',async()=>{
 const person={email:'retire@example.test',password:'ExamplePass123!',displayName:'Test Adult',adultConfirmed:true,interests:[{country:'United States',region:'North Carolina',city:'Charlotte'}]};
 const register=await api('/api/register','POST',person);
 const id=(await register.json()).member.id;
 const key=r=>r.headers.get('set-cookie').split(';')[0];
 const first=key(register),second=key(await api('/api/login','POST',person));
 assert.equal((await api('/api/account/export')).status,401);
 const summary=await api('/api/account/export','GET',null,first);
 assert.match(summary.headers.get('content-disposition'),/attachment/);
 const data=await summary.json();
 assert.equal(data.profile.email,person.email);
 assert.deepEqual(Object.keys(data.profile).sort(),['displayName','email','id']);
 const remove=(password,confirm='DELETE')=>api('/api/account','DELETE',{password,confirm},first);
 assert.equal((await remove('bad')).status,403);
 assert.equal((await remove(person.password,'')).status,400);
 db.prepare("INSERT INTO subscriptions(paypal_id,member_id,plan_key,status,last_checked,created_at) VALUES('TESTSUB',?,'plus_monthly','ACTIVE_PAID',0,0)").run(id);
 assert.equal((await remove(person.password)).status,409);
 db.exec("UPDATE subscriptions SET status='CANCELLED' WHERE paypal_id='TESTSUB'");
 await api('/api/saved-cities','POST',{city:'Charlotte'},first);
 await api('/api/table','POST',{op:'create',game:3},first);
 await api('/api/report','POST',{category:'spam',details:'Synthetic report to retain'},first);
 db.prepare("INSERT INTO video_calls(id,code_hash,host_id,status,created_at,expires_at,host_seen) VALUES('closing','unique-code',?,'approved',0,9999999999999,0)").run(id);
 db.exec("INSERT INTO date_plans VALUES('closing','{}')");
 assert.equal((await remove(person.password)).status,200);
 for(const token of [first,second])assert.equal((await api('/api/me','GET',null,token)).status,401);
 assert.equal((await api('/api/login','POST',person)).status,401);
 assert.equal(db.prepare('SELECT * FROM private_games WHERE host=?').get(id),undefined);
 assert.equal(db.prepare('SELECT * FROM saved_cities WHERE member_id=?').get(id),undefined);
 assert.equal(db.prepare("SELECT * FROM date_plans WHERE call_id='closing'").get(),undefined);
 assert.ok(db.prepare('SELECT * FROM reports WHERE member_id=?').get(id));
 const fresh=await api('/api/register','POST',person);
 assert.equal(fresh.status,201);
 assert.notEqual((await fresh.json()).member.id,id);
});
