import assert from "node:assert/strict";
import {create,player,start,act,legal,advance,view,price,stockPrice} from "./public/games/ant-wars/engine.mjs";
assert.equal(price([5,3],[5]),3);
assert.equal(price([3,4,5,8],[2]),11);
assert.equal(price([3,4,5],[4]),8);
assert.equal(price([6,7],[2]),5);
assert.equal(price([2,6,7],[3,5,8]),-7);
assert.equal(price([3,3,4],[]),7);
const l=(stock,value)=>({stock,up:value>0?[{value}]:[],down:value<0?[{value:-value}]:[]});
assert.equal(stockPrice([l(2,6),l(2,-2)],2),7);
assert.equal(stockPrice([l(1,-3),l(1,-4),{stock:1,up:[{value:3}],down:[{value:2}]}],1),-11);
let totals=0,types=new Set();
for(let i=0;i<1000;i++){
 const cap=3+i%2,s=create(player("p0","P0",true),cap);
 for(let j=1;j<cap;j++)s.players.push(player("p"+j,"P"+j,true));
 assert(start(s,"p0"));
 assert(s.players.every(p=>p.hand.length===3&&p.wallet.length===1));
 for(const p of s.players){const v=view(s,p.id);assert(v.players.every(q=>q.wallet.every(c=>!("stock" in c)&&!("known" in c))));assert(v.players.every(q=>!("hand" in q)));assert.equal(v.deckCount,49-cap*4);}
 assert(!act(s,"p1",legal(s,s.players[0])[0]));
 let n=0;
 while(s.phase!=="END"&&n++<200){
  const p=s.players[s.current];const moves=legal(s,p);assert(moves.length);moves.forEach(m=>types.add(m.type));
  assert(advance(s,Date.now(),true));
  const cards=[...s.deck,...s.removed,...s.players.flatMap(p=>[...p.hand,...p.wallet]),...s.market.flatMap(l=>[l,...l.up,...l.down])];
  assert.equal(cards.length,49);assert.equal(new Set(cards.map(c=>c.id)).size,49);
  assert(s.market.every(l=>l.up.filter(c=>c.hidden).length<=1&&l.down.filter(c=>c.hidden).length<=1));
  if(s.phase!=="END"){const v=view(s,p.id);for(const l of v.market)for(const f of [...l.up,...l.down])if(f.hidden)assert(!("value"in f));}
 }
 assert.equal(s.phase,"END");assert.equal(s.current,s.starter);assert(s.deck.every(c=>c.kind!=="stock"));assert(s.players.every(p=>!p.hand.some(c=>c.kind==="stock")));assert.equal(s.score.ranked.length,cap);
 assert(s.score.ranked.every(p=>p.points===p.wallet.reduce((sum,c)=>sum+c.price,0)));totals+=n;
}
console.log("1000 full games,",totals,"actions; options:",[...types].join(", "));
