import { state, commit, defaultCards, replaceAllState, softDeleteEntity, logAudit, saveLocal, escapeHtml as esc, pushVersion } from "./store.js";
import { changeStatus, computeBoardMetrics, computeReconciliation, evaluateFormula, interpolateSubtitle, fmtMoney } from "./engine.js";
import {
  openEntryModal,
  openFormulaCardModal,
  openCloseAccountabilityModal,
  openGitHubSyncModal,
  showToast,
  openManageFunctionsModal,
  openFullHistoryModal,
  openFunctionDetailsModal,
  openTransactionHistoryModal,
  openReturnModal
} from "./ui-modals.js";
import * as Sync from "./services/github-sync.js";

const cc = () => state.cashCounters[state.activeBoard];
let currentView = "dashboard"; // "dashboard" | "history" | "closings" | "counter" | "settings"
let editLayoutMode = false;
let dragCardId = null;

export function renderApp() {
  const board = state.activeBoard;
  const metrics = computeBoardMetrics(board);
  const syncInfo = Sync.info();

  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-badge">৳ FAS</span>
          <span>Collection Accountability</span>
        </div>

        <div class="board-switch">
          <button class="board-tab ${board === "main" ? "active" : ""}" data-board="main">Main Collection</button>
          <button class="board-tab ${board === "fine" ? "active" : ""}" data-board="fine">Fine Collection</button>
        </div>

        <div class="toolbar">
          <button class="btn sm violet" id="btn-manage-functions">⚙ Manage Functions</button>
          <button class="btn sm" id="btn-full-history">📜 History</button>
          <button class="btn sm" id="btn-gh-sync">☁ ${syncInfo.label}</button>
          <button class="btn sm emerald" id="btn-close-acc">✓ Accountability Done</button>
        </div>
      </header>

      <div class="subnav">
        <div class="view-tabs">
          <button class="view-tab ${currentView === "dashboard" ? "active" : ""}" data-view="dashboard">Dashboard</button>
          <button class="view-tab ${currentView === "history" ? "active" : ""}" data-view="history">History & Ledgers</button>
          <button class="view-tab ${currentView === "closings" ? "active" : ""}" data-view="closings">Closed Cycles (${state.closings.filter(c => c.board === board).length})</button>
          <button class="view-tab ${currentView === "counter" ? "active" : ""}" data-view="counter">Cash Counter</button>
          <button class="view-tab ${currentView === "settings" ? "active" : ""}" data-view="settings">Settings & Backup</button>
        </div>

        ${currentView === "dashboard" ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn sm ${editLayoutMode ? "primary" : ""}" id="btn-toggle-edit">${editLayoutMode ? "✓ Done Customizing" : "✎ Customize Cards"}</button>
            <button class="btn sm sky" id="btn-add-formula">+ Formula Card</button>
          </div>
        ` : ""}
      </div>

      ${currentView === "dashboard" ? renderDashboardView(board, metrics) : ""}
      ${currentView === "history" ? renderHistoryView(board) : ""}
      ${currentView === "closings" ? renderClosingsView(board) : ""}
      ${currentView === "counter" ? renderCashCounterView(metrics) : ""}
      ${currentView === "settings" ? renderSettingsView(board) : ""}
    </div>
  `;

  bindGlobalEvents(board, metrics);
}

function renderDashboardView(board, metrics) {
  const boardCfg = state.boards[board];
  const openEntries = state.entries.filter(e => e.board === board && !e.closedId && !e.deletedAt).slice(0, 12);
  const recon = computeReconciliation(board);

  const visibleCards = boardCfg.cards.filter(c => {
    if (editLayoutMode) return true;
    if (c.hidden) return false;
    if (c.autoHideZero) {
      try {
        return Math.abs(evaluateFormula(c.formula, metrics)) > 0.001;
      } catch {
        return true;
      }
    }
    return true;
  });

  return `
    <div class="quick-bar">
      ${boardCfg.quickActions.map(qa => `
        <button class="btn sm ${qa.color || "sky"}" data-qa="${esc(qa.id)}">${esc(qa.label)}</button>
      `).join("")}
      <button class="btn sm" id="btn-custom-entry">+ Custom Entry</button>
      <span style="margin-left:auto" class="pill">Today's expense vouchers: <strong>${metrics.todayVouchers}</strong></span>
    </div>

    
    ${renderSummaryPanel()}

    <div class="recon-bar" data-status="${recon.status}">
      <div class="recon-status">
        ${recon.status === "ok"
          ? `<span class="pill" style="background:var(--green-soft);color:var(--green)">✓ Fully accounted</span>`
          : recon.status === "shortage"
            ? `<span class="pill" style="background:var(--rose-soft);color:var(--rose)">⚠ Shortage ${fmtMoney(Math.abs(recon.gap))}</span>`
            : `<span class="pill" style="background:var(--amber-soft);color:var(--amber)">Surplus ${fmtMoney(recon.gap)}</span>`}
      </div>
      <div class="recon-msg">${esc(recon.message)}</div>
      <div class="recon-meta">
        Collection <strong>${fmtMoney(metrics.collection ?? metrics.income)}</strong>
        · Expenses <strong>${fmtMoney(metrics.expenses)}</strong>
        · Pending Returns <strong>${fmtMoney(metrics.pendingReturnsTotal ?? 0)}</strong>
        · Handed Over <strong>${fmtMoney(metrics.handedOverTotal ?? metrics.givenPrincipalTotal)}</strong>
        · Available <strong>${fmtMoney(metrics.availableBalance ?? metrics.remainingBalance)}</strong>
      </div>
    </div>


    <div class="kpi-grid" id="kpi-grid">
      ${visibleCards.map((card, idx) => {
        let val = 0;
        let errTxt = "";
        try { val = evaluateFormula(card.formula, metrics); } catch (e) { errTxt = e.message; }
        const displayVal = errTxt ? "Formula Error" : (card.format === "number" ? val.toLocaleString() : fmtMoney(val));
        const sub = interpolateSubtitle(card.subtitle, metrics);
        const cols = Math.min(12, Math.max(3, Number(card.cols) || 4));
        const rows = Math.min(3, Math.max(1, Number(card.rows) || 1));

        return `
          <div class="kpi-card rows-${rows} ${editLayoutMode ? "editing" : ""}"
               style="grid-column: span ${cols}; grid-row: span ${rows}; opacity: ${card.hidden ? "0.45" : "1"}"
               data-accent="${card.accent || "sky"}"
               data-card-id="${card.id}"
               draggable="${editLayoutMode}">
            <div>
              <div class="kpi-head">
                <span class="kpi-title" ${card.functionId ? `data-fn-details="${card.functionId}" style="cursor:pointer" title="Open details"` : ""}>
                  <span class="accent-dot"></span>${esc(card.title)}
                </span>
                ${editLayoutMode ? `<span class="pill" data-size-badge="${card.id}">${cols}w × ${rows}h</span>` : ""}
              </div>
              <div class="kpi-val">${displayVal}</div>
              ${(errTxt || sub) ? `<div class="kpi-sub">${esc(errTxt || sub)}</div>` : ""}
            </div>

            ${editLayoutMode ? `
              <div class="card-controls">
                <button class="btn xs" data-move="-1" data-idx="${idx}" title="Move Left">←</button>
                <button class="btn xs" data-move="1" data-idx="${idx}" title="Move Right">→</button>
                <button class="btn xs" data-w-step="-1" data-card="${card.id}" title="Narrower">W−</button>
                <button class="btn xs" data-w-step="1" data-card="${card.id}" title="Wider">W+</button>
                <button class="btn xs" data-h-step="1" data-card="${card.id}" title="Cycle Height">H</button>
                <button class="btn xs sky" data-edit-card="${card.id}">Edit</button>
                <button class="btn xs" data-hide-card="${card.id}">${card.hidden ? "Show" : "Hide"}</button>
                <button class="btn xs danger" data-del-card="${card.id}">✕</button>
              </div>
            ` : ""}

            <div class="resize-grip" data-grip="${card.id}" title="Drag corner to resize card">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M11 3L3 11M11 7L7 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </div>
          </div>
        `;
      }).join("")}
    </div>

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Open Cycle Activity (${board.toUpperCase()})</h3>
        <span style="font-size:0.8rem;color:var(--text-dim)">${openEntries.length} unclosed items</span>
      </div>
      ${renderEntriesTable(openEntries)}
    </div>
  `;
}

/** One column per board. Main and Fine are never added together. */
function summaryColumn(board) {
  const m = computeBoardMetrics(board);
  const title = board === "fine" ? "Fine Collection" : "Main Collection";
  const row = (label, val, cls = "") => `<div class="sum-row ${cls}"><span>${label}</span><strong>${fmtMoney(val)}</strong></div>`;
  const holders = Object.entries(m.holders || {}).sort((a, b) => b[1] - a[1]);
  const carryOut = Math.max(0, m.stillToGetBack - holders.reduce((t, [, v]) => t + v, 0));
  const events = Object.entries(m.eventBreakdown || {}).filter(([, v]) => v.collection || v.expenses || v.givenOut)
    .sort((a, b) => (b[1].expenses + b[1].givenOut) - (a[1].expenses + a[1].givenOut)).slice(0, 8);
  const afterReturn = m.availableBalance + m.stillToGetBack;
  return `
    <div class="sum-col" data-board="${board}">
      <div class="sum-title">${title}</div>
      ${row("Total amount I had", m.collection, "total")}
      ${row("− Expenses (incl. spent by others)", m.expenses)}
      ${row("− Handed over to Principal", m.handedOverTotal)}
      ${row("− Given out (someone has it, to get back)", m.stillToGetBack)}
      ${row("− Student / Principal change to give back", m.holdingForOthers)}
      ${row("= Left with me now", m.availableBalance, "result")}
      <div class="sum-sep"></div>
      ${row("Still to get back", m.stillToGetBack, "back")}
      ${row("Left with me after it all comes back", afterReturn, "after")}
      ${holders.length || carryOut > 0.004 ? `
        <div class="sum-sub">Who has the money</div>
        ${holders.map(([n, v]) => `<div class="sum-mini"><span>${esc(n)}</span><span>${fmtMoney(v)}</span></div>`).join("")}
        ${carryOut > 0.004 ? `<div class="sum-mini"><span>From earlier cycle</span><span>${fmtMoney(carryOut)}</span></div>` : ""}` : ""}
      ${events.length ? `
        <div class="sum-sub">By event</div>
        ${events.map(([n, v]) => `<div class="sum-mini"><span>${esc(n)}</span><span>In ${fmtMoney(v.collection)} · Out ${fmtMoney(v.expenses)}${v.stillToGetBack > 0 ? ` · To get back ${fmtMoney(v.stillToGetBack)}` : ""}</span></div>`).join("")}` : ""}
    </div>`;
}

function renderSummaryPanel() {
  return `
    <div class="section-box summary-box">
      <div class="section-head">
        <h3 class="section-title">Where the money stands — Main and Fine kept separate</h3>
      </div>
      <div class="sum-grid">${summaryColumn("main")}${summaryColumn("fine")}</div>
    </div>`;
}

function renderEntriesTable(entries) {
  if (!entries.length) {
    return `<p style="color:var(--text-dim);font-size:0.85rem;margin:6px 0">No open entries yet. Use the quick buttons above to log income, vouchers, or transfers.</p>`;
  }
  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Category / Session</th>
            <th>Channel</th>
            <th>Note / Voucher</th>
            <th>Amount</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${entries.map(e => `
            <tr style="${e.deletedAt ? "opacity:0.55" : ""}">
              <td>${e.date}</td>
              <td><span class="pill ${e.type}">${e.type.toUpperCase()}</span> ${e.closedId ? `<span class="pill">CLOSED</span>` : ""} ${e.deletedAt ? `<span class="pill">DELETED</span>` : ""}</td>
              <td>
                <strong>${esc(e.category || (e.type === "principal" ? "Given to Principal" : e.type === "transfer" ? `${e.fromChannel} → ${e.toChannel}` : e.type === "held" ? `Held by ${e.holder || "someone"}` : e.type === "change" ? ({ student: "Return to Student", principal: "Return to Principal", hold: e.holder ? `Held by ${e.holder}` : "Lent / On Hold" }[e.changeTarget] || e.changeTarget) : "Custom / Tracking"))}</strong>
                ${e.session ? `<div style="font-size:0.75rem;color:var(--text-dim)">Session: ${esc(e.session)}</div>` : ""}
              </td>
              <td>${esc(e.type === "transfer" ? "" : e.channel)}${e.type === "principal" && e.sourceChannel && e.sourceChannel !== e.channel ? ` (from ${esc(e.sourceChannel)})` : ""}</td>
              <td>
                ${e.voucherNo ? `<span class="pill">#${esc(e.voucherNo)}</span> ` : ""}
                ${esc(e.note) || "—"}
                ${(e.type === "change" || e.type === "held") ? (() => { const st = changeStatus(e); const isOut = e.type === "held" || e.changeTarget === "hold"; return `<div style="font-size:0.74rem;color:var(--text-dim);margin-top:3px">${isOut ? "Given out" : "Change"} ${fmtMoney(st.amount)} · Came back ${fmtMoney(st.returned)}${st.spent > 0 ? ` · Spent ${fmtMoney(st.spent)}` : ""} · <strong style="color:${st.outstanding > 0 ? "var(--amber)" : "var(--green)"}">Still to get back ${fmtMoney(st.outstanding)}</strong></div>${e.reason ? `<div style="font-size:0.74rem;color:var(--text-dim)">Reason: ${esc(e.reason)}</div>` : ""}`; })() : ""}
                ${e.event ? `<div style="font-size:0.74rem;color:var(--text-dim)">Event: ${esc(e.event)}</div>` : ""}
              </td>
              <td><strong>${fmtMoney(e.amount)}</strong></td>
              <td style="white-space:nowrap">
                ${(e.type === "change" || e.type === "held") && !e.deletedAt && changeStatus(e).outstanding > 0 ? `<button class="btn xs emerald" data-settle="${e.id}">${e.type === "held" || e.changeTarget === "hold" ? "Settle" : "Record Return"}</button>` : ""}
                <button class="btn xs" data-tx-hist="${e.id}">Hist</button>
                <button class="btn xs" data-edit-tx="${e.id}">Edit</button>
                ${!e.deletedAt ? `<button class="btn xs danger" data-del-tx="${e.id}">Del</button>` : `<button class="btn xs emerald" data-undel-tx="${e.id}">Restore</button>`}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderHistoryView(board) {
  const allBoardEntries = state.entries.filter(e => e.board === board);
  return `
    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Complete ${board.toUpperCase()} Ledger (${allBoardEntries.length} records)</h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn sm violet" id="btn-open-full-hist">Search All History</button>
          <button class="btn sm sky" id="btn-export-csv">Export CSV</button>
        </div>
      </div>
      ${renderEntriesTable(allBoardEntries)}
    </div>

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Audit Log (permanent — includes renames, deletes, restores, config)</h3>
        <button class="btn sm" id="btn-open-full-hist-2">Open Full History</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Board</th><th>Action</th><th>Detail</th><th>Entity</th></tr></thead>
          <tbody>
            ${state.audit.slice(0, 80).map(a => `
              <tr>
                <td style="font-size:0.78rem;color:var(--text-dim)">${new Date(a.at).toLocaleString()}</td>
                <td><span class="pill">${(a.board || "").toUpperCase()}</span></td>
                <td><strong>${esc(a.action)}</strong></td>
                <td>${esc(a.detail)}</td>
                <td>${a.entityType || "—"}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderClosingsView(board) {
  const list = state.closings.filter(c => c.board === board);
  return `
    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Closed Accountability Cycles (${board.toUpperCase()})</h3>
        <button class="btn sm emerald" id="btn-close-acc-2">+ Close Current Cycle</button>
      </div>
      ${!list.length ? `<p style="color:var(--text-dim);font-size:0.85rem">No closed accountability cycles yet.</p>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Entries</th>
                <th>Closed Income</th>
                <th>Closed Expenses</th>
                <th>Given Principal</th>
                <th>Carry-Forward Balances</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(c => `
                <tr>
                  <td><strong>${c.date}</strong><div style="font-size:0.74rem;color:var(--text-dim)">${c.id}</div></td>
                  <td>${c.entryCount} items</td>
                  <td>${fmtMoney(c.closedIncome)}</td>
                  <td>${fmtMoney(c.closedExpenses)}</td>
                  <td>${fmtMoney(c.closedPrincipal)}</td>
                  <td style="font-size:0.8rem">
                    ${c.carryNext?.heldMoney ? `Held by Others: <strong>${fmtMoney(c.carryNext.heldMoney)}</strong><br>` : ""}I Owe Sir: <strong>${fmtMoney(c.carryNext?.iOweSir)}</strong> ·
                    Sir Owes Me: <strong>${fmtMoney(c.carryNext?.sirOwesMe)}</strong><br>
                    Student Change: <strong>${fmtMoney(c.carryNext?.changeToStudent)}</strong> ·
                    Principal Change: <strong>${fmtMoney(c.carryNext?.changeToPrincipal)}</strong>${c.carryNext?.pendingHold ? ` · On Hold: <strong>${fmtMoney(c.carryNext.pendingHold)}</strong>` : ""}
                  </td>
                  <td>${esc(c.note) || "—"}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;
}

function renderCashCounterView(metrics) {
  const denoms = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
  const physicalTotal = denoms.reduce((sum, d) => sum + d * (Number(cc()[d]) || 0), 0);
  const diff = physicalTotal - metrics.cashInHand;

  return `
    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Physical Cash Counter — ${state.activeBoard.toUpperCase()} Collection only</h3>
        <button class="btn sm" id="btn-reset-counter">Reset Notes</button>
      </div>
      <div class="form-grid">
        ${denoms.map(d => `
          <div class="field" style="flex-direction:row;align-items:center;justify-content:space-between;background:var(--bg);padding:8px 12px;border-radius:10px;border:1px solid var(--border)">
            <strong>৳${d} Note</strong>
            <input type="number" min="0" data-denom="${d}" value="${cc()[d] || 0}" style="width:90px;text-align:right">
            <span data-denom-amt="${d}" style="min-width:95px;text-align:right;color:var(--accent)">${fmtMoney(d * (cc()[d] || 0))}</span>
          </div>
        `).join("")}
      </div>
      <div style="margin-top:16px;padding:14px;background:var(--surface-soft);border:1px solid var(--border);border-radius:12px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px">
        <div>Physical Counted Cash: <strong id="cc-physical">${fmtMoney(physicalTotal)}</strong></div>
        <div>Dashboard Cash in Hand (${state.activeBoard.toUpperCase()}): <strong>${fmtMoney(metrics.cashInHand)}</strong></div>
        <div>Difference: <strong id="cc-diff" style="color:${Math.abs(diff) < 0.005 ? "var(--green)" : "var(--rose)"}">${fmtMoney(diff)}</strong></div>
      </div>
    </div>
  `;
}

function renderSettingsView(board) {
  return `
    <div class="form-grid">
      <div class="section-box">
        <h3 class="section-title">Academic Sessions</h3>
        <p style="font-size:0.82rem;color:var(--text-soft)">Available: ${esc(state.sessions.join(", "))}</p>
        <form id="add-session-form" style="display:flex;gap:8px">
          <input type="text" name="session" placeholder="e.g. 2027-2028" required style="flex:1">
          <button class="btn primary" type="submit">Add Session</button>
        </form>
      </div>

      <div class="section-box">
        <h3 class="section-title">Add Fee Category (${board.toUpperCase()})</h3>
        <p style="font-size:0.82rem;color:var(--text-soft)">Current: ${esc(state.feeCategories[board].join(", "))}</p>
        <form id="add-cat-form" style="display:flex;gap:8px">
          <input type="text" name="cat" placeholder="e.g. Practical Fee" required style="flex:1">
          <button class="btn primary" type="submit">Add Category</button>
        </form>
      </div>

      <div class="section-box full" style="grid-column:1/-1">
        <h3 class="section-title">Backup & Restore</h3>
        <p style="font-size:0.82rem;color:var(--text-soft);margin:6px 0 10px">
          Download a complete backup (all data, custom functions, headings, links, history). Restoring validates the file, asks for confirmation, and automatically downloads a fresh backup of the current database first. Nothing is permanently erased.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
          <button class="btn sky" id="btn-dl-json">Download Full JSON Backup</button>
          <label class="btn" style="cursor:pointer">Restore JSON Backup <input type="file" id="inp-restore-json" accept=".json" style="display:none"></label>
          <button class="btn" id="btn-reset-cards">Reset ${board.toUpperCase()} Cards to Clean Default</button>
          <button class="btn violet" id="btn-manage-fn-settings">Manage Functions & Headings</button>
        </div>
      </div>
    </div>
  `;
}

function bindGlobalEvents(board) {
  document.querySelectorAll(".board-tab").forEach(btn => {
    btn.onclick = () => {
      state.activeBoard = btn.dataset.board;
      commit();
      renderApp();
    };
  });

  document.querySelectorAll(".view-tab").forEach(btn => {
    btn.onclick = () => {
      currentView = btn.dataset.view;
      renderApp();
    };
  });

  document.getElementById("btn-gh-sync").onclick = openGitHubSyncModal;
  document.getElementById("btn-close-acc").onclick = openCloseAccountabilityModal;
  if (document.getElementById("btn-manage-functions")) {
    document.getElementById("btn-manage-functions").onclick = openManageFunctionsModal;
  }
  if (document.getElementById("btn-manage-fn-settings")) {
    document.getElementById("btn-manage-fn-settings").onclick = openManageFunctionsModal;
  }
  if (document.getElementById("btn-full-history")) {
    document.getElementById("btn-full-history").onclick = () => openFullHistoryModal();
  }
  if (document.getElementById("btn-open-full-hist")) {
    document.getElementById("btn-open-full-hist").onclick = () => openFullHistoryModal();
  }
  if (document.getElementById("btn-open-full-hist-2")) {
    document.getElementById("btn-open-full-hist-2").onclick = () => openFullHistoryModal();
  }
  if (document.getElementById("btn-close-acc-2")) {
    document.getElementById("btn-close-acc-2").onclick = openCloseAccountabilityModal;
  }

  if (document.getElementById("btn-toggle-edit")) {
    document.getElementById("btn-toggle-edit").onclick = () => {
      editLayoutMode = !editLayoutMode;
      renderApp();
    };
  }
  if (document.getElementById("btn-add-formula")) {
    document.getElementById("btn-add-formula").onclick = () => openFormulaCardModal(null);
  }
  if (document.getElementById("btn-custom-entry")) {
    document.getElementById("btn-custom-entry").onclick = () => openEntryModal();
  }

  document.querySelectorAll("[data-qa]").forEach(btn => {
    btn.onclick = () => {
      const qa = state.boards[board].quickActions.find(x => x.id === btn.dataset.qa);
      openEntryModal(qa || {});
    };
  });

  // Button-based reorder & resize
  document.querySelectorAll("[data-move]").forEach(btn => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.idx);
      const dir = Number(btn.dataset.move);
      const cards = state.boards[board].cards;
      const target = idx + dir;
      if (target < 0 || target >= cards.length) return;
      [cards[idx], cards[target]] = [cards[target], cards[idx]];
      commit("Reordered cards", "", board);
      renderApp();
    };
  });

  document.querySelectorAll("[data-w-step]").forEach(btn => {
    btn.onclick = () => {
      const card = state.boards[board].cards.find(c => c.id === btn.dataset.card);
      if (!card) return;
      const step = Number(btn.dataset.wStep);
      card.cols = Math.min(12, Math.max(3, (card.cols || 4) + step));
      commit("Resized card width", `${card.title} -> ${card.cols} cols`, board);
      renderApp();
    };
  });

  document.querySelectorAll("[data-h-step]").forEach(btn => {
    btn.onclick = () => {
      const card = state.boards[board].cards.find(c => c.id === btn.dataset.card);
      if (!card) return;
      card.rows = ((card.rows || 1) % 3) + 1;
      commit("Resized card height", `${card.title} -> ${card.rows} rows`, board);
      renderApp();
    };
  });

  // Pointer drag-to-resize on bottom-right grip (smooth column + row resizing)
  document.querySelectorAll("[data-grip]").forEach(grip => {
    grip.onpointerdown = e => {
      e.preventDefault();
      e.stopPropagation();
      const cardId = grip.dataset.grip;
      const card = state.boards[board].cards.find(c => c.id === cardId);
      const cardEl = grip.closest(".kpi-card");
      const gridEl = document.getElementById("kpi-grid");
      if (!card || !cardEl || !gridEl) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const startCols = card.cols || 4;
      const startRows = card.rows || 1;
      const colWidth = gridEl.getBoundingClientRect().width / 12;
      const rowHeight = 130;

      cardEl.classList.add("resizing");
      cardEl.setAttribute("draggable", "false");

      const onMove = ev => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const newCols = Math.min(12, Math.max(3, Math.round(startCols + dx / colWidth)));
        const newRows = Math.min(3, Math.max(1, Math.round(startRows + dy / rowHeight)));
        card.cols = newCols;
        card.rows = newRows;
        cardEl.style.gridColumn = `span ${newCols}`;
        cardEl.style.gridRow = `span ${newRows}`;
        cardEl.classList.remove("rows-1", "rows-2", "rows-3");
        cardEl.classList.add(`rows-${newRows}`);
        const badge = cardEl.querySelector(`[data-size-badge="${cardId}"]`);
        if (badge) badge.textContent = `${newCols}w × ${newRows}h`;
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        cardEl.classList.remove("resizing");
        commit("Resized card", `${card.title} -> ${card.cols}w x ${card.rows}h`, board);
        renderApp();
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    };
  });

  document.querySelectorAll("[data-edit-card]").forEach(btn => {
    btn.onclick = () => {
      const card = state.boards[board].cards.find(c => c.id === btn.dataset.editCard);
      if (card) openFormulaCardModal(card);
    };
  });

  document.querySelectorAll("[data-hide-card]").forEach(btn => {
    btn.onclick = () => {
      const card = state.boards[board].cards.find(c => c.id === btn.dataset.hideCard);
      if (card) {
        card.hidden = !card.hidden;
        commit("Toggled card visibility", card.title, board);
        renderApp();
      }
    };
  });

  document.querySelectorAll("[data-del-card]").forEach(btn => {
    btn.onclick = () => {
      const target = state.boards[board].cards.find(c => c.id === btn.dataset.delCard);
      if (!confirm(`Remove the card "${target?.title || ""}" from the dashboard?\n(You can bring back the originals with "Reset Cards" in Settings.)`)) return;
      state.boards[board].cards = state.boards[board].cards.filter(c => c.id !== btn.dataset.delCard);
      commit("Deleted card", btn.dataset.delCard, board);
      renderApp();
    };
  });

  // Drag and drop reordering
  document.querySelectorAll(".kpi-card[draggable='true']").forEach(el => {
    el.ondragstart = () => { dragCardId = el.dataset.cardId; el.classList.add("dragging"); };
    el.ondragend = () => { dragCardId = null; el.classList.remove("dragging"); };
    el.ondragover = e => e.preventDefault();
    el.ondrop = e => {
      e.preventDefault();
      const targetId = el.dataset.cardId;
      if (!dragCardId || dragCardId === targetId) return;
      const cards = state.boards[board].cards;
      const from = cards.findIndex(c => c.id === dragCardId);
      const to = cards.findIndex(c => c.id === targetId);
      if (from >= 0 && to >= 0) {
        const [moved] = cards.splice(from, 1);
        cards.splice(to, 0, moved);
        commit("Moved card", moved.title, board);
        renderApp();
      }
    };
  });

  // Table row actions
  document.querySelectorAll("[data-edit-tx]").forEach(btn => {
    btn.onclick = () => {
      const tx = state.entries.find(x => x.id === btn.dataset.editTx);
      if (tx) openEntryModal({}, tx);
    };
  });

  document.querySelectorAll("[data-del-tx]").forEach(btn => {
    btn.onclick = () => {
      const tx = state.entries.find(x => x.id === btn.dataset.delTx);
      if (!tx) return;
      if (!confirm("Soft-delete this entry? It remains in permanent history and can be restored.")) return;
      softDeleteEntity(state.entries, tx.id, "transaction", board);
      showToast("Entry soft-deleted (history kept)");
      renderApp();
    };
  });

  document.querySelectorAll("[data-undel-tx]").forEach(btn => {
    btn.onclick = () => {
      const tx = state.entries.find(x => x.id === btn.dataset.undelTx);
      if (!tx) return;
      const before = JSON.parse(JSON.stringify(tx));
      pushVersion(tx, "restore-from-delete");
      tx.deletedAt = null;
      tx.updatedAt = new Date().toISOString();
      commit("Restored deleted entry", `${tx.type} ৳${tx.amount}`, tx.board, {
        entityType: "transaction", entityId: tx.id, before, after: JSON.parse(JSON.stringify(tx))
      });
      showToast("Entry restored");
      renderApp();
    };
  });

  document.querySelectorAll("[data-tx-hist]").forEach(btn => {
    btn.onclick = () => openTransactionHistoryModal(btn.dataset.txHist);
  });

  document.querySelectorAll("[data-fn-details]").forEach(btn => {
    btn.onclick = e => {
      e.stopPropagation();
      openFunctionDetailsModal(btn.dataset.fnDetails);
    };
  });

  document.querySelectorAll("[data-settle]").forEach(btn => {
    btn.onclick = () => openReturnModal(btn.dataset.settle);
  });

  // Cash counter
  document.querySelectorAll("[data-denom]").forEach(inp => {
    inp.oninput = () => {
      const d = inp.dataset.denom;
      cc()[d] = Math.max(0, Math.floor(Number(inp.value) || 0));
      saveLocal();
      // update only the numbers — a full re-render would drop keyboard focus
      const denoms = Object.keys(cc()).map(Number);
      const physical = denoms.reduce((s, k) => s + k * (Number(cc()[k]) || 0), 0);
      const amt = document.querySelector(`[data-denom-amt="${d}"]`);
      if (amt) amt.textContent = fmtMoney(Number(d) * cc()[d]);
      const cash = computeBoardMetrics(state.activeBoard).cashInHand;
      const diff = physical - cash;
      const pEl = document.getElementById("cc-physical");
      const dEl = document.getElementById("cc-diff");
      if (pEl) pEl.textContent = fmtMoney(physical);
      if (dEl) { dEl.textContent = fmtMoney(diff); dEl.style.color = Math.abs(diff) < 0.005 ? "var(--green)" : "var(--rose)"; }
    };
    inp.onchange = () => { commit(); };
  });
  if (document.getElementById("btn-reset-counter")) {
    document.getElementById("btn-reset-counter").onclick = () => {
      Object.keys(cc()).forEach(k => { cc()[k] = 0; });
      commit();
      renderApp();
    };
  }

  // Settings
  if (document.getElementById("add-session-form")) {
    document.getElementById("add-session-form").onsubmit = e => {
      e.preventDefault();
      const val = new FormData(e.target).get("session").trim();
      if (!val) return;
      if (state.sessions.includes(val)) { showToast("That session already exists", "error"); return; }
      state.sessions.push(val);
      commit("Added session", val, board);
      showToast(`Added session ${val}`);
      renderApp();
    };
  }
  if (document.getElementById("add-cat-form")) {
    document.getElementById("add-cat-form").onsubmit = e => {
      e.preventDefault();
      const val = new FormData(e.target).get("cat").trim();
      if (!val) return;
      if (state.feeCategories[board].includes(val)) { showToast("That category already exists", "error"); return; }
      state.feeCategories[board].push(val);
      commit("Added fee category", val, board);
      showToast(`Added category ${val}`);
      renderApp();
    };
  }
  if (document.getElementById("btn-dl-json")) {
    document.getElementById("btn-dl-json").onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `financial-accountability-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      logAudit("Downloaded full backup", `entries=${state.entries.length}`, board);
      saveLocal();
      showToast("Full backup downloaded");
    };
  }
  if (document.getElementById("inp-restore-json")) {
    document.getElementById("inp-restore-json").onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        // Basic validation
        if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.entries)) {
          showToast("Invalid backup file: missing entries array", "error");
          return;
        }
        if (!confirm("Restore this backup?\n\nA fresh backup of the CURRENT database will be downloaded first. History and custom settings in the backup will replace the current state after confirmation.")) {
          e.target.value = "";
          return;
        }
        // Auto pre-restore backup of current state
        const preBlob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
        const preA = document.createElement("a");
        preA.href = URL.createObjectURL(preBlob);
        preA.download = `pre-restore-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
        preA.click();
        logAudit("Pre-restore backup created", file.name, board);
        replaceAllState(parsed);
        commit("Restored from backup", file.name, board);
        showToast("Backup restored successfully (pre-restore copy downloaded)");
        renderApp();
      } catch {
        showToast("Invalid JSON backup file", "error");
      }
    };
  }
  if (document.getElementById("btn-reset-cards")) {
    document.getElementById("btn-reset-cards").onclick = () => {
      if (!confirm("Reset all dashboard cards for this board to the defaults? Custom formula cards will be removed.")) return;
      state.boards[board].cards = defaultCards(board);
      commit("Reset dashboard cards", board, board);
      showToast("Cards reset to clean default");
      renderApp();
    };
  }
  if (document.getElementById("btn-export-csv")) {
    document.getElementById("btn-export-csv").onclick = () => {
      const rows = [["ID", "Board", "Date", "Type", "Session", "Category", "Channel", "Amount", "Note", "ClosedID"]];
      for (const x of state.entries.filter(e => e.board === board)) {
        rows.push([x.id, x.board, x.date, x.type, x.session || "", x.category || "", x.channel, x.amount, x.note || "", x.deletedAt ? "DELETED" : (x.closedId || "OPEN")]);
      }
      const cell = v => { const t = String(v ?? ""); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const csv = "\uFEFF" + rows.map(r => r.map(cell).join(",")).join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `${board}-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    };
  }
}
