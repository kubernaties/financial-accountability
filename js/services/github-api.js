/**
 * Low-Level GitHub Contents REST API Wrapper
 * Handles authenticated GET/PUT file operations against `api.github.com`,
 * including large-blob fallback (>1MB files) and optimistic SHA conflict detection (HTTP 409/422).
 */
import { b64, decode, encode, unb64 } from "./crypto.js";

let ctx = () => ({ repo: "", branch: "main", token: null });
export const configure = fn => { ctx = fn; };

export const gh = (p, o = {}) => {
  const { repo, token } = ctx();
  return fetch(`https://api.github.com/repos/${repo}${p}`, {
    cache: "no-store",
    ...o,
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(o.body ? { "Content-Type": "application/json" } : {})
    }
  });
};

export async function fail(r) {
  let m = "";
  try { m = (await r.json()).message; } catch {}
  if (r.status === 401) return new Error("GitHub rejected the token (wrong or expired)");
  return new Error(`${m || "GitHub error"} (HTTP ${r.status}) — verify repo name and Contents: Read & Write permission`);
}

export async function getFile(path) {
  const r = await gh(`/contents/${path}?ref=${encodeURIComponent(ctx().branch)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw await fail(r);
  const j = await r.json();
  let c = j.content;
  if (!c) {
    const b = await gh(`/git/blobs/${j.sha}`);
    if (!b.ok) throw await fail(b);
    c = (await b.json()).content;
  }
  return { sha: j.sha, text: decode(unb64(c)) };
}

export async function putFile(path, text, sha, msg) {
  const r = await gh(`/contents/${path}`, {
    method: "PUT",
    body: JSON.stringify({
      message: msg,
      branch: ctx().branch,
      content: b64(encode(text)),
      ...(sha ? { sha } : {})
    })
  });
  if (r.status === 409) return { conflict: true };
  if (r.status === 422) {
    const m = String((await r.clone().json().catch(() => ({}))).message || "");
    if (/sha|does not match|already exists/i.test(m)) return { conflict: true };
    throw await fail(r);
  }
  if (!r.ok) throw await fail(r);
  return { sha: (await r.json()).content.sha };
}

/** Lists the files inside a repo folder (e.g. "backups"). Returns [] when the folder does not exist yet. */
export async function listDir(path) {
  const r = await gh(`/contents/${path}?ref=${encodeURIComponent(ctx().branch)}`);
  if (r.status === 404) return [];
  if (!r.ok) throw await fail(r);
  const j = await r.json();
  return Array.isArray(j) ? j.filter(f => f.type === "file").map(f => ({ name: f.name, path: f.path })) : [];
}
