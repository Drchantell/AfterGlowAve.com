'use strict';
const {test,expect}=require('@playwright/test');
test('all internal navigation links resolve and point to a real screen or page anchor',async({page})=>{
 test.setTimeout(120000);
 const screens=['/','/account.html','/cities.html','/rooms.html','/video.html','/arcade.html','/play/arcade.html',...['home','explore','communities','straight','city','game','plus','video','night','club','cab'].map(view=>'/play/index.html?audit='+view+'#'+view)];
 const inspected=new Set();
 for(const screen of screens){
  const current=await page.goto(screen,{waitUntil:'domcontentloaded'});expect(current.status(),screen).toBe(200);
  await expect(page.locator('h1').first()).toBeVisible();
  const links=await page.locator('a[href]').evaluateAll(anchors=>anchors.map(a=>({label:(a.textContent||a.getAttribute('aria-label')||'link').trim(),href:a.getAttribute('href'),resolved:a.href})));
  for(const link of links){
   expect(link.href?.trim(),screen+' '+link.label).toBeTruthy();
   expect(link.href,screen+' '+link.label).not.toBe('#');
   const target=new URL(link.resolved);
   if(target.origin!==new URL(page.url()).origin){expect(['https:','http:']).toContain(target.protocol);continue;}
   if(target.pathname==='/api/account/export')continue; // authenticated account-summary download
   const key=target.pathname+target.search+target.hash;if(inspected.has(key))continue;inspected.add(key);
   const response=await page.request.get(target.pathname+target.search,{failOnStatusCode:false});expect(response.status(),screen+' → '+key).toBe(200);
   if(target.hash){
    const fragment=decodeURIComponent(target.hash.slice(1));
    if(['/play/','/play/index.html'].includes(target.pathname)&&/^(?:home|explore|city|communities|straight|game|video|plus|night|club|cab)(?:\/|$)/.test(fragment))continue; // rendered client route
    const html=await response.text();expect(html.includes('id="'+fragment+'"')||html.includes("id='"+fragment+"'"),screen+' → missing anchor '+key).toBeTruthy();
   }
  }
 }
 expect(inspected.size).toBeGreaterThan(20);
});
