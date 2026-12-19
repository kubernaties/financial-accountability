/**
 * Client-Side Cryptography Service (Web Crypto API)
 * Provides PBKDF2-SHA256 key derivation (200,000 iterations) and AES-256-GCM
 * authenticated encryption for sealing GitHub tokens and synced ledger snapshots.
 */
const E = new TextEncoder(), D = new TextDecoder();
let pass = null;
const keys = new Map();

/** Encode a Uint8Array into a Base64 string safely in 32KB chunks. */
export const b64 = u => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Decode a Base64 string (ignoring whitespace) into a Uint8Array. */
export const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0));

/** Generate a cryptographically random 128-bit Base64 salt. */
export const rnd = () => b64(crypto.getRandomValues(new Uint8Array(16)));

/** UTF-8 string <-> Uint8Array helpers. */
export const encode = text => E.encode(text);
export const decode = bytes => D.decode(bytes);

/** Store active session passphrase in memory and reset derived key cache. */
export function setPassphrase(p) { pass = p; keys.clear(); }
export const getPassphrase = () => pass;

/** Derive (and memoize per salt) an AES-GCM-256 CryptoKey from the active passphrase. */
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

/** Encrypt plaintext string with AES-256-GCM using a fresh 96-bit IV. */
export async function seal(text, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(salt), E.encode(text)));
  return { salt, iv: b64(iv), data: b64(data) };
}

/** Decrypt an AES-256-GCM envelope ({ salt, iv, data }) back into plaintext. */
export async function open(e) {
  try {
    const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, await keyFor(e.salt), unb64(e.data));
    return D.decode(dec);
  } catch {
    throw new Error("Wrong passphrase or corrupted encrypted data");
  }
}
