import {getProfile,setNickname} from "/shared/profile.mjs?v=1";
const $=s=>document.querySelector(s);
const dialog=$("#profile-dialog"), input=$("#profile-name"), button=$("#profile-button"), form=$("#profile-form"), err=$("#profile-error");
const shell=$("#portal-content"), cancel=$("#profile-cancel");
let destination=null;
const requested=new URLSearchParams(location.search).get("next");
let next=null;
if(requested && requested.startsWith("/games/")){
  try {const u=new URL(requested,location.origin);if(u.origin===location.origin&&u.pathname.startsWith("/games/"))next=u.pathname+u.search+u.hash;}catch{}
}
function refresh(){
  const p=getProfile();
  shell.hidden=!p; shell.inert=!p; cancel.hidden=!p;
  $("#profile-label").textContent=p?p.nickname:"닉네임 설정";
  button.setAttribute("aria-label",p?"닉네임 변경: "+p.nickname:"닉네임 설정");
}
function open(target=null){
  destination=target;input.value=getProfile()?.nickname||"";err.textContent="";
  if(!dialog.open)dialog.showModal();input.focus();
}
button.addEventListener("click",()=>open());
cancel.addEventListener("click",()=>{if(getProfile())dialog.close();});
dialog.addEventListener("cancel",e=>{if(!getProfile())e.preventDefault();});
dialog.addEventListener("close",()=>{destination=null;if(!getProfile())open();});
form.addEventListener("submit",e=>{
  e.preventDefault();
  try{setNickname(input.value);}catch(e){err.textContent=e.message||"저장할 수 없어요.";return;}
  const target=destination;refresh();dialog.close();if(target)location.assign(target);
});
document.querySelectorAll("a[href^='/games/']").forEach(a=>a.addEventListener("click",e=>{
  if(!getProfile()){e.preventDefault();open(a.href);}
}));
function sync(){refresh();if(!getProfile()&&!dialog.open)open();}
window.addEventListener("pageshow",sync);
window.addEventListener("storage",sync);
refresh();
if(!getProfile())open(next);
else if(next)location.replace(next);
else if(new URLSearchParams(location.search).has("profile"))open();
