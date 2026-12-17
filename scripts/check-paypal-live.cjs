'use strict';
// Run privately on the Node.js host after configuring the PayPal Business env vars.
// Read-only: this creates no customers, products, plans, or charges.
const {DatabaseSync}=require('node:sqlite');
const {createBilling}=require('../billing.cjs');
async function main(){
  if(process.env.NODE_ENV!=='production'||process.env.PAYPAL_MODE!=='live'){
    console.error('NOT READY: Set NODE_ENV=production and PAYPAL_MODE=live for this production readiness check.');
    process.exitCode=1;return;
  }
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON;CREATE TABLE members(id INTEGER PRIMARY KEY)');
    const billing=createBilling({db,member:()=>null,parse:async()=>({}),reply:()=>{},error:()=>{}});
    const result=await billing.verifyConfiguration();
    if(!result.ok){
      console.error('NOT READY: '+(result.reason||'PayPal connection not verified.'));
      if(result.missing?.length)console.error('Missing environment variable names: '+result.missing.join(', '));
      console.error('No real transactions were made.');process.exitCode=1;return;
    }
    console.log('PayPal LIVE gateway preflight verified: '+result.validatedPlans+' active plans and matching webhook URL/events.');
    console.log('This is a read-only configuration check, not proof of a successful customer checkout, customer support or public launch.');
  }finally{db.close();}
}
main().catch(e=>{console.error('NOT READY: Live PayPal preflight failed: '+e.message);process.exitCode=1;});
