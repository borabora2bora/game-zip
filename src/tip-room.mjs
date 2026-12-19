import { DurableObject } from "cloudflare:workers";
import {create,player,move,advance,view} from "./tip-engine.mjs";
const TTL=86400000;
const send=(ws,x)=>{try{ws.send(JSON.stringify(x));}catch{}};
const reject=(ws,message)=>{send(ws,{type:"error",message});try{ws.close(1008,"Rejected");}catch{}};
export class TipRoom extends DurableObject{
constructor(ctx,env){super(ctx,env);this.chain=Promise.resolve();}
async fetch(request){if(this.ctx.getWebSockets().length>=24)return new Response("Busy",{status:429});const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server);server.serializeAttachment({id:null,legacy:new URL(request.url).pathname.split('/').pop().length===7});return new Response(null,{status:101,webSocket:client});}
serial(fn){const job=this.chain.then(fn);this.chain=job.catch(()=>{});return job;}
async save(s){const now=Date.now();await this.ctx.storage.put("state",s);await this.ctx.storage.setAlarm(s.phase==="LOBBY"||s.phase==="GAME_END"?now+TTL:Math.max(now+50,s.deadline));}
broadcast(s){for(const ws of this.ctx.getWebSockets()){const id=ws.deserializeAttachment()?.id;if(s.players.some(p=>p.id===id))send(ws,{type:"view",view:view(s,id)});}}
async tick(s){advance(s,Date.now());await this.save(s);this.broadcast(s);}
webSocketMessage(ws,raw){return this.serial(async()=>{try{
if(typeof raw!=="string"||raw.length>2048)return reject(ws,"잘못된 요청");let m;try{m=JSON.parse(raw)}catch{return reject(ws,"잘못된 요청");}
if(!m||typeof m!=="object")return reject(ws,"잘못된 요청");
let s=await this.ctx.storage.get("state"),id=ws.deserializeAttachment()?.id;
if(!id){if(m.type!=="hello"||typeof m.token!=="string"||!/^[a-f0-9]{64}$/.test(m.token)||typeof m.name!=="string"||!m.name.trim()||m.name.trim().length>12)return reject(ws,"프로필을 확인하세요.");
const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(m.token));id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
if(s&&s.schema!==6)return reject(ws,"이전 버전 방입니다. 새 방을 만들어 주세요.");
if(!s){if(m.create!==true)return reject(ws,"방을 찾을 수 없어요.");if(ws.deserializeAttachment()?.legacy)return reject(ws,"새 방은 4자리 코드로 만들어 주세요.");const capacity=m.capacity;if(!Number.isInteger(capacity)||capacity<3||capacity>8)return reject(ws,"참가 인원은 3~8명으로 설정하세요.");s=create(player(id,m.name.trim()),capacity);}
else if(!s.players.some(p=>p.id===id)){if(m.create)return reject(ws,"방 코드가 중복됐어요. 다시 만들어 주세요.");if(s.phase!=="LOBBY"||s.players.length>=s.capacity)return reject(ws,"방이 가득 찼거나 이미 시작했어요.");s.players.push(player(id,m.name.trim()));}
for(const other of this.ctx.getWebSockets())if(other!==ws&&other.deserializeAttachment()?.id===id){other.serializeAttachment({id:null});try{other.close(4001,"Replaced");}catch{}}
ws.serializeAttachment({id});await this.tick(s);return;}
if(!s||s.schema!==6||!s.players.some(p=>p.id===id))return reject(ws,"방이 종료되었어요.");
if(m.type==="leave"&&s.phase==="LOBBY"){s.players=s.players.filter(p=>p.id!==id);ws.serializeAttachment({id:null});send(ws,{type:"left"});ws.close(1000,"Left");const humans=s.players.filter(p=>!p.bot);if(!humans.length){await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();return;}if(s.host===id)s.host=humans[0].id;await this.tick(s);return;}
if(m.type==="move"){if(advance(s,Date.now())){await this.save(s);this.broadcast(s);}if(move(s,id,m,Date.now()))await this.tick(s);else send(ws,{type:"view",view:view(s,id)});}
}catch(e){reject(ws,"서버 오류가 발생했어요. 다시 접속해 주세요.");}});}
alarm(){return this.serial(async()=>{const s=await this.ctx.storage.get("state");if(!s)return;if(s.schema!==6){await this.ctx.storage.deleteAll();return;}if(s.phase==="LOBBY"||s.phase==="GAME_END"){await this.ctx.storage.deleteAll();for(const ws of this.ctx.getWebSockets()){send(ws,{type:"closed"});try{ws.close(1000,"Expired");}catch{}}return;}await this.tick(s);});}
webSocketClose(ws,code,reason){try{ws.close(code===1006?1000:code,reason);}catch{}}
webSocketError(ws){try{ws.close(1011,"Error");}catch{}}
}
