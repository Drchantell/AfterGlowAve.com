const decks = {
  duet: {
    name: "Same wavelength", symbol: "♥",
    intro: "Make two secret picks on one screen. Reveal what you agree on.",
    cards: [
      ["Our reservation fell through. What now?", "Find a food truck", "Cook together"],
      ["We get the rooftop to ourselves. First move?", "Slow dance", "Count the stars"],
      ["Pick the soundtrack home.", "Old-school favorites", "A brand-new playlist"],
      ["One more stop before home?", "Late-night dessert", "A quiet walk"],
      ["Choose a Saturday surprise.", "A train to somewhere new", "Breakfast in bed"]
    ]
  },
  mime: {
    name: "Silent cinema", symbol: "✦",
    intro: "One of you acts, the other guesses. Trade roles each round.",
    cards: ["Trying to carry six coffees into an elevator", "Teaching a penguin to salsa", "A DJ whose headphones are tangled", "Hailing a cab in the pouring rain", "Singing karaoke while the lyrics disappear", "Sneaking snacks into a movie"]
  }
};
const floors = ["Street lobby", "Couples’ arcade", "Rooftop lounge", "Closet", "City bar", "Open mic", "Smoke shop"];
let play = null;
function shuffled(cards) {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, 3);
}
const action = (label, id, value = "") => `<button class="button button-soft" type="button" data-action="club-${id}" data-value="${value}">${label}</button>`;
const door = (label, href) => `<a class="button button-primary" href="${href}">${label} <span aria-hidden="true">↗</span></a>`;
function games(cityId) {
  if (!play) return `<div class="duo-grid">${Object.entries(decks).map(([key,g])=>`<article><span class="duo-icon" aria-hidden="true">${g.symbol}</span><h2>${g.name}</h2><p>${g.intro}</p>${action("Play together","start",key)}</article>`).join("")}</div><a class="text-link" href="#game/${cityId}">Playing solo? Try City Spark →</a>`;
  const {key, round, phase, cards, score, picks} = play;
  const g = decks[key];
  const card = cards[round];
  let content;
  if (!card) content = `<h2>That’s a wrap.</h2><p>${score} of 3 ${key === "duet" ? "matching picks" : "correct guesses"}.</p>${action("Play again","start",key)}`;
  else if (key === "duet") {
    const choice = (i) => action(card[i+1], "pick", String(i));
    if (phase === "pass") content = `<h2>Pass to Partner 2</h2><p>The first pick is hidden.</p>${action("I’m ready","ready")}`;
    else if (phase === "result") content = `<h2>${picks[0] === picks[1] ? "A perfect match." : "Two ways to spend the night."}</h2><p>Partner 1 · ${card[1+picks[0]]}<br>Partner 2 · ${card[1+picks[1]]}</p>${action(round === 2 ? "See results" : "Next round","next")}`;
    else content = `<p class="eyebrow">PARTNER ${picks.length+1} PICKS</p><h2>${card[0]}</h2><div class="actions">${choice(0)}${choice(1)}</div>`;
  } else {
    const who = round % 2 + 1;
    if (phase === "first") content = `<h2>Partner ${who}, you’re acting.</h2><p>Let your partner look away before you reveal the scene.</p>${action("Peek at my scene","peek")}`;
    else if (phase === "peek") content = `<h2>${card}</h2>${action("Hide it and act","act")}`;
    else content = `<h2>Lights, camera, action!</h2><p>Partner ${3-who}, guess the scene out loud.</p><div class="actions">${action("Got it!","guess","yes")}${action("Pass","guess","no")}</div>`;
  }
  return `<article class="play-stage"><p class="eyebrow">${g.name} · ${card ? "Round "+(round+1)+" of 3" : "Final score"}</p>${content}</article>${action("Game menu","menu")}`;
}
export const membershipPlans = {
  free: {name:"Free", monthly:0, yearly:0, looks:1},
  plus: {name:"Plus", monthly:5.99, yearly:59.99, looks:10},
  vip: {name:"AGA VIP", monthly:44.99, yearly:null, looks:Infinity}
};
function readLocal(key,fallback) {
  try {return JSON.parse(localStorage.getItem("afterglow-"+key)) ?? fallback;} catch {return fallback;}
}
function saveLocal(key,value) {
  try {localStorage.setItem("afterglow-"+key,JSON.stringify(value));} catch {}
}
// The actual membership tier is read from the authenticated server session;
// never accept a browser localStorage value as proof of a purchase.
export let tier = "free";
let memberLoggedIn = false;
let billingReady = false;
let billingMode = "sandbox";
let billingStatus = "FREE";
let membershipMessage = "";
export async function refreshMembership(){
  try {
    const configResponse = await fetch("/api/billing/config",{credentials:"same-origin",cache:"no-store"});
    if(!configResponse.ok) throw Error("Billing API unavailable");
    const config=await configResponse.json();
    billingReady=Boolean(config.enabled);
    billingMode=config.mode;
    const response=await fetch("/api/billing/me",{credentials:"same-origin",cache:"no-store"});
    if(response.status===401){memberLoggedIn=false;tier="free";savedLooks=[];billingStatus="FREE";return;}
    if(!response.ok)throw Error("Could not verify membership");
    const profile=await response.json();
    memberLoggedIn=true;tier=Object.hasOwn(membershipPlans,profile.tier)?profile.tier:"free";
    billingStatus=profile.status;
    const looksResponse=await fetch("/api/looks",{credentials:"same-origin",cache:"no-store"});
    if(looksResponse.ok){const data=await looksResponse.json();savedLooks=Array.isArray(data.looks)?data.looks.filter(validLook):[];}
    membershipMessage="";
  }catch(e){memberLoggedIn=false;tier="free";billingReady=false;billingStatus="UNVERIFIED";savedLooks=[];
    membershipMessage="Membership verification is unavailable. Paid access is disabled until the server responds.";}
}
export async function beginSubscription(key){
  if(!memberLoggedIn){location.href="../account.html#login";return "Please sign in first.";}
  if(!billingReady)return "PayPal checkout is not yet configured. No payment was taken.";
  if(tier!=="free")return "You already have a verified membership. Use My Account to manage it.";
  try{
    const response=await fetch("/api/billing/checkout",{method:"POST",credentials:"same-origin",
      headers:{"Content-Type":"application/json"},body:JSON.stringify({planKey:key})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||"Checkout failed");
    const target=new URL(data.approvalUrl);
    if(target.protocol!=="https:"||!["www.paypal.com","www.sandbox.paypal.com"].includes(target.hostname))throw Error("Unexpected checkout destination");
    location.assign(target.href);
    return "Opening PayPal secure checkout…";
  }catch(e){return e.message||"PayPal checkout unavailable";}
}
let cycle = readLocal("cycle","monthly") === "yearly" ? "yearly" : "monthly";
const looks = [
  {name:"Rooftop denim",color:"#738fb8",cut:"jacket"},
  {name:"Midnight velvet",color:"#aa76cb",cut:"dress"},
  {name:"Turquoise knit",color:"#37c6ba",cut:"top"},
  {name:"Copper satin",color:"#da9577",cut:"dress"},
  {name:"Fuchsia shimmer",color:"#f038a8",cut:"dress"},
  {name:"Electric blue",color:"#1697e7",cut:"top"},
  {name:"Velvet blazer",color:"#5435a3",cut:"jacket"},
  {name:"Neon nightlife",color:"#34caca",cut:"top"},
  {name:"Crimson glam",color:"#ba3d54",cut:"dress"},
  {name:"Midnight leather",color:"#292a39",cut:"jacket"},
  {name:"Golden hour",color:"#eeb85b",cut:"top"},
  {name:"Lavender haze",color:"#9d86dd",cut:"dress"},
  {name:"Mint lounge",color:"#6be3c0",cut:"top"},
  {name:"Brooklyn classic",color:"#ad7091",cut:"jacket"}
];
const validLook = n => Number.isInteger(n) && Boolean(looks[n]);
let worn = readLocal("worn",0);
if (!validLook(worn)) worn=0;
let savedLooks=[];
let closetNote="";
let pours={};
let shelfItem=0;
let micMode=0, micActive=false, micPrompt=0, applause=0;
const acts=[
  ["Spoken word","Start with the last train home.","Give your city a voice.","Write a love letter to a street corner."],
  ["Comedy","Tell us your worst first-date advice.","Give an ordinary object a dramatic backstory.","Pitch a very unnecessary dating app."],
  ["Music","Hum a chorus your partner can echo.","Make a rhythm with just three notes.","Sing one line about tonight’s city."]
];
const merch=[
  ["Glass display","A violet swirl catches the light inside the hand-blown glass sculpture.","◉"],
  ["Rolling trays","Turquoise enamel with a gold skyline around the rim.","▱"],
  ["Pocket cases","A brushed copper finish and a clasp that snaps shut.","▣"]
];
export function membershipPanel() {
  const plans=Object.entries(membershipPlans).map(([key,p])=>{
    const yearly=key==="plus"&&cycle==="yearly";
    const planKey=key==="plus"?(yearly?"plus_yearly":"plus_monthly"):"vip_monthly";
    const price=yearly?p.yearly:p.monthly;
    const unit=yearly?"year":"month";
    const saved=key==="free"?"1 saved look":key==="vip"?"All available saved looks":"10 saved looks";
    const benefits=saved+" · Current club floors and games";
    const buttonContent=key==="free"?'<a class="button button-primary" href="../account.html#register">Join Free</a>':
      !memberLoggedIn?'<a class="button button-primary" href="../account.html#login">Log in to subscribe</a>':
      tier!=="free"?'<a class="button button-soft" href="../account.html">Manage Membership</a>':
      `<button class="button button-primary" type="button" data-action="club-checkout" data-value="${planKey}" ${billingReady?"":'disabled aria-disabled="true"'}>${billingReady?(billingMode==="sandbox"?"Test PayPal checkout — no charge":"Subscribe with PayPal"):"Payment connection pending"}</button>`;
    return `<article class="membership-card"><h2>${p.name}</h2>
      <strong>$${price.toFixed(2)} / ${unit}</strong>
      ${yearly?'<p>Save $11.89 versus monthly Plus.</p>':""}
      ${key==="vip"?'<p>Available monthly only.</p>':""}
      <p>${benefits}</p>
      ${tier===key&&memberLoggedIn?'<strong>Your verified membership</strong>':""}
      ${buttonContent}</article>`;
  }).join("");
  return `<div class="membership"><p class="eyebrow">AFTERGLOWAVE MEMBERSHIPS · USD</p>
    <p role="status" class="membership-status">${membershipMessage||(
      !billingReady?"PayPal setup is pending. Payments are unavailable; no charge will be made.":
      billingMode==="sandbox"?"PayPal sandbox connected: testing only, no real charges.":
      memberLoggedIn?"Current verified membership: "+tier.toUpperCase()+" · "+billingStatus:
      "Log in or create an account to subscribe.")}</p>
    <div class="actions">${["monthly","yearly"].map(c=>selectButton(c==="monthly"?"Monthly":"Yearly","cycle",c,cycle===c)).join("")}</div>
    <div class="duo-grid membership-grid">${plans}</div>
    <p>Subscriptions unlock the saved-outfit allowance shown above. Real two-way private video-date code is implemented, but it only unlocks after verified membership and secure relay configuration. Contact exchange and public paid video access still need activation and testing. Payments are processed by PayPal when checkout is enabled.</p>
    <p><a href="../account.html">Manage membership and cancellation</a></p></div>`;
}

function selectButton(label,id,v,selected) {
  return `<button class="button button-soft" type="button" data-action="club-${id}" data-value="${v}" aria-pressed="${selected}">${label}</button>`;
}
function closet() {
  const look=looks[worn];
  return `<article class="play-stage"><div class="garment ${look.cut}" style="--fabric:${look.color}" aria-hidden="true"></div><h2>${look.name}</h2><p>Choose an outfit to wear around the club.</p><div class="actions">${looks.map((l,i)=>selectButton(l.name,"wear",i,i===worn)).join("")}</div>
  ${action(savedLooks.includes(worn)?"Remove saved look":"Save this look","save-look")}<p role="status">${closetNote || (memberLoggedIn?"Saved to your account: ":"Sign in to save outfits · ")+savedLooks.length+" / "+(membershipPlans[tier].looks===Infinity?"all available":membershipPlans[tier].looks)}</p>
  ${savedLooks.length?`<div><p class="eyebrow">SAVED LOOKS</p><div class="actions">${savedLooks.map(i=>action(looks[i].name,"wear",i)).join("")}</div></div>`:""}<a class="text-link" href="#plus">Membership options →</a></article>`;
}
const drinks=["Blackberry fizz","Ginger lime spritz","Sparkling water"];
function bar(cityId,city) {
  return `<article class="play-stage bar-room"><p class="eyebrow">${city.name} · ZERO-PROOF MENU</p><h2>The Violet Hour</h2><p>Pick a free virtual drink for your table. <a href="../video.html">Go on a private date to explore the gift menu →</a></p><div class="actions">${drinks.map((d,i)=>selectButton(d,"pour",i,pours[cityId]===i)).join("")}</div><p role="status">${drinks[pours[cityId]]?"On your table: "+drinks[pours[cityId]]+".":"Your table is open."}</p>${door("Head to open mic","#club/"+cityId+"/5")}</article>`;
}
function mic() {
  const act=acts[micMode];
  return `<article class="play-stage mic-room"><p class="eyebrow">LOCAL PRACTICE STAGE</p><h2>The Velvet Mic</h2><p>Perform aloud together on one device. This stage runs locally.</p>${micActive?`<strong>${act[0]} · On stage</strong><blockquote>${act[1+micPrompt]}</blockquote><div class="actions">${action("New prompt","prompt")}${action("Applaud · "+applause,"clap")}${action("Finish set","finish")}</div>`:`<div class="actions">${acts.map((a,i)=>selectButton(a[0],"act-type",i,i===micMode)).join("")}</div>${action("Take the mic","perform")}`}</article>`;
}
function smokeShop() {
  const item=merch[shelfItem];
  return `<article class="play-stage shop-room"><p class="eyebrow">VIRTUAL ACCESSORY GALLERY</p><h2>Smoke &amp; Glass</h2><div class="actions">${merch.map((m,i)=>selectButton(m[0],"shelf",i,shelfItem===i)).join("")}</div><div class="shelf-item" aria-hidden="true">${item[2]}</div><h3>${item[0]}</h3><p>${item[1]}</p></article>`;
}
export async function clubAction(id,value,cityId) {
  const i=Number(value);
  if (id==="tier") {closetNote="Membership upgrades require confirmed PayPal payment.";return;}
  if (id==="cycle" && ["monthly","yearly"].includes(value)) { cycle=value; saveLocal("cycle",cycle); return; }
  if (id==="wear" && validLook(i)) {worn=i; saveLocal("worn",i); closetNote="Wearing "+looks[i].name+"."; return;}
  if (id==="save-look") {
    if(!memberLoggedIn){closetNote="Log in or join now to save an outfit to your account.";return;}
    const remove=savedLooks.includes(worn);
    try{
      const response=await fetch("/api/looks",{method:remove?"DELETE":"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({look:worn})});
      const data=await response.json();
      if(!response.ok)throw Error(data.error||"Unable to save outfit");
      savedLooks=Array.isArray(data.looks)?data.looks.filter(validLook):[];
      closetNote=remove?"Outfit removed from your account.":"Outfit saved to your account.";
    }catch(e){closetNote=e.message||"Outfit service unavailable";}
    return;
  }
  if (id==="pour" && drinks[i]) {pours[cityId]=i;return;}
  if (id==="shelf" && merch[i]) {shelfItem=i;return;}
  if (id==="act-type" && acts[i]) {micMode=i;return;}
  if (id==="perform") {micActive=true;micPrompt=0;applause=0;return;}
  if (id==="prompt") {micPrompt=(micPrompt+1)%3;return;}
  if (id==="clap") {applause++;return;}
  if (id==="finish") {micActive=false;return;}
  if (id === "start" && Object.hasOwn(decks,value)) {
    play = {key:value, round:0, phase:"first", cards:shuffled(decks[value].cards), score:0, picks:[]};
  } else if (id === "menu") play = null;
  else if (play && play.round < 3) {
    if (id === "pick" && play.key === "duet" && ["first","second"].includes(play.phase) && ["0","1"].includes(value)) {
      play.picks.push(Number(value));
      play.phase = play.picks.length === 1 ? "pass" : "result";
      if (play.phase === "result" && play.picks[0] === play.picks[1]) play.score++;
    } else if (id === "ready" && play.phase === "pass") play.phase = "second";
    else if (id === "peek" && play.key === "mime" && play.phase === "first") play.phase = "peek";
    else if (id === "act" && play.phase === "peek") play.phase = "act";
    else if ((id === "guess" && play.phase === "act") || (id === "next" && play.phase === "result")) {
      if (id === "guess" && value === "yes") play.score++;
      play.round++; play.phase="first"; play.picks=[];
    }
  }
}
export function clubRoom(cityId,city,floor) {
  const rooms = [
    () => `<article class="play-stage"><h2>${city.hangout}</h2><p>${city.hangoutCopy}</p><div class="actions">${door("Catch a city cab","#cab/"+cityId)}<a class="button button-soft" href="../rooms.html?city=${encodeURIComponent(city.name)}">Find a room or join the queue</a><a class="button button-soft" href="../rooms.html?city=${encodeURIComponent(city.name)}&community=straight">Straight connections room</a></div></article>`,
    () => games(cityId),
    () => `<article class="play-stage"><h2>${city.lounge}</h2><p>Take a seat upstairs for a first icebreaker meetup or make a date card together.</p><div class="actions">${door("Start a real video date","../video.html")}${door("Practice with demo guest","#video/"+cityId)}${door("Build a date card","#night/"+cityId+"/0")}<a class="button button-soft" href="../rooms.html?city=${encodeURIComponent(city.name)}">Join room queue</a></div></article>`
  ];
  rooms.push(closet,()=>bar(cityId,city),mic,smokeShop);
  return `<section class="shell page"><a class="back" href="#city/${cityId}">← ${city.name}</a><p class="eyebrow">THE CLUB · ${city.name}</p><h1 tabindex="-1" id="club-focus">${floors[floor]}</h1>
    <div class="club-layout"><nav class="lift-panel" aria-label="Club elevator"><p class="eyebrow">CLUB ELEVATOR</p><div class="lift-shaft" aria-hidden="true"><span style="--level:${floor}">↕</span></div>
    ${[6,5,4,3,2,1,0].map(i=>`<a href="#club/${cityId}/${i}" ${i===floor?'aria-current="page"':''}><b>${i || "G"}</b>${floors[i]}</a>`).join("")}</nav>
    <div class="club-room"><p class="wear-tag">Wearing · ${looks[worn].name}</p>${rooms[floor]()}</div></div></section>`;
}
export function cabView(cityId, city, stop) {
  const stops = [
    ["Club entrance", "#club/"+cityId+"/0"],
    [city.arcade, "#club/"+cityId+"/1"],
    [city.lounge, "#club/"+cityId+"/2"],
    ["The Violet Hour", "#club/"+cityId+"/4"],
    ["The Velvet Mic", "#club/"+cityId+"/5"],
    ["Smoke & Glass", "#club/"+cityId+"/6"]
  ];
  return `<section class="shell page"><a class="back" href="#city/${cityId}">← ${city.name}</a><p class="eyebrow">${city.name} · CITY CAB</p><h1 tabindex="-1">Where to?</h1>
    <div class="cab-scene" style="background-image:url('assets/${cityId}.webp')"><div class="cab-road" aria-hidden="true"><span style="left:${(6+stop*16)}%">🚕</span><i>🚙</i></div></div>
    <div class="cab-stops" aria-label="Cab destinations">${stops.map(([name],i)=>`<a class="button button-soft" href="#cab/${cityId}/${i}" ${i===stop?'aria-current="location"':''}>${name}</a>`).join("")}</div>
    <div class="cab-arrival"><div><p class="eyebrow">YOUR STOP</p><h2>${stops[stop][0]}</h2></div>${door("Step inside",stops[stop][1])}</div></section>`;
}
