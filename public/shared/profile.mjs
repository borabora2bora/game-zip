// One guest nickname shared by all games on the game.zip origin.
const KEY = "gamezip.profile.v1";
export function normalizeNickname(value) {
  return typeof value === "string" ? value.trim().normalize("NFC") : "";
}
export function validNickname(value) {
  const n=normalizeNickname(value);
  return n.length>=1 && n.length<=12 && !/[\u0000-\u001f\u007f-\u009f]/u.test(n);
}
export function getProfile() {
  try {
    const p=JSON.parse(localStorage.getItem(KEY)||"null");
    if(validNickname(p?.nickname))return {nickname:normalizeNickname(p.nickname)};
  } catch {}
  return null;
}
export function setNickname(value) {
  const nickname=normalizeNickname(value);
  if(!validNickname(nickname))throw new Error("닉네임은 1~12자로 입력해 주세요.");
  localStorage.setItem(KEY,JSON.stringify({nickname}));
  return {nickname};
}
