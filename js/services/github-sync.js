/**
 * Bidirectional GitHub Cloud Sync & Encrypted Vault Coordinator
 * Manages debounced auto-push, pull-and-merge conflict resolution, daily automated
 * repository backups (`backups/studio-YYYY-MM-DD.json`), and portable `connection.json` profiles.
 */
import { getPassphrase, open, rnd, seal, setPassphrase } from "./crypto.js";
import { configure, fail, getFile, gh, listDir, putFile } from "./github-api.js";

const KEY = "fas-gh-sync";
const PASS = "fas-gh-pass";
const FILE = "data/studio-state.json";

const readCfg = () => {
  try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch { return {}; }
};

let cfg = readCfg();
let api = {};
let token = null;
let status = "off";
let timer = null;
let rev = 0;
let busy = false;
let retries = 0;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} };
configure(() => ({ repo: cfg.repo, branch: cfg.branch || "main", token }));

export const DEFAULT_REPO = "kubernaties/financial-data";

async function pack(obj) {
  const text = JSON.stringify(obj);
  const env = { fas: 1, savedAt: new Date().toISOString() };
  if (cfg.encrypt) Object.assign(env, { enc: true }, await seal(text, cfg.dataSalt));
  else env.state = obj;
  return JSON.stringify(env);
}

async function unpack(text) {
  let e;
  try { e = JSON.parse(text); } catch { throw new Error("GitHub file is not valid JSON."); }
  return e.enc ? JSON.parse(await open(e)) : e.state;
}

export const statusLabel = () => ({
  off: "Local Only",
  locked: "Cloud Locked",
  idle: `Synced ${cfg.lastSync ? new Date(cfg.lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}`,
  dirty: "Unsaved Changes",
  syncing: "Syncing…",
  error: "Sync Error"
}[status] || "Local Only");

export const statusCode = () => status;

function setStatus(s) {
  status = s;
  api.onStatus?.(statusLabel(), status);
}

export const info = () => ({
  repo: cfg.repo || "",
  branch: cfg.branch || "main",
  encrypt: cfg.encrypt !== false,
  lastSync: cfg.lastSync || null,
  lastBackup: cfg.lastBackup || null,
  label: statusLabel(),
  status,
  connected: !!token,
  hasVault: !!cfg.vault,
  remember: !!localStorage.getItem(PASS)
});

async function pull(remote) {
  const remoteState = await unpack(remote.text);
  const hasLocalExtra = api.mergeRemote(remoteState);
  Object.assign(cfg, { remoteSha: remote.sha, dirty: !!hasLocalExtra, lastSync: new Date().toISOString() });
  save();
  api.saveLocal();
  setStatus(hasLocalExtra ? "dirty" : "idle");
  api.rerender();
  api.toast("Synced and merged latest data from GitHub");
  if (hasLocalExtra) {
    clearTimeout(timer);
    timer = setTimeout(syncNow, 1500);
  }
}

async function push(sha) {
  const r0 = rev;
  const body = await pack(api.get());
  const res = await putFile(FILE, body, sha, "Sync Financial Accountability Studio");
  if (res.conflict) {
    if (++retries > 3) {
      retries = 0;
      throw new Error("GitHub conflict detected. Your data is safe locally; will retry automatically.");
    }
    busy = false;
    return syncNow();
  }
  retries = 0;
  Object.assign(cfg, { remoteSha: res.sha, dirty: rev !== r0, lastSync: new Date().toISOString() });
  save();
  setStatus(cfg.dirty ? "dirty" : "idle");
  if (cfg.dirty) timer = setTimeout(syncNow, 3000);

  const day = new Date().toISOString().slice(0, 10);
  if (cfg.backupDay !== day) {
    try {
      const bk = await putFile(`backups/studio-${day}.json`, body, null, `Daily backup ${day}`);
      if (bk.conflict || bk.sha) { cfg.backupDay = day; cfg.lastBackup = new Date().toISOString(); save(); }
    } catch {}
  }
}

/**
 * Saves a full, timestamped backup file into the GitHub repo (`backups/studio-<date>-<time>.json`).
 * Backups live ONLY in the repo — nothing is downloaded to this device. Same encryption as the main sync file.
 */
export async function backupNow(reason = "Manual backup") {
  if (!token) throw new Error("Unlock GitHub cloud sync first, then back up.");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const path = `backups/studio-${stamp}.json`;
  const res = await putFile(path, await pack(api.get()), null, `${reason} ${stamp}`);
  if (res.conflict) throw new Error("A backup with this exact second already exists. Try again.");
  cfg.lastBackup = new Date().toISOString();
  save();
  return path;
}

/** Newest-first list of backup files stored in the repo. */
export async function listBackups() {
  if (!token) throw new Error("Unlock GitHub cloud sync first.");
  return (await listDir("backups")).filter(f => f.name.endsWith(".json")).sort((a, b) => b.name.localeCompare(a.name));
}

/** Downloads one backup from the repo and returns its decrypted state (does not apply it). */
export async function loadBackup(path) {
  if (!token) throw new Error("Unlock GitHub cloud sync first.");
  const f = await getFile(path);
  if (!f) throw new Error("Backup file not found in the repo.");
  return unpack(f.text);
}

export async function syncNow(forceMode = "auto") {
  if (!token || busy) return;
  busy = true;
  clearTimeout(timer);
  setStatus("syncing");
  try {
    const remote = await getFile(FILE);
    if (!remote) {
      await push(null);
    } else if (forceMode === "push") {
      await push(remote.sha);
      api.toast("Pushed local data to GitHub");
    } else if (forceMode === "pull") {
      await pull(remote);
    } else if (remote.sha === cfg.remoteSha) {
      if (cfg.dirty) await push(remote.sha);
      else setStatus("idle");
    } else {
      await pull(remote);
    }
  } catch (e) {
    retries = 0;
    setStatus("error");
    const msg = e instanceof TypeError ? "Offline or cannot reach GitHub. Saved locally." : e.message;
    api.toast(msg, "error");
  } finally {
    busy = false;
  }
}

export function changed() {
  rev++;
  if (!cfg.repo) return;
  cfg.dirty = true;
  save();
  if (token) {
    setStatus("dirty");
    clearTimeout(timer);
    timer = setTimeout(syncNow, 2500);
  } else {
    setStatus("locked");
  }
}

export async function connect({ repo, branch, token: t, passphrase, encrypt, remember }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Repository must look like username/repo-name");
  if (!t) throw new Error("Paste your GitHub Personal Access Token");
  if (encrypt && (!passphrase || passphrase.length < 6)) throw new Error("Passphrase must be at least 6 characters");

  const old = { cfg: { ...cfg }, token };
  cfg = { ...cfg, repo: repo.trim(), branch: (branch || "main").trim() };
  token = t.trim();

  try {
    const r = await gh("");
    if (!r.ok) throw await fail(r);
    const repoInfo = await r.json();
    if (repoInfo.permissions && !repoInfo.permissions.push) {
      throw new Error("This token does not have write permission to the repository");
    }
  } catch (e) {
    cfg = old.cfg;
    token = old.token;
    throw e;
  }

  const effectivePass = passphrase || "default-local-vault-key";
  setPassphrase(effectivePass);
  try {
    if (remember) localStorage.setItem(PASS, effectivePass);
    else localStorage.removeItem(PASS);
  } catch {}

  if (old.cfg.repo !== cfg.repo) cfg.remoteSha = null;
  Object.assign(cfg, {
    encrypt: !!encrypt,
    dataSalt: cfg.dataSalt || rnd(),
    dirty: true
  });
  cfg.vault = await seal(token, rnd());
  save();
  await syncNow();
}

export async function unlockWithPassphrase(passphrase, remember) {
  if (!cfg.vault) throw new Error("No saved cloud connection found");
  setPassphrase(passphrase);
  try {
    token = await open(cfg.vault);
    if (remember) localStorage.setItem(PASS, passphrase);
    setStatus("idle");
    await syncNow();
  } catch (e) {
    setPassphrase(null);
    token = null;
    throw e;
  }
}

export function disconnect() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(PASS);
  cfg = {};
  token = null;
  setPassphrase(null);
  clearTimeout(timer);
  setStatus("off");
}

export function exportConnectionFile() {
  if (!cfg.vault) throw new Error("Connect GitHub sync first");
  return JSON.stringify({
    fas: 1,
    repo: cfg.repo,
    branch: cfg.branch || "main",
    encrypt: cfg.encrypt !== false,
    vault: cfg.vault
  }, null, 2);
}

export function init(hooks) {
  api = hooks;
  setStatus(cfg.repo ? "locked" : "off");
  const resume = () => { if (token && !cfg.dirty && !document.hidden) syncNow(); };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
}

export async function autoStart() {
  if (!cfg.repo || !cfg.vault) {
    try {
      const r = await fetch("./connection.json", { cache: "no-store" });
      if (r.ok) {
        const j = await r.json();
        if (j?.fas === 1 && j.repo && j.vault?.salt && j.vault?.iv && j.vault?.data) {
          cfg = {
            ...cfg,
            repo: j.repo,
            branch: j.branch || "main",
            encrypt: j.encrypt !== false,
            dataSalt: cfg.dataSalt || rnd(),
            vault: j.vault,
            remoteSha: null,
            dirty: false
          };
          save();
          setStatus("locked");
        }
      }
    } catch {}
  }

  if (cfg.repo && cfg.vault) {
    const saved = localStorage.getItem(PASS);
    if (saved) {
      try {
        await unlockWithPassphrase(saved, true);
      } catch {
        localStorage.removeItem(PASS);
        setStatus("locked");
      }
    }
  }
}

/** Verifies repository reachability and write permission before saving connection settings. */
export async function testConnection({ repo, token: testToken }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test((repo || "").trim())) {
    throw new Error("Repository must look like username/repo-name");
  }
  const activeToken = (testToken || "").trim() || token;
  if (!activeToken) throw new Error("Paste your GitHub Personal Access Token");

  const res = await fetch(`https://api.github.com/repos/${repo.trim()}`, {
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + activeToken,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });
  if (!res.ok) throw await fail(res);
  const repoInfo = await res.json();
  if (repoInfo.permissions && !repoInfo.permissions.push) {
    throw new Error("Token has read-only access. Enable Contents: Read & Write.");
  }
  return {
    fullName: repoInfo.full_name,
    private: !!repoInfo.private,
    defaultBranch: repoInfo.default_branch || "main"
  };
}
