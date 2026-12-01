/**
 * GitHub Cloud Sync Configuration Modal
 * Configures GitHub repository owner, repo name, branch, PAT, and passphrase encryption,
 * and triggers manual push/pull operations.
 */
import { state } from "../store.js";
import { getSyncConfig, saveSyncConfig, clearSyncConfig, testGitHubConnection, pushStateToGitHub, pullStateFromGitHub } from "../services/github-sync.js";
import { esc, openModal, closeModal, showToast } from "./modal-core.js";

/** Opens the GitHub Cloud Sync settings & status dialog. */
export function openGitHubSyncModal() {
  const cfg = getSyncConfig();

  openModal(`
    <div class="section-head">
      <h3 class="section-title">GitHub Cloud Sync (Private Repository)</h3>
      <button class="btn sm" id="gh-close">✕</button>
    </div>
    <p style="font-size:0.82rem;color:var(--text-soft);margin-top:0">
      Syncs encrypted ledger JSON directly to your private GitHub repository via GitHub REST API. Your Personal Access Token stays only in this browser's local storage and is never pushed to GitHub.
    </p>
    <form id="gh-form">
      <div class="form-grid">
        <div class="field">
          <label>GitHub Username / Owner</label>
          <input type="text" name="owner" required value="${esc(cfg.owner)}" placeholder="e.g. rahim-office">
        </div>
        <div class="field">
          <label>Private Repository Name</label>
          <input type="text" name="repo" required value="${esc(cfg.repo)}" placeholder="e.g. college-accounts-vault">
        </div>
        <div class="field">
          <label>Branch</label>
          <input type="text" name="branch" value="${esc(cfg.branch || "main")}" placeholder="main">
        </div>
        <div class="field">
          <label>File Path in Repo</label>
          <input type="text" name="filePath" value="${esc(cfg.filePath || "data/accountability-ledger.json")}">
        </div>
        <div class="field full">
          <label>GitHub Personal Access Token (Fine-grained Contents Read/Write or repo scope)</label>
          <input type="password" name="token" value="${esc(cfg.token)}" placeholder="github_pat_... or ghp_...">
        </div>
        <div class="field full">
          <label>Encryption Passphrase (Recommended — AES-256-GCM before upload)</label>
          <input type="password" name="passphrase" value="${esc(cfg.passphrase)}" placeholder="Leave blank for plain JSON, or enter a secret passphrase">
        </div>
        <div class="field full">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" name="autoSync" ${cfg.autoSync ? "checked" : ""}>
            Auto-push to GitHub automatically 2 seconds after any entry or edit
          </label>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;margin-top:14px">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="btn" id="gh-test">Test Connection</button>
          <button type="button" class="btn" id="gh-pull">Pull from GitHub</button>
          <button type="button" class="btn" id="gh-push">Push Now</button>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn danger" id="gh-clear">Disconnect</button>
          <button type="submit" class="btn primary">Save Settings</button>
        </div>
      </div>
    </form>
    <div id="gh-status" style="margin-top:10px;font-size:0.8rem;color:var(--text-soft)">
      Last synced: <strong>${esc(state.syncMeta.lastSyncAt || "Never")}</strong> · Status: <strong>${esc(state.syncMeta.status)}</strong>
    </div>
  `);

  const readForm = () => {
    const fd = new FormData(document.getElementById("gh-form"));
    return {
      owner: fd.get("owner").trim(),
      repo: fd.get("repo").trim(),
      branch: fd.get("branch").trim() || "main",
      filePath: fd.get("filePath").trim() || "data/accountability-ledger.json",
      token: fd.get("token").trim(),
      passphrase: fd.get("passphrase"),
      autoSync: !!fd.get("autoSync")
    };
  };

  document.getElementById("gh-close").onclick = closeModal;

  document.getElementById("gh-form").onsubmit = e => {
    e.preventDefault();
    saveSyncConfig(readForm());
    showToast("GitHub sync settings saved");
    window.dispatchEvent(new Event("fas-render"));
    closeModal();
  };

  document.getElementById("gh-test").onclick = async () => {
    saveSyncConfig(readForm());
    const st = document.getElementById("gh-status");
    st.textContent = "Testing connection to GitHub...";
    try {
      const info = await testGitHubConnection();
      st.innerHTML = `<span style="color:var(--emerald)">Connected to ${esc(info.fullName)} (${info.private ? "Private Repo ✓" : "Public Repo ⚠"})</span>`;
      showToast("GitHub repository connected!");
    } catch (err) {
      st.innerHTML = `<span style="color:var(--rose)">${esc(err.message)}</span>`;
      showToast(err.message, "error");
    }
  };

  document.getElementById("gh-push").onclick = async () => {
    saveSyncConfig(readForm());
    try {
      await pushStateToGitHub();
      showToast("Pushed encrypted backup to GitHub!");
      window.dispatchEvent(new Event("fas-render"));
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  document.getElementById("gh-pull").onclick = async () => {
    saveSyncConfig(readForm());
    try {
      await pullStateFromGitHub();
      showToast("Pulled latest data from GitHub!");
      window.dispatchEvent(new Event("fas-render"));
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  document.getElementById("gh-clear").onclick = () => {
    clearSyncConfig();
    showToast("GitHub sync disconnected");
    window.dispatchEvent(new Event("fas-render"));
    closeModal();
  };
}
