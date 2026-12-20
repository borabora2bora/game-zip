export const STOCKS=["불개미증권","존버식품","떡상테크","투더문항공"];
export const LABELS=["금융","식품","IT","항공"];
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const find=(a,id)=>a.find(c=>c.id===id);
const remove=(a,id)=>a.splice(a.findIndex(c=>c.id===id),1)[0];
export const player=(id,name,bot=false)=>({id,name,bot,ready:bot,hand:[],wallet:[],known:{},notes:[]});
export function create(p,capacity){return {schema:1,capacity,host:p.id,players:[p],phase:"LOBBY",version:0,turn:0,market:[],deck:[],removed:[],log:[],deadline:0,finishing:false,score:null};}
function cardId(){return crypto.randomUUID();}
export function start(s,starter){
 if(s.phase!=="LOBBY"||s.players.length!==s.capacity||!s.players.every(p=>p.ready))return false;
 const stocks=shuffle(Array.from({length:16},(_,i)=>({id:cardId(),kind:"stock",stock:i%4})));
 const deck=[...stocks.splice(s.capacity),...Array.from({length:28},(_,i)=>({id:cardId(),kind:"fund",value:2+i%7})),...Array.from({length:2},()=>({id:cardId(),kind:"peek"})),...Array.from({length:3},()=>({id:cardId(),kind:"audit"}))];
 shuffle(deck);
 for(let i=0;i<s.capacity;i++){const p=s.players[i];p.wallet=[stocks[i]];p.hand=deck.splice(0,3);p.known={};p.notes=[];}
 s.deck=deck;s.phase="PLAY";s.starter=Math.max(0,s.players.findIndex(p=>p.id===starter));if(!starter||!s.players.some(p=>p.id===starter))s.starter=Math.floor(Math.random()*s.capacity);s.current=s.starter;s.turn=1;s.version++;s.deadline=Date.now()+45000;return true;
}
// Cancel matching cards one-for-one. Each remaining consecutive chain contributes its highest number.
export function price(up,down){
 const counts=a=>{const c=Array(10).fill(0);for(const n of a)c[n]++;return c;};
 const a=counts(up),b=counts(down);
 for(let n=2;n<=8;n++){const m=Math.min(a[n],b[n]);a[n]-=m;b[n]-=m;}
 const total=c=>c.reduce((sum,k,n)=>sum+n*Math.max(0,k-(c[n+1]||0)),0);
 return total(a)-total(b);
}
export function listingPrice(l,reveal=true){return price(l.up.filter(c=>reveal||!c.hidden).map(c=>c.value),l.down.filter(c=>reveal||!c.hidden).map(c=>c.value));}
export function stockPrice(market,stock,reveal=true){const ls=market.filter(l=>l.stock===stock),sum=ls.reduce((n,l)=>n+listingPrice(l,reveal),0);return sum+Math.sign(sum)*(ls.length===3?5:ls.length===2?3:0);}
const pairs=a=>a.flatMap((c,i)=>a.slice(i+1).map(d=>[c.id,d.id].sort()));
const move=(type,cards=[],target=null,side=null,hidden=false)=>({type,cards:[...cards].sort(),target,side,hidden});
const combo=(a,n)=>n===0?[[]]:a.flatMap((c,i)=>combo(a.slice(i+1),n-1).map(t=>[c,...t]));
export function legal(s,p){
 if(!p||!["PLAY","TIDY"].includes(s.phase)||s.players[s.current].id!==p.id)return [];
 const h=p.hand,out=[];
 if(s.phase==="TIDY"){
   const need=s.tidyCount,non=h.filter(c=>c.kind!=="stock").length,minStocks=Math.max(0,need-non);
   return combo(h,need).filter(a=>a.filter(c=>c.kind==="stock").length===minStocks).map(a=>move("discard",a.map(c=>c.id)));
 }
 const wallets=s.players.flatMap(q=>q.wallet),funds=h.filter(c=>c.kind==="fund"),audits=h.filter(c=>c.kind==="audit");
 for(const c of h){
  if(c.kind==="stock"){
   if(s.market.filter(l=>l.stock===c.stock).length<3)out.push(move("list",[c.id]));
   for(const q of s.players)out.push(move("wallet",[c.id],q.id));
  }
  if(c.kind==="fund")for(const l of s.market)for(const side of ["up","down"]){out.push(move("fund",[c.id],l.id,side,false));if(!l[side].some(f=>f.hidden))out.push(move("fund",[c.id],l.id,side,true));}
  if(c.kind==="peek"){for(const w of wallets)out.push(move("peek",[c.id],w.id));for(const l of s.market)for(const f of [...l.up,...l.down])if(f.hidden)out.push(move("peek",[c.id],f.id));}
  if(c.kind==="audit")for(const w of wallets)out.push(move("auditWallet",[c.id],w.id));
 }
 for(const cs of pairs(audits))for(const l of s.market)out.push(move("auditMarket",cs,l.id));
 for(const cs of pairs(funds))for(const l of s.market)if(l.down.length-l.up.length>=2)out.push(move("average",cs,l.id,"up"));
 if(s.deck.length>=2)out.push(move("tidy"));
 // When the deck is nearly exhausted, a player with no legal move can discard an unusable card.
 if(!out.length){for(const c of h.filter(c=>c.kind!=="stock"))out.push(move("fallback",[c.id]));if(!out.length)out.push(move("pass"));}
 return out;
}
const same=(a,b)=>a.type===b.type&&a.target===b.target&&a.side===b.side&&a.hidden===b.hidden&&JSON.stringify(a.cards)===JSON.stringify(b.cards);
function log(s,p,message){s.log.push({turn:s.turn,player:p.name,message});}
function draw(s,p){while(p.hand.length<3&&s.deck.length)p.hand.push(s.deck.pop());}
function finish(s){
 const values=STOCKS.map((_,i)=>stockPrice(s.market,i,true));
 const ranked=s.players.map(p=>({id:p.id,name:p.name,points:p.wallet.reduce((t,c)=>t+values[c.stock],0),kinds:new Set(p.wallet.map(c=>c.stock)).size,handSum:p.hand.reduce((t,c)=>t+(c.kind==="fund"?c.value:0),0),wallet:p.wallet.map(c=>({stock:c.stock,price:values[c.stock]}))})).sort((a,b)=>b.points-a.points||b.kinds-a.kinds||a.handSum-b.handSum);
 let rank=0;ranked.forEach((p,i)=>{const prev=ranked[i-1];if(!prev||prev.points!==p.points||prev.kinds!==p.kinds||prev.handSum!==p.handSum)rank=i+1;p.rank=rank;});
 s.score={values,ranked};s.phase="END";s.deadline=0;
}
function next(s,p){
 draw(s,p);s.phase="PLAY";s.version++;
 if(!s.deck.some(c=>c.kind==="stock")&&!s.players.some(q=>q.hand.some(c=>c.kind==="stock")))s.finishing=true;
 s.current=(s.current+1)%s.capacity;
 if(s.finishing&&s.current===s.starter){finish(s);return;}
 s.turn++;s.deadline=Date.now()+45000;
}
export function act(s,id,request){
 const p=s.players.find(q=>q.id===id);
 if(!p||!request||!Array.isArray(request.cards)||request.cards.length>5||!request.cards.every(c=>typeof c==="string"))return false;
 const m=legal(s,p).find(a=>same(a,{...request,cards:[...request.cards].sort()}));if(!m)return false;
 if(m.type==="tidy"){
  p.hand.push(s.deck.pop(),s.deck.pop());s.phase="TIDY";s.tidyCount=2;s.version++;s.deadline=Date.now()+45000;return true;
 }
 const cards=m.cards.map(id=>remove(p.hand,id)),l=find(s.market,m.target);
 const pay=()=>s.removed.push(...cards);
 switch(m.type){
  case "list":s.market.push({...cards[0],up:[],down:[]});log(s,p,STOCKS[cards[0].stock]+" 상장");break;
  case "wallet":{const q=find(s.players,m.target);q.wallet.push(cards[0]);p.known[cards[0].id]={kind:"stock",stock:cards[0].stock};log(s,p,q.name+" 지갑에 종목 1장 등록");break;}
  case "fund":{const c={...cards[0],hidden:m.hidden};l[m.side].push(c);if(m.hidden)p.known[c.id]={kind:"fund",value:c.value};log(s,p,STOCKS[l.stock]+" "+(m.side==="up"?"상승":"하락")+" "+(m.hidden?"비공개":c.value));break;}
  case "average":l.up.push(...cards.map(c=>({...c,hidden:false})));log(s,p,STOCKS[l.stock]+" 물타기 · "+cards.map(c=>c.value).join(", "));break;
  case "peek":{const q=s.players.find(q=>find(q.wallet,m.target));const w=q?find(q.wallet,m.target):s.market.flatMap(l=>[...l.up,...l.down]).find(f=>f.id===m.target);const value=w.kind==="stock"?{kind:"stock",stock:w.stock}:{kind:"fund",value:w.value};p.known[w.id]=value;p.notes.push({turn:s.turn,label:q?q.name+" 지갑":"숨긴 자금",...value});pay();log(s,p,"돋보기 사용");break;}
  case "auditWallet":{const q=s.players.find(q=>find(q.wallet,m.target));s.removed.push(remove(q.wallet,m.target));pay();log(s,p,q.name+" 지갑 종목 1장 상장폐지");break;}
  case "auditMarket":{const x=remove(s.market,m.target);s.removed.push({...x,up:undefined,down:undefined},...x.up,...x.down);pay();log(s,p,STOCKS[x.stock]+" 시장 종목 상장폐지");break;}
  case "discard":{pay();const stocks=cards.filter(c=>c.kind==="stock");log(s,p,"카드 정비"+(stocks.length?" · 공개 버림: "+stocks.map(c=>STOCKS[c.stock]).join(", "):""));break;}
  case "fallback":pay();log(s,p,"진행 가능한 행동이 없어 카드 1장 버림");break;
  case "pass":log(s,p,"진행 가능한 카드가 없어 패스");break;
  default:return false;
 }
 next(s,p);return true;
}
export function botMove(s,p){
 const options=legal(s,p); if(!options.length)return null;
 if(s.phase==="TIDY")return pick(options);
 const stockOptions=options.filter(m=>m.type==="list"||m.type==="wallet");
 if(stockOptions.length&&Math.random()<.8){
  const own=stockOptions.filter(m=>m.type==="wallet"&&m.target===p.id);
  const listings=stockOptions.filter(m=>m.type==="list");
  if(listings.length&&(!s.market.length||Math.random()<.5))return pick(listings);
  if(own.length&&Math.random()<.6)return pick(own);
  return pick(stockOptions);
 }
 const normal=options.filter(m=>m.type!=="tidy");
 return pick(normal.length?normal:options);
}
export function advance(s,now=Date.now(),force=false){
 if(!["PLAY","TIDY"].includes(s.phase))return false;
 const p=s.players[s.current];if(!force&&!p.bot&&now<s.deadline)return false;
 const m=botMove(s,p);return m?act(s,p.id,m):false;
}
export function view(s,id){
 const me=s.players.find(p=>p.id===id);if(!me)return null;
 const end=s.phase==="END",known=me.known||{};
 const visibleWallet=c=>({id:c.id,...(end?{stock:c.stock}:known[c.id]?.kind==="stock"?{known:known[c.id].stock}:{})});
 const visibleFund=c=>({id:c.id,hidden:c.hidden,...(!c.hidden||end?{value:c.value}:known[c.id]?.kind==="fund"?{known:known[c.id].value}:{})});
 return {schema:s.schema,phase:s.phase,capacity:s.capacity,host:s.host,version:s.version,turn:s.turn,starter:s.players[s.starter]?.id,current:s.players[s.current]?.id,deadline:s.deadline,deckCount:s.deck.length,finishing:s.finishing,
  players:s.players.map(p=>({id:p.id,name:p.name,bot:p.bot,ready:p.ready,handCount:p.hand.length,wallet:p.wallet.map(visibleWallet)})),
  market:s.market.map(l=>({id:l.id,stock:l.stock,price:listingPrice(l,end),up:l.up.map(visibleFund),down:l.down.map(visibleFund)})),
  values:STOCKS.map((_,i)=>stockPrice(s.market,i,end)),
  me:{id,hand:me.hand,notes:me.notes},moves:legal(s,me),log:s.log.slice(-40),score:end?s.score:null};
}
