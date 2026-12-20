import {landing} from "/shared/landing.mjs?v=6";
import {getProfile} from "/shared/profile.mjs?v=1";
import {isRoomCode,randomRoomCode} from "/shared/room-code.mjs?v=1";
import {STOCKS,LABELS,create,player,start,act,advance,view,rps} from "./engine.mjs?v=2";
const $=s=>document.querySelector(s),root=$("#app"),profile=getProfile();
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const signed=n=>n>0?"+"+n:String(n),tone=n=>n>0?"up":n<0?"down":"muted";
const colors=["#e66b2d","#558748","#d81e3c","#3269ca"];
const stockLines=[["불개미","증권"],["존버","식품"],["떡상","테크"],["투더문","항공"]];
const names={list:"상장",wallet:"지갑 등록",fund:"주가 조작",peek:"돋보기",auditWallet:"감사 (지갑)",auditMarket:"감사 (시장)",average:"물타기",halt:"거래정지",discard:"정비 카드 버리기",tidy:"카드 정비",fallback:"카드 버리기",pass:"패스"};
let code=(new URLSearchParams(location.search).get("room")||"").toUpperCase();
if(!isRoomCode(code,false))code="";
let capacity=3,solo=false,state=null,v=null,socket=null,token,creating=false,stopped=true,attempt=0,collisions=0,retryTimer,botTimer,selected=[],lastVersion=-1,pending=false,fundChoice=null,fundHidden=false,actionType=null,actionTarget=null;
const resetFund=()=>{fundChoice=null;fundHidden=false;actionType=null;actionTarget=null;};
const freshToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
$("#rules").onclick=()=>$("#guide").showModal();
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
function home(message=""){
 stopped=true;clearTimeout(botTimer);clearTimeout(retryTimer);pending=false;v=null;lastVersion=-1;selected=[];resetFund();
 root.innerHTML=landing({title:"ANT",accent:"WARS",description:"내 주식은 몰래 띄우고, 망한 주식은 떠넘겨라!",meta:"3~5인 전략 게임 · 약 20분 · 카드 50장 (46장 사용)",art:'<img src="/shared/ant-cover.png" alt="주가 차트와 개미 픽셀 아트">',code,message});
 $("#join").onclick=()=>{$("#invite").hidden=!$("#invite").hidden;if(!$("#invite").hidden)$("#code").focus();};
 $("#create").onclick=()=>choose(false);$("#practice").onclick=()=>choose(true);
 $(".zip-actions").onsubmit=e=>{e.preventDefault();const c=$("#code").value.trim().toUpperCase();if(!isRoomCode(c,false)){$(".zip-error").textContent="영문과 숫자가 섞인 4자리 코드를 입력해 주세요.";return;}connect(c,false);};
}
function choose(practice){const d=$("#capacity-dialog");$("#capacity-form").onsubmit=e=>{e.preventDefault();capacity=Number($("#capacity").value);d.close();if(practice)practiceGame();else connect(randomRoomCode(),true);};d.showModal();}
function practiceGame(){
 solo=true;stopped=false;code="";history.replaceState(null,"",location.pathname);
 state=create(player("me",profile.nickname),capacity);state.players[0].ready=true;
 while(state.players.length<capacity)state.players.push(player("bot-"+state.players.length,"개미봇 "+state.players.length,true));
 start(state);receive(view(state,"me"));scheduleBot();
}
function scheduleBot(){
 clearTimeout(botTimer);if(!solo||stopped||!["PLAY","TIDY","TIE"].includes(state.phase))return;
 const botReady=state.phase==="TIE"?state.tieGroups[0].ids.some(id=>!state.rpsChoices[id]&&state.players.find(p=>p.id===id)?.bot):state.players[state.current].bot;
 if(botReady)botTimer=setTimeout(()=>{advance(state,0,false);receive(view(state,"me"));scheduleBot();},450);
}
function connect(c,make){
 clearTimeout(retryTimer);clearTimeout(botTimer);solo=false;stopped=false;code=c;creating=make;attempt=0;collisions=0;
 token=make?freshToken():localStorage.getItem("ant-token-"+code);if(!/^[a-f0-9]{64}$/.test(token||""))token=freshToken();
 root.innerHTML='<p class="panel">게임 서버 연결 중…</p>';open();
}
function open(){
 if(stopped)return;
 const ws=socket=new WebSocket((location.protocol==="https:"?"wss:":"ws:")+"//"+location.host+"/api/ant-wars/"+code);
 const timeout=setTimeout(()=>ws.close(),10000);
 ws.onopen=()=>ws.send(JSON.stringify({type:"hello",token,name:profile.nickname,create:creating,capacity}));
 ws.onmessage=e=>{if(ws!==socket)return;let m;try{m=JSON.parse(e.data)}catch{return;}
  if(m.type==="error"&&creating&&m.message==="방 코드가 중복됐어요. 다시 만들어 주세요."&&++collisions<=5){clearTimeout(timeout);ws.close();code=randomRoomCode();token=freshToken();attempt=0;open();return;}
  if(m.type==="error"||m.type==="closed"){stopped=true;clearTimeout(timeout);ws.close();home(m.message||"방이 종료되었어요.");return;}
  if(m.type==="left"){stopped=true;ws.close();return;}
  if(m.type!=="view")return;clearTimeout(timeout);creating=false;attempt=0;localStorage.setItem("ant-token-"+code,token);history.replaceState(null,"","?room="+code);receive(m.view);
 };
 ws.onclose=e=>{clearTimeout(timeout);if(stopped||ws!==socket)return;
  if(e.code===4001||++attempt>5){home("연결이 종료되었어요. 다시 접속해 주세요.");return;}
  pending=false;if($("#connection"))$("#connection").textContent="재연결 중…";retryTimer=setTimeout(open,Math.min(4000,500*2**(attempt-1)));
 };
}
function receive(value){if(!value)return;v=value;pending=false;if(lastVersion!==v.version){selected=[];resetFund();lastVersion=v.version;}render();}
function send(type,extra={}){
 if(solo){const ok=type==="move"?act(state,"me",extra.move):type==="rps"?rps(state,"me",extra.choice):false;if(ok){receive(view(state,"me"));scheduleBot();}return;}
 if(pending||socket?.readyState!==WebSocket.OPEN)return;pending=true;socket.send(JSON.stringify({type,version:v.version,...extra}));
}
function leave(){
 if(v&&["PLAY","TIDY","TIE"].includes(v.phase)&&!confirm("게임에서 나갈까요? 온라인 방은 초대 링크로 다시 접속할 수 있어요."))return;
 stopped=true;clearTimeout(botTimer);clearTimeout(retryTimer);
 if(!solo&&socket?.readyState===WebSocket.OPEN){socket.send(JSON.stringify({type:"leave"}));socket.close();}
 location.href=location.pathname;
}
const playerName=id=>v.players.find(p=>p.id===id)?.name||"";
function lobby(){
 const me=v.players.find(p=>p.id===v.me.id),host=v.host===me.id;
 root.innerHTML='<section class="lobby"><h1>ANT WARS</h1><section class="panel"><div class="row"><h2>초대 코드</h2><span class="badge">'+v.players.length+'/'+v.capacity+'명</span></div><div class="code">'+esc(code)+'</div><button class="full" id="copy">초대 링크 복사</button>'+v.players.map(p=>'<div class="seat row"><span class="name">'+esc(p.name)+(p.id===me.id?' (나)':'')+(p.id===v.host?' · 방장':'')+'</span><small>'+(p.ready?'준비 완료':'대기 중')+'</small>'+(host&&p.bot?'<button data-drop="'+esc(p.id)+'">빼기</button>':'')+'</div>').join("")+'<button class="primary full" id="ready">'+(me.ready?"준비 취소":"준비 완료")+'</button>'+(host?'<button class="full" id="bots">빈자리 봇 채우기</button><label for="starter">시작 플레이어 (가장 최근 주식을 산 사람)</label><select id="starter"><option value="">무작위</option>'+v.players.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select><button class="primary full" id="start" '+(v.players.length!==v.capacity||!v.players.every(p=>p.ready)?"disabled":"")+'>게임 시작</button>':'')+'<button class="full" id="leave">나가기</button><p id="connection" role="status"></p></section></section>';
 $("#copy").onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$("#copy").textContent="복사 완료";}catch{prompt("초대 링크",location.href);}};
 $("#ready").onclick=()=>send("ready");if($("#bots"))$("#bots").onclick=()=>send("bots");if($("#start"))$("#start").onclick=()=>send("start",{starter:$("#starter").value});$("#leave").onclick=leave;
 document.querySelectorAll("[data-drop]").forEach(b=>b.onclick=()=>send("drop",{id:b.dataset.drop}));
}
function listingName(id){const l=v.market.find(l=>l.id===id);return l?STOCKS[l.stock]+" · 상장 카드 "+(v.market.filter(x=>x.stock===l.stock).indexOf(l)+1):"";}
function targetLabel(m){
 if(m.type==="wallet")return playerName(m.target)+" 지갑";
 if(["fund","average","auditMarket","halt"].includes(m.type))return listingName(m.target)+(m.type==="fund"?" · "+(m.side==="up"?"상승":"하락")+" · "+(m.hidden?"비공개":"공개"):"");
 if(["peek","auditWallet"].includes(m.type)){
  for(const p of v.players){const i=p.wallet.findIndex(c=>c.id===m.target);if(i>=0)return p.name+" 지갑 "+(i+1)+"번";}
  for(const l of v.market)for(const side of ["up","down"]){const i=l[side].findIndex(c=>c.id===m.target);if(i>=0)return listingName(l.id)+" · "+(side==="up"?"상승":"하락")+" "+(i+1)+"번";}
 }
 return names[m.type];
}
function stockFace(stock){
 return '<span class="stock-band" style="--stock:'+colors[stock]+'">'+LABELS[stock]+'</span><strong class="stock-name">'+stockLines[stock].map(line=>"<span>"+line+"</span>").join("")+'</strong>';
}
function card(c){
 const sel=selected.includes(c.id),tidying=v.phase==="TIDY";
 const discardable=!tidying||sel||v.moves.some(m=>m.type==="discard"&&m.cards.includes(c.id)&&selected.every(id=>m.cards.includes(id)));
 const active=v.current===v.me.id&&["PLAY","TIDY"].includes(v.phase)&&!pending&&discardable;
 let inside="",cl="",label="";
 if(c.kind==="stock"){cl="stock";inside=stockFace(c.stock);label=STOCKS[c.stock]+" 종목 카드";}
 if(c.kind==="fund"){cl="fund";inside='<span class="rise">▲ +'+c.value+'</span><strong class="fund-number">'+c.value+'</strong><span class="fall">▼ −'+c.value+'</span>';label="자금 "+c.value;}
 if(c.kind==="peek"||c.kind==="audit"){cl="special";const peek=c.kind==="peek";label=peek?"돋보기":"감사";inside='<span class="special-symbol '+(peek?"magnifier":"audit-symbol")+'" aria-hidden="true"></span><strong>'+label+'</strong><small>'+(peek?"비공개 확인":"상장폐지")+'</small>';}
 if(c.kind==="halt"){cl="special halt-card";label="거래정지";inside='<span class="halt-symbol" aria-hidden="true">Ⅱ</span><strong>거래정지</strong><small>자금 · 감사 금지</small>';}
 return '<button class="card '+cl+(sel?" selected":"")+(!discardable?" not-discardable":"")+'" data-card="'+esc(c.id)+'" aria-label="'+esc(label)+'" aria-pressed="'+sel+'" '+(!active?"disabled":"")+'>'+inside+'</button>';
}
function actionAttrs(id,moves){return ' type="button" data-action-target="'+esc(id)+'" aria-pressed="'+(actionTarget===id)+'" '+(pending||!moves.some(m=>m.target===id)?'disabled':'');}
function fund(c,side,i,picker=null){
 const up=side==="up",symbol=up?"▲ +":"▼ −",hidden=c.hidden&&c.value===undefined,known=hidden&&c.known!==undefined;
 const value=hidden?(known?'? <span class="private-value">'+c.known+'</span>':'?'):c.value;
 const pick=picker?.action==="peek"&&c.hidden,tag=pick?"button":"div";
 return '<'+tag+' class="fund-tab '+side+(hidden?" concealed":"")+(pick?" action-fund-target":"")+'"'+(pick?actionAttrs(c.id,picker.moves)+' aria-label="'+esc((side==="up"?"상승":"하락")+" 비공개 자금 "+(i+1)+"번")+'"':"")+' title="'+(hidden?(known?"비공개 자금 · 나만 확인":"비공개 자금"):"공개 자금")+'"><span class="fund-tab-index">'+(i+1)+'</span><b>'+symbol+value+'</b>'+(hidden?'<span class="hidden-mark" aria-label="비공개">▧</span>':'')+'</'+tag+'>';
}
function listing(l,n,picker=null){
 const choose=side=>{if(!picker||picker.action||picker.average&&side==="down")return "";const allowed=picker.moves.some(m=>m.target===l.id&&m.side===side&&(picker.average||!!m.hidden===fundHidden));const active=fundChoice?.target===l.id&&fundChoice?.side===side;return '<button type="button" class="fund-direction '+side+(active?" chosen":"")+'" data-fund-target="'+esc(l.id)+'" data-fund-side="'+side+'" aria-pressed="'+active+'" '+(!allowed||pending?"disabled":"")+'>'+(side==="up"?(picker.average?"▲ 물타기":"▲ 상승"):"▼ 하락")+'</button>';};
 const pick=picker?.action==="auditMarket"||picker?.action==="halt",tag=pick?"button":"div";
 return '<div class="listing"><div class="listing-label"><span>상장 카드 '+(n+1)+'</span><strong class="'+tone(l.price)+'">'+signed(l.price)+'</strong></div><div class="card-stack">'+choose("up")+'<div class="fund-pile rise-pile">'+l.up.map((c,i)=>fund(c,"up",i,picker)).join("")+'</div><'+tag+' class="stock-face market-face'+(l.halted?' is-halted':'')+(pick?' action-stock-target':'')+'"'+(pick?actionAttrs(l.id,picker.moves)+' aria-label="'+esc(listingName(l.id))+'"':'')+'>'+stockFace(l.stock)+(l.halted?'<span class="halt-badge">거래정지</span>':'')+'</'+tag+'><div class="fund-pile fall-pile">'+l.down.map((c,i)=>fund(c,"down",i,picker)).join("")+'</div>'+choose("down")+'</div></div>';
}
function marketContent(picker=null){
 return '<div class="market">'+STOCKS.map((name,i)=>{const ls=v.market.filter(l=>l.stock===i),count=ls.length,upSlots=Math.max(0,...ls.map(l=>l.up.length));if(picker&&!count)return "";return '<div class="stock-group" data-listings="'+count+'" style="--listing-count:'+Math.max(1,count)+';--up-slots:'+upSlots+'"><div class="stock-title"><strong>'+name+'</strong><span class="price '+tone(v.values[i])+'">총 '+signed(v.values[i])+'</span></div><small class="listed-count">'+count+'/3 상장</small>'+(count?'<div class="listing-list">'+ls.map((l,n)=>listing(l,n,picker)).join("")+'</div>':'<div class="empty-listing">미상장</div>')+'</div>';}).join("")+'</div>';
}
function market(){
 return '<section class="panel market-panel"><div class="row market-heading"><h2>공유홀 · 주식 시장</h2><small>'+(["TIE","END"].includes(v.phase)?"최종 주가":"공개 카드 기준 주가")+'</small></div>'+marketContent()+'</section>';
}
function walletFace(c,i){
 const known=c.stock!==undefined||c.known!==undefined,stock=c.stock??c.known;
 if(known)return '<div class="wallet-item"><div class="stock-face wallet-face">'+stockFace(stock)+'</div><small>'+(c.stock!==undefined?"공개":"나만 확인")+' · '+(i+1)+'번</small></div>';
 return '<div class="wallet-item"><div class="card-back" aria-label="비공개 종목 '+(i+1)+'번"><span class="back-emblem" aria-hidden="true">◆</span><strong>ANT<br>WARS</strong></div><small>'+ (i+1) +'번</small></div>';
}
function wallets(){return '<section class="panel"><div class="row"><h2>플레이어 지갑</h2><small>'+ (["TIE","END"].includes(v.phase)?"종목 공개":"종목은 비공개")+'</small></div><div class="wallets">'+v.players.map(p=>'<div class="seat '+(p.id===v.current&&["PLAY","TIDY"].includes(v.phase)?"current":"")+'"><div class="row"><span class="name">'+esc(p.name)+(p.id===v.me.id?" (나)":"")+'</span>'+(p.id===v.current&&["PLAY","TIDY"].includes(v.phase)?'<span class="badge">차례</span>':'')+'</div><small>손패 '+p.handCount+' · 지갑 '+p.wallet.length+'</small><div class="wallet-meta"><span class="coin">● '+p.listingBonus+'점</span>'+(p.id===v.last?'<span class="last-seat">마지막 −1점</span>':'')+(p.hasHalt?'<span class="halt-tag">거래정지 보유</span>':'')+'</div><div class="wallet">'+p.wallet.map(walletFace).join("")+'</div></div>').join("")+'</div></section>';}
const rpsLabels={rock:"✊ 바위",paper:"✋ 보",scissors:"✌️ 가위"};
function rpsLast(){const last=v.rpsLast;return last?'<p class="rps-last">'+last.choices.map(c=>esc(playerName(c.id))+" "+rpsLabels[c.choice]).join(" · ")+'<br>'+ (last.winners.length?"승리: "+last.winners.map(id=>esc(playerName(id))).join(", "):"무승부 · 다시 선택")+'</p>':"";}
function tiePanel(){
 if(v.phase!=="TIE")return "";
 const t=v.tie,mine=t.ids.includes(v.me.id);
 return '<section class="panel rps-panel"><h2>동점 · 가위바위보</h2><p class="muted">'+t.round+'번째 승부</p>'+rpsLast()+'<div class="rps-players">'+t.ids.map(id=>'<span class="badge">'+esc(playerName(id))+' · '+(t.submitted.includes(id)?"선택 완료":"대기")+'</span>').join("")+'</div>'+(mine&&!t.myChoice?'<div class="rps-buttons">'+Object.entries(rpsLabels).map(([k,label])=>'<button class="primary" data-rps="'+k+'" '+(pending?"disabled":"")+'>'+label+'</button>').join("")+'</div>':mine?'<p class="status">내 선택: '+rpsLabels[t.myChoice]+' · 동시 공개 대기</p>':'<p class="status">동점자의 승부를 기다리는 중…</p>')+'</section>';
}
function results(){return '<section class="panel"><h2>'+(v.phase==="TIE"?"점수 · 순위 결정 중":"최종 순위")+'</h2><div class="result">'+v.score.ranked.map(p=>'<div class="seat"><div class="row"><span class="rank">'+p.rank+'위 · '+esc(p.name)+'</span><strong class="'+tone(p.points)+'">'+signed(p.points)+'점</strong></div><small>주식 '+signed(p.stockPoints)+' · 첫 상장 +'+p.bonus+' · 마지막 −'+p.penalty+'</small><br><small>종목 '+p.kinds+'종 · 지갑 '+p.walletCount+'장</small><div class="wallet">'+p.wallet.map(c=>'<div class="wallet-item"><div class="stock-face wallet-face">'+stockFace(c.stock)+'</div><strong class="'+tone(c.price)+'">'+signed(c.price)+'점</strong></div>').join("")+'</div></div>').join("")+'</div>'+(v.phase==="END"?rpsLast()+'<button id="new" class="primary full">처음으로</button>':'')+'</section>';}
function render(){
 if(v.phase==="LOBBY"){lobby();return;}
 const end=["TIE","END"].includes(v.phase),mine=v.current===v.me.id&&!end,latest=v.log.at(-1);
 root.innerHTML='<div class="gamebar row"><div><b>ANT WARS</b><div class="section-label">'+(solo?"연습 모드":esc(code))+' · '+v.turn+'턴 · 더미 '+v.deckCount+'장</div></div><div><span class="status" id="timer"></span> <button id="leave">나가기</button></div></div>'+(end?tiePanel()+results():'<div class="panel row"><span class="status">'+(mine?"내 차례입니다":esc(playerName(v.current))+" 차례")+'</span><small>'+(v.finishing?"마감 임박!":v.phase==="TIDY"?"버릴 카드 "+v.tidyCount+"장 선택":"행동은 한 번")+'</small></div>')+(latest&&!end?'<div class="recent-action">'+esc(latest.player)+' · '+esc(latest.message)+'</div>':'')+market()+wallets()+(!end?'<section class="panel"><div class="row"><h2>내 손패</h2><small>'+v.me.hand.length+'장</small></div><div class="hand">'+v.me.hand.map(card).join("")+'</div>'+(v.me.halt?'<div class="held-halt"><small>공개 보유 카드 · 손패 제외</small>'+card(v.me.halt)+'</div>':'')+'<div id="actions"></div></section>':'')+'<div class="row"><button id="peeks">돋보기 기록 ('+v.me.notes.length+')</button><button id="logs">시장 기록</button></div><p id="connection" role="status"></p>';
 $("#leave").onclick=leave;if($("#new"))$("#new").onclick=()=>location.href=location.pathname;
 $("#peeks").onclick=()=>{$("#note-list").innerHTML=v.me.notes.map(n=>'<div class="logline">'+n.turn+'턴 · '+esc(n.label)+'<br><b>'+(n.kind==="stock"?STOCKS[n.stock]:n.value)+'</b></div>').join("")||'<p>확인한 카드가 없습니다.</p>';$("#notes").showModal();};
 $("#logs").onclick=()=>{$("#history-list").innerHTML=[...v.log].reverse().map(l=>'<div class="logline">'+l.turn+'턴 · '+esc(l.player)+'<br>'+esc(l.message)+'</div>').join("")||'<p>아직 기록이 없습니다.</p>';$("#history").showModal();};
 document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>{if(pending)return;const id=b.dataset.card;selected=selected.includes(id)?selected.filter(x=>x!==id):selected.length<2?[...selected,id]:[id];resetFund();
  render();});
 document.querySelectorAll("[data-rps]").forEach(b=>b.onclick=()=>{if(pending)return;send("rps",{choice:b.dataset.rps});if(!solo)render();});
 if($("#actions"))renderActions(mine);
 updateTimer();
}
function renderActions(mine){
 if(!mine){$("#actions").innerHTML='<small>다른 플레이어의 행동을 기다리는 중…</small>';return;}
 if(v.phase==="TIDY"){
  const n=v.tidyCount,discard=selected.length===n?v.moves.find(m=>m.type==="discard"&&m.cards.length===n&&m.cards.every(c=>selected.includes(c))):null;
  $("#actions").innerHTML='<div class="actions"><p class="status">'+(pending?"선택한 카드를 버리는 중…":"버릴 카드 "+selected.length+"/"+n+"장 선택")+'</p><button type="button" id="discard" class="primary" '+(!discard||pending?"disabled":"")+'>'+n+'장 버리기</button></div>';
  $("#discard").onclick=()=>{if(!discard||pending)return;send("move",{move:discard});if(!solo)render();};return;
 }
 const pass=v.moves.find(m=>m.type==="pass");if(pass){$("#actions").innerHTML='<button id="pass" class="primary full">차례 넘기기</button>';$("#pass").onclick=()=>send("move",{move:pass});return;}
 const sameCards=m=>m.cards.length===selected.length&&m.cards.every(id=>selected.includes(id));
 const moves=v.moves.filter(sameCards).filter(m=>m.cards.length>0||m.type==="pass");
 const tidy=v.moves.find(m=>m.type==="tidy");
 if(selected.length&&selected.every(id=>v.me.hand.some(c=>c.id===id&&c.kind==="fund"))){renderFundPicker(moves,tidy);return;}
 renderActionPicker(moves,tidy);
}
function actionWallets(moves,register){
 return '<div class="action-wallets">'+v.players.map(p=>{
   const label=esc(p.name)+(p.id===v.me.id?" (나)":"");
   if(register)return '<button class="action-wallet-player"'+actionAttrs(p.id,moves)+'><strong>'+label+'</strong><small>지갑 '+p.wallet.length+'장</small></button>';
   if(!p.wallet.length)return "";
   return '<div class="action-wallet-group"><strong>'+label+'</strong><div class="wallet">'+p.wallet.map((c,i)=>'<button class="action-wallet-card"'+actionAttrs(c.id,moves)+' aria-label="'+esc(p.name+" 지갑 "+(i+1)+"번")+'">'+walletFace(c,i)+'</button>').join("")+'</div></div>';
 }).join("")+'</div>';
}
function renderActionPicker(moves,tidy){
 const types=[...new Set(moves.map(m=>m.type))],two=v.moves.some(m=>m.cards.length===2&&selected.every(id=>m.cards.includes(id)));
 if(!types.includes(actionType)){actionType=types.length===1?types[0]:null;actionTarget=null;}
 const options=moves.filter(m=>m.type===actionType),direct=options.find(m=>m.target==null),chosen=direct||options.find(m=>m.target===actionTarget);
 let targets="";
 if(actionType==="wallet")targets='<h3>등록할 지갑 선택</h3>'+actionWallets(options,true);
 if(actionType==="auditWallet"||actionType==="peek"){
   const walletMoves=options.filter(m=>v.players.some(p=>p.wallet.some(c=>c.id===m.target)));
   if(walletMoves.length)targets+='<h3>'+ (actionType==="peek"?"확인할 지갑 카드":"제거할 지갑 카드")+'</h3>'+actionWallets(walletMoves,false);
   if(actionType==="peek"&&options.some(m=>!walletMoves.includes(m)))targets+='<h3>확인할 비공개 자금</h3>'+marketContent({action:actionType,moves:options});
 }
 if(actionType==="auditMarket"||actionType==="halt")targets='<h3>'+ (actionType==="halt"?"거래정지할 상장 카드":"제거할 상장 카드")+'</h3>'+marketContent({action:actionType,moves:options});
 const summary=chosen?names[chosen.type]+(targetLabel(chosen)!==names[chosen.type]?" · "+targetLabel(chosen):""):actionType?"카드를 선택하세요.":"행동을 선택하세요.";
 $("#actions").innerHTML='<div class="actions action-picker"><small>'+(selected.length?selected.length+"장 선택"+(two&&selected.length===1?" · 두 번째 카드도 선택 가능":""):"손패를 탭해 행동을 선택하세요.")+'</small>'+
 (types.length?'<div class="action-types" role="group" aria-label="행동 선택">'+types.map(type=>'<button type="button" data-action-type="'+type+'" aria-pressed="'+(actionType===type)+'" '+(pending?"disabled":"")+'>'+esc(names[type])+'</button>').join("")+'</div>'+targets+
 '<div class="fund-submit"><p class="fund-selection" role="status">'+esc(summary)+'</p><button type="button" id="confirm-action" class="primary" '+(!chosen||pending?"disabled":"")+'>'+(chosen?esc(names[chosen.type])+" 확정":"행동 확정")+'</button></div>':selected.length?'<p class="action-error">선택한 카드로 가능한 행동이 없습니다.</p>':'')+(tidy?'<button id="tidy">카드 정비 · '+Math.min(2,v.deckCount)+'장 뽑기</button>':'')+'</div>';
 document.querySelectorAll("[data-action-type]").forEach(b=>b.onclick=()=>{if(pending||!types.includes(b.dataset.actionType))return;actionType=b.dataset.actionType;actionTarget=null;renderActionPicker(moves,tidy);});
 document.querySelectorAll("[data-action-target]").forEach(b=>b.onclick=()=>{if(pending||!options.some(m=>m.target===b.dataset.actionTarget))return;actionTarget=b.dataset.actionTarget;renderActionPicker(moves,tidy);});
 if($("#confirm-action"))$("#confirm-action").onclick=()=>{if(!chosen||pending)return;send("move",{move:chosen});if(!solo)renderActionPicker(moves,tidy);};
 if($("#tidy"))$("#tidy").onclick=()=>send("move",{move:tidy});
}
function renderFundPicker(moves,tidy){
 const average=selected.length===2,valid=moves.filter(m=>m.type===(average?"average":"fund"));
 const find=(choice,hidden)=>valid.find(m=>m.target===choice?.target&&m.side===choice?.side&&(average||!!m.hidden===hidden));
 const selectedMove=find(fundChoice,fundHidden),canHide=valid.some(m=>m.hidden&&(!fundChoice||(m.target===fundChoice.target&&m.side===fundChoice.side)));
 const values=selected.map(id=>v.me.hand.find(c=>c.id===id).value),canAverage=!average&&v.moves.some(m=>m.type==="average"&&m.cards.includes(selected[0]));
 const summary=selectedMove?listingName(selectedMove.target)+" · "+(average?"물타기":selectedMove.side==="up"?"상승":"하락")+" · "+(average||!fundHidden?"공개":"비공개"):"상장 카드의 방향을 선택하세요.";
 $("#actions").innerHTML='<div class="actions fund-picker"><div class="row"><h3>'+(average?"물타기":"자금 제출")+'</h3><span class="fund-pick-value">자금 '+values.join(" + ")+'</span></div>'+(!average?'<p class="muted">공개 여부를 선택하고 상장 카드의 상승 또는 하락을 누르세요.</p><div class="fund-visibility" role="group" aria-label="자금 공개 여부"><button type="button" data-visibility="public" aria-pressed="'+!fundHidden+'" '+(pending?"disabled":"")+'>공개</button><button type="button" data-visibility="hidden" aria-pressed="'+fundHidden+'" '+(!canHide||pending?"disabled":"")+'>▧ 비공개</button></div>'+(!canHide&&fundChoice?'<small>선택한 방향에는 이미 비공개 자금이 있습니다.</small>':'')+(canAverage?'<small>자금 카드를 한 장 더 선택하면 물타기도 가능합니다.</small>':''):'<p class="muted">하락 카드가 상승 카드보다 2장 이상 많은 종목에 공개 배치합니다.</p>')+
 (v.market.length?marketContent({average,moves:valid}):'<p class="empty-listing">현재 상장된 카드가 없습니다.</p>')+(!valid.length?'<p class="action-error">'+(average?"두 장을 물타기할 수 있는 상장 카드가 없습니다.":"현재 자금을 제출할 수 있는 상장 카드가 없습니다.")+'</p>':'')+
 '<div class="fund-submit"><p class="fund-selection" role="status">'+esc(summary)+'</p><button type="button" id="confirm-fund" class="primary" '+(!selectedMove||pending?"disabled":"")+'>'+(average?"물타기 확정":"자금 제출")+'</button></div>'+(tidy?'<button id="tidy">카드 정비 · '+Math.min(2,v.deckCount)+'장 뽑기</button>':'')+'</div>';
 document.querySelectorAll("[data-fund-target]").forEach(b=>b.onclick=()=>{if(pending)return;const choice={target:b.dataset.fundTarget,side:b.dataset.fundSide};if(!find(choice,fundHidden))return;fundChoice=choice;renderFundPicker(moves,tidy);});
 document.querySelectorAll("[data-visibility]").forEach(b=>b.onclick=()=>{if(pending)return;const hidden=b.dataset.visibility==="hidden";if(hidden&&!canHide)return;fundHidden=hidden;renderFundPicker(moves,tidy);});
 $("#confirm-fund").onclick=()=>{if(!selectedMove||pending)return;send("move",{move:selectedMove});if(!solo)renderFundPicker(moves,tidy);};
 if($("#tidy"))$("#tidy").onclick=()=>send("move",{move:tidy});
}
function updateTimer(){const el=$("#timer");if(el&&v&&["PLAY","TIDY","TIE"].includes(v.phase))el.textContent=solo?"":Math.max(0,Math.ceil((v.deadline-Date.now())/1000))+"초";}
setInterval(updateTimer,500);
if(!profile)location.replace("/?next="+encodeURIComponent(location.pathname+location.search));else if(code)connect(code,false);else home();



