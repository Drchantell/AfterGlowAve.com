'use strict';
/**
 * AfterGlowAve PayPal Subscriptions gateway.
 * Entitlements are NEVER based on localStorage, query params, or browser callbacks.
 * Live checkout is disabled until explicitly approved in secure host environment.
 */
const crypto=require('node:crypto');

const CATALOG=Object.freeze({
  plus_monthly:{tier:'plus',cycle:'monthly',cents:599,interval:'MONTH',env:'PAYPAL_PLUS_MONTHLY_PLAN_ID'},
  plus_yearly:{tier:'plus',cycle:'yearly',cents:5999,interval:'YEAR',env:'PAYPAL_PLUS_YEARLY_PLAN_ID'},
  vip_monthly:{tier:'vip',cycle:'monthly',cents:1499,interval:'MONTH',env:'PAYPAL_VIP_MONTHLY_PLAN_ID'}
});
const LOOK_CAP=Object.freeze({free:1,plus:10,vip:99999});
const checkedId=id=>typeof id==='string'&&/^[A-Za-z0-9-]{6,100}$/.test(id);
const memberRef=id=>'aga-member-'+id;

function createBilling({db,member,parse,reply,error}) {
  db.exec("CREATE TABLE IF NOT EXISTS subscriptions(paypal_id TEXT PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, plan_key TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'sandbox', status TEXT NOT NULL, last_payment_time TEXT, last_checked INTEGER NOT NULL, created_at INTEGER NOT NULL)");
  // Older preview installations may already have a subscription table without environment isolation.
  if(!db.prepare('PRAGMA table_info(subscriptions)').all().some(x=>x.name==='mode')){
    db.exec("ALTER TABLE subscriptions ADD COLUMN mode TEXT NOT NULL DEFAULT 'sandbox'");
  }
  db.exec('CREATE INDEX IF NOT EXISTS subscription_member_idx ON subscriptions(member_id,created_at)');
  db.exec('CREATE TABLE IF NOT EXISTS billing_events(event_id TEXT PRIMARY KEY,received_at INTEGER NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS member_looks(member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE, look INTEGER NOT NULL CHECK(look BETWEEN 0 AND 13), PRIMARY KEY(member_id,look))');

  const mode=process.env.PAYPAL_MODE==='live'?'live':'sandbox';
  const origin=process.env.PUBLIC_ORIGIN||'';
  const isProduction=process.env.NODE_ENV==='production';
  const id=process.env.PAYPAL_CLIENT_ID||'',secret=process.env.PAYPAL_CLIENT_SECRET||'';
  const webhookId=process.env.PAYPAL_WEBHOOK_ID||'';
  const planIds=Object.fromEntries(Object.entries(CATALOG).map(([key,c])=>[key,process.env[c.env]||'']));
  const base=mode==='live'?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com';
  const missing=[...(!id?['PAYPAL_CLIENT_ID']:[]),...(!secret?['PAYPAL_CLIENT_SECRET']:[]),
    ...(!webhookId?['PAYPAL_WEBHOOK_ID']:[]),
    ...Object.entries(CATALOG).filter(([key])=>!planIds[key]).map(([,c])=>c.env),
    ...(!origin.startsWith('https://')?['PUBLIC_ORIGIN (HTTPS)']:[])];
  const requested=process.env.ENABLE_PAYPAL_SUBSCRIPTIONS==='true';
  // Sandbox records cannot become paid entitlements when a deployment switches to live.
  const approved=mode==='sandbox'?(!isProduction||process.env.ALLOW_SANDBOX_CHECKOUT_ON_PRODUCTION==='true'):
    (isProduction&&process.env.APPROVE_LIVE_BILLING==='true');
  const ready=requested&&approved&&missing.length===0;
  let accessToken='',expiresAt=0;

  function publicConfig(){
    return {provider:'PayPal',mode,enabled:ready,plans:{
      free:{tier:'free',amount:'0.00',currency:'USD'},
      ...Object.fromEntries(Object.entries(CATALOG).map(([key,v])=>[key,{tier:v.tier,cycle:v.cycle,amount:(v.cents/100).toFixed(2),currency:'USD'}]))
    },message:ready?'PayPal subscription checkout available.':'Checkout is not connected. No payments are taken.'};
  }
  async function auth(){
    if(accessToken&&Date.now()<expiresAt-60_000)return accessToken;
    const response=await fetch(base+'/v1/oauth2/token',{
      method:'POST',headers:{Authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},
      body:'grant_type=client_credentials',signal:AbortSignal.timeout(12000)
    });
    if(!response.ok)throw Error('PayPal authentication unavailable');
    const body=await response.json();
    if(!body.access_token)throw Error('PayPal access token missing');
    accessToken=body.access_token;expiresAt=Date.now()+Math.max(0,Number(body.expires_in)||300)*1000;
    return accessToken;
  }
  async function call(path,{method='GET',body,requestId}={}){
    const token=await auth();
    const response=await fetch(base+path,{
      method,headers:{Authorization:'Bearer '+token,Accept:'application/json',
        ...(body?{'Content-Type':'application/json'}:{}),
        ...(requestId?{'PayPal-Request-Id':requestId}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)
    });
    if(response.status===204)return {};
    if(!response.ok)throw Error('PayPal rejected the request ('+response.status+').');
    return response.json();
  }
  const currentRow=userId=>db.prepare('SELECT * FROM subscriptions WHERE member_id=? AND mode=? ORDER BY created_at DESC LIMIT 1').get(userId,mode);
  const tierOf=userId=>{
    const row=db.prepare("SELECT plan_key FROM subscriptions WHERE member_id=? AND mode=? AND status='ACTIVE_PAID' ORDER BY created_at DESC LIMIT 1").get(userId,mode);
    return row?.plan_key&&CATALOG[row.plan_key]?CATALOG[row.plan_key].tier:'free';
  };
  async function verifiedVideoTier(userId){
    // Video is a paid capability: never trust browser values, sandbox in production,
    // stale webhooks, or a failed PayPal verification request.
    if(!ready||(isProduction&&mode!=='live'))return 'free';
    const row=currentRow(userId);
    if(!row||row.status!=='ACTIVE_PAID')return 'free';
    if(Date.now()-row.last_checked>2*60*1000){
      try{await reconcile(row);}catch{return 'free';}
    }
    return tierOf(userId);
  }
  function snapshot(userId){
    const record=currentRow(userId);
    const tier=tierOf(userId);
    return {tier,looksLimit:tier==='vip'?null:LOOK_CAP[tier],
      status:record?.status||'FREE',planKey:record?.plan_key||null,
      provider:'PayPal',checkoutEnabled:ready,paymentMode:mode,
      // Status is authoritative only after PayPal has been consulted / webhook verified.
      lastVerifiedAt:record?.last_checked||null};
  }
  async function validatePlan(key){
    const cat=CATALOG[key],plan=await call('/v1/billing/plans/'+encodeURIComponent(planIds[key]));
    if(plan.status!=='ACTIVE')throw Error('PayPal plan is not active');
    const regular=(plan.billing_cycles||[]).filter(x=>x.tenure_type==='REGULAR');
    if(regular.length!==1||(plan.billing_cycles||[]).some(x=>x.tenure_type==='TRIAL'))throw Error('Unexpected PayPal billing cycles');
    const bill=regular[0];
    const value=bill.pricing_scheme?.fixed_price;
    if(bill.frequency?.interval_unit!==cat.interval||Number(bill.frequency?.interval_count)!==1
       ||Number(bill.total_cycles)!==0||value?.currency_code!=='USD'
       ||Math.round(Number(value?.value)*100)!==cat.cents)throw Error('PayPal plan price does not match AfterGlowAve prices');
    if(Number(plan.payment_preferences?.setup_fee?.value||0)!==0
       ||Number(plan.taxes?.percentage||0)!==0)throw Error('Unexpected PayPal additional charges');
  }
  async function reconcile(row){
    if(row.status==='REFUNDED')return 'REFUNDED';
    const remote=await call('/v1/billing/subscriptions/'+encodeURIComponent(row.paypal_id));
    const plan=CATALOG[row.plan_key];
    const ownership=remote.custom_id===memberRef(row.member_id)&&remote.plan_id===planIds[row.plan_key];
    if(!ownership)throw Error('PayPal subscription ownership or plan mismatch');
    // ACTIVE alone is not proof of payment. Last payment must be present and nonzero.
    const amount=remote.billing_info?.last_payment?.amount;
    const hasPayment=amount?.currency_code==='USD'&&Math.round(Number(amount?.value)*100)===plan.cents&&remote.billing_info?.last_payment?.time;
    const status=remote.status==='ACTIVE'&&hasPayment?'ACTIVE_PAID':String(remote.status||'PENDING').slice(0,32);
    db.prepare('UPDATE subscriptions SET status=?,last_checked=?,last_payment_time=? WHERE paypal_id=?')
      .run(status,Date.now(),hasPayment?remote.billing_info.last_payment.time:null,row.paypal_id);
    return status;
  }
  async function verifyConfiguration(){
    // Read-only preflight. No subscription is created and no customer is charged.
    if(!ready)return {ok:false,mode,missing,reason:'Live payment gateway is not enabled on this host.'};
    try{
      await auth();
      for(const key of Object.keys(CATALOG))await validatePlan(key);
      const configuredWebhook=await call('/v1/notifications/webhooks/'+encodeURIComponent(webhookId));
      if(configuredWebhook.url!==origin+'/api/billing/webhook')throw Error('PayPal webhook URL does not match the public HTTPS domain');
      const events=new Set((configuredWebhook.event_types||[]).map(x=>x.name));
      if(!['BILLING.SUBSCRIPTION.ACTIVATED','BILLING.SUBSCRIPTION.CANCELLED','BILLING.SUBSCRIPTION.SUSPENDED','BILLING.SUBSCRIPTION.PAYMENT.FAILED','PAYMENT.SALE.COMPLETED','PAYMENT.SALE.REFUNDED','PAYMENT.SALE.REVERSED'].every(x=>events.has(x)||events.has('*')))
        throw Error('PayPal webhook is missing required payment and subscription events');
      return {ok:true,mode,validatedPlans:Object.keys(CATALOG).length,webhookVerified:true};
    }catch(e){return {ok:false,mode,reason:e.message||'PayPal configuration validation failed'};}
  }
  function limitedLooks(userId){return db.prepare('SELECT look FROM member_looks WHERE member_id=? ORDER BY look').all(userId).map(v=>v.look);}
  async function handle(req,res,url){
    const route=url.pathname,method=req.method;
    if(route==='/api/billing/config'&&method==='GET')return reply(res,200,publicConfig());
    if(route==='/api/billing/webhook'&&method==='POST')return webhook(req,res);
    const user=member(req);
    if(!user)return error(res,401,'Log in or create an account first');
    if(route==='/api/billing/me'&&method==='GET'){
      const row=currentRow(user.id);
      if(ready&&row&&Date.now()-row.last_checked>10*60*1000){
        try{await reconcile(row);}catch(e){console.error('PayPal status refresh failed',e.message);}
      }
      return reply(res,200,snapshot(user.id));
    }
    if(route==='/api/billing/checkout'&&method==='POST'){
      if(!ready)return error(res,503,'Checkout is not configured. No payment has been taken.');
      if(mode==='live'){
        const check=await verifyConfiguration();
        if(!check.ok)return error(res,503,'PayPal Business plans or webhook have not passed live verification. No payment has been taken.');
      }
      const args=await parse(req),key=args.planKey;
      if(!Object.hasOwn(CATALOG,key))return error(res,400,'Choose an eligible paid plan');
      if(tierOf(user.id)!=='free')return error(res,409,'Already subscribed. Manage your current subscription.');
      const old=currentRow(user.id);
      if(old&&['APPROVAL_PENDING','APPROVED','ACTIVE','SUSPENDED'].includes(old.status))return error(res,409,'Please finish or cancel your existing PayPal subscription before starting another.');
      await validatePlan(key);
      const subscription=await call('/v1/billing/subscriptions',{
        method:'POST',requestId:crypto.randomUUID(),
        body:{plan_id:planIds[key],custom_id:memberRef(user.id),quantity:'1',
          application_context:{brand_name:'AfterGlowAve',user_action:'SUBSCRIBE_NOW',
            shipping_preference:'NO_SHIPPING',return_url:origin+'/account.html?billing=return',
            cancel_url:origin+'/account.html?billing=cancel'}}
      });
      const approval=subscription.links?.find(x=>x.rel==='approve'&&x.method==='GET')?.href;
      if(!checkedId(subscription.id)||!approval)throw Error('PayPal did not return a valid approval URL');
      const dest=new URL(approval);
      if(dest.protocol!=='https:'||!['www.paypal.com','www.sandbox.paypal.com'].includes(dest.hostname))throw Error('PayPal approval URL is invalid');
      db.prepare('INSERT INTO subscriptions(paypal_id,member_id,plan_key,mode,status,last_payment_time,last_checked,created_at) VALUES(?,?,?,?,?,NULL,?,?)')
        .run(subscription.id,user.id,key,mode,'APPROVAL_PENDING',Date.now(),Date.now());
      return reply(res,200,{approvalUrl:approval,subscriptionId:subscription.id,plan:key});
    }
    if(route==='/api/billing/confirm'&&method==='POST'){
      if(!ready)return error(res,503,'PayPal not configured');
      const row=currentRow(user.id);
      if(!row)return error(res,404,'No PayPal subscription found for this account');
      await reconcile(row);
      return reply(res,200,snapshot(user.id));
    }
    if(route==='/api/billing/cancel'&&method==='POST'){
      if(!ready)return error(res,503,'PayPal not configured');
      const row=currentRow(user.id);
      if(!row||!checkedId(row.paypal_id))return error(res,404,'No subscription to cancel');
      if(!['ACTIVE_PAID','ACTIVE','APPROVAL_PENDING','APPROVED','SUSPENDED'].includes(row.status))return error(res,409,'Subscription is not cancellable');
      await call('/v1/billing/subscriptions/'+encodeURIComponent(row.paypal_id)+'/cancel',{
        method:'POST',body:{reason:'Customer requested cancellation'}
      });
      db.prepare("UPDATE subscriptions SET status='CANCELLED',last_checked=? WHERE paypal_id=?").run(Date.now(),row.paypal_id);
      return reply(res,200,snapshot(user.id));
    }
    if(route==='/api/looks'&&method==='GET'){
      const trustedTier=await verifiedVideoTier(user.id);
      return reply(res,200,{looks:limitedLooks(user.id),tier:trustedTier,limit:LOOK_CAP[trustedTier]===99999?null:LOOK_CAP[trustedTier]});
    }
    if(route==='/api/looks'&&method==='POST'){
      const body=await parse(req),index=body.look;
      if(!Number.isInteger(index)||index<0||index>13)return error(res,400,'Choose a valid outfit');
      const existing=limitedLooks(user.id);
      const trustedTier=await verifiedVideoTier(user.id);
      if(!existing.includes(index)&&existing.length>=LOOK_CAP[trustedTier])return error(res,403,'Your membership saved-outfit limit has been reached');
      db.prepare('INSERT OR IGNORE INTO member_looks(member_id,look) VALUES(?,?)').run(user.id,index);
      return reply(res,200,{looks:limitedLooks(user.id)});
    }
    if(route==='/api/looks'&&method==='DELETE'){
      const body=await parse(req);
      if(!Number.isInteger(body.look)||body.look<0||body.look>13)return error(res,400,'Choose a valid outfit');
      db.prepare('DELETE FROM member_looks WHERE member_id=? AND look=?').run(user.id,body.look);
      return reply(res,200,{looks:limitedLooks(user.id)});
    }
    return error(res,404,'Billing route not found');
  }
  async function webhook(req,res){
    if(!ready)return error(res,503,'Payment webhooks are not configured');
    const body=await parse(req);
    const fields={
      auth_algo:req.headers['paypal-auth-algo'],cert_url:req.headers['paypal-cert-url'],
      transmission_id:req.headers['paypal-transmission-id'],transmission_sig:req.headers['paypal-transmission-sig'],
      transmission_time:req.headers['paypal-transmission-time']
    };
    if(!Object.values(fields).every(v=>typeof v==='string'&&v.length>0)||!body.id) return error(res,400,'Invalid webhook envelope');
    const verify=await call('/v1/notifications/verify-webhook-signature',{method:'POST',
      body:{...fields,webhook_id:webhookId,webhook_event:body}});
    if(verify.verification_status!=='SUCCESS')return error(res,403,'Unverified webhook');
    if(db.prepare('SELECT 1 FROM billing_events WHERE event_id=?').get(body.id))return reply(res,200,{ok:true,duplicate:true});
    const event=String(body.event_type||''),reference=
      event.startsWith('BILLING.SUBSCRIPTION.')?body.resource?.id:body.resource?.billing_agreement_id;
    if(checkedId(reference)){
      const row=db.prepare('SELECT * FROM subscriptions WHERE paypal_id=? AND mode=?').get(reference,mode);
      if(row){
        if(event==='PAYMENT.SALE.REFUNDED'||event==='PAYMENT.SALE.REVERSED'){
          db.prepare("UPDATE subscriptions SET status='REFUNDED',last_checked=? WHERE paypal_id=?").run(Date.now(),reference);
        }else if(event==='BILLING.SUBSCRIPTION.PAYMENT.FAILED'){
          // Do not preserve paid privileges while a renewal has failed.
          db.prepare("UPDATE subscriptions SET status='PAYMENT_FAILED',last_checked=? WHERE paypal_id=?").run(Date.now(),reference);
        }else{
          await reconcile(row);
        }
      }
    }
    db.prepare('INSERT OR IGNORE INTO billing_events(event_id,received_at) VALUES(?,?)').run(body.id,Date.now());
    return reply(res,200,{ok:true});
  }
  const merchant=process.env.PAYPAL_MERCHANT_ID||'';
  const giftsOn=process.env.ENABLE_VIRTUAL_BAR==='true'&&approved&&id&&secret&&/^https:\/\//.test(origin)&&/^[A-Z0-9]{13}$/.test(merchant)&&
    (mode==='sandbox'||(ready&&process.env.APPROVE_LIVE_GIFTS==='true'));
  return {gifts:{mode,merchant,client:giftsOn?id:null,call},handle,publicConfig,snapshot,tierOf,verifiedVideoTier,verifyConfiguration,ready};
}
module.exports={createBilling,CATALOG,LOOK_CAP};
