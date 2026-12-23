'use strict';
const browser=typeof document!=="undefined";
const table = browser && document.querySelector('#table');
const menu = browser && document.querySelector('#menu');
const names = ['Spades','Tunk','Backgammon','Chess','Word Rush','Golf Solitaire','Mini Sudoku','City Word Search'];
const cabinetArt=['♠','♥','⚄','♞','◈','♣','▦','✦'];
const cabinetLabels=['CARD TABLE','CLASSIC CARDS','DICE LOUNGE','STRATEGY','LIVE WORD DUEL','SOLITAIRE','BRAIN GAME','WORD QUEST'];
const cabinetTones=['#ff5db8','#f9cc8f','#8cf4d2','#c7a5ff','#5dfbf3','#edcd9f','#94bfff','#fa9de9'];
let soundEnabled=false,ctx=null;
const soundButton=browser?document.querySelector('#arcade-sound'):null;
function chirp(freq=480){
 if(!soundEnabled)return;
 try{
  const AudioCtor=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtor)return;
  ctx ||= new AudioCtor();if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
  o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.035,t);
  g.gain.exponentialRampToValueAtTime(.0001,t+.12);o.connect(g);g.connect(ctx.destination);
  o.start(t);o.stop(t+.13);
 }catch{/* Sound is optional and gameplay remains available. */}
}
soundButton?.addEventListener('click',()=>{
 soundEnabled=!soundEnabled;
 soundButton.setAttribute('aria-pressed',String(soundEnabled));
 soundButton.innerHTML='Sound: '+(soundEnabled?'On':'Off')+' <span aria-hidden="true">♫</span>';
 if(soundEnabled)chirp(680);
});
let game, state, match;
const range = n => Array.from({length:n},(_,i)=>i);
function shuffle(cards) {
  for (let i=cards.length-1;i>0;i--) {
    const j=browser?Math.floor(Math.random()*(i+1)):require("node:crypto").randomInt(i+1);
    [cards[i],cards[j]]=[cards[j],cards[i]];
  }
  return cards;
}
const deck = () => shuffle(range(52));
const suit = c => Math.floor(c/13);
const rank = c => c%13;
const card = c => 'A23456789TJQK'[rank(c)].replace('T','10')+'♣♦♥♠'[suit(c)];
const strength = c => (rank(c)+12)%13;
const points = c => Math.min(rank(c)+1,10);
const btn=(label,action,disabled=false)=>{
 const cardFace=/^(card|drop)-\d+$/.test(action),red=cardFace&&/[♥♦]/.test(String(label));
 return '<button type="button" data-act="'+action+'"'+(cardFace?' class="card-face '+(red?'red':'black')+'"':'')+' '+(disabled?'disabled':'')+'>'+label+'</button>';
};
function start(n) {
  game=n; const cards=deck();state={note:'',over:false};
  if(n===0) Object.assign(state,{hands:range(4).map(i=>cards.slice(i*13,i*13+13)),turn:0,trick:[],wins:[0,0],broken:false,players:['You','West','Partner','East'],bid:null});
  if(n===1) Object.assign(state,{hands:[cards.splice(0,5),cards.splice(0,5)],pile:[cards.pop()],stock:cards,drawn:false});
  if(n===2) Object.assign(state,bgStart());
  if(n===3) Object.assign(state,{board:('rnbqkbnrpppppppp'+'.'.repeat(32)+'PPPPPPPPRNBQKBNR').split(''),white:true,sel:-1,castle:'KQkq',ep:-1});
  if(n===4) Object.assign(state,rushStart(),{turn:0});
  if(n===5) Object.assign(state,golfStart());
  if(n===6) Object.assign(state,sudokuStart());
  if(n===7) Object.assign(state,wordStart());
  if(browser)render();
}
function spadesOptions(s) {
  const hand=s.hands[s.turn];
  const follow=s.trick.length?hand.filter(c=>suit(c)===suit(s.trick[0].c)):hand.filter(c=>s.broken||suit(c)!==3);
  return follow.length?follow:hand;
}
function trickPlay(c) {
  const s=state; s.hands[s.turn].splice(s.hands[s.turn].indexOf(c),1);
  s.trick.push({p:s.turn,c}); if(suit(c)===3)s.broken=true;
  s.turn=(s.turn+1)%4;
  if(s.trick.length===4){
    const lead=suit(s.trick[0].c);
    const value=c=>(suit(c)===3?30:suit(c)===lead?15:0)+strength(c);
    const best=s.trick.reduce((a,b)=>value(a.c)>value(b.c)?a:b);
    s.note=s.trick.map(x=>s.players[x.p]+' '+card(x.c)).join(' · ')+' — '+s.players[best.p]+' won.';
    s.wins[best.p%2]++;s.turn=best.p;s.trick=[];
    if(!s.hands[0].length){s.over=true;s.note+=' Your team '+(s.wins[0]>=s.bid?'made':'missed')+' its bid.';}
  }
}
function partnerPlay(s){
 const options=spadesOptions(s).slice().sort((a,b)=>(suit(a)===3?20:0)+strength(a)-(suit(b)===3?20:0)-strength(b));
 if(!s.trick.length)return options.find(c=>strength(c)===12)||options[0];
 const lead=suit(s.trick[0].c),value=c=>(suit(c)===3?30:suit(c)===lead?15:0)+strength(c);
 const best=s.trick.reduce((a,b)=>value(a.c)>value(b.c)?a:b);
 if(best.p%2===s.turn%2)return options[0];
 return options.find(c=>value(c)>value(best.c))??options[0];
}
function spadesUI(){
 const s=state;
 if(s.bid===null)return '<p>One-hand team challenge. Bid the number of tricks you and your computer partner will take together. Follow suit when possible. Spades are trump.</p>'+range(13).map(i=>btn(i+1,'bid-'+(i+1))).join(' ');
 return '<p>Your team '+s.wins[0]+' / bid '+s.bid+' · Opponents '+s.wins[1]+'</p><p>'+s.trick.map(x=>s.players[x.p]+' '+card(x.c)).join(' · ')+'</p>'+s.hands[0].map(c=>btn(card(c),'card-'+c,!spadesOptions(s).includes(c))).join(' ');
}
function meld(cs){
 if(cs.length<3)return false;
 if(cs.every(c=>rank(c)===rank(cs[0])))return true;
 const sorted=cs.slice().sort((a,b)=>a-b);
 return sorted.every((c,i)=>suit(c)===suit(sorted[0])&&(!i||c===sorted[i-1]+1));
}
function deadwood(hand){
 let best=hand.reduce((a,c)=>a+points(c),0);
 for(let mask=1;mask<(1<<hand.length);mask++){
  const group=hand.filter((_,i)=>mask&(1<<i));
  if(meld(group))best=Math.min(best,deadwood(hand.filter((_,i)=>!(mask&(1<<i)))));
 }
 return best;
}
function tunkEnd(){
 const s=state,a=deadwood(s.hands[0]),b=deadwood(s.hands[1]);
 s.over=true;s.note='Showdown · You '+a+' · Opponent '+b+'. '+(a===b?'Tie.':a<b?'You win.':'Opponent wins.');
}
function tunkUI(){const s=state;
 return '<p>Five-card house rules. Draw one, discard one. Sets and same-suit runs of three or more reduce deadwood automatically. Knock before drawing at five points or fewer. Lowest deadwood wins.</p><p>Deadwood '+deadwood(s.hands[0])+' · Stock '+s.stock.length+' · Discard '+(s.pile.length?card(s.pile.at(-1)):'empty')+'</p>'+s.hands[0].map(c=>btn(card(c),'drop-'+c,!s.drawn||s.over||c===s.picked)).join(' ')+'<p>'+btn('Draw stock','stock',s.drawn||s.over)+btn('Take discard','pile',s.drawn||s.over)+btn('Knock','knock',s.drawn||s.over||deadwood(s.hands[0])>5)+'</p>';
}
function tunkAction(a,id){
 const s=state;
 if(a==='knock')return tunkEnd();
 if(a==='stock'||a==='pile'){const c=(a==='stock'?s.stock:s.pile).pop();s.hands[0].push(c);s.drawn=true;s.picked=a==='pile'?c:null;s.note='Choose a card to discard.';return;}
 s.hands[0].splice(s.hands[0].indexOf(id),1);s.pile.push(id);s.drawn=false;
 if(!deadwood(s.hands[0])||!s.stock.length)return tunkEnd();
 if(s.remote){s.turn=1-s.turn;s.note="Discarded "+card(id);return;}
 const h=s.hands[1];
 const take=h.some((_,i)=>deadwood([...h.filter((_,j)=>j!==i),id])<deadwood(h));
 h.push(take?s.pile.pop():s.stock.pop());const choices=h.map((c,i)=>({c,i,score:deadwood(h.filter((_,j)=>j!==i))})).filter(x=>!take||x.c!==id).sort((a,b)=>a.score-b.score);
 s.pile.push(h.splice(choices[0].i,1)[0]);s.note=(take?'Opponent picked up your discard and dropped ':'Opponent discarded ')+card(s.pile.at(-1))+'.';
 if(!s.stock.length||deadwood(h)<=5)tunkEnd();
}
function bgStart(){
 const board=Array(24).fill(0);
 for(const [point,count] of [[0,2],[11,5],[16,3],[18,5]]){board[point]=count;board[23-point]=-count;}
 return {board,bar:[0,0],turn:0,dice:[],off:[0,0]};
}
function bgMoves(s){
 const t=s.turn,dir=t?-1:1,entry=t?24:-1,m=[];
 const sources=s.bar[t]?[entry]:range(24).filter(i=>s.board[i]*dir>0);
 for(const from of sources)for(const d of new Set(s.dice)){
  const to=from+d*dir;
  if(to>=0&&to<24){if(s.board[to]*dir>=-1)m.push({from,to,d});continue;}
  const rel=i=>t?23-i:i;
  if(!s.bar[t]&&sources.every(i=>rel(i)>=18)&&(rel(to)===24||sources.every(i=>rel(i)>=rel(from))))m.push({from,to,d});
 }
 return m;
}
function bgApply(s,m){
 const t=s.turn,dir=t?-1:1;
 if(m.from<0||m.from>23)s.bar[t]--;else s.board[m.from]-=dir;
 if(m.to<0||m.to>23)s.off[t]++;
 else {if(s.board[m.to]===-dir){s.bar[1-t]++;s.board[m.to]=0;}s.board[m.to]+=dir;}
 s.dice.splice(s.dice.indexOf(m.d),1);
}
function bestBg(s){
 const moves=bgMoves(s).map(m=>{
  const next=structuredClone(s);bgApply(next,m);
  return {m,length:1+(bestBg(next)[0]?.length||0)};
 });
 const max=Math.max(0,...moves.map(x=>x.length));
 const usable=moves.filter(x=>x.length===max);
 return max===1?usable.filter(x=>x.m.d===Math.max(...usable.map(y=>y.m.d))):usable;
}
let bgSource=null;
function bgUI(){
 const s=state;
 const moves=bestBg(s);
 const points=[...range(12).map(i=>23-i),...range(12)].map(i=>{
  const count=Math.abs(s.board[i]);
  const stack=range(Math.min(4,count)).map(k=>'<span class="checker '+(s.board[i]<0?'dark':'')+'">'+(k===3&&count>4?count:'')+'</span>').join('');
  const target=moves.findIndex(({m})=>m.to===i&&(m.from===bgSource||s.bar[s.turn]>0));
  const action=target>=0?'move-'+target:moves.some(({m})=>m.from===i)?'pick-'+i:'';
  return '<button '+(action?'data-act="'+action+'"':'disabled')+' class="backgammon-point '+(i===bgSource?'chosen':target>=0?'landing':'')+'" aria-label="Point '+(i+1)+', '+count+(s.board[i]<0?' black':' white')+'">'+(i+1)+stack+'</button>';
 }).join('');
 const label=i=>i<0||i>23?'Bar':i+1;
 return '<p>White moves toward point 24, Black toward point 1. Tap a highlighted stack, then a destination, or choose a move below. First to bear off 15 wins.</p><p>'+['White','Black'][s.turn]+' to play · Bar '+s.bar.join(' / ')+' · Off '+s.off.join(' / ')+'</p><div class="backgammon-board" role="group" aria-label="Backgammon playing board">'+points+'</div><p>'+(!s.dice.length?btn('Roll dice','roll',s.over):'<span class="pips" aria-label="Dice '+s.dice.join(' ')+'">'+s.dice.map(d=>'⚀⚁⚂⚃⚄⚅'[d-1]).join(' ')+'</span>')+'</p>'+bestBg(s).map(({m},i)=>btn(label(m.from)+' → '+(m.to<0||m.to>23?'Off':m.to+1)+' ('+m.d+')','move-'+i)).join(' ');
}
function bgAction(a,id){
 const s=state;
 if(a==='roll'){const roll=()=>browser?1+Math.floor(Math.random()*6):require("node:crypto").randomInt(1,7);s.dice=[roll(),roll()];if(s.dice[0]===s.dice[1])s.dice.push(...s.dice);}
 else bgApply(s,bestBg(s)[id].m);
 if(s.off[s.turn]===15){s.over=true;s.dice=[];s.note=['White','Black'][s.turn]+' wins!';return;}
 if(!bestBg(s).length){s.note=s.dice.length?'No further legal moves. Turn passes.':'Turn complete.';s.dice=[];s.turn=1-s.turn;}else s.note='';
}
const pieceNames={k:'King',q:'Queen',r:'Rook',b:'Bishop',n:'Knight',p:'Pawn'};
const symbols='♔♕♖♗♘♙♚♛♜♝♞♟';
const white=p=>p!=='.'&&p===p.toUpperCase();
function geometry(s,from,to,attack=false){
 const b=s.board,p=b[from],w=white(p),kind=p.toLowerCase(),dest=b[to];
 const dx=to%8-from%8,dy=(to>>3)-(from>>3),x=Math.abs(dx),y=Math.abs(dy),dir=w?-1:1;
 if(from===to||p==='.'||(!attack&&dest!=='.'&&(white(dest)===w||dest.toLowerCase()==='k')))return false;
 if(kind==='p'){
  if(attack)return x===1&&dy===dir;
  return x===1&&dy===dir&&(dest!=='.'||to===s.ep)||!x&&dest==='.'&&(dy===dir||dy===2*dir&&(from>>3)===(w?6:1)&&b[from+8*dir]==='.');
 }
 if(kind==='n')return x*y===2;
 if(kind==='k'){
  if(Math.max(x,y)===1)return true;
  if(attack||dy||x!==2||from!==(w?60:4))return false;
  const sign=Math.sign(dx),right=sign===1?(w?'K':'k'):(w?'Q':'q');
  return s.castle.includes(right)&&[1,2,...(sign<0?[3]:[])].every(i=>b[from+sign*i]==='.')&&![from,from+sign].some(i=>attacked(s,i,!w));
 }
 if(!(x===y&&'bq'.includes(kind)||(x===0||y===0)&&'rq'.includes(kind)))return false;
 const step=Math.sign(dx)+8*Math.sign(dy);
 for(let i=from+step;i!==to;i+=step)if(b[i]!=='.')return false;
 return true;
}
function attacked(s,cell,byWhite){return s.board.some((p,i)=>p!=='.'&&white(p)===byWhite&&geometry(s,i,cell,true));}
function chessApply(s,from,to,promote='Q'){
 const b=s.board,p=b[from],w=white(p),dir=w?-8:8;
 if(p.toLowerCase()==='p'&&to===s.ep)b[to-dir]='.';
 if(p.toLowerCase()==='k'){
  s.castle=s.castle.replace(w?/[KQ]/g:/[kq]/g,'');
  if(Math.abs(to-from)===2){const sign=Math.sign(to-from),corner=from+(sign>0?3:-4);b[from+sign]=b[corner];b[corner]='.';}
 }
 for(const [corner,flag] of [[0,'q'],[7,'k'],[56,'Q'],[63,'K']])if(from===corner||to===corner)s.castle=s.castle.replace(flag,'');
 s.ep=p.toLowerCase()==='p'&&Math.abs(to-from)===16?from+dir:-1;
 b[to]=p.toLowerCase()==='p'&&(to<8||to>=56)?(w?promote:promote.toLowerCase()):p;b[from]='.';s.white=!w;
}
function legalChess(s,i,j){
 if(s.board[i]==='.'||white(s.board[i])!==s.white||!geometry(s,i,j))return false;
 const next={...s,board:s.board.slice()};chessApply(next,i,j);
 return !attacked(next,next.board.indexOf(s.white?'K':'k'),!s.white);
}
const square=i=>'abcdefgh'[i%8]+(8-(i>>3));
function chessUI(){
 const s=state;
 return '<p>Select a piece, then a highlighted destination. White starts.</p><p>'+ (s.white?'White':'Black')+' to move</p><div class="board">'+s.board.map((p,i)=>{
  const dest=s.sel>=0&&legalChess(s,s.sel,i);
  return '<button aria-label="'+square(i)+' '+(p==='.'?'empty':(white(p)?'white ':'black ')+pieceNames[p.toLowerCase()])+'" class="'+(((i%8+(i>>3))%2)?'light ':'')+(s.last?.includes(i)?'recent ':'')+(s.sel===i||dest?'sel':'')+'" data-act="cell-'+i+'">'+(p==='.'?(dest?'•':'&nbsp;'):symbols['KQRBNPkqrbnp'.indexOf(p)])+'</button>';
 }).join('')+'</div>'+(s.promotion?'<p>Promote to '+['Q','R','B','N'].map(p=>btn(pieceNames[p.toLowerCase()],'promote-'+p)).join(' ')+'</p>':'');
}
function chessAction(a,arg){
 const s=state,i=Number(arg);
 const from=s.sel,to=a==="promote"?s.promotion?.[1]:i;
 if(s.promotion&&a!=='promote')return;
 if(a==='promote'){chessApply(s,...s.promotion,arg);s.promotion=null;}
 else if(s.sel>=0&&legalChess(s,s.sel,i)){
  if(s.board[s.sel].toLowerCase()==='p'&&(i<8||i>=56)){s.promotion=[s.sel,i];return;}
  chessApply(s,s.sel,i);
 }else {s.sel=s.board[i]!=='.'&&white(s.board[i])===s.white?i:-1;return;}
 s.last=[from,to];s.sel=-1;
 const check=attacked(s,s.board.indexOf(s.white?'K':'k'),!s.white);
 s.over=!range(64).some(from=>range(64).some(to=>legalChess(s,from,to)));
 s.note=square(from)+' → '+square(to)+' · '+(s.over?(check?'Checkmate. '+(s.white?'Black':'White')+' wins.':'Stalemate.'):(check?'Check.':'Next move'));
 if(!s.over&&/^(?:[bn])?$/i.test(s.board.join('').replace(/[.k]/gi,''))){s.over=true;s.note='Draw · insufficient material.';}
}
function rushStart(){
 const words=shuffle('CANDLE DANCE MUSIC SPARK SMILE FLIRT CHARM JAZZ HEART CAFE ROSES DATE NIGHT LAUGH BEACH MAGIC MELON PIANO'.split(' ')).slice(0,5);
 const grid=range(49).map(()=>String.fromCharCode(65+Math.floor(Math.random()*26)));
 const rows=shuffle(range(7)),vertical=Math.random()<.5;
 words.forEach((w,i)=>{
  const start=Math.floor(Math.random()*(8-w.length)),reverse=Math.random()<.5;
  [...w].forEach((c,j)=>{const x=start+(reverse?w.length-1-j:j);grid[vertical?x*7+rows[i]:rows[i]*7+x]=c;});
 });
 return {words,grid,owners:words.map(()=>-1),score:[0,0],selected:-1,round:shuffle(range(16)).join('.')};
}
function claim(s,from,to,seat){
 if(![from,to].every(x=>Number.isInteger(x)&&x>=0&&x<49)||from===to)return false;
 const dx=to%7-from%7,dy=Math.floor(to/7)-Math.floor(from/7);
 if(dx&&dy)return false;
 const letters=range(Math.abs(dx||dy)+1).map(i=>s.grid[from+i*Math.sign(to-from)*(dx?1:7)]);
 const word=letters.join(''),rev=letters.reverse().join('');
 const i=s.words.findIndex(w=>w===word||w===rev);
 if(i<0||s.owners[i]!==-1)return false;
 s.owners[i]=seat;s.score[seat]++;s.over=s.score[seat]===3;
 s.note='Player '+(seat+1)+(s.over?' wins!':' claimed '+s.words[i]);return true;
}
function rushUI(){
 const s=state;
 return '<p>Find three words first. Tap the first and last letters across or down, either direction. '+(s.remote?'Both players can play at once.':'Pass the device after each attempt. Player '+(s.turn+1)+' plays.')+'</p><h3>Player 1 · '+s.score[0]+' &nbsp; vs &nbsp; Player 2 · '+s.score[1]+'</h3><p>'+s.words.map((w,i)=>s.owners[i]<0?w:'<s>'+w+'</s> P'+(s.owners[i]+1)).join(' · ')+'</p><div class="word-grid">'+s.grid.map((c,i)=>'<button class="'+(s.selected===i?'sel':'')+'" data-act="rush-'+i+'">'+c+'</button>').join('')+'</div>';
}
function saveLocal(){
 if(match||state.remote||location.hash.startsWith('#date='))return;
 try{sessionStorage.setItem('aga-local-v2-'+game,JSON.stringify(state,(_,v)=>v instanceof Set?{items:[...v]}:v));sessionStorage.setItem('aga-last',game)}catch{}
}
function resume(n){
 try{
 const raw=sessionStorage.getItem('aga-local-v2-'+n);
 if(raw&&!/[<>]/.test(raw)){
  const saved=JSON.parse(raw,(_,v)=>v&&Array.isArray(v.items)?new Set(v.items):v);
  if(!saved.remote){game=n;state=saved;render();return;}
 }
 }catch{}
 start(n);
}
function render(){
 saveLocal();
 menu.innerHTML=names.map((n,i)=>'<button type="button" class="cabinet" data-act="open-'+i+'" style="--cab-tone:'+cabinetTones[i]+'" aria-pressed="'+(i===game)+'"><span class="cab-art" aria-hidden="true">'+cabinetArt[i]+'</span><span class="cab-label">'+n+'</span><span class="cab-category">'+cabinetLabels[i]+'</span><span class="cab-play">'+(i===game?'● NOW PLAYING':'▶ PLAY GAME')+'</span></button>').join('');
 table.innerHTML='<h2>'+names[game]+'</h2>'+[spadesUI,tunkUI,bgUI,chessUI,rushUI,golfUI,sudokuUI,wordUI][game]()+'<p class="game-feedback">'+state.note+'</p>'+(match?'':'<button type="button" class="game-reset" data-act="reset">↻ New game</button>');
 if(match&&game===6)table.querySelector('[data-act="digit-0"]')?.remove();
 if(match)table.querySelectorAll('button').forEach(b=>b.disabled ||= !match.mine || state.over);
 const title=document.querySelector('#machine-title');if(title)title.textContent=names[game].toUpperCase()+' · AFTERGLOW ARCADE';
 const message=document.querySelector('#arcade-announcer');if(message)message.textContent=state.note || names[game]+' ready';
}
if(browser)document.addEventListener('click',event=>{
 const control=event.target.closest('[data-act]');if(!control)return;
 const [action,arg]=control.dataset.act.split('-'),id=Number(arg);
 if(action==='open'){if(match)return;chirp(620);resume(id);table.focus();table.scrollIntoView({block:'start'});return;}
 if(game===2&&action==='pick'){bgSource=bgSource===id?null:id;render();return;}
 bgSource=null;
 if(match)return onlineMove(action,arg);
 if(action==='reset'){chirp(500);return start(game);}
 if(state.over)return;
 chirp(370);
 if(game===0){
  if(action==='bid')state.bid=id;else trickPlay(id);
  while(state.turn!==0&&!state.over)trickPlay(partnerPlay(state));
 }else if(game===1)tunkAction(action,id);
 else if(game===2)bgAction(action,id);
 else if(game===3)chessAction(action,arg);
 else if(game===4){
  if(state.selected<0)state.selected=id;
  else{if(!claim(state,state.selected,id,state.turn))state.note='No match. Next player.';state.selected=-1;state.turn=1-state.turn;}
 }
 else if(game===5)golfAction(action,id);
 else if(game===6)sudokuAction(action,id);
 else wordAction(id);
 render();
});
if(browser){
 let last=0;try{last=Number(sessionStorage.getItem('aga-last'))}catch{}
 resume(names[last]?last:0);
}
// Synchronous server adapter. Only legal actions can change a stored position.
if(!browser)module.exports={
 create(n){
  if(n===6){
   const digits=shuffle([1,2,3,4]),answer=Array.from('1234341221434321',c=>digits[c-1]);
   return {answer,round:shuffle(range(16)).join('.'),values:answer.map((v,i)=>[0,3,5,6,8,11,13,14].includes(i)?v:0),note:'Solve together',remote:true,turn:0};
  }
  start(n);
  return {...state,remote:true,turn:0};
 },
 view(n,s,seat){
  if(n===6){const {answer,...view}=s;return view;}
  if(n!==1)return s;
  const {hands,stock,picked,...visible}=s;
  return {...visible,hands:[hands[seat]],stock:{length:stock.length},
   picked:s.turn===seat?picked:null,note:s.over?'Final deadwood · You '+deadwood(hands[seat])+' · Rival '+deadwood(hands[1-seat])+' (lowest wins)':s.note};
 },
 move(n,s,b,seat=0){
  state=structuredClone(s);
  const {action:a,id}=b;
  if(s.over)return;
  if(n===4||n===6){
   if(b.round!==s.round)return;
   if(n===4)return claim(state,b.from,id,seat)?state:undefined;
   if(!Number.isInteger(b.cell)||!Number.isInteger(id)||s.values[b.cell]!==0||s.answer[b.cell]!==id)return;
   state.values[b.cell]=id;state.over=state.values.every(Boolean);state.note=state.over?'Solved together!':'Player '+(seat+1)+' placed '+id;return state;
  }
  if(n===3){
   if(![b.from,id].every(x=>Number.isInteger(x)&&x>=0&&x<64)||
      !legalChess(state,b.from,id)||!['Q','B','N','R'].includes(b.piece))return;
   state.sel=b.from;
   chessAction('cell',id);
   if(state.promotion)chessAction('promote',b.piece);
   state.turn=Number(!state.white);
  }else if(n===2){
   if(a==='roll'?s.dice.length:a!=='move'||!Number.isInteger(id)||!bestBg(s)[id])return;
   bgAction(a,id);
  }else{
   const hand=s.hands[s.turn];
   if(s.drawn ? a!=='drop'||!hand.includes(id)||id===s.picked :
      !['stock','pile','knock'].includes(a)||(a==='knock'?deadwood(hand)>5:!s[a].length))return;
   if(s.turn)state.hands.reverse();
   tunkAction(a,id);
   if(s.turn)state.hands.reverse();
  }
  return state;
 }
};

const get=id=>document.getElementById(id);
const dateId=browser&&new URLSearchParams(location.hash.slice(1)).get('date');
let busy=false;
function lobby(status,host=true,invite=false){
 match=null;
 document.body.classList.remove('paired');
 get('lobby').hidden=!host&&!invite;
 get('host').hidden=get('duel').hidden=!host;
 get('join').hidden=!!dateId&&!invite;
 get('pin').hidden=!!dateId;
 get('leave').hidden=get('again').hidden=true;
 get('match-status').textContent=status;
 get('daily').hidden=!!dateId;
 document.querySelector('.arcade-machine').hidden=!!dateId;
 if(!dateId&&state?.remote)start(0);
}
async function exchange(op,extra={}){
 if(busy)return;
 busy=true;
 try{
  const response=await fetch('/api/table',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({op,code:match?.code,version:match?.version,call:dateId||undefined,...extra}),signal:AbortSignal.timeout(8000)});
  const data=await response.json();
  if(!response.ok){
   if([401,403,404].includes(response.status))return lobby(data.error,!dateId);
   get('match-status').textContent=data.error;return;
  }
  if(data.closed)return lobby('Table ended.',!dateId);
  if(data.waiting)return lobby(data.host?'Choose a game for your date.':'Waiting for the host to choose a game.',data.host);
  if(data.invite)return lobby('Your date picked '+names[data.invite]+'.',false,true);
  if(op==='sync'&&match?.version===data.version&&match.game===data.game)return;
  const selected=match&&state.round===data.position.round?state.selected:-1;
  match=data;game=data.game;state=data.position;
  if(game===4)state.selected=selected;
  if(game===6){state.fixed=new Set(range(16).filter(i=>state.values[i]));state.selected=selected>=0&&!state.values[selected]?selected:state.values.indexOf(0);}

  document.body.classList.add('paired');
  document.querySelector('.arcade-machine').hidden=false;
  get('daily').hidden=get('lobby').hidden=true;
  get('leave').hidden=false;
  get('again').hidden=!state.over||data.voted;
  const side=game===1?'Tunk':data.seat?'Black':'White';
  get('match-status').textContent=!data.ready?(dateId?'Waiting for your date to join.':'Share privately · '+data.code):
   state.over?(data.voted?'Waiting for rematch approval.':'Game over'):[4,6].includes(game)?'Live · You are Player '+(data.seat+1):side+' · '+(data.mine?'Your turn':'Their turn');
  render();
  
  if(data.mine&&op==='sync')chirp(620);
 }catch{get('match-status').textContent='Connection interrupted. Check your connection and try again.';}
 finally{busy=false;}
}
function onlineMove(action,arg){
 if(!match.mine||state.over||busy)return;
 const id=Number(arg);
 if(game===4){
  if(state.selected<0){state.selected=id;render();return;}
  const from=state.selected;state.selected=-1;render();
  return exchange('move',{from,id,round:state.round});
 }
 if(game===6){
  if(action==='cell'){state.selected=id;render();return;}
  return exchange('move',{cell:state.selected,id,round:state.round});
 }
 if(game!==3)return exchange('move',{action,id});
 if(action==='promote')return exchange('move',{from:state.sel,id:state.promotion[1],piece:arg});
 if(state.promotion)return;
 if(state.sel>=0&&legalChess(state,state.sel,id)){
  if(state.board[state.sel].toLowerCase()==='p'&&(id<8||id>=56)){
   state.promotion=[state.sel,id];render();return;
  }
  return exchange('move',{from:state.sel,id,piece:'Q'});
 }
 chessAction(action,arg);render();
}
if(browser){
 if(dateId)document.body.classList.add('in-date');
 lobby(dateId?'Checking your table…':'Sign in to play together. Tables expire after two hours of inactivity.',!dateId);
 get('host').onclick=()=>exchange('create',{game:Number(get('duel').value)});
 get('join').onclick=()=>exchange('join',{code:get('pin').value.trim()});
 get('leave').onclick=()=>exchange('leave');
 get('again').onclick=()=>exchange('again');
 get('daily').onclick=()=>{
  const day=Math.floor(Date.now()/86400000);
  start(6);
  const permutation=[1,2,3,4];
  let seed=day;
  for(let i=4;i>0;i--){const j=seed%i;seed=Math.floor(seed/i);[permutation[i-1],permutation[j]]=[permutation[j],permutation[i-1]];}
  state.answer=Array.from('1234341221434321',c=>permutation[c-1]);
  state.values=state.answer.map((v,i)=>state.fixed.has(i)?v:0);
  state.note='Daily Mini Sudoku · '+new Date().toISOString().slice(0,10);
  render();table.focus();
 };
 if(dateId)exchange('sync');
 let feed;
 setInterval(()=>{
  if(match||dateId){
   if(!feed&&window.EventSource){feed=new EventSource('/api/table/updates');feed.onmessage=()=>exchange('sync');}
   if(!document.hidden)exchange('sync');
  }else if(feed){feed.close();feed=null;}
 },1800);
}
