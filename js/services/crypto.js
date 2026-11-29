const E = new TextEncoder(), D = new TextDecoder();
let pass = null;
const keys = new Map();

export const b64 = u => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0));
export const rnd = () => b64(crypto.getRandomValues(new Uint8Array(16)));
export const encode = text => E.encode(text);
export const decode = bytes => D.decode(bytes);

export function setPassphrase(p) { pass = p; keys.clear(); }
export const getPassphrase = () => pass;

async function keyFor(salt) {
  if (!keys.has(salt)) {
    const base = await crypto.subtle.importKey("raw", E.encode(pass), "PBKDF2", false, ["deriveKey"]);
    keys.set(salt, await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: unb64(salt), iterations: 200000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    ));
  }
  return keys.get(salt);
}

export async function seal(text, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(salt), E.encode(text)));
  return { salt, iv: b64(iv), data: b64(data) };
}

export async function open(e) {
  try {
    const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, await keyFor(e.salt), unb64(e.data));
    return D.decode(dec);
  } catch {
    throw new Error("Wrong passphrase or damaged encrypted data");
  }
}
