/**
 * Closed Cycles, Scoped Activity History & Soft-Deleted Recovery
 *
 * History scopes (Personal is NEVER mixed into college history):
 *  - main | fine | team  → individual college streams
 *  - college             → Main + Fine + Team + borrows together (no Personal)
 *  - personal            → Personal wallet only
 *  - important           → snapshot-bearing / critical actions (respects active scope family)
 */
import { state, escapeHtml, softRestoreEntity } from "../store.js";
import { fmtMoney } from "../engine.js";
import { showToast } from "./modal-core.js";

const esc = escapeHtml;

function auditActionClass(action = "") {
  const a = String(action).toLowerCase();
  if (/delete|short|fail|error/.test(a)) return "rose";
  if (/restore|verify|matched|success|return/.test(a)) return "emerald";
  if (/borrow|transfer/.test(a)) return "violet";
  if (/handover|principal|closing/.test(a)) return "sky";
  if (/quick-add|collection|income|saved/.test(a)) return "emerald";
  if (/expense|voucher/.test(a)) return "rose";
  if (/personal/.test(a)) return "emerald";
  return "amber";
}

/** Classify an audit row into a history stream. */
function historyStream(log) {
  const b = String(log.board || "").toLowerCase();
  const action = String(log.action || "").toLowerCase();
  const detail = String(log.detail || "").toLowerCase();
  const entity = String(log.entityType || "").toLowerCase();

  if (
    b === "personal" ||
    entity === "personalexpenses" ||
    entity === "personal" ||
    /personal/.test(action) ||
    /personal/.test(detail)
  ) {
    return "personal";
  }
  if (b === "fine") return "fine";
  if (b === "holding" || b === "temporary" || b === "team" || entity === "holdingpools" || /team pool|holding|temporary/.test(action + detail)) {
    return "team";
  }
  if (entity === "crosspoolborrow" || /cross-pool|borrow/.test(action)) return "college"; // shared college concern
  if (b === "main") return "main";
  // Unknown board but not personal → treat as college general
  if (!b || b === "null") return "college";
  return "main";
}

function isImportant(log) {
  return log.before != null || log.after != null || log.restoredFrom || log.entityId ||
    /delete|restore|borrow|closing|verify|return|settle|backup/i.test(log.action || "");
}

function boardPill(stream, board) {
  if (stream === "personal") return `<span class="pill emerald">Personal</span>`;
  if (stream === "fine" || board === "fine") return `<span class="pill amber">Fine</span>`;
  if (stream === "team") return `<span class="pill violet">Team</span>`;
  if (stream === "college") return `<span class="pill sky">College</span>`;
  return `<span class="pill sky">Main</span>`;
}

let auditFilter = "college"; // main | fine | team | college | personal | important

/** Renders closed cycles, scoped activity logs, and recoverable soft-deletes. */
export function renderArchive(container) {
  const board = state.activeBoard === "fine" ? "fine" : "main";
  const closings = (state.closings || []).filter(c => c.board === board);

  const allLogs = (state.audit || []).map(l => ({ ...l, _stream: historyStream(l) }));

  let logs;
  if (auditFilter === "important") {
    // Important within college only (never personal)
    logs = allLogs.filter(l => l._stream !== "personal" && isImportant(l));
  } else if (auditFilter === "college") {
    logs = allLogs.filter(l => l._stream !== "personal");
  } else if (auditFilter === "main") {
    logs = allLogs.filter(l => l._stream === "main" || (l._stream === "college" && l.board === "main"));
  } else if (auditFilter === "fine") {
    logs = allLogs.filter(l => l._stream === "fine");
  } else if (auditFilter === "team") {
    logs = allLogs.filter(l => l._stream === "team");
  } else if (auditFilter === "personal") {
    logs = allLogs.filter(l => l._stream === "personal");
  } else {
    logs = allLogs.filter(l => l._stream !== "personal");
  }

  const counts = {
    college: allLogs.filter(l => l._stream !== "personal").length,
    main: allLogs.filter(l => l._stream === "main").length,
    fine: allLogs.filter(l => l._stream === "fine").length,
    team: allLogs.filter(l => l._stream === "team").length,
    personal: allLogs.filter(l => l._stream === "personal").length
  };

  const deletedEntries = (state.entries || []).filter(e => e.deletedAt);
  const deletedPersonal = (state.personalExpenses || []).filter(p => p.deletedAt);
  const deletedPools = (state.holdingPools || []).filter(p => p.deletedAt);
  const deletedBorrows = (state.crossPoolBorrows || []).filter(b => b.deletedAt);
  const deletedCount = deletedEntries.length + deletedPersonal.length + deletedPools.length + deletedBorrows.length;

  const scopeTitle = {
    college: "College Combined (Main + Fine + Team — no Personal)",
    main: "Main Board Only",
    fine: "Fine Board Only",
    team: "Team / Temporary Only",
    personal: "Personal Wallet Only (isolated)",
    important: "Important College Events (no Personal)"
  }[auditFilter] || "Activity";

  container.innerHTML = `
    <div class="section-box" style="border-color:rgba(16,185,129,0.25);background:rgba(16,185,129,0.05)">
      <div class="section-head">
        <div>
          <h3 class="section-title">History Isolation</h3>
          <span style="font-size:0.8rem;color:var(--text-soft)">
            <strong>Personal</strong> is only your private money — never mixed into college history.
            College combined = Main + Fine + Team together.
          </span>
        </div>
      </div>
      <div class="hist-scope-stats">
        <span class="hist-stat sky">College ${counts.college}</span>
        <span class="hist-stat sky">Main ${counts.main}</span>
        <span class="hist-stat amber">Fine ${counts.fine}</span>
        <span class="hist-stat violet">Team ${counts.team}</span>
        <span class="hist-stat emerald">Personal ${counts.personal}</span>
      </div>
    </div>

    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">Closed Accountability Cycles — ${board === "fine" ? "Fine" : "Main"} (${closings.length})</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">College settlements only — Personal is never closed here</span>
        </div>
      </div>
      ${closings.length === 0
        ? `<p style="font-size:0.83rem;color:var(--text-dim)">No closed cycles yet.</p>`
        : `<div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Entries</th><th class="num">Collection</th><th class="num">Expenses</th><th class="num">Handed Over</th><th>Note</th></tr></thead>
            <tbody>
              ${closings.map(c => `
                <tr>
                  <td><strong>${esc(c.date)}</strong></td>
                  <td>${c.entryCount}</td>
                  <td class="num c-in">${fmtMoney(c.closedIncome)}</td>
                  <td class="num c-out">${fmtMoney(c.closedExpenses)}</td>
                  <td class="num">${fmtMoney(c.closedPrincipal)}</td>
                  <td>${esc(c.note || "—")}</td>
                </tr>`).join("")}
            </tbody>
          </table></div>`}
    </div>

    <div class="section-box">
      <div class="section-head" style="flex-wrap:wrap;gap:10px">
        <div>
          <h3 class="section-title">Activity Log — ${esc(scopeTitle)}</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">Showing ${logs.length} events · nothing permanently deleted</span>
        </div>
        <div class="seg-toggle hist-filters" style="flex-wrap:wrap">
          <button type="button" class="${auditFilter === "college" ? "active" : ""}" data-af="college">College All</button>
          <button type="button" class="${auditFilter === "main" ? "active" : ""}" data-af="main">Main</button>
          <button type="button" class="${auditFilter === "fine" ? "active" : ""}" data-af="fine">Fine</button>
          <button type="button" class="${auditFilter === "team" ? "active" : ""}" data-af="team">Team</button>
          <button type="button" class="${auditFilter === "personal" ? "active" : ""}" data-af="personal">Personal Only</button>
          <button type="button" class="${auditFilter === "important" ? "active" : ""}" data-af="important">Important</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="audit-table">
          <thead><tr><th>Time</th><th>Stream</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>
            ${logs.length ? logs.map(l => `
              <tr>
                <td class="audit-time">${esc(new Date(l.at).toLocaleString())}</td>
                <td>${boardPill(l._stream, l.board)}</td>
                <td><span class="pill ${auditActionClass(l.action)}">${esc(l.action)}</span></td>
                <td>${esc(l.detail || "")}</td>
              </tr>
            `).join("") : `<tr><td colspan="4" style="color:var(--text-dim);text-align:center;padding:18px">No activity in this history stream yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">Soft-Deleted Items (Recoverable) — ${deletedCount}</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">College and Personal deletes stay separated · Restore any time</span>
        </div>
      </div>
      ${deletedCount === 0 ? `<p style="font-size:0.83rem;color:var(--text-dim)">No soft-deleted items.</p>` : `
        <div class="deleted-stack">
          ${(() => {
            const mainDel = deletedEntries.filter(e => e.board !== "fine");
            const fineDel = deletedEntries.filter(e => e.board === "fine");
            const row = e => `<div class="deleted-row">
              <div>
                <strong>${esc(e.board || "")} · ${esc(e.type || "")} · ${fmtMoney(e.amount)}</strong>
                <div class="iou-meta">${esc(e.note || e.category || "")} · ${esc(e.date || "")}${Array.isArray(e.versions) && e.versions.length ? ` · ${e.versions.length} edit version(s)` : ""}</div>
              </div>
              <button type="button" class="btn sm emerald restore-btn" data-kind="entries" data-id="${esc(e.id)}">Restore</button>
            </div>`;
            return (mainDel.length ? `<div class="deleted-group-label">Main board entries</div>${mainDel.map(row).join("")}` : "")
              + (fineDel.length ? `<div class="deleted-group-label">Fine board entries</div>${fineDel.map(row).join("")}` : "");
          })()}
          ${deletedPools.length ? `<div class="deleted-group-label">Team pools</div>` : ""}
          ${deletedPools.map(e => `
            <div class="deleted-row">
              <div><strong>Team · ${esc(e.name || "Pool")}</strong></div>
              <button type="button" class="btn sm emerald restore-btn" data-kind="holdingPools" data-id="${esc(e.id)}">Restore</button>
            </div>`).join("")}
          ${deletedBorrows.length ? `<div class="deleted-group-label">Cross-pool borrows</div>` : ""}
          ${deletedBorrows.map(e => `
            <div class="deleted-row">
              <div><strong>Borrow · ${fmtMoney(e.amount)}</strong><div class="iou-meta">${esc(e.purpose || "")}</div></div>
              <button type="button" class="btn sm emerald restore-btn" data-kind="crossPoolBorrows" data-id="${esc(e.id)}">Restore</button>
            </div>`).join("")}
          ${deletedPersonal.length ? `<div class="deleted-group-label">Personal only (private)</div>` : ""}
          ${deletedPersonal.map(e => `
            <div class="deleted-row" style="border-color:rgba(16,185,129,0.35)">
              <div>
                <strong>Personal · ${esc(e.kind || "expense")} · ${fmtMoney(e.amount)}</strong>
                <div class="iou-meta">${esc(e.note || e.category || "")}</div>
              </div>
              <button type="button" class="btn sm emerald restore-btn" data-kind="personalExpenses" data-id="${esc(e.id)}">Restore</button>
            </div>`).join("")}
        </div>
      `}
    </div>
  `;

  container.querySelectorAll("[data-af]").forEach(btn => {
    btn.onclick = () => {
      auditFilter = btn.dataset.af;
      renderArchive(container);
    };
  });

  container.querySelectorAll(".restore-btn").forEach(btn => {
    btn.onclick = () => {
      const kind = btn.dataset.kind;
      const id = btn.dataset.id;
      const col = state[kind];
      if (!Array.isArray(col)) return;
      const item = col.find(x => x.id === id);
      // Always log restore against the item's own board so Main/Fine history stay separate
      let boardFor = board;
      if (kind === "personalExpenses") boardFor = "personal";
      else if (item?.board === "fine" || item?.board === "main") boardFor = item.board;
      if (softRestoreEntity(col, id, kind, boardFor)) {
        showToast(kind === "personalExpenses" ? "Personal item restored" : `Restored to ${boardFor} — full history kept`, "success");
        renderArchive(container);
      }
    };
  });
}
