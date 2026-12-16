import {getProfile} from "./profile.mjs?v=1";
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const glyphs={
A:["01110","11011","11011","11111","11011","11011","11011"],
D:["11110","11011","11011","11011","11011","11011","11110"],
F:["11111","11000","11000","11110","11000","11000","11000"],
G:["01111","11000","11000","11011","11011","11011","01111"],
H:["11011","11011","11011","11111","11011","11011","11011"],
I:["11111","00100","00100","00100","00100","00100","11111"],
N:["11011","11111","11111","11111","11011","11011","11011"],
O:["01110","11011","11011","11011","11011","11011","01110"],
P:["11110","11011","11011","11110","11000","11000","11000"],
S:["01111","11000","11000","01110","00011","00011","11110"],
T:["11111","01110","01110","01110","01110","01110","01110"]
};
function pixelTitle(title,accent){
const width=title.length*6-1, width2=accent.length*6-1;
const line=(word,y)=>{const start=(Math.max(width,width2)- (word.length*6-1))/2;let d="";[...word].forEach((letter,i)=>{(glyphs[letter]||[]).forEach((row,j)=>{[...row].forEach((on,k)=>{if(on==="1")d+="M"+(start+i*6+k+3)+" "+(y+j)+"h1v1h-1z";});});});return d;};
const a=line(title,3),b=line(accent,13);
return '<svg class="zip-title-art" viewBox="0 0 '+(Math.max(width,width2)+6)+' 24" aria-hidden="true"><g stroke-linejoin="miter" stroke="var(--zip-dark)" stroke-width="2.7" paint-order="stroke"><path d="'+a+'" fill="var(--zip-cream)"/><path d="'+b+'" fill="var(--zip-light)"/></g><path d="'+a+'" fill="var(--zip-cream)"/><path d="'+b+'" fill="var(--zip-light)"/></svg>';
}
const icons={
create:'<path d="M3 3h18v18H3zM12 7v10M7 12h10"/>',
join:'<path d="M13 3h7v18h-7M3 12h12M10 7l5 5-5 5"/>',
practice:'<path d="M7 6h10c3 0 5 8 5 10s-2 3-4 1l-3-3H9l-3 3c-2 2-4 1-4-1s2-10 5-10zM8 9v6M5 12h6M16 10h1M19 12h1"/>',
guide:'<path d="M12 5c-3-3-6-3-10-2v16c4-1 7-1 10 2 3-3 6-3 10-2V3c-4-1-7-1-10 2zm0 0v16"/>',
player:'<path d="M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21v-4c0-5 16-5 16 0v4z" fill="currentColor" stroke="none"/>'
};
const icon=k=>'<svg class="zip-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>';
export function landing({title,accent,description,meta,art,code="",message=""}){
const profile=getProfile();
return '<section class="zip-landing"><div class="zip-hero"><h1 aria-label="'+escape(title+" "+accent)+'">'+pixelTitle(title,accent)+'</h1><p class="zip-tagline">✧ '+escape(description)+' ✧</p><div class="zip-art">'+art+'</div><p class="zip-meta">'+escape(meta)+'</p></div><div class="zip-player">'+icon("player")+'<span>플레이어: <strong>'+escape(profile?.nickname||"")+'</strong></span><a href="/?profile=1" aria-label="홈페이지에서 닉네임 변경">✎</a></div><form class="zip-actions"><p class="zip-error" role="alert">'+escape(message)+'</p><button type="button" class="zip-create" id="create">'+icon("create")+' 방 만들기</button><button type="button" class="zip-join" id="join">'+icon("join")+' 방 참가</button><div class="zip-invite" id="invite" '+(code?'':'hidden')+'><label for="code">초대 코드</label><input id="code" maxlength="7" placeholder="7자리 코드" value="'+escape(code)+'" autocapitalize="characters" autocomplete="off"><button type="submit" id="go">방 참가하기 →</button></div><button type="button" class="zip-practice" id="practice">'+icon("practice")+' 혼자 연습하기</button><button type="button" class="zip-guide" id="landing-rules">'+icon("guide")+' 게임 방법 보기 ›</button></form></section>';
}
