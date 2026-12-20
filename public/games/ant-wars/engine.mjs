export const STOCKS=["불개미증권","존버식품","떡상테크","투더문항공"];
export const LABELS=["금융","식품","IT","항공"];
export const RPS=["rock","paper","scissors"];
export const SCHEMA=2;
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const find=(a,id)=>a.find(c=>c.id===id);
const remove=(a,id)=>a.splice(a.findIndex(c=>c.id===id),1)[0];
export const player=(id,name,bot=false)=>({id,name,bot,ready:bot,hand:[],wallet:[],known:{},notes:[],listingBonus:0,halt:null});
export function create(p,capacity){return {schema:SCHEMA,capacity,host:p.id,players:[p],phase:"LOBBY",version:0,turn:0,market:[],deck:[],excluded:[],removed:[],firstListed:[null,null,null,null],halt:null,log:[],deadline:0,finishing:false,score:null};}
function cardId(){return crypto.randomUUID();}
const newCard=(kind,data={})=>({id:cardId(),kind,...data});
export function start(s,starter){
 if(s.phase!=="LOBBY"||![3,4,5].includes(s.capacity)||s.players.length!==s.capacity||!s.players.every(p=>p.ready))return false;
 const stocks=shuffle(Array.from({length:20},(_,i)=>newCard("stock",{stock:i%4})));
 s.excluded=stocks.splice(0,4);
 const initial=stocks.splice(0,s.capacity);
 const funds=[[1,8],[2,6],[3,6],[5,4]].flatMap(([value,n])=>Array.from({length:n},()=>newCard("fund",{value})));
 const deck=shuffle([...stocks,...funds,...Array.from({length:2},()=>newCard("peek")),...Array.from({length:3},()=>newCard("audit")),newCard("halt")]);
 for(let i=0;i<s.capacity;i++){const p=s.players[i];p.wallet=[initial[i]];p.hand=deck.splice(0,3);p.known={};p.notes=[];p.listingBonus=0;p.halt=null;}
 s.deck=deck;s.phase="PLAY";s.starter=s.players.findIndex(p=>p.id===starter);if(s.starter<0)s.starter=Math.floor(Math.random()*s.capacity);
 s.last=(s.starter+s.capacity-1)%s.capacity;s.current=s.starter;s.turn=1;s.version++;s.deadline=Date.now()+45000;return true;
}
// Matching opposing numbers cancel in pairs. All remaining numbers are added (no consecutive-run reduction).
export function price(up,down){return up.reduce((a,b)=>a+b,0)-down.reduce((a,b)=>a+b,0);}
export function listingPrice(l,reveal=true){return price(l.up.filter(c=>reveal||!c.hidden).map(c=>c.value),l.down.filter(c=>reveal||!c.hidden).map(c=>c.value));}
export function stockPrice(market,stock,reveal=true){const ls=market.filter(l=>l.stock===stock),sum=ls.reduce((n,l)=>n+listingPrice(l,reveal),0);return sum+Math.sign(sum)*(ls.length===3?5:ls.length===2?3:0);}
const pairs=a=>a.flatMap((c,i)=>a.slice(i+1).map(d=>[c.id,d.id].sort()));
const move=(type,cards=[],target=null,side=null,hidden=false)=>({type,cards:[...cards].sort(),target,side,hidden});
const combo=(a,n)=>n===0?[[]]:a.flatMap((c,i)=>combo(a.slice(i+1),n-1).map(t=>[c,...t]));
const stopped=(s,l)=>s.halt?.listingId===l.id;
export function legal(s,p){
 if(!p||!["PLAY","TIDY"].includes(s.phase)||s.players[s.current]?.id!==p.id)return [];
 const h=p.hand,out=[];
 if(s.phase==="TIDY"){
   const need=s.tidyCount,eligible=h.filter(c=>c.kind!=="halt"),non=eligible.filter(c=>c.kind!=="stock").length,minStocks=Math.max(0,need-non);
   return combo(eligible,need).filter(a=>a.filter(c=>c.kind==="stock").length===minStocks).map(a=>move("discard",a.map(c=>c.id)));
 }
 const wallets=s.players.flatMap(q=>q.wallet),funds=h.filter(c=>c.kind==="fund"),audits=h.filter(c=>c.kind==="audit");
 for(const c of h){
  if(c.kind==="stock"){
   if(s.market.filter(l=>l.stock===c.stock).length<3)out.push(move("list",[c.id]));
   for(const q of s.players)out.push(move("wallet",[c.id],q.id));
  }
  if(c.kind==="fund")for(const l of s.market)if(!stopped(s,l))for(const side of ["up","down"]){out.push(move("fund",[c.id],l.id,side,false));if(!l[side].some(f=>f.hidden))out.push(move("fund",[c.id],l.id,side,true));}
  if(c.kind==="peek"){for(const w of wallets)out.push(move("peek",[c.id],w.id));for(const l of s.market)for(const f of [...l.up,...l.down])if(f.hidden)out.push(move("peek",[c.id],f.id));}
  if(c.kind==="audit")for(const w of wallets)out.push(move("auditWallet",[c.id],w.id));
 }
 for(const cs of pairs(audits))for(const l of s.market)if(!stopped(s,l))out.push(move("auditMarket",cs,l.id));
 for(const cs of pairs(funds))for(const l of s.market)if(!stopped(s,l)&&l.down.length-l.up.length>=2)out.push(move("average",cs,l.id,"up"));
 // A single public rise is already available through the ordinary fund action.
 const haltCard=h.find(c=>c.kind==="halt")||p.halt;
 if(haltCard&&!s.halt)for(const l of s.market)out.push(move("halt",[haltCard.id],l.id));
 if(s.deck.length>0)out.push(move("tidy"));
 if(!out.length)out.push(move("pass"));
 return out;
}
const same=(a,b)=>a.type===b.type&&a.target===b.target&&a.side===b.side&&a.hidden===b.hidden&&JSON.stringify(a.cards)===JSON.stringify(b.cards);
function log(s,p,message){s.log.push({turn:s.turn,player:p.name,message});}
function draw(s,p){while(p.hand.length<3&&s.deck.length)p.hand.push(s.deck.pop());}
const equalScore=(a,b)=>a.points===b.points&&a.kinds===b.kinds&&a.walletCount===b.walletCount;
function ranks(s){
 s.score.ranked.forEach((p,i)=>p.rank=i+1);
 for(const g of s.tieGroups||[])for(let i=g.start;i<g.start+g.ids.length;i++)s.score.ranked[i].rank=g.start+1;
}
function finish(s){
 const values=STOCKS.map((_,i)=>stockPrice(s.market,i,true));
 const ranked=s.players.map((p,i)=>{const stockPoints=p.wallet.reduce((t,c)=>t+values[c.stock],0),bonus=p.listingBonus,penalty=i===s.last?1:0;return {id:p.id,name:p.name,points:stockPoints+bonus-penalty,stockPoints,bonus,penalty,kinds:new Set(p.wallet.map(c=>c.stock)).size,walletCount:p.wallet.length,wallet:p.wallet.map(c=>({stock:c.stock,price:values[c.stock]}))};}).sort((a,b)=>b.points-a.points||b.kinds-a.kinds||a.walletCount-b.walletCount);
 s.score={values,ranked};s.tieGroups=[];s.rpsChoices={};s.rpsRound=1;s.rpsLast=null;
 for(let i=0;i<ranked.length;){let j=i+1;while(j<ranked.length&&equalScore(ranked[i],ranked[j]))j++;if(j-i>1)s.tieGroups.push({start:i,ids:ranked.slice(i,j).map(p=>p.id)});i=j;}
 ranks(s);s.phase=s.tieGroups.length?"TIE":"END";s.deadline=s.tieGroups.length?Date.now()+30000:0;
}
const beats={rock:"scissors",scissors:"paper",paper:"rock"};
export function rps(s,id,choice){
 if(s.phase!=="TIE"||!RPS.includes(choice)||!s.tieGroups[0].ids.includes(id)||s.rpsChoices[id])return false;
 s.rpsChoices[id]=choice;
 const g=s.tieGroups[0];if(!g.ids.every(x=>s.rpsChoices[x]))return true;
 const choices=g.ids.map(x=>({id:x,choice:s.rpsChoices[x]})),kinds=[...new Set(choices.map(x=>x.choice))];
 s.rpsLast={round:s.rpsRound,choices,winners:[]};
 if(kinds.length===2){
  const winning=kinds.find(x=>beats[x]===kinds.find(y=>y!==x));
  const winners=g.ids.filter(x=>s.rpsChoices[x]===winning),losers=g.ids.filter(x=>s.rpsChoices[x]!==winning);
  s.rpsLast.winners=winners;
  const entries=g.ids.map(id=>s.score.ranked.find(p=>p.id===id)),order=[...winners,...losers];
  s.score.ranked.splice(g.start,g.ids.length,...order.map(id=>find(entries,id)));
  const sub=[];if(winners.length>1)sub.push({start:g.start,ids:winners});if(losers.length>1)sub.push({start:g.start+winners.length,ids:losers});
  s.tieGroups.splice(0,1,...sub);
 }
 s.rpsChoices={};s.rpsRound++;s.version++;ranks(s);
 if(!s.tieGroups.length){s.phase="END";s.deadline=0;}else s.deadline=Date.now()+30000;
 return true;
}
function next(s,p){
 draw(s,p);s.phase="PLAY";s.version++;
 if(!s.finishing&&!s.deck.some(c=>c.kind==="stock")&&!s.players.some(q=>q.hand.some(c=>c.kind==="stock"))){s.finishing=true;log(s,p,"마감 임박! 마지막 순서까지 진행합니다.");}
 s.current=(s.current+1)%s.capacity;
 if(s.finishing&&s.current===s.starter){finish(s);return;}
 s.turn++;
 // Expiration happens immediately before the original user takes their next turn.
 if(s.halt&&s.players[s.current].id===s.halt.ownerId){const recipient=s.players[(s.current+s.capacity-1)%s.capacity];recipient.halt=s.halt.card;log(s,recipient,"거래정지 해제 · 거래정지 카드 획득");s.halt=null;}
 s.deadline=Date.now()+45000;
}
export function act(s,id,request){
 const p=s.players.find(q=>q.id===id);
 if(!p||!request||!Array.isArray(request.cards)||request.cards.length>5||!request.cards.every(c=>typeof c==="string"))return false;
 const m=legal(s,p).find(a=>same(a,{...request,cards:[...request.cards].sort()}));if(!m)return false;
 if(m.type==="tidy"){
  const n=Math.min(2,s.deck.length);p.hand.push(...s.deck.splice(-n));s.phase="TIDY";s.tidyCount=n;s.version++;s.deadline=Date.now()+45000;return true;
 }
 const cards=m.cards.map(id=>{if(p.halt?.id===id){const c=p.halt;p.halt=null;return c;}return remove(p.hand,id);}),l=find(s.market,m.target);
 const pay=()=>s.removed.push(...cards);
 switch(m.type){
  case "list":{const c=cards[0];s.market.push({...c,up:[],down:[]});const first=s.firstListed[c.stock]===null;if(first){s.firstListed[c.stock]=p.id;p.listingBonus++;}log(s,p,STOCKS[c.stock]+" 상장"+(first?" · 첫 상장 보너스 +1점":""));break;}
  case "wallet":{const q=find(s.players,m.target);q.wallet.push(cards[0]);p.known[cards[0].id]={kind:"stock",stock:cards[0].stock};log(s,p,q.name+" 지갑에 종목 1장 등록");break;}
  case "fund":{const c={...cards[0],hidden:m.hidden};l[m.side].push(c);if(m.hidden)p.known[c.id]={kind:"fund",value:c.value};log(s,p,STOCKS[l.stock]+" "+(m.side==="up"?"상승":"하락")+" "+(m.hidden?"비공개":c.value));break;}
  case "average":l.up.push(...cards.map(c=>({...c,hidden:false})));log(s,p,STOCKS[l.stock]+" 물타기 · "+cards.map(c=>c.value).join(", "));break;
  case "peek":{const q=s.players.find(q=>find(q.wallet,m.target));const w=q?find(q.wallet,m.target):s.market.flatMap(l=>[...l.up,...l.down]).find(f=>f.id===m.target);const value=w.kind==="stock"?{kind:"stock",stock:w.stock}:{kind:"fund",value:w.value};p.known[w.id]=value;p.notes.push({turn:s.turn,label:q?q.name+" 지갑":"숨긴 자금",...value});pay();log(s,p,"돋보기 사용");break;}
  case "auditWallet":{const q=s.players.find(q=>find(q.wallet,m.target)),c=remove(q.wallet,m.target);s.removed.push(c);pay();log(s,p,q.name+" 지갑 공개 상장폐지 · "+STOCKS[c.stock]);break;}
  case "auditMarket":{const x=remove(s.market,m.target);s.removed.push({...x,up:undefined,down:undefined},...x.up,...x.down);pay();log(s,p,STOCKS[x.stock]+" 시장 종목 상장폐지");break;}
  case "halt":s.halt={card:cards[0],listingId:l.id,ownerId:p.id};log(s,p,STOCKS[l.stock]+" 거래정지");break;
  case "discard":{pay();const stocks=cards.filter(c=>c.kind==="stock");log(s,p,"카드 정비"+(stocks.length?" · 공개 버림: "+stocks.map(c=>STOCKS[c.stock]).join(", "):""));break;}
  case "pass":log(s,p,"진행 가능한 행동이 없어 패스");break;
  default:return false;
 }
 next(s,p);return true;
}
export function botMove(s,p){
 const options=legal(s,p);if(!options.length)return null;
 if(s.phase==="TIDY")return pick(options);
 const stockOptions=options.filter(m=>m.type==="list"||m.type==="wallet");
 if(stockOptions.length&&Math.random()<.8){
  const own=stockOptions.filter(m=>m.type==="wallet"&&m.target===p.id),listings=stockOptions.filter(m=>m.type==="list");
  if(listings.length&&(!s.market.length||Math.random()<.5))return pick(listings);
  if(own.length&&Math.random()<.6)return pick(own);return pick(stockOptions);
 }
 // Continue drawing rather than endlessly passing a reusable halt card.
 const normal=options.filter(m=>m.type!=="tidy");
 if(options.some(m=>m.type==="tidy")&&(!normal.length||Math.random()<.15))return options.find(m=>m.type==="tidy");
 return pick(normal.length?normal:options);
}
export function advance(s,now=Date.now(),force=false){
 if(s.phase==="TIE"){
  let changed=false;const version=s.version,g=s.tieGroups[0];for(const id of g.ids){if(s.version!==version||s.phase!=="TIE")break;const p=find(s.players,id);if(!s.rpsChoices[id]&&(force||p.bot||now>=s.deadline)){rps(s,id,pick(RPS));changed=true;}}return changed;
 }
 if(!["PLAY","TIDY"].includes(s.phase))return false;
 const p=s.players[s.current];if(!force&&!p.bot&&now<s.deadline)return false;
 const m=botMove(s,p);return m?act(s,p.id,m):false;
}
export function view(s,id){
 const me=s.players.find(p=>p.id===id);if(!me)return null;
 const end=["TIE","END"].includes(s.phase),known=me.known||{};
 const visibleWallet=c=>({id:c.id,...(end?{stock:c.stock}:known[c.id]?.kind==="stock"?{known:known[c.id].stock}:{})});
 const visibleFund=c=>({id:c.id,hidden:c.hidden,...(!c.hidden||end?{value:c.value}:known[c.id]?.kind==="fund"?{known:known[c.id].value}:{})});
 return {schema:s.schema,phase:s.phase,capacity:s.capacity,host:s.host,version:s.version,turn:s.turn,starter:s.players[s.starter]?.id,last:s.players[s.last]?.id,current:s.players[s.current]?.id,deadline:s.deadline,deckCount:s.deck.length,finishing:s.finishing,tidyCount:s.phase==="TIDY"?s.tidyCount:0,
  players:s.players.map(p=>({id:p.id,name:p.name,bot:p.bot,ready:p.ready,handCount:p.hand.length,wallet:p.wallet.map(visibleWallet),listingBonus:p.listingBonus,hasHalt:!!p.halt})),
  market:s.market.map(l=>({id:l.id,stock:l.stock,price:listingPrice(l,end),up:l.up.map(visibleFund),down:l.down.map(visibleFund),halted:stopped(s,l)})),
  halt:s.halt?{listingId:s.halt.listingId,ownerId:s.halt.ownerId}:null,values:STOCKS.map((_,i)=>stockPrice(s.market,i,end)),firstListed:[...s.firstListed],
  me:{id,hand:me.hand,notes:me.notes,halt:me.halt},moves:legal(s,me),log:s.log.slice(-40),score:end?s.score:null,
  tie:s.phase==="TIE"?{ids:[...s.tieGroups[0].ids],round:s.rpsRound,submitted:Object.keys(s.rpsChoices),myChoice:s.rpsChoices[id]||null,last:s.rpsLast}:null,rpsLast:end?s.rpsLast:null};
}
