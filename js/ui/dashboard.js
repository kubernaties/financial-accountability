/**
 * Dashboard View Renderer
 * Renders the top KPI card grid (with drag-and-drop reordering, resize/edit/hide controls),
 * quick action buttons, channel balances, pending returns & held money tracker,
 * and reconciliation banner for the active board.
 */
import { state, commit, escapeHtml } from "../store.js";
import { computeBoardMetrics, computeReconciliation, evaluateFormula, interpolateSubtitle, fmtMoney, changeStatus } from "../engine.js";
import { openFormulaCardModal, openEntryModal, openCloseAccountabilityModal, openReturnModal, openFunctionManagerModal, openFunctionDetailsModal, showToast } from "./modals.js";

import { renderLedger } from "./ledger.js";
import { renderAnalytics } from "./analytics.js";
import { renderArchive } from "./archive.js";
import { renderSettings } from "./settings.js";
import { openGitHubSyncModal } from "./modals.js";
import * as Sync from "../services/github-sync.js";
import { getXmasStats, toggleXmasMode } from "../christmas-game.js";

let activeTab = "dashboard";

/** Renders the complete top-level application shell into #app and mounts the active tab view. */
export function renderApp() {
  const root = document.getElementById("app");
  if (!root) return;
  const board = state.activeBoard === "fine" ? "fine" : "main";
  const syncInfo = Sync.info();
  const xmas = getXmasStats();

  root.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-badge">FAS</span>
          <span>Financial Accountability Studio</span>
        </div>

        <div class="board-switch" role="tablist" aria-label="Accountability Boards">
          <button type="button" class="board-tab ${board === "main" ? "active" : ""}" data-board="main">Main Board</button>
          <button type="button" class="board-tab ${board === "fine" ? "active" : ""}" data-board="fine">Fine Board</button>
        </div>

        <div class="toolbar">
          <button type="button" class="btn sm ${syncInfo.connected ? "emerald" : syncInfo.hasVault ? "amber" : ""}" id="top-sync-btn">
            ☁ ${esc(syncInfo.label)}
          </button>
          <button type="button" class="btn sm ${xmas.active ? "active" : ""}" id="btn-xmas-toggle" title="Toggle festive snowfall mini-game">
            🎄 <span id="xmas-score-val">${xmas.score.toLocaleString()}</span>
          </button>
        </div>
      </header>

      <nav class="subnav">
        <div class="view-tabs">
          <button type="button" class="view-tab ${activeTab === "dashboard" ? "active" : ""}" data-tab="dashboard">Dashboard</button>
          <button type="button" class="view-tab ${activeTab === "ledger" ? "active" : ""}" data-tab="ledger">Ledger</button>
          <button type="button" class="view-tab ${activeTab === "analytics" ? "active" : ""}" data-tab="analytics">Analytics &amp; Breakdown</button>
          <button type="button" class="view-tab ${activeTab === "archive" ? "active" : ""}" data-tab="archive">Closed Cycles &amp; Audit</button>
          <button type="button" class="view-tab ${activeTab === "settings" ? "active" : ""}" data-tab="settings">Settings &amp; Backup</button>
        </div>
      </nav>

      <main id="view-root"></main>
    </div>
  `;

  root.querySelectorAll(".board-tab").forEach(btn => {
    btn.onclick = () => {
      if (state.activeBoard === btn.dataset.board) return;
      state.activeBoard = btn.dataset.board;
      commit("", "", state.activeBoard);
      renderApp();
    };
  });

  root.querySelectorAll(".view-tab").forEach(btn => {
    btn.onclick = () => {
      activeTab = btn.dataset.tab;
      renderApp();
    };
  });

  document.getElementById("top-sync-btn").onclick = () => openGitHubSyncModal();
  document.getElementById("btn-xmas-toggle").onclick = () => toggleXmasMode();

  const viewRoot = document.getElementById("view-root");
  if (activeTab === "ledger") renderLedger(viewRoot);
  else if (activeTab === "analytics") renderAnalytics(viewRoot);
  else if (activeTab === "archive") renderArchive(viewRoot);
  else if (activeTab === "settings") renderSettings(viewRoot);
  else renderDashboard(viewRoot);
}

const esc = escapeHtml;

/** Renders the entire Dashboard view for the active board into `container`. */
export function renderDashboard(container) {
  const board = state.activeBoard;
  const metrics = computeBoardMetrics(board);
  const recon = computeReconciliation(board);
  const cards = state.boards[board].cards || [];
  const hiddenCards = cards.filter(c => c.hidden);
  const openReturns = state.entries.filter(
    e => e.board === board && !e.closedId && !e.deletedAt && (e.type === "change" || e.type === "held") && changeStatus(e).outstanding > 0
  );
  const autoHiddenCards = [];

  const visibleCardsHtml = cards.filter(c => !c.hidden).map(card => {
    let rawVal = 0;
    let errText = "";
    try {
      rawVal = evaluateFormula(card.formula, metrics);
    } catch (err) {
      errText = err.message;
    }
    if (card.autoHideZero && !errText && Math.abs(rawVal) < 0.005) {
      autoHiddenCards.push(card);
      return "";
    }
    const formatted = errText ? "Formula Error" : (card.format === "number" ? String(Math.round(rawVal)) : fmtMoney(rawVal));
    const sub = errText || interpolateSubtitle(card.subtitle, metrics);
    const cols = Math.min(12, Math.max(3, Number(card.cols) || 4));
    const rows = Math.min(3, Math.max(1, Number(card.rows) || 1));

    return `
      <article class="kpi-card" draggable="true" data-card-id="${esc(card.id)}" style="grid-column: span ${cols}; grid-row: span ${rows}">
        <div class="kpi-head">
          <div class="kpi-title">
            <span class="dot ${esc(card.accent || "sky")}"></span>
            <span>${esc(card.title)}</span>
          </div>
          <div class="kpi-tools">
            ${card.functionId ? `<button class="icon-btn" data-act="fn-details" data-fn="${esc(card.functionId)}" title="Function details">Details</button>` : ""}
            <button class="icon-btn" data-act="shrink" title="Narrower (-1 col)">−</button>
            <button class="icon-btn" data-act="grow" title="Wider (+1 col)">+</button>
            <button class="icon-btn" data-act="tall" title="Toggle height">↕</button>
            <button class="icon-btn" data-act="edit" title="Edit card / formula">✎</button>
            <button class="icon-btn" data-act="hide" title="Hide card">👁</button>
          </div>
        </div>
        <div class="kpi-value ${errText ? "danger" : ""}">${esc(formatted)}</div>
        <div class="kpi-sub">${esc(sub)}</div>
      </article>
    `;
  }).join("");

  container.innerHTML = `
    <div class="recon-banner ${recon.status}">
      <span>${recon.status === "ok" ? "✔" : "⚠"} ${esc(recon.message)}</span>
      <span style="font-size:0.78rem;opacity:0.85">Drawer: ${fmtMoney(metrics.totalLiquid)} · ${metrics.txCount} open entries</span>
    </div>

    <div class="quick-bar">
      <button class="btn primary" data-quick="income">+ Receive Collection</button>
      <button class="btn" data-quick="expense">+ Record Expense</button>
      <button class="btn" data-quick="principal">+ Handover to Principal</button>
      <button class="btn" data-quick="change" data-target="hold">+ Give Out / Advance</button>
      <button class="btn" data-quick="change" data-target="student">+ Student Change</button>
      <button class="btn" data-quick="transfer">⇄ Channel Transfer</button>
      <button class="btn" id="btn-manage-fns">⚙ Functions & Headings</button>
      <button class="btn" id="btn-add-card">+ Custom Card</button>
      <button class="btn danger" id="btn-close-acc" style="margin-left:auto">✔ Accountability Done</button>
    </div>

    <div class="kpi-grid" id="kpi-grid">
      ${visibleCardsHtml}
    </div>

    ${(hiddenCards.length || autoHiddenCards.length) ? `
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:14px;font-size:0.78rem;color:var(--text-soft)">
        ${hiddenCards.length ? `<span>Hidden cards:</span>${hiddenCards.map(c => `<button class="btn sm" data-unhide="${esc(c.id)}">+ Show "${esc(c.title)}"</button>`).join("")}` : ""}
        ${autoHiddenCards.length ? `<span>Zero-value auto-hidden (${autoHiddenCards.length}): ${autoHiddenCards.map(c => esc(c.title)).join(", ")}</span>` : ""}
      </div>
    ` : ""}

    <div class="split-2">
      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Channel Balances (${board === "fine" ? "Fine Board" : "Main Board"})</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">Physical drawer breakdown</span>
        </div>
        <div class="channel-row"><span>Hand Cash</span><strong>${fmtMoney(metrics.cashInHand)}</strong></div>
        <div class="channel-row"><span>Mobile Banking (bKash / Nagad)</span><strong>${fmtMoney(metrics.mobileBalance)}</strong></div>
        <div class="channel-row"><span>Bank Account</span><strong>${fmtMoney(metrics.bankBalance)}</strong></div>
        <div class="channel-row"><span>Total Physical / Liquid</span><strong>${fmtMoney(metrics.totalLiquid)}</strong></div>
      </div>

      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Still to Get Back & Pending Returns (${openReturns.length})</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">${fmtMoney(metrics.stillToGetBack + metrics.holdingForOthers)} total</span>
        </div>
        ${openReturns.length === 0 ? `<p style="font-size:0.83rem;color:var(--text-dim);margin:6px 0">All advances and pending change entries are settled.</p>` :
          openReturns.slice(0, 6).map(e => {
            const st = changeStatus(e);
            const isHold = e.type === "held" || e.changeTarget === "hold";
            const label = isHold ? `Held by ${e.holder || e.note || "Someone"}` : (e.changeTarget === "principal" ? "Change to Principal" : "Change to Student");
            return `
              <div class="channel-row">
                <div>
                  <strong style="font-size:0.85rem">${esc(label)}</strong>
                  <div style="font-size:0.75rem;color:var(--text-soft)">${esc(e.date)} · ${esc(e.note || e.reason || "No note")} (Out: ${fmtMoney(st.outstanding)} / ${fmtMoney(st.amount)})</div>
                </div>
                <button class="btn sm primary" data-settle="${esc(e.id)}">${isHold ? "Settle" : "Return"}</button>
              </div>
            `;
          }).join("")}
      </div>
    </div>
  `;

  // Quick action triggers
  container.querySelectorAll("[data-quick]").forEach(btn => {
    btn.onclick = () => openEntryModal({ presetType: btn.dataset.quick, presetChangeTarget: btn.dataset.target || "" });
  });
  document.getElementById("btn-manage-fns").onclick = () => openFunctionManagerModal(board);
  document.getElementById("btn-add-card").onclick = () => openFormulaCardModal(null);
  document.getElementById("btn-close-acc").onclick = () => openCloseAccountabilityModal();

  container.querySelectorAll("[data-settle]").forEach(btn => {
    btn.onclick = () => openReturnModal(btn.dataset.settle);
  });
  container.querySelectorAll("[data-unhide]").forEach(btn => {
    btn.onclick = () => {
      const card = cards.find(c => c.id === btn.dataset.unhide);
      if (card) {
        card.hidden = false;
        commit("Unhid card", card.title, board);
        renderDashboard(container);
      }
    };
  });

  // Card toolbar controls & drag-and-drop ordering
  let dragId = null;
  container.querySelectorAll(".kpi-card").forEach(el => {
    const id = el.dataset.cardId;
    const card = cards.find(c => c.id === id);
    if (!card) return;

    el.querySelectorAll("[data-act]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === "fn-details") openFunctionDetailsModal(btn.dataset.fn, board);
        else if (act === "shrink") { card.cols = Math.max(3, (Number(card.cols) || 4) - 1); commit("Resized card", card.title, board); renderDashboard(container); }
        else if (act === "grow") { card.cols = Math.min(12, (Number(card.cols) || 4) + 1); commit("Resized card", card.title, board); renderDashboard(container); }
        else if (act === "tall") { card.rows = ((Number(card.rows) || 1) % 3) + 1; commit("Resized card height", card.title, board); renderDashboard(container); }
        else if (act === "edit") openFormulaCardModal(card);
        else if (act === "hide") { card.hidden = true; commit("Hid card", card.title, board); showToast(`Hidden "${card.title}"`); renderDashboard(container); }
      };
    });

    el.addEventListener("dragstart", () => { dragId = id; el.classList.add("dragging"); });
    el.addEventListener("dragend", () => { el.classList.remove("dragging"); });
    el.addEventListener("dragover", e => { e.preventDefault(); });
    el.addEventListener("drop", e => {
      e.preventDefault();
      if (!dragId || dragId === id) return;
      const fromIdx = cards.findIndex(c => c.id === dragId);
      const toIdx = cards.findIndex(c => c.id === id);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = cards.splice(fromIdx, 1);
      cards.splice(toIdx, 0, moved);
      commit("Reordered dashboard cards", moved.title, board);
      renderDashboard(container);
    });
  });
}
