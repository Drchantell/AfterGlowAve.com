'use strict';
const {createRoomQueue}=require('./rooms.cjs');
const {createBilling}=require('./billing.cjs');
const {createVideoService}=require('./video.cjs');
const {createEmailVerification}=require('./email-verification.cjs');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const ROOT=__dirname,PORT=Number(process.env.PORT||3000),PROD=process.env.NODE_ENV==='production';
if(PROD && process.env.PUBLIC_ORIGIN && !/^https:\/\//.test(process.env.PUBLIC_ORIGIN))throw Error('Production PUBLIC_ORIGIN must use HTTPS');
const dbPath=path.resolve(process.env.DATABASE_PATH||path.join(ROOT,'data','afterglow.sqlite'));
if([path.join(ROOT,'assets')+path.sep,path.join(ROOT,'play')+path.sep].some(dir=>dbPath.startsWith(dir)))throw Error('Database must not be in a public directory');
fs.mkdirSync(path.dirname(dbPath),{recursive:true});
const db=new DatabaseSync(dbPath);db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
db.exec('CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY, display_name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, pass_hash TEXT NOT NULL, adult INTEGER NOT NULL CHECK(adult=1), created INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, expires INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS saved_cities(member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, city TEXT NOT NULL, PRIMARY KEY(member_id,city))');
db.exec('CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, category TEXT NOT NULL, details TEXT NOT NULL, created INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS member_interests(member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, country TEXT NOT NULL, region TEXT NOT NULL, city TEXT NOT NULL, PRIMARY KEY(member_id,country,region,city))');
const emailVerification=createEmailVerification({db});
const directorySource=fs.readFileSync(path.join(ROOT,'play','world.js'),'utf8');
const world=JSON.parse(directorySource.slice(directorySource.indexOf('const world=')+12).trim().replace(/;$/,''));
const MAX_INTERESTS=20;
const interestList=id=>db.prepare('SELECT country,region,city FROM member_interests WHERE member_id=? ORDER BY country,region,city').all(id);
const hasInterests=id=>Boolean(db.prepare('SELECT 1 FROM member_interests WHERE member_id=? LIMIT 1').get(id));
function validInterests(items){
 if(!Array.isArray(items)||items.length<1||items.length>MAX_INTERESTS)return false;
 const unique=new Set();
 for(const v of items){
  if(!v||typeof v!=='object'||!['country','region','city'].every(k=>typeof v[k]==='string'&&v[k].length>0&&v[k].length<=160))return false;
  if(!Object.hasOwn(world,v.country)||!Object.hasOwn(world[v.country],v.region)||!world[v.country][v.region].includes(v.city))return false;
  const key=JSON.stringify([v.country,v.region,v.city]);if(unique.has(key))return false;unique.add(key);
 }
 return true;
}
function insertInterests(id,items){
 const insert=db.prepare('INSERT INTO member_interests(member_id,country,region,city) VALUES(?,?,?,?)');
 for(const v of items)insert.run(id,v.country,v.region,v.city);
}
const Alpha=values=>values.slice().sort((a,b)=>a.localeCompare(b,'en'));
const pages={'/':'index.html','/index.html':'index.html','/cities.html':'cities.html','/arcade.html':'arcade.html','/account.html':'account.html','/rooms.html':'rooms.html','/video.html':'video.html','/assets/aga-neon.webp':'assets/aga-neon.webp'};
const playTypes = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.mp3':'audio/mpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
pages['/play/'] = 'play/index.html';
for (const directory of ['play', 'play/assets']) {
  for (const entry of fs.readdirSync(path.join(ROOT, directory), {withFileTypes:true})) {
    if (entry.isFile() && Object.hasOwn(playTypes, path.extname(entry.name))) {
      const file = directory + '/' + entry.name;
      pages['/' + file] = file;
    }
  }
}
const CITIES=["Accra","Amsterdam","Atlanta","Austin","Bangkok","Barcelona","Bengaluru","Berlin","Brooklyn","Buenos Aires","Cape Town","Cartagena","Charlotte","Chicago","Dallas","Detroit","Houston","Ibiza Town","Johannesburg","Kingston","Lagos","Las Vegas","Lisbon","London","Los Angeles","Madrid","Manhattan","Medellín","Mexico City","Miami","Montreal","Montréal","Nashville","New Orleans","New York City","Oakland","Paris","Philadelphia","Rio de Janeiro","San Juan","Seoul","Tokyo","Toronto","Washington, DC"];
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const pass=(p,s)=>crypto.scryptSync(p,Buffer.from(s,'hex'),64).toString('hex');
const reply=(res,status,data,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data));};
const error=(res,status,msg)=>reply(res,status,{error:msg});
const plain=p=>({id:p.id,displayName:p.display_name,email:p.email});
const cookie=(t,age)=>'aga_session='+t+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age+(PROD?'; Secure':'');
const rate=new Map();
function limited(req){
 const ip=req.socket.remoteAddress||'unknown',route=String(req.url||'').split('?')[0],now=Date.now();
 // Separate sensitive auth attempts from harmless page-data and room-status polling.
 // Avoid one busy shared IP disabling unrelated pages or all members in a lobby.
 const bucket=['/api/login','/api/register','/api/account','/api/email/resend','/api/email/verify'].includes(route)?route:
  ['/api/table','/api/rooms','/api/video/call','/api/video/events'].includes(route)?'realtime-poll':
  route==='/api/video/signal'?'video-signal':
  ['GET','HEAD'].includes(req.method)&&['/api/me','/api/cities','/api/saved-cities','/api/billing/config','/api/billing/me','/api/video/config'].includes(route)?'account-reads':'other';
 const limit=bucket==='realtime-poll'?(PROD?360:3000):
    bucket==='video-signal'?(PROD?240:1000):
    bucket==='account-reads'?(PROD?480:4000):
    bucket==='other'?(PROD?160:2000):(PROD?30:120);
 const key=ip+'|'+bucket;
 let b=rate.get(key);if(!b||now-b.t>60000)b={t:now,n:0};b.n++;rate.set(key,b);
 if(rate.size>2000){for(const [k,v] of rate){if(now-v.t>60000)rate.delete(k);}}
 return b.n>limit;
}
function parse(req){return new Promise((resolve,reject)=>{let d='',size=0,finished=false;
req.on('data',p=>{if(finished)return;size+=p.length;if(size>16384){finished=true;reject(Object.assign(Error('Request too large'),{code:413}));req.resume();return;}d+=p;});
req.on('end',()=>{if(finished)return;finished=true;try{const o=JSON.parse(d||'{}');if(!o||Array.isArray(o)||typeof o!=='object')throw Error();resolve(o);}catch{reject(Object.assign(Error('Invalid JSON'),{code:400}));}});
req.on('error',e=>{if(!finished){finished=true;reject(e);}});});}
function token(req){return (req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('aga_session='))?.slice(12)||'';}
function member(req){const t=token(req);if(!/^[0-9a-f]{64}$/.test(t))return null;return db.prepare('SELECT m.id,m.display_name,m.email FROM members m JOIN sessions s ON m.id=s.member_id WHERE s.token_hash=? AND s.expires>?').get(hash(t),Date.now())||null;}
function begin(res,p){const t=crypto.randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions(token_hash,member_id,expires) VALUES(?,?,?)').run(hash(t),p.id,Date.now()+604800000);return {'Set-Cookie':cookie(t,604800)};}
function valid(s,n){return typeof s==='string'&&s.trim().length>0&&s.trim().length<=n;}
function email(s){return typeof s==='string'&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);}
const rooms=createRoomQueue({db,member,parse,reply,error,cities:CITIES});
const billing=createBilling({db,member,parse,reply,error});
const video=createVideoService({db,member,parse,reply,error,tierOf:billing.tierOf,verifiedVideoTier:billing.verifiedVideoTier,gifts:billing.gifts});
const tables=require('./tables.cjs')({db,member,parse,reply,error});
async function api(req,res,url){
const route=url.pathname,method=req.method;
if(route==='/api/health'&&method==='GET')return reply(res,200,{ok:true,service:'AGA'});
if(limited(req))return error(res,429,'Too many requests');
if(!['GET','HEAD'].includes(method)&&req.headers.origin&&req.headers.origin!==(process.env.PUBLIC_ORIGIN||((PROD?'https':'http')+'://'+req.headers.host)))return error(res,403,'Origin not allowed');
if(route==='/api/email/verify'&&method==='POST'){
 const b=await parse(req);return emailVerification.verify(b.token)?reply(res,200,{ok:true,message:'Email verified! You can now sign in and explore AfterGlowAve.'}):error(res,400,'This verification link is invalid, expired or already used. Sign in and request a new link.');
}
if(route==='/api/email/status'&&method==='GET'){
 const p=member(req);return p?reply(res,200,emailVerification.status(p.id)):error(res,401,'Sign in first');
}
if(route==='/api/email/resend'&&method==='POST'){
 const p=member(req);if(!p)return error(res,401,'Sign in first');
 return reply(res,200,{...emailVerification.status(p.id),...await emailVerification.send(p)});
}
if(route==='/api/interest-locations'&&method==='GET'){
 const country=url.searchParams.get('country'),region=url.searchParams.get('region');
 if(!country)return reply(res,200,{countries:Alpha(Object.keys(world))});
 if(!Object.hasOwn(world,country))return error(res,400,'Choose a listed country');
 if(!region)return reply(res,200,{regions:Alpha(Object.keys(world[country]))});
 if(!Object.hasOwn(world[country],region))return error(res,400,'Choose a listed state or region');
 return reply(res,200,{cities:Alpha([...new Set(world[country][region])])});
}
if(route==='/api/interests'&&['GET','PUT'].includes(method)){
 const user=member(req);if(!user)return error(res,401,'Sign in first');
 if(method==='GET')return reply(res,200,{interests:interestList(user.id),required:!hasInterests(user.id)});
 const b=await parse(req);
 if(!validInterests(b.interests))return error(res,400,'Choose 1–20 distinct cities from the country and region directory.');
 db.exec('BEGIN IMMEDIATE');
 try{db.prepare('DELETE FROM member_interests WHERE member_id=?').run(user.id);insertInterests(user.id,b.interests);db.exec('COMMIT');}
 catch(e){db.exec('ROLLBACK');throw e;}
 return reply(res,200,{interests:interestList(user.id),required:false});
}
if(route.startsWith('/api/video/')||route.startsWith('/api/table')||route.startsWith('/api/rooms')||route==='/api/billing/checkout'){
 const user=member(req);if(user&&emailVerification.status(user.id).required)return reply(res,428,{error:'Verify your email address before joining member experiences.',next:'/account.html#verify-email'});
 if(user&&!hasInterests(user.id))return reply(res,428,{error:'Choose at least one city you are interested in to continue. Visit My Account.',next:'/account.html#interests'});
}
if(route==='/api/table'||route==='/api/table/updates')return tables(req,res);
if(route==='/api/rooms'||route.startsWith('/api/rooms/'))return rooms.handle(req,res,url);
if(route.startsWith('/api/billing/')||route==='/api/looks')return billing.handle(req,res,url);
if(route.startsWith('/api/video/'))return video.handle(req,res,url);
if(route==='/api/register'&&method==='POST'){const b=await parse(req),name=b.displayName,emailAddress=typeof b.email==='string'?b.email.trim().toLowerCase():'';
if(!valid(name,60)||!email(emailAddress)||typeof b.password!=='string'||b.password.length<12||b.password.length>128||b.adultConfirmed!==true)return error(res,400,'Valid name, email, 12-character minimum password and 18+ confirmation required');
if(!validInterests(b.interests))return error(res,400,'Choose at least one city you are interested in (up to 20).');
if(db.prepare('SELECT id FROM members WHERE email=?').get(emailAddress))return error(res,409,'Account already exists');
const salt=crypto.randomBytes(16).toString('hex'),pwhash=pass(b.password,salt);
let p;db.exec('BEGIN IMMEDIATE');
try{const r=db.prepare('INSERT INTO members(display_name,email,salt,pass_hash,adult,created) VALUES(?,?,?,?,1,?)').run(name.trim(),emailAddress,salt,pwhash,Date.now());
p={id:Number(r.lastInsertRowid),display_name:name.trim(),email:emailAddress};insertInterests(p.id,b.interests);db.exec('COMMIT');}
catch(e){db.exec('ROLLBACK');throw e;}
const delivery=await emailVerification.send(p);
return reply(res,201,{member:plain(p),interestsRequired:false,emailVerification:{...emailVerification.status(p.id),...delivery}},begin(res,p));}
if(route==='/api/login'&&method==='POST'){const b=await parse(req),e=typeof b.email==='string'?b.email.trim().toLowerCase():'',p=email(e)?db.prepare('SELECT * FROM members WHERE email=?').get(e):null;
const actual=Buffer.from(pass(typeof b.password==='string'?b.password:'',p?.salt||'00000000000000000000000000000000'),'hex');
const expected=Buffer.from(p?.pass_hash||'00'.repeat(64),'hex');
if(!p||!crypto.timingSafeEqual(actual,expected))return error(res,401,'Invalid email or password');
return reply(res,200,{member:plain(p),interestsRequired:!hasInterests(p.id),emailVerification:emailVerification.status(p.id)},begin(res,p));}
if(route==='/api/account/export'&&method==='GET'){
 const user=member(req);
 if(!user)return error(res,401,'Sign in first');
 const own=query=>db.prepare(query).all(user.id);
 return reply(res,200,{
  exportedAt:new Date().toISOString(),profile:plain(user),
  cities:own('SELECT city FROM saved_cities WHERE member_id=? ORDER BY city').map(x=>x.city),
  interests:interestList(user.id),
  looks:own('SELECT look FROM member_looks WHERE member_id=? ORDER BY look').map(x=>x.look),
  subscriptions:own('SELECT plan_key,status,mode,created_at FROM subscriptions WHERE member_id=?'),
  sentGifts:own('SELECT drink,mode,created FROM drink_orders WHERE sender=? AND capture IS NOT NULL')
 },{'Content-Disposition':'attachment; filename="AfterGlowAve-account.json"','Cross-Origin-Resource-Policy':'same-origin'});
}
if(route==='/api/account'&&method==='DELETE'){
 const body=await parse(req),user=member(req);
 if(!user)return error(res,401,'Sign in first');
 if(body.confirm!=='DELETE'||typeof body.password!=='string'||body.password.length>128)
  return error(res,400,'Enter your password and type DELETE.');
 const auth=db.prepare('SELECT salt,pass_hash FROM members WHERE id=?').get(user.id);
 if(!crypto.timingSafeEqual(Buffer.from(pass(body.password,auth.salt),'hex'),Buffer.from(auth.pass_hash,'hex')))
  return error(res,403,'Incorrect password.');
 const id=user.id;
 if(db.prepare("SELECT 1 FROM subscriptions WHERE member_id=? AND status NOT IN ('CANCELLED','EXPIRED')").get(id))
  return error(res,409,'Cancel your subscription in Membership & billing and verify its status before deleting. Check PayPal for any pending agreement.');
 const calls=db.prepare('SELECT id FROM video_calls WHERE host_id=? OR guest_id=?').all(id,id);
 db.exec('BEGIN IMMEDIATE');
 try{
  for(const name of ['sessions','saved_cities','member_interests','member_looks','room_tickets','email_verifications'])
   db.prepare('DELETE FROM '+name+' WHERE member_id=?').run(id);
  db.prepare('DELETE FROM private_games WHERE host=? OR guest=?').run(id,id);
  db.prepare('DELETE FROM video_calls WHERE host_id=? OR guest_id=?').run(id,id);
  // Keep the internal key for safety reports, blocks and financial history.
  // No valid login can match this marker. SQLite cannot reassign the ID.
  db.prepare("UPDATE members SET email='deleted:'||id,display_name='Deleted member',salt='',pass_hash='',created=0 WHERE id=?").run(id);
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 for(const row of calls)video.clearEvents(row.id);
 return reply(res,200,{deleted:true},{'Set-Cookie':cookie('',0)});
}
if(route==='/api/logout'&&method==='POST'){const p=member(req);if(p)rooms.releaseUser(p.id);const t=token(req);if(/^[0-9a-f]{64}$/.test(t))db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(t));return reply(res,200,{ok:true},{'Set-Cookie':cookie('',0)});}
if(route==='/api/me'&&method==='GET'){const p=member(req);return p?reply(res,200,{member:plain(p),interestsRequired:!hasInterests(p.id),emailVerification:emailVerification.status(p.id)}):error(res,401,'Sign in first');}
if(route==='/api/cities'&&method==='GET')return reply(res,200,{cities:CITIES});
if(route==='/api/saved-cities'&&['GET','POST','DELETE'].includes(method)){const p=member(req);if(!p)return error(res,401,'Sign in first');
if(method==='GET')return reply(res,200,{cities:db.prepare('SELECT city FROM saved_cities WHERE member_id=? ORDER BY city').all(p.id).map(x=>x.city)});
const b=await parse(req);if(!CITIES.includes(b.city))return error(res,400,'Select a listed city');
if(method==='POST')db.prepare('INSERT OR IGNORE INTO saved_cities(member_id,city) VALUES(?,?)').run(p.id,b.city);
else db.prepare('DELETE FROM saved_cities WHERE member_id=? AND city=?').run(p.id,b.city);
return reply(res,200,{ok:true});}
if(route==='/api/report'&&method==='POST'){const p=member(req);if(!p)return error(res,401,'Sign in first');const b=await parse(req);
if(!['harassment','spam','safety','other'].includes(b.category)||!valid(b.details,1000))return error(res,400,'Choose category and describe concern');
db.prepare('INSERT INTO reports(member_id,category,details,created) VALUES(?,?,?,?)').run(p.id,b.category,b.details.trim(),Date.now());
return reply(res,201,{ok:true,message:'Report recorded for review'});}
return error(res,404,'API route not found');
}
const server=http.createServer(async(req,res)=>{try{
res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','geolocation=(), camera=(), microphone=()');
const url=new URL(req.url,'http://localhost');
if(url.pathname==='/play'&&['GET','HEAD'].includes(req.method)){res.writeHead(308,{'Location':'/play/','Cache-Control':'no-store'});return res.end();}
if(url.pathname.startsWith('/api/'))return await api(req,res,url);
if(['/play/','/play/index.html','/video.html','/rooms.html','/play/arcade.html'].includes(url.pathname)&&['GET','HEAD'].includes(req.method)){
 const user=member(req);if(user&&emailVerification.status(user.id).required){res.writeHead(303,{'Location':'/account.html#verify-email','Cache-Control':'no-store'});return res.end();}
 if(user&&!hasInterests(user.id)){res.writeHead(303,{'Location':'/account.html#interests','Cache-Control':'no-store'});return res.end();}
}
if (url.pathname.startsWith('/play/')||url.pathname==='/video.html') res.setHeader('Permissions-Policy','geolocation=(), camera=(self), microphone=(self)');
if(url.pathname==='/play/arcade.html'){
 res.setHeader('X-Frame-Options','SAMEORIGIN');
 res.setHeader('Content-Security-Policy',"frame-ancestors 'self'");
 res.setHeader('Permissions-Policy','geolocation=(), camera=(), microphone=()');
}
const file=Object.hasOwn(pages,url.pathname) && pages[url.pathname];if(!file||!['GET','HEAD'].includes(req.method))return error(res,404,'Not found');
const full=path.join(ROOT,file);fs.stat(full,(e,stat)=>{if(e||!stat.isFile())return error(res,404,'Not found');
const type=playTypes[path.extname(file)];
res.writeHead(200,{'Content-Type':type,'Content-Length':stat.size,'Cache-Control':'no-cache'});if(req.method==='HEAD')return res.end();fs.createReadStream(full).pipe(res);});
}catch(e){if(e?.code===400)return error(res,400,e.message);if(e?.code===413)return error(res,413,e.message);if(e?.code==='SQLITE_CONSTRAINT_UNIQUE')return error(res,409,'Account already exists');console.error(e);return error(res,500,'Server error');}});
if(require.main===module)server.listen(PORT,()=>console.log('AGA ready on port '+PORT));
module.exports={server,db};
