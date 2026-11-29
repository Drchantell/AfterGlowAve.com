'use strict';
// Fair, capacity-balanced lobby seating. This is NOT a video or chat service.
const COMMUNITIES = new Set(['all','straight','gay','lesbian','bisexual','asexual','trans']);
const ROOM_COUNT = 3;
const ROOM_CAPACITY = 4;
const SEAT_TTL_MS = 90_000;
const QUEUE_TTL_MS = 180_000;

function createRoomQueue({db, member, parse, reply, error, cities}) {
  db.exec(`CREATE TABLE IF NOT EXISTS room_tickets(
    member_id INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
    city TEXT NOT NULL,
    community TEXT NOT NULL,
    room INTEGER,
    joined_at INTEGER NOT NULL,
    seen_at INTEGER NOT NULL
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS room_queue_idx ON room_tickets(city,community,room,joined_at)');

  const activeCount = (city,community) => {
    const rows = db.prepare('SELECT room, COUNT(*) AS count FROM room_tickets WHERE city=? AND community=? AND room IS NOT NULL GROUP BY room').all(city,community);
    const occupancy = Array(ROOM_COUNT).fill(0);
    for(const row of rows) if(row.room>=1 && row.room<=ROOM_COUNT) occupancy[row.room-1]=row.count;
    return occupancy;
  };
  const prune = (now) => {
    db.prepare('DELETE FROM room_tickets WHERE (room IS NOT NULL AND seen_at < ?) OR (room IS NULL AND seen_at < ?)').run(now-SEAT_TTL_MS,now-QUEUE_TTL_MS);
  };
  const fill = (city,community,now) => {
    const occupancy=activeCount(city,community);
    const next=db.prepare('SELECT member_id FROM room_tickets WHERE city=? AND community=? AND room IS NULL ORDER BY joined_at, member_id LIMIT 1');
    const assign=db.prepare('UPDATE room_tickets SET room=?,seen_at=? WHERE member_id=? AND room IS NULL');
    while(true){
      const least=occupancy.indexOf(Math.min(...occupancy));
      if(occupancy[least]>=ROOM_CAPACITY) break;
      const ticket=next.get(city,community);
      if(!ticket)break;
      assign.run(least+1,now,ticket.member_id);
      occupancy[least]++;
    }
  };
  function inTransaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try { const result=fn();db.exec('COMMIT');return result; }
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  function view(city,community,userId){
    const occupancy=activeCount(city,community);
    const ticket=db.prepare('SELECT * FROM room_tickets WHERE member_id=? AND city=? AND community=?').get(userId,city,community);
    let queuePosition=null;
    if(ticket && ticket.room===null){
      const queued=db.prepare('SELECT member_id FROM room_tickets WHERE city=? AND community=? AND room IS NULL ORDER BY joined_at,member_id').all(city,community);
      queuePosition=queued.findIndex(x=>x.member_id===userId)+1;
    }
    return {
      city,community,capacity:ROOM_CAPACITY,
      rooms:occupancy.map((count,i)=>({number:i+1,occupied:count,capacity:ROOM_CAPACITY,available:ROOM_CAPACITY-count})),
      status:ticket?(ticket.room===null?'queued':'admitted'):'not_joined',
      room:ticket?.room??null,queuePosition,
      note:'Lobby seat reservation only; no live chat or two-person video has been activated.'
    };
  }
  const validate=(city,community)=>typeof city==='string'&&cities.includes(city)&&COMMUNITIES.has(community);
  async function handle(req,res,url){
    const user=member(req);
    if(!user)return error(res,401,'Please log in or create an account first');
    const route=url.pathname,method=req.method;
    if(route==='/api/rooms'&&method==='GET'){
      const city=url.searchParams.get('city'),community=url.searchParams.get('community')||'all';
      if(!validate(city,community))return error(res,400,'Choose a supported city and community');
      return reply(res,200,inTransaction(()=>{
        const now=Date.now();
        prune(now);
        db.prepare('UPDATE room_tickets SET seen_at=? WHERE member_id=? AND city=? AND community=?').run(now,user.id,city,community);
        fill(city,community,now);
        return view(city,community,user.id);
      }));
    }
    if(route==='/api/rooms/join'&&method==='POST'){
      const payload=await parse(req),city=payload.city,community=payload.community||'all';
      if(!validate(city,community))return error(res,400,'Choose a supported city and community');
      return reply(res,200,inTransaction(()=>{
        const now=Date.now();
        prune(now);
        const existing=db.prepare('SELECT city,community FROM room_tickets WHERE member_id=?').get(user.id);
        if(existing && (existing.city!==city||existing.community!==community)){
          db.prepare('DELETE FROM room_tickets WHERE member_id=?').run(user.id);
          fill(existing.city,existing.community,now);
        }
        if(!existing||existing.city!==city||existing.community!==community) {
          db.prepare('INSERT INTO room_tickets(member_id,city,community,room,joined_at,seen_at) VALUES(?,?,?,NULL,?,?)').run(user.id,city,community,now,now);
        } else {
          db.prepare('UPDATE room_tickets SET seen_at=? WHERE member_id=?').run(now,user.id);
        }
        fill(city,community,now);
        return view(city,community,user.id);
      }));
    }
    if(route==='/api/rooms/leave'&&method==='POST'){
      return reply(res,200,inTransaction(()=>{
        const previous=db.prepare('SELECT city,community FROM room_tickets WHERE member_id=?').get(user.id);
        db.prepare('DELETE FROM room_tickets WHERE member_id=?').run(user.id);
        if(previous)fill(previous.city,previous.community,Date.now());
        return {status:'left'};
      }));
    }
    return error(res,404,'Room API route not found');
  }
  function releaseUser(userId){
    inTransaction(()=>{
      const previous=db.prepare('SELECT city,community FROM room_tickets WHERE member_id=?').get(userId);
      db.prepare('DELETE FROM room_tickets WHERE member_id=?').run(userId);
      if(previous)fill(previous.city,previous.community,Date.now());
    });
  }
  return {handle,releaseUser};
}
module.exports={createRoomQueue,ROOM_COUNT,ROOM_CAPACITY};
