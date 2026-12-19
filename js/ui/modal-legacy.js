/**
 * "Import from old app" dialog. Three safe sources: this browser's old data, the data bundled with the old zip,
 * or a JSON file exported from the old app. Re-importing never duplicates (see js/legacy-import.js).
 */
import { openModal, closeModal, showToast, esc } from "./modal-core.js";
import { readLegacyFromBrowser, importLegacy } from "../legacy-import.js";
import { LEGACY_SEED } from "../legacy-seed.js";

export function openLegacyImportModal(onDone = () => {}) {
  const live = readLegacyFromBrowser();
  const count = d => ["main", "fine"].reduce((n, b) => n + ["collections", "handovers", "expenses", "advances", "changeLogs"].reduce((k, l) => k + ((d?.[b]?.[l] || []).length), 0), 0);
  openModal(`
    <div class="modal-head"><h2>Import from old app</h2><button class="btn sm" id="lg-x">✕</button></div>
    <p style="font-size:0.88rem;color:var(--text-soft)">Adds your old entries to this app. Nothing here is changed or deleted, and importing twice never creates duplicates.</p>
    <div style="display:grid;gap:10px;margin-top:10px">
      <button class="btn primary" id="lg-live" ${live ? "" : "disabled"}>This browser's old data ${live ? `(${count(live)} entries found)` : "— not found on this address"}</button>
      <button class="btn" id="lg-seed">Data inside the old zip (${count(LEGACY_SEED)} entries)</button>
      <label class="btn" style="cursor:pointer">Choose a JSON file…<input type="file" id="lg-file" accept=".json,application/json" hidden></label>
    </div>
    <p id="lg-out" style="margin-top:12px;font-size:0.85rem"></p>`);
  const out = document.getElementById("lg-out");
  const run = data => {
    try {
      const r = importLegacy(data);
      out.innerHTML = `<strong>Imported ${r.added} entries</strong>${r.poolsAdded ? `, ${r.poolsAdded} team pool(s)` : ""}${r.personalAdded ? `, ${r.personalAdded} personal row(s)` : ""}${r.duplicates ? ` · ${r.duplicates} already there` : ""}.`
        + (r.counts.length ? `<br>Old cash count kept — ${esc(r.counts.join("; "))}.` : "")
        + (r.skipped.length ? `<br><em>Not imported:</em><ul>${r.skipped.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
      showToast(`Imported ${r.added} entries`, "success");
      onDone();
    } catch (e) { out.textContent = "Import failed: " + e.message; showToast("Import failed", "error"); }
  };
  document.getElementById("lg-x").onclick = closeModal;
  document.getElementById("lg-live").onclick = () => run(live);
  document.getElementById("lg-seed").onclick = () => run(LEGACY_SEED);
  document.getElementById("lg-file").onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try { run(JSON.parse(await f.text())); } catch { out.textContent = "That file is not valid JSON."; }
  };
}
