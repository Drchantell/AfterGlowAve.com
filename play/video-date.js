(()=>{'use strict';
const el=id=>document.getElementById(id);
const status=el('account-status'),notice=el('notice'),callStatus=el('call-state');
const local=el('local-video'),remote=el('remote-video');
const terminal=new Set(['ended','expired','declined']);
let config=null,callId=null,inviteCode=null,me=null,session=null;
let stream=null,peer=null,offerSent=false,polling=false,lastEvent=0,pollTimer=null;
let callStartedAt=0,clockTimer=null,pendingCandidates=[],stopping=false;
let mediaStarting=false,connectionEstablished=false,connectedReported=false,demoDeadline=0,demoConnectDeadline=0;

const say=(msg)=>{notice.textContent=msg||'';};
const callSay=msg=>{callStatus.textContent=msg;};

async function api(url,method='GET',body){
 const response=await fetch(url,{method,credentials:'same-origin',cache:'no-store',
   headers:body!==undefined?{'Content-Type':'application/json'}:{},
   body:body!==undefined?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({error:'Could not read the server response.'}));
 if(!response.ok){const err=new Error(data.error||'Request failed');err.status=response.status;throw err;}
 return data;
}
const send=(path,body)=>api('/api/video/'+path,'POST',{callId,...body});
function cleanLocal(){
 el('together').hidden=true;
 el('paypal-gift').replaceChildren();
 el('checkout').hidden=false;
 el('drink').disabled=false;
 el('game-during-call').hidden=true;
 el('call-arcade').removeAttribute('src');
 el('toggle-games').textContent='Play together';
 if(stream){stream.getTracks().forEach(track=>track.stop());stream=null;}
 if(peer){peer.ontrack=null;peer.onicecandidate=null;peer.onconnectionstatechange=null;peer.close();peer=null;}
 local.srcObject=null;remote.srcObject=null;local.hidden=false;remote.hidden=false;
 el('local-placeholder').hidden=false;el('remote-placeholder').hidden=false;
 el('tap-audio').hidden=true;
 el('toggle-mic').disabled=true;el('toggle-camera').disabled=true;
 el('start-media').disabled=false;
 el('start-media').textContent='Turn on camera & microphone';
 pendingCandidates=[];offerSent=false;mediaStarting=false;connectionEstablished=false;connectedReported=false;demoDeadline=0;demoConnectDeadline=0;
 clearInterval(clockTimer);clockTimer=null;callStartedAt=0;el('call-clock').textContent='00:00';
}
function runClock(){
 if(clockTimer)return;
 callStartedAt=Date.now();
 const tick=()=>{
  const demo=Boolean(session?.demo);
  const t=demo?(demoDeadline?Math.max(0,Math.ceil((demoDeadline-Date.now())/1000)):60):Math.floor((Date.now()-callStartedAt)/1000);
  el('call-clock').textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
  if(demo&&((demoDeadline&&t===0)||(!demoDeadline&&demoConnectDeadline&&Date.now()>=demoConnectDeadline))&&session?.status==='approved'){
    const ended={...session,status:'expired'};
    update(ended); // stop both tracks and close peer even if polling is interrupted
    send('end',{}).catch(()=>{});
  }
 };
 clockTimer=setInterval(tick,250);tick();
}
async function reportConnected(){
 if(connectedReported||!connectionEstablished||!session?.demo||session.status!=='approved')return;
 connectedReported=true;const id=callId;
 try{const row=await send('connected',{});if(callId===id)update(row);}
 catch(e){connectedReported=false;if([401,403,404,409].includes(e.status))await poll();}
}
function setCallId(id){
 callId=id;
 try{
  if(id)sessionStorage.setItem('aga-video-call',id);
  else{sessionStorage.removeItem('aga-video-call');sessionStorage.removeItem('aga-video-invite');}
 }catch{}
 el('call-panel').hidden=!id;
 if(id)el('call-panel').scrollIntoView({behavior:'smooth',block:'start'});
}
function linkFor(code){
 const url=new URL('/video.html',location.origin);url.searchParams.set('invite',code);
 return url.href;
}
function showInvite(code){
 inviteCode=code;
 el('invite-link').value=linkFor(code);
 el('invite-result').hidden=false;
 try{sessionStorage.setItem('aga-video-invite',code);}catch{}
}
const cityData=import('./data.js').then(({cities})=>{
 for(const [id,c] of Object.entries(cities).sort((a,b)=>a[1].name.localeCompare(b[1].name))){
  el('destination').add(new Option(c.name,id));
 }
 el('destination').value='charlotte';
 return cities;
});
const prompts=['If we had one free evening here, what would you plan first?','Which song belongs on our date playlist?','What food would you insist I try here?','What is your funniest first-date story?','Which little gesture makes you feel appreciated?','Where should we meet on the Ave next time?'];
let lastDate='',lastReaction=0;
async function showDate(row){
 const d=row.date,cities=await cityData;
 if(session!==row)return;
 const stamp=[row.callId,d.version,d.gift?.name,d.gift?.sent].join('/');
 if(stamp===lastDate)return;
 lastDate=stamp;
 const pending=el('pending');
 pending.replaceChildren();
 el('proposal').hidden=!!d.pending;
 if(d.pending){
  const c=cities[d.pending.city],mine=d.pending.by===row.role;
  pending.textContent=(mine?'You suggested ':'Your date suggests ')+c[d.pending.place]+' in '+c.name+'. ';
  for(const label of mine?['Cancel']:['Accept','Pass']){
   const button=document.createElement('button');button.textContent=label;button.dataset.date=label.toLowerCase();pending.append(button);
  }
 }
 el('scene').hidden=!d.stop;
 if(d.stop){
  const c=cities[d.stop.city];
  el('scene').style.setProperty('--tone',c.tone);
  el('place').textContent=c.name+' · '+c[d.stop.place];
  el('story').textContent=d.stop.place==='hangout'?c.hangoutCopy:d.stop.place==='arcade'?'Open Play together above to start your match.':c.story;
  el('question').textContent=prompts[d.prompt];
 }
 if(d.reaction&&d.reaction.time>lastReaction){
  lastReaction=d.reaction.time;
  el('reaction').textContent=(d.reaction.by===row.role?'You ':'Your date ')+d.reaction.icon;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el('reaction').animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],450);
 }
 if(!el('drink').options.length)d.drinks.forEach((name,i)=>el('drink').add(new Option(name+' · $'+d.price+' USD',i)));
 el('checkout').disabled=!d.client;
 el('bar-status').textContent=d.client?(d.mode==='sandbox'?'PayPal test mode · no real money.':'One-time purchase via PayPal.'):'Preview menu · payments unavailable.';
 el('gift').textContent=d.gift?(d.gift.sent?'You sent ':'Your date sent you ')+d.gift.name+' 🥂':'';
}
el('together').onclick=async e=>{
 const action=e.target.dataset.date;
 if(!action||!session?.date)return;
 el('date-note').textContent='';
 try{
  await send('date',{action,version:session.date.version,city:el('destination').value,place:el('venue').value});
  await poll();
 }catch(err){el('date-note').textContent=err.message;}
};
el('checkout').onclick=async()=>{
 const id=callId,client=session?.date?.client,drink=Number(el('drink').value);
 if(!client)return;
 const fail=()=>{el('bar-status').textContent='Payment unconfirmed. Check PayPal before retrying.';};
 el('checkout').hidden=true;el('drink').disabled=true;
 try{
  if(!window.paypal)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://www.paypal.com/sdk/js?client-id='+encodeURIComponent(client)+'&currency=USD&intent=capture';
   script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
  if(callId!==id)return;
  const order=body=>api('/api/video/date','POST',{callId:id,...body});
  await window.paypal.Buttons({
   createOrder:async()=> (await order({action:'order',drink})).id,
   onApprove:async data=>{
    await order({action:'capture',id:data.orderID});
    if(callId===id){el('bar-status').textContent='Gift delivered.';el('paypal-gift').replaceChildren();await poll();}
   },
   onCancel:()=>{el('checkout').hidden=false;el('drink').disabled=false;el('paypal-gift').replaceChildren();},
   onError:fail
  }).render('#paypal-gift');
 }catch{fail();}
};

function update(row){
 if(session?.callId===row.callId&&terminal.has(session.status)&&!terminal.has(row.status))return;
 session=row;
 el('demo-label').hidden=!row.demo;
 el('call-clock').setAttribute('aria-label',row.demo?'Time remaining in free video demo':'Elapsed call time');
 if(row.demo&&row.status==='approved'&&row.demoEndsAt){
  demoDeadline=Date.now()+Math.max(0,row.demoEndsAt-row.serverNow);runClock();
 }else if(row.demo&&row.status==='approved'&&row.demoConnectBy){
  demoConnectDeadline=Date.now()+Math.max(0,row.demoConnectBy-row.serverNow);runClock();
 }else if(row.demo&&!clockTimer)el('call-clock').textContent='01:00';
 el('together').hidden=!row.date;
 if(row.date)showDate(row);
 if(!callId||row.callId!==callId)return;
 const active=!terminal.has(row.status);
 el('call-panel').hidden=false;
 el('call-heading').textContent=row.peerName?'Video date with '+row.peerName:'Your private video date';
 el('remote-name').textContent=row.peerName||'Waiting for your date';
 el('guest-request-name').textContent=row.peerName||'A member';
 el('guest-approval').hidden=!(row.status==='pending'&&row.role==='host');
 el('start-media').disabled=!active||row.status!=='approved'||Boolean(stream)||mediaStarting;
 el('toggle-games').disabled=row.status!=='approved';
 el('end-call').disabled=!active;
 el('block-peer').disabled=!row.peerName;
 el('report-peer').disabled=!row.peerName;
 el('create-invite').disabled=true;
 el('join-invite').disabled=true;
 if(row.status==='invited')callSay('Invitation ready. Send it to the person you want to meet, then watch here for their request.');
 if(row.status==='pending')callSay(row.role==='host'
  ?row.peerName+' wants to join. You must accept them before anyone can switch on a camera.'
  :'Your request was sent. The host must approve you first.');
 if(row.status==='approved'){
  if(!stream)callSay('You both accepted. Choose "Turn on camera & microphone" when you are ready.');
  else if(!row.peerReady)callSay('Your camera is ready. Waiting for your date to enable their own camera.');
  else if(!connectionEstablished)callSay('Both cameras are ready. Connecting private video and audio…');
 }
 if(terminal.has(row.status)){
  cleanLocal();
  clearInterval(pollTimer);pollTimer=null;
  el('start-media').disabled=true;el('create-invite').disabled=!(config?.eligible);
  el('join-invite').disabled=!(config?.eligible);
  callSay(row.status==='expired'?(row.demo?(row.demoStartedAt?'Your free 60-second video demo is complete.':'Your demo invitation or connection expired. Try again.'):'This invitation expired. Create a new one.'):
    row.status==='declined'?'The invitation was declined. No cameras connected.':'The video date has ended.');
 }
}
async function openCall(row){
 setCallId(row.callId);
 lastEvent=0;
 update(row);
 startPolling();
 await poll();
}
async function getSession(){
 if(!callId)return null;
 return api('/api/video/call?callId='+encodeURIComponent(callId));
}
async function signal(kind,payload){
 if(!callId)return;
 return send('signal',{kind,payload});
}
function connectPeer(){
 if(peer)return peer;
 if(!window.RTCPeerConnection)throw Error('WebRTC is unavailable in this browser.');
 peer=new RTCPeerConnection({iceServers:config.iceServers||[],
   iceTransportPolicy:config.iceTransportPolicy||'all'});
 for(const track of stream.getTracks())peer.addTrack(track,stream);
 peer.onicecandidate=event=>{
  if(!event.candidate)return;
  signal('candidate',event.candidate.toJSON()).catch(e=>callSay('Could not exchange connection details: '+e.message));
 };
 peer.ontrack=event=>{
  if(event.streams?.length){remote.srcObject=event.streams[0];}
  else{
   let received=remote.srcObject;
   if(!received){received=new MediaStream();remote.srcObject=received;}
   received.addTrack(event.track);
  }
  el('remote-placeholder').hidden=true;
  remote.play().then(()=>{el('tap-audio').hidden=true;}).catch(()=>{
   el('tap-audio').hidden=false;
  });
 };
 peer.onconnectionstatechange=()=>{
  const phase=peer?.connectionState;
  if(phase==='connected'){
   connectionEstablished=true;runClock();callSay('Connected! You can see and hear each other live.');reportConnected();
  }else if(phase==='failed'){
   connectionEstablished=false;callSay('The video connection failed. Check the network or TURN relay configuration, then end and try a new invite.');
  }else if(phase==='disconnected'){
   connectionEstablished=false;callSay('Connection interrupted. Attempting to reconnect…');
  }
 };
 peer.onicecandidateerror=event=>{
  if(event.errorCode&&event.errorCode>=700)console.warn('WebRTC ICE transport issue',event.errorCode);
 };
 return peer;
}
async function flushCandidates(){
 if(!peer?.remoteDescription)return;
 while(pendingCandidates.length){
  const candidate=pendingCandidates.shift();
  try{await peer.addIceCandidate(candidate);}catch(e){console.warn('Ignoring invalid ICE candidate',e);}
 }
}
async function receiveSignal(msg){
 if(!stream)return; // Leave messages in server buffer until media is enabled.
 const pc=connectPeer(),value=msg.payload;
 if(msg.kind==='offer'){
  if(session?.role!=='guest')return;
  await pc.setRemoteDescription(value);
  await flushCandidates();
  const answer=await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await signal('answer',pc.localDescription.toJSON());
 }else if(msg.kind==='answer'){
  if(session?.role!=='host'||pc.signalingState!=='have-local-offer')return;
  await pc.setRemoteDescription(value);
  await flushCandidates();
 }else if(msg.kind==='candidate'){
  if(!pc.remoteDescription)pendingCandidates.push(value);
  else{try{await pc.addIceCandidate(value);}catch(e){console.warn('ICE candidate not accepted',e);}}
 }
}
async function readEvents(){
 if(!callId||!stream||session?.status!=='approved')return;
 const data=await api('/api/video/events?callId='+encodeURIComponent(callId)+'&after='+lastEvent);
 for(const item of data.events||[]){
  await receiveSignal(item);
  lastEvent=item.id;
 }
}
async function createOfferIfReady(){
 if(!stream||!session?.bothReady||session.role!=='host'||offerSent||session.status!=='approved')return;
 offerSent=true;
 try{
  const pc=connectPeer();
  const offer=await pc.createOffer();
  await pc.setLocalDescription(offer);
  await signal('offer',pc.localDescription.toJSON());
 }catch(e){offerSent=false;callSay('Unable to start video negotiation: '+e.message);}
}
async function poll(){
 if(polling||!callId||stopping)return;
 polling=true;
 try{
  const row=await getSession();
  if(!callId||row.callId!==callId)return;
  update(row);
  if(row.status==='approved'&&stream){
   await readEvents();
   await createOfferIfReady();
   await reportConnected();
  }
 }catch(e){
  if([401,403,404].includes(e.status)){callSay('The session or date has ended. Sign in to start a new invitation.');cleanLocal();setCallId(null);clearInterval(pollTimer);pollTimer=null;}
  else callSay('Connection to the video service was interrupted: '+e.message);
 }finally{polling=false;}
}
function startPolling(){
 clearInterval(pollTimer);
 pollTimer=setInterval(poll,1550);
}
async function startMedia(){
 if(mediaStarting||stream||session?.status!=='approved')return;
 mediaStarting=true;
 const b=el('start-media');b.disabled=true;
 callSay('Waiting for your permission to use the camera and microphone…');
 try{
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Video requires HTTPS (or localhost) and a camera-capable browser.');
  stream=await navigator.mediaDevices.getUserMedia({
   video:{width:{ideal:1280},height:{ideal:720},facingMode:'user'},
   audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}
  });
  local.srcObject=stream;
  el('local-placeholder').hidden=true;
  await local.play().catch(()=>{});
  connectPeer();
  el('toggle-mic').disabled=false;el('toggle-camera').disabled=false;
  b.textContent='Camera & microphone on';
  const row=await send('ready',{ready:true});
  update(row);
  await poll();
 }catch(e){
  cleanLocal();
  callSay('Could not turn on your camera/microphone: '+(e.name==='NotAllowedError'?'Permission was denied. Check Safari or Chrome site permissions.':e.message));
 }finally{mediaStarting=false;if(stream)b.disabled=true;}
}
async function endCall(){
 if(!callId)return;
 stopping=true;clearInterval(pollTimer);pollTimer=null;
 cleanLocal();
 try{await send('end',{});}catch(e){say('The connection was closed locally; server confirmation failed: '+e.message);}
 session={...(session||{}),status:'ended'};
 update(session);
 stopping=false;
}
async function proceed(action,body={}){
 try{
  el('accept-guest').disabled=true;
  const next=await send(action,body);
  if(action==='decline'||action==='end'){cleanLocal();await poll();callSay('This invitation has ended.');}
  else update(next);
 }catch(e){say(e.message);}
 finally{el('accept-guest').disabled=false;}
}
function toggleTrack(kind){
 if(!stream)return;
 const track=stream.getTracks().find(t=>t.kind===kind);
 if(!track)return;
 track.enabled=!track.enabled;
 if(kind==='audio'){
  el('toggle-mic').textContent=track.enabled?'Mute microphone':'Unmute microphone';
  say(track.enabled?'Microphone is on.':'Microphone muted.');
 }else{
  el('toggle-camera').textContent=track.enabled?'Turn camera off':'Turn camera on';
  el('local-placeholder').hidden=track.enabled;
  say(track.enabled?'Camera is on.':'Your video is turned off for both participants.');
 }
}
async function createInvite(){
 el('create-invite').disabled=true;
 try{
  const row=await api('/api/video/create','POST',{mode:config?.mode==='demo'?'demo':'full'});
  showInvite(row.inviteCode);
  await openCall(row);
  say('Private invitation ready. Share the link with the person you choose.');
 }catch(e){say(e.message);el('create-invite').disabled=false;}
}
async function joinInvite(e){
 e.preventDefault();
 if(!config?.eligible)return;
 let code=el('join-code').value.trim();
 if(code.includes('invite=')){
  try{code=new URL(code).searchParams.get('invite')||code;}catch{}
 }
 el('join-invite').disabled=true;
 try{
  const row=await api('/api/video/join','POST',{code});
  await openCall(row);
  say('Your request was sent. Waiting for the host to accept.');
 }catch(e){say(e.message);el('join-invite').disabled=false;}
}
async function copyInvitation(){
 const value=el('invite-link').value;
 try{await navigator.clipboard.writeText(value);say('Private invitation link copied.');}
 catch{el('invite-link').select();say('Copy the selected invitation link.');}
}
async function shareInvitation(){
 if(!navigator.share)return copyInvitation();
 try{await navigator.share({title:'AfterGlowAve private date',text:'Meet me on the Ave for a private video date.',url:el('invite-link').value});say('Invitation shared.');}
 catch(e){if(e.name!=='AbortError')await copyInvitation();}
}
async function blockGuest(){
 if(!session?.peerName||!confirm('Block this member and end the video date?'))return;
 cleanLocal();
 try{await send('block',{});say('Member blocked. The date is ended.');}
 catch(e){say('Unable to save block: '+e.message);}
 clearInterval(pollTimer);pollTimer=null;
 el('call-panel').hidden=true;
 setCallId(null);el('create-invite').disabled=!(config?.eligible);el('join-invite').disabled=!(config?.eligible);
}
async function reportGuest(e){
 e.preventDefault();
 const category=el('report-category').value,details=el('report-details').value.trim();
 if(details.length<10){say('Please enter at least ten characters about the concern.');return;}
 cleanLocal();
 try{
  const r=await send('report',{category,details});
  say(r.message);
  clearInterval(pollTimer);pollTimer=null;el('call-panel').hidden=true;
  setCallId(null);el('create-invite').disabled=!(config?.eligible);el('join-invite').disabled=!(config?.eligible);
 }catch(e){say('Could not submit report: '+e.message);}
}
function stopOnExit(){
 clearInterval(pollTimer);
 cleanLocal();
 if(callId&&session&&!terminal.has(session.status)){
  try{
   const data=new Blob([JSON.stringify({callId})],{type:'application/json'});
   navigator.sendBeacon?.('/api/video/end',data);
  }catch{}
 }
}
el('create-invite').addEventListener('click',createInvite);
el('join-form').addEventListener('submit',joinInvite);
el('copy-link').addEventListener('click',copyInvitation);
el('share-link').addEventListener('click',shareInvitation);
el('accept-guest').addEventListener('click',()=>proceed('accept'));
el('decline-guest').addEventListener('click',()=>proceed('decline'));
el('start-media').addEventListener('click',startMedia);
el('toggle-mic').addEventListener('click',()=>toggleTrack('audio'));
el('toggle-camera').addEventListener('click',()=>toggleTrack('video'));
el('end-call').addEventListener('click',endCall);
el('block-peer').addEventListener('click',blockGuest);
el('report-peer').addEventListener('click',()=>{el('report-form').hidden=!el('report-form').hidden;});
el('report-form').addEventListener('submit',reportGuest);
el('tap-audio').addEventListener('click',async()=>{
 try{await remote.play();el('tap-audio').hidden=true;}catch(e){say('Check your sound permissions: '+e.message);}
});
el('toggle-games').addEventListener('click',()=>{
 const section=el('game-during-call');
 section.hidden=!section.hidden;
 el('toggle-games').textContent=section.hidden?'Play together':'Close the arcade game';
 if(!section.hidden&&!el('call-arcade').getAttribute('src'))el('call-arcade').src='/play/arcade.html#date='+callId;
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
window.addEventListener('pagehide',stopOnExit);
(async function init(){
 try{
  const user=await api('/api/me');
  me=user.member;
  config=await api('/api/video/config');
  status.textContent='Signed in as '+me.displayName+'. '+config.message;
  el('create-invite').textContent=config.mode==='demo'?'Start free 1-minute video demo':'Create private invite';
  el('create-invite').disabled=!config.eligible;
  el('join-invite').disabled=!config.eligible;
  const incoming=new URLSearchParams(location.search).get('invite');
  if(incoming){el('join-code').value=incoming;say('This invitation was opened for you. Select Request to join; the host must approve you.');}
  let savedId='',savedCode='';
  try{savedId=sessionStorage.getItem('aga-video-call')||'';savedCode=sessionStorage.getItem('aga-video-invite')||'';}catch{}
  if(savedId){
   try{
    const saved=await api('/api/video/call?callId='+encodeURIComponent(savedId));
    if(!terminal.has(saved.status)){
     if(savedCode&&saved.role==='host')showInvite(savedCode);
     await openCall(saved);
    }else{setCallId(null);}
   }catch{setCallId(null);}
  }
 }catch(e){
  status.textContent=e.status===401?'Please log in or create a member account to use private dates.':'Video service unavailable: '+e.message;
  say('Your private video date cannot start until your account and video service are connected.');
  el('create-invite').disabled=true;el('join-invite').disabled=true;
 }
})();
})();