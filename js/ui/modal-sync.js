/**
 * GitHub Cloud Sync Configuration & Vault Unlock Modal
 * Connects to a private GitHub repository using encrypted PBKDF2 + AES-256-GCM token storage,
 * supports passphrase unlock, portable connection.json export, and manual push/pull sync.
 */
import * as Sync from "../services/github-sync.js";
import { esc, openModal, closeModal, showToast } from "./modal-core.js";

/** Opens the GitHub Cloud Sync settings, vault unlock, and manual push/pull dialog. */
export function openGitHubSyncModal() {
  const inf = Sync.info();

  openModal(`
    <div class="section-head">
      <h3 class="section-title">GitHub Cloud Sync (${esc(inf.label)})</h3>
      <button class="btn sm" id="gh-close">✕</button>
    </div>
    <p style="font-size:0.82rem;color:var(--text-soft);margin-top:0">
      Syncs encrypted ledger JSON directly to your private GitHub repository via GitHub REST API. Your Personal Access Token is sealed with AES-256-GCM in browser storage and never uploaded in plaintext.
    </p>

    ${inf.hasVault && !inf.connected ? `
      <div class="section-box" style="margin-bottom:12px">
        <div class="section-head"><h4 class="section-title">Unlock Saved Cloud Vault (${esc(inf.repo)})</h4></div>
        <form id="gh-unlock-form" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <input type="password" name="unlockPass" required placeholder="Enter vault passphrase" style="flex:1;min-width:180px">
          <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem">
            <input type="checkbox" name="remember" checked> Remember on this device
          </label>
          <button type="submit" class="btn primary">Unlock &amp; Sync</button>
        </form>
      </div>
    ` : ""}

    <form id="gh-form">
      <div class="form-grid">
        <div class="field">
          <label>Repository (owner/repo)</label>
          <input type="text" name="repo" required value="${esc(inf.repo || Sync.DEFAULT_REPO)}" placeholder="username/private-ledger-repo">
        </div>
        <div class="field">
          <label>Branch (use a dedicated data branch)</label>
          <input type="text" name="branch" value="${esc(inf.branch || "main")}" placeholder="main">
        </div>
        <div class="field full">
          <label>GitHub Personal Access Token (Fine-grained Contents: Read &amp; Write)</label>
          <input type="password" name="token" placeholder="${inf.hasVault ? "Saved in encrypted vault (paste new token only to replace)" : "github_pat_... or ghp_..."}">
        </div>
        <div class="field full">
          <label>Encryption Passphrase (min 6 characters — seals token &amp; ledger data)</label>
          <input type="password" name="passphrase" placeholder="Enter passphrase to encrypt cloud data">
        </div>
        <div class="field full" style="display:flex;flex-wrap:wrap;gap:16px">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" name="encrypt" ${inf.encrypt ? "checked" : ""}>
            Encrypt ledger JSON with AES-256-GCM before upload
          </label>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" name="remember" ${inf.remember ? "checked" : ""}>
            Remember passphrase on this browser
          </label>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:14px">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn" id="gh-test">Test Connection</button>
          <button type="button" class="btn" id="gh-pull" ${inf.connected ? "" : "disabled"}>Pull Now</button>
          <button type="button" class="btn" id="gh-push" ${inf.connected ? "" : "disabled"}>Push Now</button>
          <button type="button" class="btn" id="gh-export-conn" ${inf.hasVault ? "" : "disabled"}>Export connection.json</button>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn danger" id="gh-clear">Disconnect</button>
          <button type="submit" class="btn primary">Connect &amp; Sync</button>
        </div>
      </div>
    </form>

    <div id="gh-status" style="margin-top:10px;font-size:0.8rem;color:var(--text-soft)">
      Last synced: <strong>${esc(inf.lastSync ? new Date(inf.lastSync).toLocaleString() : "Never")}</strong> · Status: <strong>${esc(inf.label)}</strong>
    </div>
  `);

  document.getElementById("gh-close").onclick = closeModal;

  const unlockForm = document.getElementById("gh-unlock-form");
  if (unlockForm) {
    unlockForm.onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(unlockForm);
      try {
        await Sync.unlockWithPassphrase(fd.get("unlockPass"), !!fd.get("remember"));
        showToast("Cloud vault unlocked and synced!");
        window.dispatchEvent(new Event("fas-render"));
        closeModal();
      } catch (err) {
        showToast(err.message, "error");
      }
    };
  }

  document.getElementById("gh-test").onclick = async () => {
    const fd = new FormData(document.getElementById("gh-form"));
    const st = document.getElementById("gh-status");
    st.textContent = "Testing connection to GitHub...";
    try {
      const res = await Sync.testConnection({
        repo: fd.get("repo"),
        token: fd.get("token")
      });
      st.innerHTML = `<span style="color:var(--green)">Connected to ${esc(res.fullName)} (${res.private ? "Private Repo ✓" : "Public Repo ⚠"})</span>`;
      showToast("GitHub repository verified!");
    } catch (err) {
      st.innerHTML = `<span style="color:var(--rose)">${esc(err.message)}</span>`;
      showToast(err.message, "error");
    }
  };

  document.getElementById("gh-form").onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await Sync.connect({
        repo: fd.get("repo"),
        branch: fd.get("branch"),
        token: fd.get("token"),
        passphrase: fd.get("passphrase"),
        encrypt: !!fd.get("encrypt"),
        remember: !!fd.get("remember")
      });
      showToast("GitHub Cloud Sync connected!");
      window.dispatchEvent(new Event("fas-render"));
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  document.getElementById("gh-push").onclick = async () => {
    await Sync.syncNow("push");
    window.dispatchEvent(new Event("fas-render"));
    closeModal();
  };

  document.getElementById("gh-pull").onclick = async () => {
    await Sync.syncNow("pull");
    window.dispatchEvent(new Event("fas-render"));
    closeModal();
  };

  document.getElementById("gh-export-conn").onclick = () => {
    try {
      const blob = new Blob([Sync.exportConnectionFile()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "connection.json";
      a.click();
      showToast("Exported encrypted connection.json");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  document.getElementById("gh-clear").onclick = () => {
    if (!confirm("Disconnect GitHub Cloud Sync from this browser? Local data stays safe.")) return;
    Sync.disconnect();
    showToast("GitHub sync disconnected");
    window.dispatchEvent(new Event("fas-render"));
    closeModal();
  };
}
