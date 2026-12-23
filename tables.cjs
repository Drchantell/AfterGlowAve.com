'use strict';
const rules=require('./play/arcade.js');
const {randomBytes}=require('node:crypto');
module.exports=function({db,member,parse,reply,error}){
 db.exec('CREATE TABLE IF NOT EXISTS private_games(code TEXT PRIMARY KEY, host INTEGER, guest INTEGER, game INTEGER, position TEXT, version INTEGER, votes INTEGER, expires INTEGER)');
 const feeds=new Map();
 function notify(id){for(const stream of feeds.get(id)||[])stream.write('data: refresh\n\n');}
 const ttl=2*3600000;
 return async function(req,res){
  const user=member(req);
  if(!user)return error(res,401,'Sign in before playing online.');
  if(req.method==='GET'&&req.url==='/api/table/updates'){
   const streams=feeds.get(user.id)||new Set();
   if(streams.size>=5)return error(res,429,'Close extra arcade tabs');
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Accel-Buffering':'no'});
   streams.add(res);feeds.set(user.id,streams);res.write(': connected\n\n');
   const beat=setInterval(()=>{if(member(req)?.id!==user.id)return res.end();res.write(': ping\n\n');},20000);
   res.on('close',()=>{clearInterval(beat);streams.delete(res);if(!streams.size)feeds.delete(user.id);});
   return;
  }
  if(req.method!=='POST')return error(res,405,'Use POST');
  const b=await parse(req),uid=user.id,now=Date.now();
  if(b.call!==undefined){
   if(typeof b.call!=='string'||!/^[a-f0-9]{32}$/.test(b.call))return failCall();
   const call=db.prepare("SELECT * FROM video_calls WHERE id=? AND status='approved' AND expires_at>? AND (host_id=? OR guest_id=?)").get(b.call,now,uid,uid);
   if(!call)return failCall();
   b.code='video-'+call.id;
   if(b.op==='create'){
    if(call.host_id!==uid||![1,2,3,4,6].includes(b.game))return failCall();
    db.prepare('DELETE FROM private_games WHERE expires<=?').run(now);
    db.prepare('INSERT OR IGNORE INTO private_games VALUES(?,?,NULL,?,?,0,0,?)').run(b.code,uid,b.game,JSON.stringify(rules.create(b.game)),now+ttl);
    b.op='sync';
   }
   if(b.op==='sync'&&!db.prepare('SELECT 1 FROM private_games WHERE code=? AND expires>?').get(b.code,now))
    return reply(res,200,{waiting:true,host:uid===call.host_id});
   if(b.op==='sync'&&uid===call.guest_id){
    const invite=db.prepare('SELECT game FROM private_games WHERE code=? AND guest IS NULL').get(b.code);
    if(invite)return reply(res,200,{invite:invite.game});
   }
  }else if(b.op==='create'){
   if(![1,2,3,4,6].includes(b.game))return error(res,400,'Unknown game');
   db.prepare('DELETE FROM private_games WHERE expires<=?').run(now);
   if(db.prepare('SELECT count(*) AS n FROM private_games WHERE host=?').get(uid).n>=5)
    return error(res,429,'Close an existing table first.');
   b.code=randomBytes(12).toString('hex');
   db.prepare('INSERT INTO private_games VALUES(?,?,NULL,?,?,0,0,?)').run(b.code,uid,b.game,JSON.stringify(rules.create(b.game)),now+ttl);
   b.op='sync';
  }
  function failCall(){return error(res,403,"This date is not active.");}
  const fail=()=>error(res,404,'Table closed, unavailable or expired.');
  if(typeof b.code!=='string'||(!b.call&&!/^[a-f0-9]{24}$/.test(b.code)))return fail();
  const r=db.prepare('SELECT * FROM private_games WHERE code=? AND expires>?').get(b.code,now);
  if(!r)return fail();
  const seat=uid===r.host?0:1;
  if(seat&&r.guest!==uid&&(r.guest||b.op!=='join'))return fail();
  const other=seat?r.host:r.guest;
  if(other&&db.prepare('SELECT 1 FROM video_blocks WHERE (member_id=? AND blocked_id=?) OR (member_id=? AND blocked_id=?)').get(uid,other,other,uid))return fail();
  let s=JSON.parse(r.position),changed=false;
  if(b.op==='join'&&seat&&!r.guest){r.guest=uid;changed=true;}
  if(b.op==='leave'){
   db.prepare('DELETE FROM private_games WHERE code=?').run(r.code);
   notify(other);return reply(res,200,{closed:true});
  }
  const simultaneous=[4,6].includes(r.game);
  if(['move','again'].includes(b.op)){
   if(!r.guest||(r.version!==b.version&&!(simultaneous&&b.op==='move')))return error(res,409,'Refresh the position.');
   if(b.op==='again'&&s.over){
    r.votes|=1<<seat;
    if(r.votes===3){s=rules.create(r.game);r.votes=0;}
   }else if(b.op==='move'&&(simultaneous||s.turn===seat)){
    s=rules.move(r.game,s,b,seat);
    if(!s)return error(res,400,'Illegal move');
   }else return error(res,409,'Wait for your turn.');
   changed=true;
  }
  if(changed){
   const result=db.prepare('UPDATE private_games SET guest=?, position=?,version=version+1,votes=?,expires=? WHERE code=? AND version=?').run(r.guest,JSON.stringify(s),r.votes,now+ttl,r.code,r.version);
   if(!result.changes)return error(res,409,'Refresh the position.');
   r.version++;notify(other);
  }
  return reply(res,200,{code:r.code,version:r.version,game:r.game,seat,ready:!!r.guest,
   mine:!!r.guest&&(simultaneous||seat===s.turn),voted:!!(r.votes&(1<<seat)),position:rules.view(r.game,s,seat)});
 };
};
