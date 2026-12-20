import { DurableObject } from "cloudflare:workers";
import {create,player,start,act,advance,view,rps,SCHEMA} from "../public/games/ant-wars/engine.mjs";
const TTL=86400000;
const send=(ws,x)=>{try{ws.send(JSON.stringify(x));}catch{}};
const reject=(ws,message)=>{send(ws,{type:"error",message});try{ws.close(1008,"Rejected");}catch{}};
export class AntRoom extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.chain=Promise.resolve();}
 async fetch(){if(this.ctx.getWebSockets().length>=16)return new Response("Busy",{status:429});const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server);server.serializeAttachment({id:null});return new Response(null,{status:101,webSocket:client});}
 serial(fn){const job=this.chain.then(fn);this.chain=job.catch(()=>{});return job;}
 async save(s){
  await this.ctx.storage.put("state",s);
  const now=Date.now(),active=["PLAY","TIDY","TIE"].includes(s.phase);
  const botReady=s.phase==="TIE"?s.tieGroups[0].ids.some(id=>!s.rpsChoices[id]&&s.players.find(p=>p.id===id)?.bot):s.players[s.current]?.bot;
  await this.ctx.storage.setAlarm(active?(botReady?now+650:Math.max(now+50,s.deadline)):now+TTL);
 }
 broadcast(s){for(const ws of this.ctx.getWebSockets()){const id=ws.deserializeAttachment()?.id;if(s.players.some(p=>p.id===id))send(ws,{type:"view",view:view(s,id)});}}
 async update(s){await this.save(s);this.broadcast(s);}
 webSocketMessage(ws,raw){return this.serial(async()=>{try{
  if(typeof raw!=="string"||raw.length>4096)return reject(ws,"잘못된 요청");let m;try{m=JSON.parse(raw)}catch{return reject(ws,"잘못된 요청");}
  if(!m||typeof m!=="object")return reject(ws,"잘못된 요청");
  let s=await this.ctx.storage.get("state"),id=ws.deserializeAttachment()?.id;
  if(!id){
   if(m.type!=="hello"||typeof m.token!=="string"||!/^[a-f0-9]{64}$/.test(m.token)||typeof m.name!=="string"||!m.name.trim()||m.name.trim().length>12||/[\u0000-\u001f\u007f-\u009f]/u.test(m.name))return reject(ws,"프로필을 확인해 주세요.");
   const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(m.token));id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
   if(!s){if(m.create!==true)return reject(ws,"방을 찾을 수 없어요.");if(![3,4,5].includes(m.capacity))return reject(ws,"참가 인원은 3~5명입니다.");s=create(player(id,m.name.trim()),m.capacity);}
   else if(s.schema!==SCHEMA)return reject(ws,"새 룰이 적용되었습니다. 새 방을 만들어 주세요.");
   else if(!s.players.some(p=>p.id===id)){if(m.create)return reject(ws,"방 코드가 중복됐어요. 다시 만들어 주세요.");if(s.phase!=="LOBBY"||s.players.length>=s.capacity)return reject(ws,"방이 가득 찼거나 이미 시작했어요.");s.players.push(player(id,m.name.trim()));s.version++;}
   for(const other of this.ctx.getWebSockets())if(other!==ws&&other.deserializeAttachment()?.id===id){other.serializeAttachment({id:null});try{other.close(4001,"Replaced");}catch{}}
   ws.serializeAttachment({id});await this.update(s);return;
  }
  if(!s||s.schema!==SCHEMA||!s.players.some(p=>p.id===id))return reject(ws,"방이 종료되었어요.");
  if(m.type==="leave"){
   if(s.phase==="LOBBY"){s.players=s.players.filter(p=>p.id!==id);const humans=s.players.filter(p=>!p.bot);if(!humans.length){await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();}else{if(s.host===id)s.host=humans[0].id;s.version++;await this.update(s);}}
   ws.serializeAttachment({id:null});send(ws,{type:"left"});ws.close(1000,"Left");return;
  }
  if(m.version!==s.version){send(ws,{type:"view",view:view(s,id)});return;}
  const p=s.players.find(p=>p.id===id);
  if(s.phase==="LOBBY"){
   if(m.type==="ready")p.ready=!p.ready;
   else if(m.type==="bots"&&s.host===id){while(s.players.length<s.capacity)s.players.push(player("bot-"+crypto.randomUUID(),"개미봇 "+(s.players.length+1),true));}
   else if(m.type==="drop"&&s.host===id){s.players=s.players.filter(p=>!(p.bot&&p.id===m.id));}
   else if(m.type==="start"&&s.host===id){if(start(s,m.starter))await this.update(s);return;}
   else return;
   s.version++;await this.update(s);return;
  }
  if(m.type==="rps"&&s.phase==="TIE"){
   if(Date.now()>=s.deadline){if(advance(s))await this.update(s);return;}
   if(rps(s,id,m.choice))await this.update(s);else send(ws,{type:"view",view:view(s,id)});return;
  }
  if(m.type==="move"){
   if(Date.now()>=s.deadline&&advance(s)){await this.update(s);return;}
   if(act(s,id,m.move))await this.update(s);else send(ws,{type:"view",view:view(s,id)});
  }
 }catch(e){reject(ws,"서버 오류가 발생했어요. 다시 접속해 주세요.");}});}
 alarm(){return this.serial(async()=>{const s=await this.ctx.storage.get("state");if(!s)return;if(s.schema!==SCHEMA||!["PLAY","TIDY","TIE"].includes(s.phase)){await this.ctx.storage.deleteAll();for(const ws of this.ctx.getWebSockets()){send(ws,{type:"closed"});try{ws.close(1000,"Expired");}catch{}}return;}advance(s);await this.update(s);});}
 webSocketClose(ws,code,reason){try{ws.close(code===1006?1000:code,reason)}catch{}}
 webSocketError(ws){try{ws.close(1011,"Error")}catch{}}
}

