// Invitation codes use unambiguous letters and digits, with at least one of each.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const NEW_CODE = /^(?=.*[A-HJ-NP-Z])(?=.*[2-9])[A-HJ-NP-Z2-9]{4}$/;
const LEGACY_CODE = /^[A-HJ-NP-Z2-9]{7}$/;
export function isRoomCode(code, allowLegacy = true) {
  return typeof code === "string" && (NEW_CODE.test(code) || (allowLegacy && LEGACY_CODE.test(code)));
}
export function randomRoomCode() {
  let code;
  do {
    code = Array.from(crypto.getRandomValues(new Uint8Array(4)), b => ALPHABET[b % ALPHABET.length]).join("");
  } while (!isRoomCode(code, false));
  return code;
}
