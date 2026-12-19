import {randomRoomCode} from "/shared/room-code.mjs?v=1";
export async function connect(code,profile,show,error){
  const creating=!code;
  if(creating)code=randomRoomCode();
  const newToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
  let token=creating?newToken():localStorage.getItem("odd-cloud-token-"+code);
  if(!token||!/^[0-9a-f]{64}$/.test(token))token=newToken();
  let collisions=0;
  let socket,rev,ready=false,stopped=false,attempts=0,timer,deadline,leaveDone;
  let resolveFirst,rejectFirst;
  const first=new Promise((resolve,reject)=>{resolveFirst=resolve;rejectFirst=reject;});
  const session={
    send(move){if(socket?.readyState===WebSocket.OPEN&&ready)socket.send(JSON.stringify({type:"move",move,rev}));},
    async close(){stopped=true;clearTimeout(timer);clearTimeout(deadline);
      if(socket?.readyState===WebSocket.OPEN){await new Promise(resolve=>{leaveDone=resolve;socket.send(JSON.stringify({type:"leave"}));setTimeout(resolve,1500);});}
      socket?.close();
    }
  };
  function stop(message){stopped=true;clearTimeout(timer);clearTimeout(deadline);socket?.close();const e=Error(message);if(!ready)rejectFirst(e);else error(e);}
  function open(){
    if(stopped)return;
    const ws=socket=new WebSocket((location.protocol==="https:"?"wss:":"ws:")+"//"+location.host+"/api/odd-fish/"+code);
    deadline=setTimeout(()=>ws.close(),10000);
    ws.onopen=()=>ws.send(JSON.stringify({type:"hello",token,name:profile.name,birth:profile.birth,create:creating&&!ready}));
    ws.onmessage=e=>{
      if(ws!==socket)return;
      let m;try{m=JSON.parse(e.data)}catch{return;}
      if(m.type==="left"){leaveDone?.();return;}
      if(m.type==="error"&&creating&&!ready&&m.message==="방 코드가 중복됐어요. 다시 만들어 주세요."&&++collisions<=5){clearTimeout(deadline);ws.close();code=randomRoomCode();token=newToken();attempts=0;open();return;}
      if(m.type==="error"||m.type==="closed"){stop(m.message||"방이 종료되었어요.");return;}
      if(m.type!=="view")return;
      clearTimeout(deadline);attempts=0;
      const v=m.view;rev=v.phase==="play"?v.batch:v.rev;
      if(!ready){localStorage.setItem("odd-cloud-token-"+code,token);ready=true;resolveFirst(session);queueMicrotask(()=>{if(!stopped)show(v,code);});}
      else if(!stopped)show(v,code);
    };
    ws.onclose=e=>{
      if(ws!==socket)return;clearTimeout(deadline);
      leaveDone?.();if(stopped)return;
      if(e.code===4001){stop("다른 탭에서 같은 방에 접속했어요.");return;}
      if(++attempts>4){stop("게임 서버에 연결할 수 없어요. 다시 접속해 주세요.");return;}
      timer=setTimeout(open,Math.min(500*2**(attempts-1),4000));
    };
    ws.onerror=()=>{};
  }
  open();return first;
}
