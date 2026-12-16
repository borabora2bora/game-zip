export const IDS=["SMALL","MEDIUM","LARGE"];
export const COLORS={red:"SMALL",green:"MEDIUM",blue:"LARGE"};
export const CONFIG={ranges:[[8,12],[14,20],[22,30]],select:20000,place:5000,predict:30000,reveal:1500,step:500,collect:1000,result:5000};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const random=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
export const player=(id,name,bot=false)=>({id,name,bot,ready:bot,status:"ACTIVE",penalty:0,collectionCount:0,cards:[],chips:{},guess:null,result:null});
export const create=p=>({phase:"LOBBY",players:[p],host:p.id,match:1,round:1,turn:1,globalTurn:1,seat:[],offset:0,platforms:[],choices:{},order:[],passes:[],placed:[],events:[],rankings:[],version:0,deadline:null});
const active=s=>s.players.filter(p=>p.status==="ACTIVE");
const find=(s,id)=>s.players.find(p=>p.id===id);
function phase(s,name,ms,now){s.phase=name;s.deadline=now+ms;s.version++;}
function turn(s,now){s.choices={};s.order=[];s.passes=[];s.placed=[];s.events=[];phase(s,"SELECTING",CONFIG.select,now);}
function round(s,now){for(const p of active(s)){p.cards=[0,1,2,3,4,5,6];p.chips={red:2,green:2,blue:2,gold:1};p.guess=null;p.result=null;}s.turn=1;turn(s,now);}
export function start(s,now){s.seat=shuffle(s.players.map(p=>p.id));s.platforms=IDS.map((id,i)=>({id,threshold:random(...CONFIG.ranges[i]),cubes:[]}));round(s,now);}
function submit(s,p,m){if(s.choices[p.id]||!p.cards.includes(m.value)||!Object.hasOwn(p.chips,m.chip)||p.chips[m.chip]<1)return false;const target=m.chip==="gold"?m.target:COLORS[m.chip];if(!IDS.includes(target))return false;p.cards.splice(p.cards.indexOf(m.value),1);p.chips[m.chip]--;s.choices[p.id]={id:p.id,value:m.value,chip:m.chip,target};return true;}
function autoSelect(s,p){const chip=pick(Object.keys(p.chips).filter(k=>p.chips[k]>0));submit(s,p,{value:pick(p.cards),chip,target:pick(IDS)});}
function reveal(s,now){const seats=s.seat.filter(id=>find(s,id).status==="ACTIVE");const k=s.offset%seats.length;const rotated=seats.slice(k).concat(seats.slice(0,k));s.order=Object.values(s.choices).sort((a,b)=>Number(b.chip==="gold")-Number(a.chip==="gold")||b.value-a.value||rotated.indexOf(a.id)-rotated.indexOf(b.id)).map(c=>c.id);s.cursor=0;phase(s,"REVEALING",CONFIG.reveal,now);}
function place(s,id){const p=find(s,id),c=s.choices[id],b=s.platforms.find(x=>x.id===c.target);const load=b.cubes.reduce((a,v)=>a+v,0);const hit=load+c.value>=b.threshold;const count=hit?b.cubes.length:0;if(hit){p.penalty+=count;p.collectionCount++;b.cubes=[c.value];}else b.cubes.push(c.value);s.placed.push(id);s.events.push({id,target:c.target,value:c.value,hit,count,load:b.cubes.reduce((a,v)=>a+v,0)});return hit;}
function nextPlacement(s,now){if(s.cursor<s.order.length){phase(s,"PLACING",find(s,s.order[s.cursor]).bot?600:CONFIG.place,now);return;}if(s.passes.length){phase(s,"PASS_RESOLVING",CONFIG.step,now);return;}phase(s,"TURN_END",CONFIG.step,now);}
function action(s,id,pass,now){if(pass)s.passes.push(id);else{const hit=place(s,id);s.cursor++;phase(s,"PLACED",hit?CONFIG.collect:CONFIG.step,now);return;}s.cursor++;nextPlacement(s,now);}
function finishPrediction(s,now){for(const p of active(s)){const n=p.guess?s.platforms.filter((b,i)=>p.guess[i]===b.threshold).length:0;p.penalty-=n;p.result={correct:n,reduction:n,penalty:p.penalty};}phase(s,"ROUND_END",CONFIG.result,now);}
function rank(s,now){const ordered=shuffle(active(s)).sort((a,b)=>a.penalty-b.penalty||a.collectionCount-b.collectionCount);const results=ordered.map((p,i)=>({id:p.id,rank:i+1,penalty:p.penalty,collections:p.collectionCount,status:i<2?"SURVIVED":s.match===1?"ACTIVE":"ELIMINATED"}));for(const r of results)find(s,r.id).status=r.status;s.rankings.push(results);phase(s,s.match===1?"MATCH_END":"GAME_END",s.match===1?8000:86400000,now);}
export function advance(s,now){if(s.phase==="LOBBY"||s.phase==="GAME_END")return false;let changed=false;
if(s.phase==="SELECTING"){for(const p of active(s))if(p.bot&&!s.choices[p.id]){autoSelect(s,p);changed=true;}if(now>=s.deadline)for(const p of active(s))if(!s.choices[p.id]){autoSelect(s,p);changed=true;}if(active(s).every(p=>s.choices[p.id])){reveal(s,now);return true;}return changed;}
if(s.phase==="PREDICTION"){for(const p of active(s))if(p.bot&&!p.guess){p.guess=CONFIG.ranges.map(([a,b])=>random(a,b));changed=true;}if(now>=s.deadline||active(s).every(p=>p.guess)){finishPrediction(s,now);return true;}return changed;}
if(now<s.deadline)return false;
switch(s.phase){case "REVEALING":case "PLACED":nextPlacement(s,now);break;
case "PLACING":action(s,s.order[s.cursor],false,now);break;
case "PASS_RESOLVING":{const id=s.passes.pop(),hit=place(s,id);phase(s,"PASS_STEP",hit?CONFIG.collect:CONFIG.step,now);break;}
case "PASS_STEP":nextPlacement(s,now);break;
case "TURN_END":s.offset++;if(s.turn===7){for(const p of active(s))p.guess=null;phase(s,"PREDICTION",CONFIG.predict,now);}else{s.turn++;s.globalTurn++;turn(s,now);}break;
case "ROUND_END":if(s.round===1){s.round++;s.globalTurn++;round(s,now);}else rank(s,now);break;
case "MATCH_END":s.match=2;s.round=1;s.globalTurn++;s.offset%=6;for(const b of s.platforms)b.cubes=[];for(const p of active(s)){p.penalty=0;p.collectionCount=0;}round(s,now);break;
default:return false;}return true;}
export function move(s,id,m,now){const p=find(s,id);if(!p||!m||typeof m!=="object")return false;
if(s.phase==="LOBBY"){if(m.action==="ready"){p.ready=!p.ready;return true;}if(id!==s.host)return false;if(m.action==="bots"){while(s.players.length<8){const i=s.players.length;s.players.push(player("bot-"+i,"BOT "+i,true));}return true;}if(m.action==="start"&&s.players.length===8&&s.players.every(q=>q.ready)){start(s,now);return true;}return false;}
if(p.status!=="ACTIVE"||m.version!==s.version||now>=s.deadline)return false;
if(s.phase==="SELECTING"&&m.action==="submit")return submit(s,p,m);
if(s.phase==="PLACING"&&s.order[s.cursor]===id&&(m.action==="place"||m.action==="pass")){action(s,id,m.action==="pass",now);return true;}
if(s.phase==="PREDICTION"&&m.action==="predict"&&!p.guess&&Array.isArray(m.values)&&m.values.length===3&&m.values.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=999)){p.guess=[...m.values];return true;}return false;}
export function view(s,id){const me=find(s,id),secret=s.phase==="SELECTING",showRank=s.phase==="MATCH_END"||s.phase==="GAME_END";return {phase:s.phase,version:s.version,deadline:s.deadline,match:s.match,round:s.round,turn:s.turn,globalTurn:s.globalTurn,host:s.host,players:s.players.map(p=>({id:p.id,name:p.name,bot:p.bot,ready:p.ready,status:p.status,submitted:!!s.choices[p.id],predicted:!!p.guess})),me:{id,penalty:me.penalty,collections:me.collectionCount,cards:me.cards,chips:me.chips,choice:s.choices[id]||null,guess:me.guess,result:me.result},platforms:s.platforms.map(b=>({id:b.id,cubes:b.cubes,load:b.cubes.reduce((a,v)=>a+v,0)})),choices:secret?[]:Object.values(s.choices),order:s.order,passes:s.passes,placed:s.placed,events:s.events,current:s.phase==="PLACING"?s.order[s.cursor]:null,rankings:showRank?s.rankings.map(r=>r.map(({id,rank,status})=>({id,rank,status}))):[],thresholds:s.phase==="GAME_END"?s.platforms.map(b=>b.threshold):null};}
