'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {createBilling}=require('../billing.cjs');

test('PayPal sandbox checkout never grants access until a verified paid subscription, and supports cancellation',async()=>{
  // All provider calls in this test are in-memory mocks; no money is moved.
  const env={
    ENABLE_PAYPAL_SUBSCRIPTIONS:'true',PAYPAL_MODE:'sandbox',PUBLIC_ORIGIN:'https://example.test',
    PAYPAL_CLIENT_ID:'sandbox-client',PAYPAL_CLIENT_SECRET:'sandbox-secret',
    PAYPAL_WEBHOOK_ID:'WH-MOCK',
    PAYPAL_PLUS_MONTHLY_PLAN_ID:'P-PLUSMONTH',
    PAYPAL_PLUS_YEARLY_PLAN_ID:'P-PLUSYEAR',
    PAYPAL_VIP_MONTHLY_PLAN_ID:'P-VIPMONTH'
  };
  const before=Object.fromEntries([...Object.keys(env),'NODE_ENV','APPROVE_LIVE_BILLING'].map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  const originalFetch=global.fetch;
  let remoteStatus='APPROVAL_PENDING',paid=false,cancelled=false,verification='FAILURE',nextId='I-SANDBOX1';
  let vipAmount='14.99';
  const matchPlan=id=>id==='P-PLUSMONTH'?{amount:'5.99',frequency:'MONTH'}:id==='P-PLUSYEAR'?{amount:'59.99',frequency:'YEAR'}:{amount:vipAmount,frequency:'MONTH'};
  global.fetch=async(input,options={})=>{
    const url=new URL(input),method=options.method||'GET';
    const ok=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}});
    if(url.pathname==='/v1/oauth2/token')return ok({access_token:'mock-token',expires_in:300});
    if(url.pathname.startsWith('/v1/billing/plans/')){
      const plan=matchPlan(url.pathname.split('/').pop());
      return ok({status:'ACTIVE',billing_cycles:[{tenure_type:'REGULAR',frequency:{interval_unit:plan.frequency,interval_count:1},total_cycles:0,pricing_scheme:{fixed_price:{currency_code:'USD',value:plan.amount}}}],payment_preferences:{setup_fee:{value:'0'}}});
    }
    if(url.pathname==='/v1/billing/subscriptions'&&method==='POST'){
      const body=JSON.parse(options.body);assert.equal(body.custom_id,'aga-member-1');
      assert.equal(body.plan_id,'P-PLUSMONTH');
      return ok({id:nextId,status:'APPROVAL_PENDING',links:[{rel:'approve',method:'GET',href:'https://www.sandbox.paypal.com/checkoutnow?token=BA-TEST'}]},201);
    }
    if(url.pathname==='/v1/billing/subscriptions/'+nextId&&method==='GET')
      return ok({id:nextId,status:remoteStatus,plan_id:'P-PLUSMONTH',custom_id:'aga-member-1',billing_info:paid?{last_payment:{amount:{currency_code:'USD',value:'5.99'},time:'2026-11-29T12:00:00Z'}}:{}});
    if(url.pathname.endsWith('/cancel')&&method==='POST'){cancelled=true;return new Response(null,{status:204});}
    if(url.pathname==='/v1/notifications/verify-webhook-signature')return ok({verification_status:verification});
    if(url.pathname==='/v1/notifications/webhooks/WH-MOCK')return ok({url:'https://example.test/api/billing/webhook',event_types:[
      'BILLING.SUBSCRIPTION.ACTIVATED','BILLING.SUBSCRIPTION.CANCELLED','BILLING.SUBSCRIPTION.SUSPENDED',
      'BILLING.SUBSCRIPTION.PAYMENT.FAILED','PAYMENT.SALE.COMPLETED','PAYMENT.SALE.REFUNDED','PAYMENT.SALE.REVERSED'
    ].map(name=>({name}))});
    return ok({error:'unexpected API call '+method+' '+url.pathname},404);
  };
  const db=new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE members(id INTEGER PRIMARY KEY); INSERT INTO members(id) VALUES(1);');
  const reply=(_res,status,data)=>({status,data});
  const error=(res,status,msg)=>reply(res,status,{error:msg});
  const member=req=>req.user?{id:req.user}:null;
  const parse=async req=>req.data||{};
  try {
    const billing=createBilling({db,member,parse,reply,error});
    assert.equal(billing.ready,true);
    assert.equal((await billing.verifyConfiguration()).ok,true);
    assert.equal(billing.publicConfig().plans.vip_monthly.amount,'14.99');
    vipAmount='44.99'; // A legacy PayPal plan must not be used at the new displayed price.
    assert.equal((await billing.verifyConfiguration()).ok,false);
    vipAmount='14.99';
    assert.equal((await billing.verifyConfiguration()).ok,true);
    const call=(route,method='GET',data={},user=1,headers={})=>billing.handle({method,data,user,headers},null,new URL('https://example.test'+route));
    assert.equal((await call('/api/billing/checkout','POST',{planKey:'not-a-plan'})).status,400);
    assert.equal((await call('/api/billing/me')).data.tier,'free');
    assert.equal((await call('/api/billing/checkout','POST',{planKey:'plus_monthly'})).status,200);
    assert.equal((await call('/api/billing/me')).data.tier,'free');
    assert.equal((await call('/api/billing/checkout','POST',{planKey:'plus_monthly'})).status,409);
    remoteStatus='ACTIVE'; // Approval alone does NOT grant service.
    assert.equal((await call('/api/billing/confirm','POST')).data.tier,'free');
    paid=true; // Provider confirms a matching paid invoice.
    assert.equal((await call('/api/billing/confirm','POST')).data.tier,'plus');
    // A sandbox subscription must NEVER grant live privileges after production cutover.
    process.env.PAYPAL_MODE='live';process.env.NODE_ENV='production';process.env.APPROVE_LIVE_BILLING='true';
    const live=createBilling({db,member,parse,reply,error});
    assert.equal(live.tierOf(1),'free');
    process.env.PAYPAL_MODE='sandbox';delete process.env.APPROVE_LIVE_BILLING;delete process.env.NODE_ENV;
    for(let i=0;i<10;i++)assert.equal((await call('/api/looks','POST',{look:i})).status,200);
    assert.equal((await call('/api/looks','POST',{look:10})).status,403);
    const badHeaders={'paypal-auth-algo':'SHA256withRSA','paypal-cert-url':'https://api-m.sandbox.paypal.com/test','paypal-transmission-id':'ABC123','paypal-transmission-sig':'FAKE','paypal-transmission-time':'2026-11-29T12:00:00Z'};
    const failed={id:'WH-FAIL-0002',event_type:'BILLING.SUBSCRIPTION.PAYMENT.FAILED',resource:{id:nextId}};
    verification='SUCCESS';
    assert.equal((await call('/api/billing/webhook','POST',failed,0,badHeaders)).status,200);
    assert.equal((await call('/api/billing/me')).data.tier,'free');
    const resumed={id:'WH-PAID-0003',event_type:'PAYMENT.SALE.COMPLETED',resource:{billing_agreement_id:nextId}};
    assert.equal((await call('/api/billing/webhook','POST',resumed,0,badHeaders)).status,200);
    assert.equal((await call('/api/billing/me')).data.tier,'plus');
    verification='FAILURE';
    const event={id:'WH-FAKE-0001',event_type:'BILLING.SUBSCRIPTION.CANCELLED',resource:{id:nextId}};
    assert.equal((await call('/api/billing/webhook','POST',event,0,badHeaders)).status,403);
    assert.equal((await call('/api/billing/me')).data.tier,'plus');
    verification='SUCCESS';remoteStatus='CANCELLED';
    assert.equal((await call('/api/billing/webhook','POST',event,0,badHeaders)).status,200);
    assert.equal((await call('/api/billing/me')).data.tier,'free');
    assert.equal((await call('/api/billing/webhook','POST',event,0,badHeaders)).data.duplicate,true);
    const reversed={id:'WH-REVERSED-0004',event_type:'PAYMENT.SALE.REVERSED',resource:{billing_agreement_id:nextId}};
    assert.equal((await call('/api/billing/webhook','POST',reversed,0,badHeaders)).status,200);
    assert.equal(db.prepare('SELECT status FROM subscriptions WHERE paypal_id=?').get(nextId).status,'REFUNDED');
    // Provider cancellation (after webhook) is already reflected. Do not call PayPal again.
    assert.equal(cancelled,false);
  }finally {
    db.close();global.fetch=originalFetch;
    for(const [key,value] of Object.entries(before)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});
