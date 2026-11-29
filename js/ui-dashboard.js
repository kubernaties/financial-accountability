import { state, commit, defaultCards, replaceAllState } from "./store.js";
import { computeBoardMetrics, evaluateFormula, interpolateSubtitle, fmtMoney } from "./engine.js";
import { openEntryModal, openFormulaCardModal, openCloseAccountabilityModal, openGitHubSyncModal, showToast } from "./ui-modals.js";
import * as Sync from "./services/github-sync.js";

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
          <span>Financial Accountability Studio</span>
        </div>

        <div class="board-switch">
          <button class="board-tab ${board === "main" ? "active" : ""}" data-board="main">Main Board</button>
          <button class="board-tab ${board === "fine" ? "active" : ""}" data-board="fine">Fine Board (Separate)</button>
        </div>

        <div class="toolbar">
          <button class="btn sm" id="btn-gh-sync">☁ ${syncInfo.label}</button>
          <button class="btn sm emerald" id="btn-close-acc">✓ Accountability Done</button>
        </div>
      </header>

      <div class="subnav">
        <div class="view-tabs">
          <button class="view-tab ${currentView === "dashboard" ? "active" : ""}" data-view="dashboard">Dashboard</button>
          <button class="view-tab ${currentView === "history" ? "active" : ""}" data-view="history">All History & Ledgers</button>
          <button class="view-tab ${currentView === "closings" ? "active" : ""}" data-view="closings">Closed Accountability (${state.closings.filter(c => c.board === board).length})</button>
          <button class="view-tab ${currentView === "counter" ? "active" : ""}" data-view="counter">Cash Counter</button>
          <button class="view-tab ${currentView === "settings" ? "active" : ""}" data-view="settings">Sessions, Categories & Backup</button>
        </div>

        ${currentView === "dashboard" ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn sm ${editLayoutMode ? "primary" : ""}" id="btn-toggle-edit">${editLayoutMode ? "✓ Done Customizing" : "✎ Move / Resize / Edit Cards"}</button>
            <button class="btn sm sky" id="btn-add-formula">+ Add Formula Card</button>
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
  const visibleCards = boardCfg.cards.filter(c => editLayoutMode || !c.hidden);
  const openEntries = state.entries.filter(e => e.board === board && !e.closedId).slice(0, 12);

  return `
    <div class="quick-bar">
      <strong style="font-size:0.82rem;color:var(--muted);margin-right:4px">QUICK ACTIONS:</strong>
      ${boardCfg.quickActions.map(qa => `
        <button class="btn sm ${qa.color || "sky"}" data-qa="${qa.id}">${qa.label}</button>
      `).join("")}
      <button class="btn sm" id="btn-custom-entry">+ Any Custom Entry</button>
      <span style="margin-left:auto" class="pill">Today's Vouchers: <strong>${metrics.todayVouchers}</strong></span>
    </div>

    <div class="kpi-grid" id="kpi-grid">
      ${visibleCards.map((card, idx) => {
        let val = 0;
        let errTxt = "";
        try { val = evaluateFormula(card.formula, metrics); } catch (e) { errTxt = e.message; }
        const displayVal = errTxt ? "Formula Error" : (card.format === "number" ? val.toLocaleString() : fmtMoney(val));
        const sub = interpolateSubtitle(card.subtitle, metrics);

        return `
          <div class="kpi-card ${editLayoutMode ? "editing" : ""}"
               style="grid-column: span ${card.cols || 4}; opacity: ${card.hidden ? "0.5" : "1"}"
               data-accent="${card.accent || "sky"}"
               data-card-id="${card.id}"
               draggable="${editLayoutMode}">
            <div>
              <div class="kpi-head">
                <span class="kpi-title">${card.title}</span>
                ${editLayoutMode ? `<span class="pill">${card.cols || 4} cols</span>` : ""}
              </div>
              <div class="kpi-val">${displayVal}</div>
              <div class="kpi-sub">${errTxt || sub}</div>
            </div>

            ${editLayoutMode ? `
              <div class="card-controls">
                <button class="btn sm" data-move="-1" data-idx="${idx}" title="Move Left">←</button>
                <button class="btn sm" data-move="1" data-idx="${idx}" title="Move Right">→</button>
                <button class="btn sm" data-resize="${card.id}" title="Cycle Width">Width</button>
                <button class="btn sm sky" data-edit-card="${card.id}">Edit / Formula</button>
                <button class="btn sm" data-hide-card="${card.id}">${card.hidden ? "Show" : "Hide"}</button>
                <button class="btn sm danger" data-del-card="${card.id}">✕</button>
              </div>
            ` : ""}
          </div>
        `;
      }).join("")}
    </div>

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Open Cycle Activity (${board.toUpperCase()} Board)</h3>
        <span style="font-size:0.82rem;color:var(--muted)">Showing latest ${openEntries.length} unclosed items</span>
      </div>
      ${renderEntriesTable(openEntries)}
    </div>
  `;
}

function renderEntriesTable(entries) {
  if (!entries.length) {
    return `<p style="color:var(--muted);font-size:0.86rem;margin:6px 0">No entries yet. Use the Quick Actions bar above to add collections, vouchers, or transfers.</p>`;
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
            <tr>
              <td>${e.date}</td>
              <td><span class="pill ${e.type}">${e.type.toUpperCase()}</span> ${e.closedId ? `<span class="pill">CLOSED</span>` : ""}</td>
              <td>
                <strong>${e.category || (e.type === "principal" ? "Given to Principal" : e.type === "transfer" ? `${e.fromChannel} → ${e.toChannel}` : e.changeTarget)}</strong>
                ${e.session ? `<div style="font-size:0.75rem;color:var(--muted)">Session: ${e.session}</div>` : ""}
              </td>
              <td>${e.channel}${e.type === "principal" && e.sourceChannel && e.sourceChannel !== e.channel ? ` (from ${e.sourceChannel})` : ""}</td>
              <td>
                ${e.voucherNo ? `<span class="pill">#${e.voucherNo}</span> ` : ""}
                ${e.note || "—"}
                ${e.type === "change" ? `<span class="pill">${e.settled ? "Settled" : "Pending"}</span>` : ""}
              </td>
              <td><strong>${fmtMoney(e.amount)}</strong></td>
              <td style="white-space:nowrap">
                ${e.type === "change" && !e.settled ? `<button class="btn sm emerald" data-settle="${e.id}">Mark Returned</button>` : ""}
                <button class="btn sm" data-edit-tx="${e.id}">Edit</button>
                <button class="btn sm danger" data-del-tx="${e.id}">Del</button>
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
        <h3 class="section-title">Complete ${board.toUpperCase()} Ledger (${allBoardEntries.length} records — Open & Closed)</h3>
        <button class="btn sm sky" id="btn-export-csv">Export CSV</button>
      </div>
      ${renderEntriesTable(allBoardEntries)}
    </div>

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Audit Log (Every Edit & Action)</h3>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Board</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>
            ${state.audit.slice(0, 60).map(a => `
              <tr>
                <td style="font-size:0.78rem;color:var(--muted)">${new Date(a.at).toLocaleString()}</td>
                <td><span class="pill">${(a.board || "").toUpperCase()}</span></td>
                <td><strong>${a.action}</strong></td>
                <td>${a.detail}</td>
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
        <h3 class="section-title">Closed Accountability Batches (${board.toUpperCase()})</h3>
        <button class="btn sm emerald" id="btn-close-acc-2">+ Close Current Cycle</button>
      </div>
      ${!list.length ? `<p style="color:var(--muted);font-size:0.86rem">No closed accountability cycles yet.</p>` : `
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
                  <td><strong>${c.date}</strong><div style="font-size:0.74rem;color:var(--muted)">${c.id}</div></td>
                  <td>${c.entryCount} items</td>
                  <td>${fmtMoney(c.closedIncome)}</td>
                  <td>${fmtMoney(c.closedExpenses)}</td>
                  <td>${fmtMoney(c.closedPrincipal)}</td>
                  <td style="font-size:0.8rem">
                    I Owe Sir: <strong>${fmtMoney(c.carryNext.iOweSir)}</strong> ·
                    Sir Owes Me: <strong>${fmtMoney(c.carryNext.sirOwesMe)}</strong><br>
                    Student Change: <strong>${fmtMoney(c.carryNext.changeToStudent)}</strong> ·
                    Principal Change: <strong>${fmtMoney(c.carryNext.changeToPrincipal)}</strong>
                  </td>
                  <td>${c.note || "—"}</td>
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
  const physicalTotal = denoms.reduce((sum, d) => sum + d * (Number(state.cashCounter[d]) || 0), 0);
  const diff = physicalTotal - metrics.cashInHand;

  return `
    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Physical Cash Denomination Counter</h3>
        <button class="btn sm" id="btn-reset-counter">Reset Notes</button>
      </div>
      <div class="form-grid">
        ${denoms.map(d => `
          <div class="field" style="flex-direction:row;align-items:center;justify-content:space-between;background:var(--bg);padding:8px 12px;border-radius:10px;border:1px solid var(--border)">
            <strong>৳${d} Note</strong>
            <input type="number" min="0" data-denom="${d}" value="${state.cashCounter[d] || 0}" style="width:90px;text-align:right">
            <span style="min-width:95px;text-align:right;color:var(--sky)">${fmtMoney(d * (state.cashCounter[d] || 0))}</span>
          </div>
        `).join("")}
      </div>
      <div style="margin-top:16px;padding:14px;background:var(--panel-2);border-radius:12px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px">
        <div>Physical Counted Cash: <strong>${fmtMoney(physicalTotal)}</strong></div>
        <div>Dashboard Cash in Hand: <strong>${fmtMoney(metrics.cashInHand)}</strong></div>
        <div>Difference: <strong style="color:${diff === 0 ? "#10b981" : "#fb7185"}">${fmtMoney(diff)}</strong></div>
      </div>
    </div>
  `;
}

function renderSettingsView(board) {
  return `
    <div class="form-grid">
      <div class="section-box">
        <h3 class="section-title">Academic Sessions</h3>
        <p style="font-size:0.82rem;color:var(--muted)">Available in collection forms: ${state.sessions.join(", ")}</p>
        <form id="add-session-form" style="display:flex;gap:8px">
          <input type="text" name="session" placeholder="e.g. 2027-2028" required style="flex:1">
          <button class="btn primary" type="submit">Add Session</button>
        </form>
      </div>

      <div class="section-box">
        <h3 class="section-title">Add Fee Category (${board.toUpperCase()})</h3>
        <p style="font-size:0.82rem;color:var(--muted)">Current: ${state.feeCategories[board].join(", ")}</p>
        <form id="add-cat-form" style="display:flex;gap:8px">
          <input type="text" name="cat" placeholder="e.g. Practical Fee" required style="flex:1">
          <button class="btn primary" type="submit">Add Category</button>
        </form>
      </div>

      <div class="section-box full" style="grid-column:1/-1">
        <h3 class="section-title">JSON Backup, Restore & Reset</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
          <button class="btn sky" id="btn-dl-json">Download Full JSON Backup</button>
          <label class="btn" style="cursor:pointer">Restore JSON Backup <input type="file" id="inp-restore-json" accept=".json" style="display:none"></label>
          <button class="btn" id="btn-reset-cards">Reset ${board.toUpperCase()} Cards to Default</button>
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

  document.querySelectorAll("[data-resize]").forEach(btn => {
    btn.onclick = () => {
      const card = state.boards[board].cards.find(c => c.id === btn.dataset.resize);
      if (!card) return;
      const sizes = [3, 4, 6, 8, 12];
      card.cols = sizes[(sizes.indexOf(card.cols || 4) + 1) % sizes.length];
      commit("Resized card", `${card.title} -> ${card.cols} cols`, board);
      renderApp();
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
      state.boards[board].cards = state.boards[board].cards.filter(c => c.id !== btn.dataset.delCard);
      commit("Deleted card", btn.dataset.delCard, board);
      renderApp();
    };
  });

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
      state.entries = state.entries.filter(x => x.id !== tx.id);
      commit("Deleted entry", `${tx.type} ৳${tx.amount}`, board);
      showToast("Entry deleted");
      renderApp();
    };
  });

  document.querySelectorAll("[data-settle]").forEach(btn => {
    btn.onclick = () => {
      const tx = state.entries.find(x => x.id === btn.dataset.settle);
      if (tx) {
        tx.settled = true;
        tx.updatedAt = new Date().toISOString();
        commit("Settled change/hold", `৳${tx.amount} (${tx.note || tx.changeTarget})`, board);
        showToast("Marked as returned/settled");
        renderApp();
      }
    };
  });

  document.querySelectorAll("[data-denom]").forEach(inp => {
    inp.oninput = () => {
      state.cashCounter[inp.dataset.denom] = Math.max(0, Number(inp.value) || 0);
      commit();
      renderApp();
    };
  });
  if (document.getElementById("btn-reset-counter")) {
    document.getElementById("btn-reset-counter").onclick = () => {
      Object.keys(state.cashCounter).forEach(k => { state.cashCounter[k] = 0; });
      commit();
      renderApp();
    };
  }

  if (document.getElementById("add-session-form")) {
    document.getElementById("add-session-form").onsubmit = e => {
      e.preventDefault();
      const val = new FormData(e.target).get("session").trim();
      if (val && !state.sessions.includes(val)) {
        state.sessions.push(val);
        commit("Added session", val, board);
        showToast(`Added session ${val}`);
        renderApp();
      }
    };
  }
  if (document.getElementById("add-cat-form")) {
    document.getElementById("add-cat-form").onsubmit = e => {
      e.preventDefault();
      const val = new FormData(e.target).get("cat").trim();
      if (val && !state.feeCategories[board].includes(val)) {
        state.feeCategories[board].push(val);
        commit("Added fee category", val, board);
        showToast(`Added category ${val}`);
        renderApp();
      }
    };
  }
  if (document.getElementById("btn-dl-json")) {
    document.getElementById("btn-dl-json").onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `financial-accountability-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    };
  }
  if (document.getElementById("inp-restore-json")) {
    document.getElementById("inp-restore-json").onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        replaceAllState(parsed);
        showToast("Backup restored successfully");
        renderApp();
      } catch {
        showToast("Invalid JSON backup file", "error");
      }
    };
  }
  if (document.getElementById("btn-reset-cards")) {
    document.getElementById("btn-reset-cards").onclick = () => {
      state.boards[board].cards = defaultCards(board);
      commit("Reset dashboard cards", board, board);
      showToast("Cards reset to default");
      renderApp();
    };
  }
  if (document.getElementById("btn-export-csv")) {
    document.getElementById("btn-export-csv").onclick = () => {
      const rows = [["ID", "Board", "Date", "Type", "Session", "Category", "Channel", "Amount", "Note", "ClosedID"]];
      for (const x of state.entries.filter(e => e.board === board)) {
        rows.push([x.id, x.board, x.date, x.type, x.session || "", x.category || "", x.channel, x.amount, (x.note || "").replace(/,/g, " "), x.closedId || "OPEN"]);
      }
      const csv = rows.map(r => r.join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = `${board}-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    };
  }
}
