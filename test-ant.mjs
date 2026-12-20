import assert from "node:assert/strict";
import {create,player,start,act,legal,advance,view,price,stockPrice,rps} from "./public/games/ant-wars/engine.mjs";
assert.equal(price([5,3],[5]),3);
assert.equal(price([1,2,3,5],[1]),10);
assert.equal(price([3,5],[2]),6);
assert.equal(price([2,3],[3]),2);
assert.equal(price([2,3,5],[3,5,1]),1);
const l=(stock,value)=>({stock,up:value>0?[{value}]:[],down:value<0?[{value:-value}]:[]});
assert.equal(stockPrice([l(2,6),l(2,-2)],2),7);
assert.equal(stockPrice([l(1,-3),l(1,-4),l(1,1)],1),-11);
const make=(n=3)=>{const s=create(player("p0","P0",true),n);for(let i=1;i<n;i++)s.players.push(player("p"+i,"P"+i,true));assert(start(s,"p0"));return s;};
const c=(id,kind,extra={})=>({id,kind,...extra});
const get=(s,type,p=s.players[s.current])=>legal(s,p).find(m=>m.type===type);
const play=(s,type,p=s.players[s.current])=>{const m=get(s,type,p);assert(m,"missing "+type);assert(act(s,p.id,m));};
{
 const s=make();s.market=[{...c("stock1","stock",{stock:0}),up:[{...c("fund1","fund",{value:1}),hidden:true}],down:[c("fund2","fund",{value:3}),c("fund3","fund",{value:5}),c("fund4","fund",{value:2})]}];
 s.deck=[];s.players[0].hand=[c("halt","halt")];s.players[1].hand=[c("f","fund",{value:3}),c("a","audit"),c("b","audit"),c("peek","peek"),c("st","stock",{stock:1})];s.players[2].hand=[c("st2","stock",{stock:2})];
 play(s,"halt");assert.equal(s.halt.ownerId,"p0");assert(!legal(s,s.players[1]).some(m=>["fund","average","auditMarket"].includes(m.type)));assert(legal(s,s.players[1]).some(m=>m.type==="peek"));
 play(s,"peek");play(s,"list");assert.equal(s.halt,null);assert.equal(s.players[2].halt.id,"halt");assert.equal(s.players[2].listingBonus,1);assert.equal(view(s,"p0").players[2].hasHalt,true);
}
{
 const s=make();s.deck=[];s.players[0].hand=[c("list","stock",{stock:0})];s.players[1].hand=[c("a","audit"),c("b","audit")];s.players[2].hand=[c("list2","stock",{stock:0})];s.market=[];
 play(s,"list");assert.equal(s.players[0].listingBonus,1);play(s,"auditMarket");play(s,"list");assert.equal(s.players[2].listingBonus,0);assert.equal(s.players[0].listingBonus,1);assert.equal(s.score.ranked.find(p=>p.id==="p0").bonus,1);
}
{
 const s=make();s.deck=[c("last","fund",{value:1})];s.players[0].hand=[c("s","stock",{stock:1}),c("a","fund",{value:2}),c("h","halt")];play(s,"tidy");assert.equal(s.tidyCount,1);
 const moves=legal(s,s.players[0]);assert(moves.every(m=>m.cards.length===1&&!m.cards.includes("s")&&!m.cards.includes("h")));play(s,"discard");assert.equal(s.players[0].hand.length,3);
}
{
 const s=make();s.deck=[];s.market=[];for(const p of s.players){p.hand=[];p.wallet=[c("w"+p.id,"stock",{stock:0})];p.listingBonus=0;}s.current=2;play(s,"pass");assert.equal(s.phase,"TIE");assert.equal(s.score.ranked[2].penalty,1);assert.equal(s.score.ranked[2].points,-1);
 assert(rps(s,"p0","rock"));assert.equal(view(s,"p1").tie.myChoice,null);assert.deepEqual(view(s,"p1").tie.submitted,["p0"]);assert(!rps(s,"p0","paper"));assert(rps(s,"p1","rock"));assert.equal(s.phase,"TIE");assert.equal(s.rpsLast.winners.length,0);assert(rps(s,"p0","scissors"));assert(rps(s,"p1","paper"));assert.equal(s.phase,"END");assert.equal(s.score.ranked[0].id,"p0");
}
let totals=0,types=new Set(),tieGames=0,haltPlays=0;
for(let i=0;i<1200;i++){
 const cap=3+i%3,s=make(cap);assert(s.players.every(p=>p.hand.length===3&&p.wallet.length===1));assert.equal(s.excluded.length,4);
 for(const p of s.players){const v=view(s,p.id);assert(v.players.every(q=>q.wallet.every(c=>!("stock"in c)&&!("known"in c))));assert(!("excluded"in v));assert.equal(v.deckCount,46-cap*4);}
 let n=0,sawTie=false;
 while(s.phase!=="END"&&n++<400){
  const p=s.players[s.current];const moves=legal(s,p);moves.forEach(m=>types.add(m.type));if(s.phase==="TIE")sawTie=true;
  assert(advance(s,Date.now(),true));if(s.halt)haltPlays++;
  const cards=[...s.excluded,...s.deck,...s.removed,...s.players.flatMap(p=>[...p.hand,...p.wallet,...(p.halt?[p.halt]:[])]),...s.market.flatMap(l=>[l,...l.up,...l.down]),...(s.halt?[s.halt.card]:[])];
  assert.equal(cards.length,50);assert.equal(new Set(cards.map(c=>c.id)).size,50);
  assert.equal(cards.filter(c=>c.kind==="stock").length,20);assert.equal(cards.filter(c=>c.kind==="halt").length,1);
  for(const [v,count] of [[1,8],[2,6],[3,6],[5,4]])assert.equal(cards.filter(c=>c.kind==="fund"&&c.value===v).length,count);
  assert(s.market.every(l=>l.up.filter(c=>c.hidden).length<=1&&l.down.filter(c=>c.hidden).length<=1));assert(s.players.reduce((n,p)=>n+p.listingBonus,0)<=4);
  if(!["TIE","END"].includes(s.phase)){const v=view(s,p.id);for(const l of v.market)for(const f of [...l.up,...l.down])if(f.hidden)assert(!("value"in f));}
 }
 assert.equal(s.phase,"END");assert.equal(s.current,s.starter);assert(s.deck.every(c=>c.kind!=="stock"));assert(s.players.every(p=>!p.hand.some(c=>c.kind==="stock")));assert.equal(s.score.ranked.length,cap);assert.deepEqual(s.score.ranked.map(p=>p.rank),Array.from({length:cap},(_,i)=>i+1));
 assert(s.score.ranked.every(p=>p.points===p.wallet.reduce((sum,c)=>sum+c.price,0)+p.bonus-p.penalty));totals+=n;if(sawTie)tieGames++;
}
console.log("1200 full games,",totals,"actions;",tieGames,"RPS games;",haltPlays,"active halt checks; moves:",[...types].join(", "));
