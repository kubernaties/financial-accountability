/**
 * Settings, Categories, Backup & Export View Renderer
 * Manages academic sessions, fee/expense categories, GitHub-repo backups (no local backup files),
 * and CSV exports for spreadsheet reconciliation.
 */
import { openLegacyImportModal } from "./modal-legacy.js";
import { state, commit, escapeHtml, replaceAllState } from "../store.js";
import * as Sync from "../services/github-sync.js";
import { openGitHubSyncModal, openFunctionManagerModal, showToast } from "./modals.js";

const esc = escapeHtml;

/** Renders the Settings & Data Management tab. */
export function renderSettings(container) {
  const board = state.activeBoard;
  const cats = state.feeCategories[board] || [];

  const entryCount = (state.entries || []).length;
  const deletedCount = (state.entries || []).filter(e => e.deletedAt).length;
  const auditCount = (state.audit || []).length;
  const openMain = (state.entries || []).filter(e => e.board === "main" && !e.deletedAt && !e.closedId).length;
  const openFine = (state.entries || []).filter(e => e.board === "fine" && !e.deletedAt && !e.closedId).length;
  const poolCount = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt).length;
  const lastSave = (() => {
    try {
      const raw = localStorage.getItem("fas-studio-v2");
      return raw ? `~${(raw.length / 1024).toFixed(1)} KB on this device` : "No local data yet";
    } catch { return "Storage check failed"; }
  })();

  container.innerHTML = `
    <div class="section-box purpose-box" style="margin-bottom:14px">
      <div class="section-head"><h3 class="section-title">Why this website exists</h3></div>
      <p style="margin:0 0 6px;font-size:0.86rem;line-height:1.55;color:var(--text-soft)">
        This is a <strong>personal proof record</strong> kept by a college staff member who collects money
        (fees, fines, event money) on behalf of the institution and hands it to the principal.
        Its only goal is honest accountability: every taka collected, spent, held, lent or handed over is written down
        with a date, a channel (cash / bKash / bank) and a note, so that at any time the person can show
        <em>where every penny is</em> — and where money is missing, if any.
        Main money and Fine money are kept completely separate. Nothing is ever permanently deleted; every change is kept in history.
      </p>
    </div>

    <div class="section-box" style="margin-bottom:14px">
      <div class="section-head">
        <h3 class="section-title">Data Health</h3>
        <span class="pill emerald">All history kept</span>
      </div>
      <div class="data-health-grid">
        <div class="health-tile"><span>Open Main entries</span><strong>${openMain}</strong></div>
        <div class="health-tile"><span>Open Fine entries</span><strong>${openFine}</strong></div>
        <div class="health-tile"><span>Total entries (incl. closed)</span><strong>${entryCount}</strong></div>
        <div class="health-tile"><span>Soft-deleted (recoverable)</span><strong>${deletedCount}</strong></div>
        <div class="health-tile"><span>Activity log lines</span><strong>${auditCount}</strong></div>
        <div class="health-tile"><span>Open team pools</span><strong>${poolCount}</strong></div>
        <div class="health-tile" style="grid-column:span 2"><span>Local storage</span><strong>${esc(lastSave)}</strong></div>
      </div>
      <p style="margin:10px 0 0;font-size:0.8rem;color:var(--text-soft)">
        Tip: Backups are saved in your GitHub repo (use “Back up to GitHub now” below), not on this device. Soft-deletes never erase history — restore from <strong>Closed Cycles &amp; Audit</strong>.
        Shortcuts: <kbd>Ctrl</kbd>+<kbd>K</kbd> focus amount · <kbd>Ctrl</kbd>+<kbd>S</kbd> save locally.
      </p>
    </div>

    <div class="split-2">
      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Academic Sessions</h3>
        </div>
        <form id="set-add-sess" style="display:flex;gap:8px;margin-bottom:10px">
          <input type="text" name="session" required placeholder="e.g. 2026-2027" style="flex:1">
          <button class="btn primary" type="submit">+ Add</button>
        </form>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${state.sessions.map(s => `
            <span class="badge income" style="padding:5px 10px;gap:6px">
              ${esc(s)}
              <button type="button" data-del-sess="${esc(s)}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700">×</button>
            </span>
          `).join("")}
        </div>
      </div>

      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">${board === "fine" ? "Fine" : "Main"} Collection Categories</h3>
        </div>
        <form id="set-add-cat" style="display:flex;gap:8px;margin-bottom:10px">
          <input type="text" name="cat" required placeholder="New category name" style="flex:1">
          <button class="btn primary" type="submit">+ Add</button>
        </form>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${cats.map(c => `
            <span class="badge principal" style="padding:5px 10px;gap:6px">
              ${esc(c)}
              <button type="button" data-del-cat="${esc(c)}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700">×</button>
            </span>
          `).join("")}
        </div>
      </div>
    </div>

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Backup, Export & Cloud Sync</h3>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
        <button class="btn primary" id="set-gh">☁ Configure GitHub Cloud Sync</button>
        <button class="btn" id="set-fns">⚙ Manage Functions & Headings</button>
        <button class="btn" id="set-legacy">⬇ Import from old app</button>
        <button class="btn emerald" id="set-gh-backup">☁ Back up to GitHub now</button>
        <button class="btn" id="set-gh-list">↩ Restore from GitHub backup</button>
        <button class="btn" id="set-exp-csv">⬇ Export ${board.toUpperCase()} Ledger CSV</button>
      </div>
      <p id="set-gh-note" style="margin:10px 0 0;font-size:0.8rem;color:var(--text-dim)">
        ${(() => { const i = Sync.info(); return i.repo ? `Backups go to <strong>${esc(i.repo)}</strong> /backups. Last backup: ${i.lastBackup ? esc(new Date(i.lastBackup).toLocaleString()) : "none yet"}.` : "Configure GitHub Cloud Sync first — backups are stored only in your GitHub repo."; })()}
      </p>
      <div id="set-gh-restore" style="margin-top:10px"></div>
      </div>
    </div>
  `;

  document.getElementById("set-add-sess").onsubmit = e => {
    e.preventDefault();
    const val = new FormData(e.target).get("session").trim();
    if (val && !state.sessions.includes(val)) {
      state.sessions.push(val);
      commit("Added session", val, board);
      renderSettings(container);
    }
  };
  container.querySelectorAll("[data-del-sess]").forEach(b => {
    b.onclick = () => {
      state.sessions = state.sessions.filter(s => s !== b.dataset.delSess);
      commit("Removed session", b.dataset.delSess, board);
      renderSettings(container);
    };
  });

  document.getElementById("set-add-cat").onsubmit = e => {
    e.preventDefault();
    const val = new FormData(e.target).get("cat").trim();
    if (val && !cats.includes(val)) {
      cats.push(val);
      commit("Added category", val, board);
      renderSettings(container);
    }
  };
  container.querySelectorAll("[data-del-cat]").forEach(b => {
    b.onclick = () => {
      state.feeCategories[board] = cats.filter(c => c !== b.dataset.delCat);
      commit("Removed category", b.dataset.delCat, board);
      renderSettings(container);
    };
  });

  document.getElementById("set-gh").onclick = () => openGitHubSyncModal();
  document.getElementById("set-fns").onclick = () => openFunctionManagerModal(board);
  document.getElementById("set-legacy").onclick = () => openLegacyImportModal(() => renderSettings(container));

  document.getElementById("set-gh-backup").onclick = async e => {
    e.target.disabled = true;
    try {
      const path = await Sync.backupNow("Manual backup");
      showToast("Backed up to GitHub: " + path);
      renderSettings(container);
    } catch (err) {
      showToast(err.message, "error");
      e.target.disabled = false;
    }
  };

  document.getElementById("set-gh-list").onclick = async () => {
    const box = document.getElementById("set-gh-restore");
    box.textContent = "Loading backups from GitHub…";
    try {
      const files = await Sync.listBackups();
      if (!files.length) { box.textContent = "No backups found in the repo yet."; return; }
      box.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <select id="set-gh-pick">${files.slice(0, 60).map(f => `<option value="${esc(f.path)}">${esc(f.name.replace(/^studio-|\.json$/g, ""))}</option>`).join("")}</select>
          <button class="btn danger sm" id="set-gh-do">Restore this backup</button>
        </div>
        <span style="font-size:0.76rem;color:var(--text-dim)">A safety backup of your current data is saved to GitHub first.</span>`;
      document.getElementById("set-gh-do").onclick = async () => {
        const path = document.getElementById("set-gh-pick").value;
        if (!confirm("Replace ALL current data with this backup? A safety backup of the current data will be saved to GitHub first.")) return;
        try {
          const restored = await Sync.loadBackup(path);
          if (!restored || !Array.isArray(restored.entries) || !Array.isArray(restored.functions)) throw new Error("That backup is missing ledger tables.");
          await Sync.backupNow("Safety backup before restore");
          replaceAllState(restored);
          await Sync.syncNow("push");
          showToast("Backup restored from GitHub");
          window.dispatchEvent(new Event("fas-render"));
        } catch (err) {
          showToast(err.message, "error");
        }
      };
    } catch (err) {
      box.textContent = "";
      showToast(err.message, "error");
    }
  };

  document.getElementById("set-exp-csv").onclick = () => {
    const rows = state.entries.filter(e => e.board === board && !e.deletedAt);
    const header = ["Date", "Type", "Category", "Channel", "Session", "Event", "Amount", "Note"];
    const csv = [header.join(","), ...rows.map(r =>
      [r.date, r.type, r.category, r.channel, r.session, r.event, r.amount, r.note]
        .map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")
    )].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${board}-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    showToast("CSV exported");
  };
}
