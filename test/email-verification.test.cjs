'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {createEmailVerification}=require('../email-verification.cjs');
function setup(t,{enabled=true,fail=false}={}){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('PRAGMA foreign_keys=ON; CREATE TABLE members(id INTEGER PRIMARY KEY,email TEXT); INSERT INTO members VALUES(1,\'one@example.test\'),(2,\'two@example.test\')');
 let clock=1000000;const requests=[];
 const mail=createEmailVerification({db,now:()=>clock,env:enabled?{PUBLIC_ORIGIN:'https://afterglowave.com',RESEND_API_KEY:'test-only',VERIFICATION_EMAIL_FROM:'AfterGlowAve <verify@afterglowave.com>'}:{},fetcher:async(url,opts)=>{requests.push({url,body:JSON.parse(opts.body)});return {ok:!fail};}});
 return {db,mail,requests,advance:delta=>clock+=delta,person:{id:1,email:'one@example.test'},token:()=>requests.at(-1).body.text.match(/#verify-email\/([0-9a-f]{64})/)[1]};
}
test('sends a genuine provider request containing a single-use hashed verification link',async t=>{
 const {mail,db,requests,person,token}=setup(t);
 assert.deepEqual(mail.status(1),{configured:true,emailVerified:false,required:true});
 assert.equal((await mail.send(person)).sent,true);
 assert.equal(requests[0].url,'https://api.resend.com/emails');
 assert.deepEqual(requests[0].body.to,['one@example.test']);
 assert.notEqual(db.prepare('SELECT token_hash FROM email_verifications WHERE member_id=1').get().token_hash,token());
 assert.equal((await mail.send(person)).sent,false);assert.equal(requests.length,1);
 assert.equal(mail.verify('invalid'),false);
 assert.equal(mail.verify(token()),true);assert.equal(mail.verify(token()),false);
 assert.deepEqual(mail.status(1),{configured:true,emailVerified:true,required:false});
 assert.equal(mail.status(2).emailVerified,false);
 assert.equal((await mail.send(person)).sent,false);
});
test('resend replaces the previous token and all links expire',async t=>{
 const {mail,person,token,advance}=setup(t);
 await mail.send(person);const old=token();advance(61000);await mail.send(person);const fresh=token();assert.notEqual(old,fresh);
 assert.equal(mail.verify(old),false);advance(24*60*60*1000+1);assert.equal(mail.verify(fresh),false);
});
test('unconfigured and rejected email delivery cannot claim successful sending or verification',async t=>{
 const disabled=setup(t,{enabled:false});assert.equal((await disabled.mail.send(disabled.person)).sent,false);
 assert.equal(disabled.mail.status(1).configured,false);assert.equal(disabled.requests.length,0);assert.equal(disabled.mail.status(1).emailVerified,false);
 const failed=setup(t,{fail:true});assert.equal((await failed.mail.send(failed.person)).sent,false);assert.equal(failed.mail.status(1).required,true);
});
