'use strict';
const crypto = require('node:crypto');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const LIFETIME = 24 * 60 * 60 * 1000;
const COOLDOWN = 60 * 1000;
function createEmailVerification({db, env = process.env, fetcher = fetch, now = Date.now}) {
  db.exec(`CREATE TABLE IF NOT EXISTS email_verifications (
    member_id INTEGER PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE, token_expires INTEGER, last_sent INTEGER NOT NULL DEFAULT 0,
    verified_at INTEGER
  )`);
  const origin = (() => {
    try {
      const url = new URL(env.PUBLIC_ORIGIN || '');
      return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password ? url.origin : '';
    } catch { return ''; }
  })();
  const configured = Boolean(origin && env.RESEND_API_KEY && env.VERIFICATION_EMAIL_FROM);
  const read = db.prepare('SELECT token_hash, token_expires, last_sent, verified_at FROM email_verifications WHERE member_id=?');
  function status(id) {
    const row = read.get(id), verified = Boolean(row?.verified_at);
    return {configured, emailVerified:verified, required:configured && !verified};
  }
  async function send(member) {
    const id = member.id, row=read.get(id), stamp=now();
    if(row?.verified_at) return {sent:false, message:'Your email is already verified.'};
    if(!configured) return {sent:false, message:'Verification email delivery is not available yet.'};
    if(row && stamp-row.last_sent < COOLDOWN) return {sent:false, message:'Please wait a minute before requesting another email.'};
    const token=crypto.randomBytes(32).toString('hex');
    db.prepare(`INSERT INTO email_verifications(member_id,token_hash,token_expires,last_sent)
      VALUES(?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET token_hash=excluded.token_hash,
      token_expires=excluded.token_expires,last_sent=excluded.last_sent WHERE verified_at IS NULL`)
      .run(id,digest(token),stamp+LIFETIME,stamp);
    const link=origin+'/account.html#verify-email/'+token;
    try {
      const result=await fetcher('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(10000),
        headers:{'Authorization':'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({from:env.VERIFICATION_EMAIL_FROM,to:[member.email],subject:'Verify your AfterGlowAve email address',
          text:'Welcome to the AfterGlowAve community!\n\nConfirm your email address to unlock member features:\n'+link+'\n\nThis link expires in 24 hours. If you did not request an account, ignore this email.\n\nAfterGlowAve · Cha’Rue LLC'})
      });
      if(!result.ok) throw Error('Email service rejected the request');
      return {sent:true,message:'Check your inbox for your verification link. If needed, check spam or request a new email.'};
    } catch {
      return {sent:false,message:'We could not send your verification email right now. Please try again in a minute.'};
    }
  }
  function verify(token) {
    if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))return false;
    const stamp=now();
    const result=db.prepare('UPDATE email_verifications SET verified_at=?,token_hash=NULL,token_expires=NULL WHERE token_hash=? AND token_expires>? AND verified_at IS NULL').run(stamp,digest(token),stamp);
    return result.changes===1;
  }
  return {status,send,verify};
}
module.exports={createEmailVerification};
