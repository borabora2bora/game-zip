import { DurableObject } from "cloudflare:workers";
import { isRoomCode } from "../public/shared/room-code.mjs";
import { room, act, view } from "../public/games/odd-fish/game.mjs";
export { AntRoom } from "./ant-room.mjs";
export { TipRoom } from "./tip-room.mjs";
const TTL = 24 * 60 * 60 * 1000;
const valid = b => typeof b === "string" && /^\d{4}$/.test(b) && +b.slice(0,2)>=1 && +b.slice(0,2)<=12 && +b.slice(2)>=1 && +b.slice(2)<=new Date(2000,+b.slice(0,2),0).getDate();
const json = (ws, msg) => { try { ws.send(JSON.stringify(msg)); } catch {} };
const reject = (ws, message) => { json(ws,{type:"error",message}); try{ws.close(1008,"Rejected")}catch{} };
export default { async fetch(request, env) {
  const url = new URL(request.url);
  const match = /^\/api\/odd-fish\/([A-HJ-NP-Z2-9]{4}|[A-HJ-NP-Z2-9]{7})$/.exec(url.pathname);
  if (match && isRoomCode(match[1])) {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("WebSocket required",{status:426});
    if (request.headers.get("Origin") !== url.origin) return new Response("Forbidden",{status:403});
    return env.ODD_ROOMS.get(env.ODD_ROOMS.idFromName(match[1])).fetch(request);
  }
  const tip = /^\/api\/tipping-point\/([A-HJ-NP-Z2-9]{4}|[A-HJ-NP-Z2-9]{7})$/.exec(url.pathname);
  if(tip && isRoomCode(tip[1])){
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return new Response("WebSocket required",{status:426});
    if(request.headers.get("Origin")!==url.origin)return new Response("Forbidden",{status:403});
    return env.TIP_ROOMS.get(env.TIP_ROOMS.idFromName(tip[1])).fetch(request);
  }
  const ant = /^\/api\/ant-wars\/([A-HJ-NP-Z2-9]{4})$/.exec(url.pathname);
  if(ant && isRoomCode(ant[1],false)){
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return new Response("WebSocket required",{status:426});
    if(request.headers.get("Origin")!==url.origin)return new Response("Forbidden",{status:403});
    return env.ANT_ROOMS.get(env.ANT_ROOMS.idFromName(ant[1])).fetch(request);
  }
  if (url.pathname.startsWith("/api/")) return new Response("Not found",{status:404});
  return env.ASSETS.fetch(request);
}};
export class OddRoom extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.queue=Promise.resolve();}
  async fetch(request){
    if(this.ctx.getWebSockets().length>=18)return new Response("Room busy",{status:429});
    const pair=new WebSocketPair(); const [client,server]=Object.values(pair);
    this.ctx.acceptWebSocket(server);server.serializeAttachment({id:null,legacy:new URL(request.url).pathname.split('/').pop().length===7});
    return new Response(null,{status:101,webSocket:client});
  }
  webSocketMessage(ws,raw){
    const run=this.queue.then(()=>this.handle(ws,raw));
    this.queue=run.catch(()=>{reject(ws,"서버 오류가 발생했어요. 다시 접속해 주세요.");});
    return this.queue;
  }
  async persist(s){
    await this.ctx.storage.setAlarm(Date.now()+TTL);
    await this.ctx.storage.put("state",s);
  }
  broadcast(s){
    for(const socket of this.ctx.getWebSockets()){
      const id=socket.deserializeAttachment()?.id;
      if(id && s.players.some(p=>p.id===id))json(socket,{type:"view",view:view(s,id)});
    }
  }
  async handle(ws,raw){
    if(typeof raw!=="string"||raw.length>2048)return reject(ws,"잘못된 요청입니다.");
    let m;try{m=JSON.parse(raw)}catch{return reject(ws,"잘못된 요청입니다.");}
    if(!m||typeof m!=="object")return reject(ws,"잘못된 요청입니다.");
    let s=await this.ctx.storage.get("state");
    let id=ws.deserializeAttachment()?.id;
    if(!id){
      if(m.type!=="hello"||typeof m.token!=="string"||!/^[0-9a-f]{64}$/.test(m.token)||typeof m.name!=="string"||!m.name.trim()||m.name.trim().length>12||!valid(m.birth))return reject(ws,"닉네임과 생일을 확인해 주세요.");
      const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(m.token));
      id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
      const p={id,name:m.name.trim(),birth:m.birth};
      if(!s){if(m.create!==true)return reject(ws,"방을 찾을 수 없어요.");if(ws.deserializeAttachment()?.legacy)return reject(ws,"새 방은 4자리 코드로 만들어 주세요.");s=room(p);await this.persist(s);}
      else if(!s.players.some(p=>p.id===id)){
        if(m.create===true)return reject(ws,"방 코드가 중복됐어요. 다시 만들어 주세요.");
        if(!act(s,p,"join"))return reject(ws,"이미 시작했거나 가득 찬 방입니다.");
        await this.persist(s);
      }
      for(const other of this.ctx.getWebSockets())if(other!==ws&&other.deserializeAttachment()?.id===id){other.serializeAttachment({id:null});try{other.close(4001,"Replaced")}catch{}}
      ws.serializeAttachment({id});this.broadcast(s);return;
    }
    const p=s?.players.find(p=>p.id===id);
    if(!p)return reject(ws,"방이 종료되었어요.");
    if(m.type==="leave"){
      if(s.players[0].id===id){
        await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();
        for(const other of this.ctx.getWebSockets()){json(other,{type:other===ws?"left":"closed"});try{other.close(1000,"Room closed")}catch{}}
      }else{
        if(s.phase==="lobby"){s.players=s.players.filter(p=>p.id!==id);s.rev++;await this.persist(s);this.broadcast(s);}
        json(ws,{type:"left"});ws.serializeAttachment({id:null});ws.close(1000,"Left");
      }return;
    }
    if(m.type!=="move"||typeof m.move!=="string"||! /^(?:addbot|drop[1-5]|start|next|[cd](?:[0-9]|1[0-2])|s[cdb]|[ot][0-2]|w)$/.test(m.move))return;
    if(m.rev!==(s.phase==="play"?s.batch:s.rev)){json(ws,{type:"view",view:view(s,id)});return;}
    if(act(s,p,m.move)){await this.persist(s);this.broadcast(s);}
    else json(ws,{type:"view",view:view(s,id)});
  }
  webSocketClose(ws,code,reason,wasClean){try{ws.close(code===1006?1000:code,reason)}catch{}}
  webSocketError(ws){try{ws.close(1011,"Connection error")}catch{}}
  alarm(){const run=this.queue.then(async()=>{const alarm=await this.ctx.storage.getAlarm();if(alarm&&alarm>Date.now())return;await this.ctx.storage.deleteAll();for(const ws of this.ctx.getWebSockets()){json(ws,{type:"closed"});try{ws.close(1000,"Expired")}catch{}}});this.queue=run.catch(()=>{});return run;}
}

