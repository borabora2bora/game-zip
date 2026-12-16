import {getProfile,setNickname} from "/shared/profile.mjs?v=1";
const $=s=>document.querySelector(s);
const dialog=$("#profile-dialog"), input=$("#profile-name"), button=$("#profile-button"), form=$("#profile-form"), err=$("#profile-error");
let destination=null;
function refresh(){
  const p=getProfile();
  $("#profile-label").textContent=p?p.nickname:"닉네임 설정";
  button.setAttribute("aria-label",p?"닉네임 변경: "+p.nickname:"닉네임 설정");
}
function open(target=null){
  destination=target;input.value=getProfile()?.nickname||"";err.textContent="";
  if(!dialog.open)dialog.showModal();input.focus();
}
button.addEventListener("click",()=>open());
$("#profile-cancel").addEventListener("click",()=>dialog.close());
dialog.addEventListener("close",()=>{destination=null;});
form.addEventListener("submit",e=>{
  e.preventDefault();
  try{setNickname(input.value);}catch(e){err.textContent=e.message||"저장할 수 없어요.";return;}
  const target=destination;refresh();dialog.close();if(target)location.assign(target);
});
document.querySelectorAll("a[href^='/games/']").forEach(a=>a.addEventListener("click",e=>{
  if(!getProfile()){e.preventDefault();open(a.href);}
}));
window.addEventListener("pageshow",refresh);
window.addEventListener("storage",refresh);
refresh();
if(!getProfile()||new URLSearchParams(location.search).has("profile"))open();
