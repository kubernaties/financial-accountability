/**
 * Option 3: Dark Analytics & Trend Dashboard Renderer
 * Features the 4-board top switcher (Main, Fine, Personal, Temp Holding),
 * Weekly (7-day) & Monthly (6-month) smooth SVG velocity charts, docked account cards,
 * universal 1-line "lighting on dark" inline quick-entry bar, and gated Customize Layout mode.
 */
import { state, commit, escapeHtml, uid, todayStr, activeReminders, addReminder, updateReminder, softDeleteEntity, structuredCloneSafe, pushVersion } from "../store.js";
import { computeBoardMetrics, computeMonthlyHistory, computeWeeklyHistory, computeReconciliation, evaluateFormula, interpolateSubtitle, fmtMoney, changeStatus, expectedPhysicalCash, cashVerifyStatus, unpaidCrossPoolBorrows, computeDailyMapping, fineCaseSummary, computeMissingMoneyTrace, computeExpenseDivision, computeHandoverTrack } from "../engine.js";
import { openFormulaCardModal, openEntryModal, openCloseAccountabilityModal, openReturnModal, openFunctionManagerModal, openFunctionDetailsModal, showToast } from "./modals.js";
import { openModal, closeModal } from "./modal-core.js";
import { formatDateWithDay, loanAgeInfo, safeDomId, buildCashVerifyCardHtml, money } from "./helpers.js";

import { buildMoneyFlowHtml } from "./money-flow.js";
import { buildMissingMoneyHtml } from "./missing-money.js";
import { buildExpenseDivisionHtml } from "./expense-division.js";
import { renderCalendar } from "./calendar.js";
import { openLegacyImportModal } from "./modal-legacy.js";
import { renderFineCases } from "./fine-cases.js";
import { renderLedger } from "./ledger.js";
import { renderAnalytics } from "./analytics.js";
import { renderArchive } from "./archive.js";
import { renderSettings } from "./settings.js";
import { renderPersonalDashboard } from "./personal-expense.js";
import { renderHoldingPoolsDashboard } from "./holding-pools.js";
import { openGitHubSyncModal } from "./modals.js";
import * as Sync from "../services/github-sync.js";
import { getXmasStats, toggleXmasMode } from "../christmas-game.js";

let activeTab = "dashboard";
let layoutEditMode = false;
let dashChartRange = "monthly"; // "weekly" | "monthly"
let quickMode = "income"; // "income" | "expense" | "principal" | "hold"
let selectedDailyDate = null; // YYYY-MM-DD for daily mapping log

/** Renders the complete top-level application shell into #app and mounts the active tab view. */
export function renderApp() {
  const root = document.getElementById("app");
  if (!root) return;
  const board = state.activeBoard === "fine" ? "fine" : "main";
  const topMode = activeTab === "personal" ? "personal" : (activeTab === "holding" ? "holding" : board);
  const syncInfo = Sync.info();
  const xmas = getXmasStats();

  const isInstitutional = topMode === "main" || topMode === "fine";

  root.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-badge">FAS</span>
          <span>Financial Accountability Studio</span>
        </div>

        <div class="board-switch" role="tablist" aria-label="Accountability Boards">
          <button type="button" class="board-tab ${topMode === "main" ? "active" : ""}" data-board="main">Main Board</button>
          <button type="button" class="board-tab ${topMode === "fine" ? "active" : ""}" data-board="fine">Fine Board</button>
          <button type="button" class="board-tab ${topMode === "personal" ? "active" : ""}" data-board="personal">💳 Personal</button>
          <button type="button" class="board-tab ${topMode === "holding" ? "active" : ""}" data-board="holding">🧳 Temp Holding</button>
        </div>

        <div class="toolbar">
          ${isInstitutional ? `
            <button type="button" class="btn sm ${layoutEditMode ? "sky" : ""}" id="top-layout-edit-btn" title="Enable or lock card resize, edit, hide, and drag reordering">
              ${layoutEditMode ? "✔ Done Editing Layout" : "✎ Customize Layout"}
            </button>
          ` : ""}
          <button type="button" class="btn sm ${syncInfo.connected ? "emerald" : syncInfo.hasVault ? "amber" : ""}" id="top-sync-btn">
            ☁ ${esc(syncInfo.label)}
          </button>
          <button type="button" class="btn sm ${xmas.active ? "active" : ""}" id="btn-xmas-toggle" title="Toggle Christmas snowfall mini-game">
            🎄 <span id="xmas-score-val">${xmas.score.toLocaleString()}</span>
          </button>
        </div>
      </header>

      <nav class="subnav">
        <div class="view-tabs">
          <button type="button" class="view-tab ${activeTab === "dashboard" ? "active" : ""}" data-tab="dashboard">Dashboard</button>
          <button type="button" class="view-tab ${activeTab === "ledger" ? "active" : ""}" data-tab="ledger">Ledger</button>
          <button type="button" class="view-tab ${activeTab === "calendar" ? "active" : ""}" data-tab="calendar">📅 Calendar</button>
          <button type="button" class="view-tab ${activeTab === "fines" ? "active" : ""}" data-tab="fines" style="${activeTab === "fines" ? "border-color:rgba(245,158,11,0.45);color:#fbbf24" : ""}">⚖ Fine Cases</button>
          <button type="button" class="view-tab ${activeTab === "analytics" ? "active" : ""}" data-tab="analytics">Analytics &amp; Breakdown</button>
          <button type="button" class="view-tab ${activeTab === "archive" ? "active" : ""}" data-tab="archive">Closed Cycles &amp; Audit</button>
          <button type="button" class="view-tab ${activeTab === "personal" ? "active" : ""}" data-tab="personal" style="${activeTab === "personal" ? "border-color:rgba(56,189,248,0.45);color:#7dd3fc" : ""}">💳 Personal Money</button>
          <button type="button" class="view-tab ${activeTab === "holding" ? "active" : ""}" data-tab="holding" style="${activeTab === "holding" ? "border-color:rgba(167,139,250,0.45);color:#c4b5fd" : ""}">🧳 Temp Holding</button>
          <button type="button" class="view-tab ${activeTab === "settings" ? "active" : ""}" data-tab="settings">Settings &amp; Backup</button>
        </div>
      </nav>

      <main id="view-root"></main>
    </div>
  `;

  root.querySelectorAll(".board-tab").forEach(btn => {
    btn.onclick = () => {
      const target = btn.dataset.board;
      if (target === "personal") {
        activeTab = "personal";
        renderApp();
        return;
      }
      if (target === "holding") {
        activeTab = "holding";
        renderApp();
        return;
      }
      state.activeBoard = target;
      if (activeTab === "personal" || activeTab === "holding") activeTab = "dashboard";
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

  const editTopBtn = document.getElementById("top-layout-edit-btn");
  if (editTopBtn) {
    editTopBtn.onclick = () => {
      layoutEditMode = !layoutEditMode;
      if (activeTab !== "dashboard") activeTab = "dashboard";
      renderApp();
    };
  }
  document.getElementById("top-sync-btn").onclick = () => openGitHubSyncModal();
  document.getElementById("btn-xmas-toggle").onclick = () => toggleXmasMode();

  const viewRoot = document.getElementById("view-root");
  if (activeTab === "ledger") renderLedger(viewRoot);
  else if (activeTab === "calendar") renderCalendar(viewRoot);
  else if (activeTab === "fines") renderFineCases(viewRoot);
  else if (activeTab === "analytics") renderAnalytics(viewRoot);
  else if (activeTab === "archive") renderArchive(viewRoot);
  else if (activeTab === "personal") renderPersonalDashboard(viewRoot);
  else if (activeTab === "holding") renderHoldingPoolsDashboard(viewRoot);
  else if (activeTab === "settings") renderSettings(viewRoot);
  else renderDashboard(viewRoot);
}

const esc = escapeHtml;



/** Builds an interactive SVG smooth trend line chart for the Option 3 Analytics Hero (Weekly or Monthly). */
function buildTrendSvg(points) {
  const w = 640;
  const h = 165;
  const padL = 16;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(1, ...points.flatMap(m => [m.collection, m.expenses, m.handedOver]));
  const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW;

  const pointsFor = key => points.map((m, i) => {
    const x = padL + i * stepX;
    const y = padT + plotH - ((Number(m[key]) || 0) / maxVal) * plotH;
    return { x, y, val: Number(m[key]) || 0, label: m.label };
  });

  const smoothPath = pts => {
    if (!pts.length) return "";
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const colPts = pointsFor("collection");
  const expPts = pointsFor("expenses");
  const priPts = pointsFor("handedOver");

  const colLine = smoothPath(colPts);
  const expLine = smoothPath(expPts);
  const priLine = smoothPath(priPts);
  const areaPath = `${colLine} L ${colPts[colPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${colPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const gridLines = [0, 0.5, 1].map(r => {
    const y = (padT + plotH * r).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4" />`;
  }).join("");

  const xLabels = colPts.map(p =>
    `<text x="${p.x.toFixed(1)}" y="${h - 4}" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="600">${esc(p.label)}</text>`
  ).join("");

  const colDots = colPts.map(p =>
    `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#34d399" stroke="#13161f" stroke-width="2"><title>${esc(p.label)} Collection: ${fmtMoney(p.val)}</title></circle>`
  ).join("");

  const expDots = expPts.map(p =>
    `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#fb7185" stroke="#13161f" stroke-width="1.5"><title>${esc(p.label)} Expenses: ${fmtMoney(p.val)}</title></circle>`
  ).join("");

  const priDots = priPts.map(p =>
    `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#38bdf8" stroke="#13161f" stroke-width="1.5"><title>${esc(p.label)} Handed Over: ${fmtMoney(p.val)}</title></circle>`
  ).join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="Cashflow Trend">
      <defs>
        <linearGradient id="fasColArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#34d399" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${gridLines}
      <path d="${areaPath}" fill="url(#fasColArea)" />
      <path d="${priLine}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 3" />
      <path d="${expLine}" fill="none" stroke="#fb7185" stroke-width="2.2" />
      <path d="${colLine}" fill="none" stroke="#34d399" stroke-width="2.8" />
      ${priDots}
      ${expDots}
      ${colDots}
      ${xLabels}
    </svg>
  `;
}

/** Renders the entire Dashboard view for the active board into `container`. */
export function renderDashboard(container) {
  const board = state.activeBoard === "fine" ? "fine" : "main";
  const metrics = computeBoardMetrics(board);
  const recon = computeReconciliation(board);
  const series = dashChartRange === "weekly"
    ? computeWeeklyHistory(board, 7)
    : computeMonthlyHistory(board, 6).reverse();
  const cards = state.boards[board].cards || [];
  const hiddenCards = cards.filter(c => c.hidden);
  const openReturns = state.entries.filter(
    e => e.board === board && !e.closedId && !e.deletedAt && (e.type === "change" || e.type === "held") && changeStatus(e).outstanding > 0
  );
  const autoHiddenCards = [];

  const feeCats = state.feeCategories?.[board] || [];
  const expCats = state.expenseCategories || [];
  const sessions = state.sessions || ["2026-2027 (Current)", "2025-2026 (Current)", "Former / Ex-Student (Bokeya & Documents)"];

  // —— Physical cash verification (priority by active board; each team pool separate) ——
  const mainV = cashVerifyStatus("main");
  const fineV = cashVerifyStatus("fine");
  const tempV = cashVerifyStatus("temporary");
  const unpaidBorrows = unpaidCrossPoolBorrows();
  const dailyMap = computeDailyMapping(selectedDailyDate || todayStr());

  const activeHoldingPools = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt);
  const teamVerifyCards = activeHoldingPools.map(p => ({
    pool: "hold:" + p.id,
    title: "🟣 " + (p.name || "Team Pool"),
    colorClass: "cv-temp",
    colorHex: "#a855f7",
    v: cashVerifyStatus("hold:" + p.id),
    poolName: p.name || "Team Pool"
  }));

  const buildVerifyCard = (pool, title, colorClass, colorHex, v, priority = false) =>
    buildCashVerifyCardHtml({
      pool, title, colorClass, colorHex, status: v, priority,
      checkedAt: state.cashVerifications?.[pool]?.checkedAt || null
    });

  // Order is fixed by the owner's priority: Main Income first, then Fine, then everything else (collapsed).
  // The board tab decides which board the rest of the page talks about; the cards never reshuffle.
  const mainCardHtml = buildVerifyCard("main", "🔵 MAIN INCOME", "cv-main", "#38bdf8", mainV, board === "main");
  const fineCardHtml = buildVerifyCard("fine", "🟠 FINE CASH (separate)", "cv-fine", "#f59e0b", fineV, board === "fine");
  const otherCards = teamVerifyCards.map(tc => buildVerifyCard(tc.pool, tc.title, tc.colorClass, tc.colorHex, tc.v, false));
  // Personal is intentionally NOT on college dashboard — isolated on Personal tab only

  // Permanent count history for the active board's cash (newest first) — the proof trail of every physical count.
  const histRows = (state.cashVerifications?.[board]?.history || []).slice(0, 15);
  const countHistoryHtml = `
    <details class="section-box count-history" style="margin-bottom:14px">
      <summary style="cursor:pointer;font-weight:700">Count history — ${board === "fine" ? "Fine" : "Main"} cash (${(state.cashVerifications?.[board]?.history || []).length} counts)</summary>
      ${histRows.length ? `<table class="ledger-table" style="margin-top:8px"><thead><tr><th>When</th><th class="num">Expected</th><th class="num">Counted</th><th class="num">Difference</th></tr></thead><tbody>
        ${histRows.map(h => `<tr><td>${esc(new Date(h.at).toLocaleString())}</td><td class="num">${fmtMoney(h.expected)}</td><td class="num">${fmtMoney(h.physical)}</td><td class="num" style="color:${h.diff < 0 ? "#fca5a5" : h.diff > 0 ? "#7dd3fc" : "#6ee7b7"}">${h.diff === 0 ? "✓ matched" : fmtMoney(h.diff)}</td></tr>`).join("")}
      </tbody></table>` : `<p style="margin:8px 0 0;font-size:0.84rem;color:var(--text-dim)">No counts saved yet. Count your cash and press Verify Cash — every count is kept here.</p>`}
    </details>`;

  const verifyCardsHtml = `
    <div class="cash-verify-grid">
      ${mainCardHtml}${fineCardHtml}
    </div>
    ${otherCards.length ? `<details class="more-fold"><summary>🟣 Other cash held (${otherCards.length} team pool${otherCards.length === 1 ? "" : "s"})</summary><div class="cash-verify-grid">${otherCards.join("")}</div></details>` : ""}
    ${countHistoryHtml}
  `;

  // Handover track + Fine "Main took" (no loan card on Main)
  const ht = computeHandoverTrack();
  const mainLoanTotal = ht.mainTookFine;
  const loansFromFineOnly = ht.mainTookFine;
  const mainAvail = (computeBoardMetrics("main").availableBalance) || 0;
  const fineMissingRisk = ht.mainTookFine > 0.004 && mainAvail + 0.004 < ht.mainTookFine;
  const unpaidForRows = unpaidBorrows;
  const borrowRowsHtml = unpaidForRows.length ? `
      <div class="borrow-list">
        ${unpaidForRows.map(b => {
          let srcLabel = "Temporary";
          if (b.source === "fine") srcLabel = "Primary Fine";
          else if (b.sourcePoolId) {
            const hp = (state.holdingPools || []).find(p => p.id === b.sourcePoolId);
            srcLabel = hp?.kind === "secondaryFine"
              ? `Fine card: ${hp.title || hp.name || "Fine"}`
              : (hp ? `Team: ${hp.name || hp.title || "Pool"}` : "Temporary");
          }
          const dayLabel = formatDateWithDay(b.date);
          const age = loanAgeInfo(b.date);
          const exp = b.linkedExpenseId
            ? (state.entries || []).find(e => e.id === b.linkedExpenseId && !e.deletedAt)
            : null;
          return `
          <div class="borrow-row ${age.rowClass}" data-borrow-id="${esc(b.id)}">
            <div class="borrow-info">
              <strong>Main took ${fmtMoney(b.amount)} from ${esc(srcLabel)}</strong>
              <span class="borrow-purpose">${esc(b.purpose || "No purpose noted")}${b.holder ? " · given to " + esc(b.holder) : ""} · ${esc(dayLabel)}</span>
              ${exp ? `<span class="borrow-purpose">Used on Main as: ${esc(exp.category || "Expense")} ${fmtMoney(exp.amount)}</span>` : ""}
              <span class="pill amber">Expect return from Main</span>
              ${age.level !== "ok" ? `<span class="pill ${age.pillClass}">⏱ ${esc(age.label)}</span>` : age.days > 0 ? `<span class="pill" style="opacity:0.7">${age.days}d</span>` : ""}
            </div>
            <button type="button" class="btn sm emerald borrow-return-btn" data-borrow-id="${esc(b.id)}">Main returned</button>
          </div>`;
        }).join("")}
      </div>` : `<p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-dim)">No open “Main took Fine” amounts.</p>`;

  const statusPill = ht.status === "ok" ? "emerald" : ht.status === "leftover_fine" ? "amber" : ht.status === "short" ? "rose" : "amber";
  const statusTitle = ht.status === "ok" ? "✓ OK — records match cash"
    : ht.status === "leftover_fine" ? "Extra cash may belong to Fine"
    : ht.status === "short" ? "⚠ Cash is short vs records"
    : "Count cash to check";

  // Main track is Main-only — Fine physical and Fine leftovers live only on Fine board
  const mainTrackStatus = ht.status === "leftover_fine" ? "ok" : ht.status;
  const mainTrackMessage = ht.status === "leftover_fine"
    ? "Main income, expenses, and principal handover line up. Any extra cash is Fine’s — check Fine board (completely separate)."
    : ht.message;

  // Core accountability equation (same shape on Main and Fine — boards never mix)
  const givenOutAmt = metrics.stillToGetBack || 0;
  const allExpensesAmt = metrics.expenses || 0;
  const totalOutAmt = Math.round((givenOutAmt + allExpensesAmt) * 100) / 100;
  const handedPrincipalAmt = metrics.handedOverTotal || 0;
  const stillToHandAmt = metrics.stillToGivePrincipal || 0;
  const collectedAmt = metrics.collection || 0;
  const leftWithMeAmt = metrics.availableBalance || 0;
  const boardLabel = board === "fine" ? "Fine" : "Main";
  const accountabilityCardHtml = `
    <div class="section-box acct-eq-box" style="border-color:rgba(56,189,248,0.4);background:rgba(56,189,248,0.06)">
      <div class="section-head">
        <h3 class="section-title">Accountability picture — ${boardLabel}</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="pill sky">${boardLabel} only</span>
          <button type="button" class="btn sm primary" id="btn-print-summary" title="Print full accountability summary">🖨 Print summary</button>
        </div>
      </div>
      <p style="margin:0 0 12px;font-size:0.82rem;color:var(--text-soft)">
        Clear running total for this board. Advance given out + expenses = money that left your hand. Then what was already handed to Principal, and what is still to hand over.
      </p>
      <div class="acct-eq-grid">
        <div class="acct-eq-col">
          <div class="acct-eq-row"><span>Advance given out (not with me)</span><strong class="neg">${fmtMoney(givenOutAmt)}</strong></div>
          <div class="acct-eq-row"><span>+ All expenses</span><strong class="neg">${fmtMoney(allExpensesAmt)}</strong></div>
          <div class="acct-eq-row acct-eq-sum"><span>= Total out of hand</span><strong class="neg">${fmtMoney(totalOutAmt)}</strong></div>
        </div>
        <div class="acct-eq-col">
          <div class="acct-eq-row"><span>Already handed to Principal</span><strong class="neg">${fmtMoney(handedPrincipalAmt)}</strong></div>
          <div class="acct-eq-row acct-eq-sum"><span>Still to hand over</span><strong class="amber">${fmtMoney(stillToHandAmt)}</strong></div>
        </div>
        <div class="acct-eq-col">
          <div class="acct-eq-row"><span>Collected (this board)</span><strong class="pos">${fmtMoney(collectedAmt)}</strong></div>
          <div class="acct-eq-row acct-eq-sum"><span>Left with me now</span><strong class="pos">${fmtMoney(leftWithMeAmt)}</strong></div>
        </div>
      </div>
      <div class="acct-eq-formula">
        <span>Given out ${fmtMoney(givenOutAmt)}</span>
        <span class="op">+</span>
        <span>Expenses ${fmtMoney(allExpensesAmt)}</span>
        <span class="op">=</span>
        <strong>Total out ${fmtMoney(totalOutAmt)}</strong>
        <span class="sep">·</span>
        <span>Handed ${fmtMoney(handedPrincipalAmt)}</span>
        <span class="sep">·</span>
        <strong style="color:var(--amber)">Still to hand over ${fmtMoney(stillToHandAmt)}</strong>
      </div>
    </div>`;

  const handoverTrackHtml = board === "main" ? `
    ${accountabilityCardHtml}
    <div class="section-box handover-track-box" style="border-color:${mainTrackStatus === "ok" ? "rgba(16,185,129,0.45)" : mainTrackStatus === "short" ? "rgba(244,63,94,0.45)" : "rgba(245,158,11,0.45)"};background:${mainTrackStatus === "ok" ? "rgba(16,185,129,0.08)" : mainTrackStatus === "short" ? "rgba(244,63,94,0.08)" : "rgba(245,158,11,0.08)"}">
      <div class="section-head">
        <h3 class="section-title">${mainTrackStatus === "ok" ? "Main money track" : statusTitle}</h3>
        <span class="pill ${mainTrackStatus === "ok" ? "emerald" : mainTrackStatus === "short" ? "rose" : "amber"}">${mainTrackStatus === "ok" ? "OK" : mainTrackStatus === "short" ? "Short" : "Check"}</span>
      </div>
      <p style="margin:0 0 10px;font-size:0.82rem;color:var(--text-soft)">${esc(mainTrackMessage)}</p>
      <div class="data-health-grid" style="margin-bottom:8px">
        <div class="health-tile"><span>Main income</span><strong>${fmtMoney(ht.mainIncome)}</strong></div>
        <div class="health-tile"><span>All expenses</span><strong>${fmtMoney(ht.mainExpense)}</strong></div>
        <div class="health-tile"><span>Already handed to Principal</span><strong>${fmtMoney(ht.handedPrincipal)}</strong></div>
        <div class="health-tile"><span>Still to hand over</span><strong>${fmtMoney(ht.stillToPrincipal)}</strong></div>
        <div class="health-tile"><span>Given out (not with me)</span><strong>${fmtMoney(ht.givenOut)}</strong></div>
        <div class="health-tile"><span>Should still have (by records)</span><strong>${fmtMoney(ht.mainLeftByBooks)}</strong></div>
        <div class="health-tile"><span>Physical Main</span><strong>${ht.physicalMain != null ? fmtMoney(ht.physicalMain) : "—"}</strong></div>
      </div>
      ${mainTrackStatus === "ok" ? `
        <p style="margin:6px 0 0;font-size:0.82rem;color:#34d399"><strong>✓ Track OK.</strong> Main only — Fine is completely separate on Fine board.</p>
      ` : ""}
    </div>
  ` : "";

  // Fine: same accountability equation, Fine-only numbers
  const fineTrackHtml = board === "fine" ? accountabilityCardHtml : "";
  const borrowsHtml = board === "main" ? handoverTrackHtml : fineTrackHtml;

  // Visual money flow — active board sits in the middle (see money-flow.js)
  const missingTrace = computeMissingMoneyTrace(board);
  const missingPanelHtml = buildMissingMoneyHtml(missingTrace);
  const byBoard = { main: computeBoardMetrics("main"), fine: computeBoardMetrics("fine") };
  const moneyFlowSvg = buildMoneyFlowHtml({ board, metrics, recon, mainV, fineV, unpaidBorrows, caseSummary: fineCaseSummary(), teamVs: teamVerifyCards.map(t => ({ name: t.poolName, v: t.v })), byBoard });
  const expenseDivisionHtml = buildExpenseDivisionHtml(computeExpenseDivision(board));

  // People / IOUs section
  const holdEntries = state.entries.filter(
    e => e.board === board && !e.closedId && !e.deletedAt && e.type === "change" && (e.changeTarget === "hold" || !e.changeTarget) && changeStatus(e).outstanding > 0
  );
  // Actually hold target
  const whoOwesEntries = state.entries.filter(
    e => e.board === board && !e.closedId && !e.deletedAt && e.type === "change" && e.changeTarget === "hold" && changeStatus(e).outstanding > 0
  );
  const studentChangeEntries = state.entries.filter(
    e => e.board === board && !e.closedId && !e.deletedAt && e.type === "change" && e.changeTarget === "student" && changeStatus(e).outstanding > 0
  );

  const reminderList = activeReminders();
  const openReminders = reminderList.filter(r => !r.done).length;
  const notesHtml = `
    <div class="section-box notes-box" id="dash-notes-box">
      <div class="section-head">
        <h3 class="section-title">📝 Separate section — My Notes &amp; Reminders</h3>
        <span class="pill ${openReminders ? "amber" : "emerald"}">${openReminders ? openReminders + " open" : "All clear"}</span>
      </div>
      <p style="margin:0 0 10px;font-size:0.8rem;color:var(--text-soft)">
        <strong>Not Main · Not Fine.</strong> Separate personal memory only — does not change any balance.
      </p>
      <form id="dash-note-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <input type="text" name="text" required placeholder="Write a reminder for yourself…" style="flex:1;min-width:200px" maxlength="500">
        <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;color:var(--text-soft)">
          <input type="checkbox" name="pinned"> Pin
        </label>
        <button type="submit" class="btn primary sm">+ Add note</button>
      </form>
      ${reminderList.length === 0 ? `<p style="margin:0;font-size:0.83rem;color:var(--text-dim)">No notes yet.</p>` : `
        <div class="notes-list">
          ${reminderList.map(r => `
            <div class="note-row ${r.done ? "note-done" : ""} ${r.pinned ? "note-pinned" : ""}" data-note-id="${esc(r.id)}">
              <div class="note-body">
                ${r.pinned ? `<span class="pill amber" style="margin-right:6px">Pinned</span>` : ""}
                <span class="note-text">${esc(r.text)}</span>
                <div class="note-meta">${esc(r.updatedAt ? new Date(r.updatedAt).toLocaleString() : "")}</div>
              </div>
              <div class="note-actions">
                <button type="button" class="btn sm note-done-btn" data-id="${esc(r.id)}" data-done="${r.done ? "0" : "1"}">${r.done ? "Reopen" : "Done"}</button>
                <button type="button" class="btn sm note-pin-btn" data-id="${esc(r.id)}" data-pin="${r.pinned ? "0" : "1"}">${r.pinned ? "Unpin" : "Pin"}</button>
                <button type="button" class="btn sm note-edit-btn" data-id="${esc(r.id)}">Edit</button>
                <button type="button" class="btn sm rose note-del-btn" data-id="${esc(r.id)}">Remove</button>
              </div>
            </div>
          `).join("")}
        </div>
      `}
    </div>
  `;

  const showOwe = board !== "fine" && whoOwesEntries.length > 0, showIOwe = metrics.stillToGivePrincipal > 0.004 || metrics.pendingPrincipal > 0.004, showChg = studentChangeEntries.length > 0;
  const agedAdvances = whoOwesEntries
    .map(e => ({ e, age: loanAgeInfo(e.date), st: changeStatus(e) }))
    .filter(x => x.age.level === "aged" || x.age.level === "critical");
  const agedBorrows = unpaidBorrows
    .map(b => ({ b, age: loanAgeInfo(b.date) }))
    .filter(x => x.age.level === "aged" || x.age.level === "critical");
  const ageWarnHtml = (agedAdvances.length || agedBorrows.length) ? `
    <div class="section-box age-warn-banner">
      <div class="section-head">
        <h3 class="section-title">⏱ Open money older than 7 days</h3>
        <span class="pill rose">${agedAdvances.length + agedBorrows.length} item${agedAdvances.length + agedBorrows.length === 1 ? "" : "s"}</span>
      </div>
      <p style="margin:0 0 8px;font-size:0.8rem;color:var(--text-soft)">
        These still reduce what is with you. Settle or record a partial return so the picture stays honest.
      </p>
      <div class="age-warn-list">
        ${agedAdvances.map(({ e, age, st }) => {
          const who = (e.holder || e.note || "Unknown").trim() || "Unknown";
          return `<div class="age-warn-row ${age.rowClass}">
            <span><strong>${esc(who)}</strong> · advance · ${esc(age.label)}</span>
            <strong>${fmtMoney(st.outstanding)}</strong>
            <button type="button" class="btn sm" data-return-id="${esc(e.id)}">Settle</button>
          </div>`;
        }).join("")}
        ${agedBorrows.map(({ b, age }) => {
          const src = b.source === "fine" ? "Fine" : (b.sourcePoolId ? "Team" : "Temp");
          return `<div class="age-warn-row ${age.rowClass}">
            <span><strong>Loan from ${esc(src)}</strong> · ${esc(b.purpose || "borrow")} · ${esc(age.label)}</span>
            <strong>${fmtMoney(b.amount)}</strong>
            <button type="button" class="btn sm emerald borrow-return-btn" data-borrow-id="${esc(b.id)}">Return</button>
          </div>`;
        }).join("")}
      </div>
    </div>
  ` : "";
  const peopleIouHtml = !(showOwe || showIOwe || showChg) ? "" : `
    <div class="iou-grid">
      ${showOwe ? `<div class="section-box iou-card iou-card-warn">
        <div class="section-head"><h3 class="section-title">⚠ Given Out — Not With Me (RED)</h3><span class="pill rose">${fmtMoney(metrics.stillToGetBack)}</span></div>
        <p style="margin:0 0 8px;font-size:0.8rem;color:var(--text-soft)">These amounts already reduce “Left with me now”. They are <strong>not Real Expense</strong> until you settle as spent. Partial return (even ৳0.01) is allowed — add a note when you settle. Red = still expect money back or work settlement. Age: 3d watch · 7d aged · 15d critical.</p>
        ${whoOwesEntries.length ? whoOwesEntries.map(e => {
          const st = changeStatus(e);
          const personName = (e.holder || e.person || e.note || "Unknown").trim() || "Unknown";
          const dayLabel = formatDateWithDay(e.date);
          const forExp = e.forExpense === true || e.expectReturn === false;
          const age = loanAgeInfo(e.date);
          return `<div class="iou-row ${forExp ? "iou-pending-exp" : "iou-expect-return"} ${age.rowClass}">
            <div>
              <strong>${esc(personName)}</strong>
              <span class="pill ${forExp ? "amber" : "rose"}" style="margin-left:6px;font-size:0.7rem">${forExp ? "Pending expense" : "Expect return"}</span>
              ${age.level !== "ok" ? `<span class="pill ${age.pillClass}" style="margin-left:4px;font-size:0.7rem">⏱ ${esc(age.label)}</span>` : age.days > 0 ? `<span class="pill" style="margin-left:4px;font-size:0.7rem;opacity:0.75">${age.days}d</span>` : ""}
              <div class="iou-meta">${esc(dayLabel)}${e.reason ? " · " + esc(e.reason) : ""}${e.note ? " · " + esc(e.note) : ""}</div>
              ${st.returned > 0 || st.spent > 0 ? `<div class="iou-meta">Returned ${fmtMoney(st.returned)} · Spent ${fmtMoney(st.spent)} · Still out ${fmtMoney(st.outstanding)}</div>` : ""}
            </div>
            <div class="iou-actions"><strong style="color:${forExp ? "var(--amber)" : "#fca5a5"}">${fmtMoney(st.outstanding)}</strong>
              <button type="button" class="btn sm" data-return-id="${esc(e.id)}">Settle / Partial return</button>
            </div>
          </div>`;
        }).join("") : ""}
      </div>` : ""}
      ${showIOwe ? `<div class="section-box iou-card">
        <div class="section-head"><h3 class="section-title">Still to Hand Over</h3><span class="pill rose">${fmtMoney(metrics.stillToGivePrincipal)}</span></div>
        <p style="margin:0 0 8px;font-size:0.78rem;color:var(--text-soft)">
          Collection − Real Expense − <strong>expense-type advances still out</strong> − already handed to Principal.
          Expect-return advances do <strong>not</strong> reduce this number (money should come back first).
        </p>
        <div class="iou-row">
          <div><strong>Principal (still to hand over)</strong>
            <div class="iou-meta">
              Expense advances out: ${fmtMoney(metrics.expenseAdvanceOutstanding || 0)}
              · Expect-return out: ${fmtMoney(metrics.expectReturnOutstanding || 0)}
            </div>
          </div>
          <div class="iou-actions"><strong>${fmtMoney(metrics.stillToGivePrincipal)}</strong></div>
        </div>
        ${metrics.pendingPrincipal > 0 ? `<div class="iou-row">
          <div><strong>Change owed to Principal</strong></div>
          <div class="iou-actions"><strong>${fmtMoney(metrics.pendingPrincipal)}</strong></div>
        </div>` : ""}
      </div>` : ""}
      ${showChg ? `<div class="section-box iou-card">
        <div class="section-head"><h3 class="section-title">Student Change to Give Back</h3><span class="pill amber">${fmtMoney(metrics.pendingStudent)}</span></div>
        ${studentChangeEntries.length ? studentChangeEntries.map(e => {
          const st = changeStatus(e);
          const personName = (e.holder || e.person || e.note || "Student").trim() || "Student";
          const dayLabel = formatDateWithDay(e.date);
          return `<div class="iou-row">
            <div>
              <strong>${esc(personName)}</strong>
              <div class="iou-meta">${esc(dayLabel)}</div>
            </div>
            <div class="iou-actions"><strong>${fmtMoney(st.outstanding)}</strong>
              <button type="button" class="btn sm" data-return-id="${esc(e.id)}">Returned</button>
            </div>
          </div>`;
        }).join("") : ""}
      </div>` : ""}
    </div>
  `;

  // Daily money mapping log
  const catLines = Object.entries(dailyMap.categoryBreakdown || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<li><span>${esc(k)}</span><strong>${fmtMoney(v)}</strong></li>`)
    .join("") || "<li><span>No collections today</span><strong>৳0</strong></li>";

  const dailyLogHtml = `
    <div class="section-box daily-map-box">
      <div class="section-head">
        <h3 class="section-title">Daily Money Mapping &amp; Accountability Log</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input type="date" id="daily-map-date" value="${esc(dailyMap.date)}" style="max-width:160px">
          <button type="button" class="btn sm" id="btn-print-daily" title="Print this daily log">🖨 Print</button>
        </div>
      </div>
      <ol class="daily-map-steps">
        <li><span class="step-num">1</span><div><strong>Opening Cash Balance</strong><p>Carried from previous day ledger · Main expected hand cash now: ${fmtMoney(mainV.expected)}</p></div></li>
        <div class="step-detail"><ul class="cat-breakdown">${catLines}</ul></div>
        <li><span class="step-num">2</span><div><strong>Main Income Collected today</strong><p>+${fmtMoney(dailyMap.mainIncome)}</p></div></li>
        <li><span class="step-num">3</span><div><strong>Borrowed from Fine / Temporary today</strong><p>+${fmtMoney(dailyMap.borrowedTotal)}${dailyMap.dayBorrows.length ? " · " + dailyMap.dayBorrows.map(b => esc(b.purpose || b.source)).join(", ") : ""}</p></div></li>
        <li><span class="step-num">4</span><div><strong>College Expenses &amp; Outflows today</strong><p>−${fmtMoney(dailyMap.mainExpense)} expenses · −${fmtMoney(dailyMap.mainPrincipal)} handed to Principal</p></div></li>
        <li><span class="step-num">5</span><div><strong>Expected Closing vs Actual Physical</strong>
          <p>Expected: ${fmtMoney(mainV.expected)} · Physical: ${mainV.physical != null ? fmtMoney(mainV.physical) : "— not verified —"}
          ${mainV.status === "short" ? `<span class="cv-badge danger">⚠️ ${esc(mainV.label)}</span>` : mainV.status === "matched" ? `<span class="cv-badge ok">✓ MATCHED</span>` : mainV.status === "surplus" ? `<span class="cv-badge info">${esc(mainV.label)}</span>` : ""}
          </p>
        </div></li>
      </ol>
    </div>
  `;

  const visibleCardsHtml = cards.filter(c => !c.hidden).map(card => {
    let rawVal = 0;
    let errText = "";
    try {
      rawVal = evaluateFormula(card.formula, metrics);
    } catch (err) {
      errText = err.message;
    }
    if (!card.keepZero && !errText && Math.abs(rawVal) < 0.005) {
      autoHiddenCards.push(card);
      return "";
    }
    const formatted = errText ? "Formula Error" : (card.format === "number" ? String(Math.round(rawVal)) : fmtMoney(rawVal));
    const sub = errText || interpolateSubtitle(card.subtitle, metrics);
    const cols = Math.min(12, Math.max(3, Number(card.cols) || 4));
    const rows = Math.min(3, Math.max(1, Number(card.rows) || 1));

    const toolsHtml = layoutEditMode ? `
      <div class="kpi-tools">
        <button class="icon-btn" data-act="shrink" title="Narrower (-1 col)">−</button>
        <button class="icon-btn" data-act="grow" title="Wider (+1 col)">+</button>
        <button class="icon-btn" data-act="tall" title="Toggle height">↕</button>
        <button class="icon-btn" data-act="edit" title="Edit card / formula">✎</button>
        <button class="icon-btn" data-act="hide" title="Hide card">👁</button>
      </div>
    ` : (card.functionId ? `
      <div class="kpi-tools">
        <button class="icon-btn" data-act="fn-details" data-fn="${esc(card.functionId)}" title="Function details">Details</button>
      </div>
    ` : "");

    return `
      <article class="kpi-card" ${layoutEditMode ? 'draggable="true"' : ""} data-card-id="${esc(card.id)}" style="grid-column: span ${cols}; grid-row: span ${rows}">
        <div class="kpi-head">
          <div class="kpi-title">
            <span class="dot ${esc(card.accent || "sky")}"></span>
            <span>${esc(card.title)}</span>
          </div>
          ${toolsHtml}
        </div>
        <div class="kpi-value ${errText ? "danger" : ""}">${esc(formatted)}</div>
        <div class="kpi-sub">${esc(sub)}</div>
      </article>
    `;
  }).join("");

  const notePlaceholder =
    quickMode === "income"
      ? (board === "fine" ? "Student Name / Roll / Fine note..." : "Student Name / Roll (or Former student name)...")
      : quickMode === "expense"
        ? "Voucher detail (e.g. Printing, Tea, Stationery...)"
        : quickMode === "principal"
          ? "Handover note to Principal..."
          : "Person / Teacher name holding advance...";

  // Secondary Fine cards stay on Fine only — collect/remove; no loan to Main (boards fully separate)
  const secondaryFinePools = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt && p.kind === "secondaryFine");
  const secFineStats = pool => {
    const items = (pool.items || []).filter(i => !i.deletedAt);
    const totalIn = items.filter(i => i.kind !== "out").reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const totalOut = items.filter(i => i.kind === "out").reduce((s, i) => s + (Number(i.amount) || 0), 0);
    return { totalIn, totalOut, balance: Math.round((totalIn - totalOut) * 100) / 100 };
  };
  const secondaryFinesHtml = board === "fine" ? `
    <div class="section-box" style="border-color:rgba(251,191,36,0.45);background:rgba(251,191,36,0.06);margin-bottom:14px">
      <div class="section-head">
        <h3 class="section-title">Extra Fine cards (optional)</h3>
        <button type="button" class="btn sm amber" id="btn-new-sec-fine">+ Add Fine card</button>
      </div>
      <p style="margin:0 0 10px;font-size:0.8rem;color:var(--text-soft)">
        Optional cards on this Fine board only. Not linked to Main. Remove = soft-delete (Archive → Restore).
      </p>
      ${secondaryFinePools.length === 0 ? `
        <p style="margin:0;font-size:0.83rem;color:var(--text-dim)">No extra cards. Add one only when you need a separate Fine total.</p>
      ` : `
        <div class="sec-fine-grid">
          ${secondaryFinePools.map(p => {
            const st = secFineStats(p);
            const title = p.title || p.name || "Fine card";
            return `
            <div class="sec-fine-card" data-sec-fine-id="${esc(p.id)}">
              <div class="sec-fine-head">
                <strong>${esc(title)}</strong>
                <span class="pill amber">${fmtMoney(st.balance)}</span>
              </div>
              ${p.reason ? `<div class="sec-fine-reason">${esc(p.reason)}</div>` : ""}
              <div class="sec-fine-meta">Collected ${fmtMoney(st.totalIn)}</div>
              <div class="sec-fine-actions">
                <button type="button" class="btn sm primary sec-fine-collect" data-id="${esc(p.id)}">+ Collect</button>
                <button type="button" class="btn sm rose sec-fine-remove" data-id="${esc(p.id)}" title="Soft-delete — restore from Archive">Remove</button>
              </div>
            </div>`;
          }).join("")}
        </div>
      `}
    </div>
  ` : "";
  // Fine board stand-alone summary (no Main connection)
  const fineLeft = Math.round((metrics.availableBalance || 0) * 100) / 100;
  const fineCarry = state.boards?.fine?.carry || {};
  const fineCarryHold = Math.round(((Number(fineCarry.pendingHold) || 0) + (Number(fineCarry.heldMoney) || 0)) * 100) / 100;
  const fineOpenHold = Math.round(Math.max(0, (metrics.stillToGetBack || 0) - fineCarryHold) * 100) / 100;
  const fineOpenHoldEntries = (state.entries || []).filter(
    e => e.board === "fine" && !e.deletedAt && !e.closedId &&
      (e.type === "held" || (e.type === "change" && (e.changeTarget || "hold") === "hold")) &&
      changeStatus(e).outstanding > 0.004
  );
  const fineCarryHint = (metrics.stillToGetBack || 0) > 0.004 ? `
      <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(251,146,60,0.1);border:1px solid rgba(251,146,60,0.35);font-size:0.82rem;color:var(--text-soft)">
        <strong style="color:#fdba74">Where does Given out ${fmtMoney(metrics.stillToGetBack)} come from?</strong>
        <ul style="margin:6px 0 0;padding-left:18px">
          <li>Open give-out entries on Fine ledger: <strong>${fmtMoney(fineOpenHold)}</strong>
            ${fineOpenHoldEntries.length ? `· ${fineOpenHoldEntries.length} row(s)` : "· none visible"}</li>
          <li>Carry from last Accountability Done (no open entry): <strong>${fmtMoney(fineCarryHold)}</strong></li>
        </ul>
        ${fineCarryHold > 0.004 ? `
          <p style="margin:8px 0 0">Carry is left over from a previous close — it is not a new ledger line, so History may look empty for it.</p>
          <button type="button" class="btn sm amber" id="btn-clear-fine-carry-hold" style="margin-top:8px">Clear Fine carry given-out (${fmtMoney(fineCarryHold)})</button>
        ` : fineOpenHoldEntries.length ? `
          <p style="margin:8px 0 0">Open the <strong>Ledger</strong> tab (Fine board) or settle the open give-out rows. Use “No return” if that money should not stay outstanding.</p>
        ` : ""}
      </div>` : "";
  const fineSimpleHtml = board === "fine" ? `
    <div class="section-box" style="border-color:rgba(245,158,11,0.4);background:rgba(245,158,11,0.07)">
      <div class="section-head">
        <h3 class="section-title">Fine board — total & left</h3>
        <span class="pill amber">Completely separate from Main</span>
      </div>
      <p style="margin:0 0 12px;font-size:0.84rem;color:var(--text-soft);line-height:1.5">
        Fine is its <strong>own full board</strong>: collection, expenses, handover to Principal, and advances — same tools as Main, zero link to Main money or Main history.
      </p>
      <div class="data-health-grid" style="margin-bottom:10px">
        <div class="health-tile"><span>Collected</span><strong style="color:#fbbf24">${fmtMoney(metrics.collection)}</strong></div>
        <div class="health-tile"><span>Expenses</span><strong style="color:#fb7185">${fmtMoney(metrics.expenses)}</strong></div>
        <div class="health-tile"><span>Handed to Principal</span><strong style="color:#fb7185">${fmtMoney(metrics.handedOverTotal || 0)}</strong></div>
        <div class="health-tile"><span>Given out (outstanding)</span><strong style="color:#fb7185">${fmtMoney(metrics.stillToGetBack || 0)}</strong></div>
        <div class="health-tile"><span>Still with me</span><strong style="color:#34d399">${fmtMoney(fineLeft)}</strong></div>
        <div class="health-tile"><span>Physical Fine (counted)</span><strong>${fineV.physical != null ? fmtMoney(fineV.physical) : "— not verified —"}</strong></div>
      </div>
      <div style="padding:10px 12px;border-radius:10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);margin-bottom:10px;font-size:0.88rem">
        <strong>Collected</strong> ${fmtMoney(metrics.collection)}
        &nbsp;−&nbsp; <strong>expenses</strong> ${fmtMoney(metrics.expenses)}
        &nbsp;−&nbsp; <strong>handed over</strong> ${fmtMoney(metrics.handedOverTotal || 0)}
        &nbsp;−&nbsp; <strong>given out</strong> ${fmtMoney(metrics.stillToGetBack || 0)}
        &nbsp;=&nbsp; <strong style="color:#34d399">left ${fmtMoney(fineLeft)}</strong>
      </div>
      ${fineCarryHint}
    </div>
    ${secondaryFinesHtml}
  ` : "";

  container.innerHTML = `
    ${metrics.txCount === 0 ? `
    <div class="section-box legacy-banner" style="border-color:rgba(56,189,248,0.35);background:rgba(56,189,248,0.06)">
      <div><strong>Nothing recorded yet.</strong>
        <div style="font-size:0.85rem;color:var(--text-soft)">Coming from the old app? Bring every collection, handover, expense and advance over in one click — or just start with the quick bar below.</div></div>
      <button type="button" class="btn primary" id="btn-legacy-import">⬇ Import from old app</button>
    </div>` : ""}

    ${fineSimpleHtml}
    ${missingPanelHtml}

    <!-- 4 Large Color-Coded Physical Cash Verification Cards -->
    ${verifyCardsHtml}

    <!-- Universal 1-Line Lighting-on-Dark Quick-Entry Bar -->
    <div class="inline-entry-strip">
      <form id="inline-quick-form" class="inline-entry-row">
        <select id="ie-type" class="ie-type" aria-label="Entry Type">
          <option value="income" ${quickMode === "income" ? "selected" : ""}>+ Collection (Income)</option>
          <option value="expense" ${quickMode === "expense" ? "selected" : ""}>− Expense / Voucher</option>
          <option value="principal" ${quickMode === "principal" ? "selected" : ""}>⇄ Handover Principal</option>
          <option value="hold" ${quickMode === "hold" ? "selected" : ""}>⏳ Give Out / Advance</option>
        </select>

        <input type="number" step="0.01" min="0.01" id="ie-amt" class="ie-amt" placeholder="Amount (৳)" required autocomplete="off">
        <input type="text" id="ie-note" class="ie-note" placeholder="${esc(notePlaceholder)}" autocomplete="off">

        ${quickMode === "income" ? `
          <select id="ie-sess" class="ie-sess" aria-label="Academic Session">
            ${sessions.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}
          </select>
          <select id="ie-cat" class="ie-cat" aria-label="Fee Category">
            ${feeCats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
          </select>
        ` : quickMode === "expense" ? `
          <select id="ie-cat" class="ie-cat" aria-label="Expense Category">
            ${expCats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
          </select>
        ` : ""}

        <select id="ie-ch" class="ie-ch" aria-label="Payment Channel">
          <option value="cash">Hand Cash</option>
          <option value="mobile">Mobile (bKash/Nagad)</option>
          <option value="bank">Bank Account</option>
        </select>

        ${quickMode === "hold" ? `
        <select id="ie-adv-kind" class="ie-cat" aria-label="Advance type" title="What kind of advance">
          <option value="expectReturn">1) Expect full return (stays in Still to hand over)</option>
          <option value="noReturn">2) No return — salary / paid out (cuts Still to hand over now)</option>
          <option value="forExpense">3) Full expense now — will NOT come back</option>
          <option value="expensePartial">4) For expense + change may return</option>
        </select>
        <input type="month" id="ie-salary-month" class="ie-cat" style="display:none;max-width:140px" title="Optional month (e.g. salary month)" aria-label="Optional month">
        ` : ""}

        <button type="submit" class="btn primary" style="white-space:nowrap">+ Save</button>
        <button type="button" class="btn sm" id="btn-more-entry" title="Open full modal with Event, Voucher No., or Student Change">More…</button>
      </form>
    </div>

    <div class="quick-bar">
      <button class="btn" data-quick="change" data-target="student">+ Student Change</button>
      <button class="btn" data-quick="transfer">⇄ Channel Transfer</button>
      <button class="btn" id="btn-manage-fns">⚙ Functions &amp; Headings</button>
      <button class="btn ${layoutEditMode ? "sky" : ""}" id="btn-toggle-edit-layout">${layoutEditMode ? "✔ Done Layout" : "✎ Customize Layout"}</button>
      <button class="btn primary" id="btn-print-summary-bar" title="Print accountability summary">🖨 Print summary</button>
      <button class="btn danger" id="btn-close-acc" style="margin-left:auto">✔ Accountability Done</button>
    </div>

    ${ageWarnHtml}
    ${borrowsHtml}

    ${layoutEditMode ? `
      <div class="layout-edit-banner">
        <span><strong>Layout Edit Mode Active:</strong> Drag cards to reorder, use <strong>− / +</strong> to resize width, <strong>↕</strong> for height, <strong>✎</strong> to edit formulas, or <strong>👁</strong> to hide.</span>
        <div style="display:flex;gap:8px">
          <button class="btn sm" id="btn-add-card">+ Add Custom Card</button>
          <button class="btn sm primary" id="btn-exit-edit-mode">✔ Save &amp; Lock Layout</button>
        </div>
      </div>
    ` : ""}

    <div class="kpi-grid ${layoutEditMode ? "edit-mode" : ""}" id="kpi-grid">
      ${visibleCardsHtml}
    </div>

    ${(layoutEditMode && (hiddenCards.length || autoHiddenCards.length)) ? `
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:14px;font-size:0.78rem;color:var(--text-soft)">
        ${hiddenCards.length ? `<span>Hidden cards:</span>${hiddenCards.map(c => `<button class="btn sm" data-unhide="${esc(c.id)}">+ Show "${esc(c.title)}"</button>`).join("")}` : ""}
        ${autoHiddenCards.length ? `<span>Zero-value auto-hidden (${autoHiddenCards.length}): ${autoHiddenCards.map(c => esc(c.title)).join(", ")}</span>` : ""}
      </div>
    ` : ""}

    ${expenseDivisionHtml}

    ${peopleIouHtml}

    ${moneyFlowSvg}

    ${notesHtml}

    <details class="more-fold"><summary>📈 Trends &amp; account balances</summary>
    <div class="analytics-hero-grid">
      <div class="trend-chart-box">
        <div class="section-head" style="margin-bottom:4px">
          <div>
            <h3 class="section-title">Cashflow Velocity (${board === "fine" ? "Fine Board" : "Main Board"})</h3>
            <span style="font-size:0.77rem;color:var(--text-soft)">${dashChartRange === "weekly" ? "Last 7 days daily summary" : "Live 6-month summary"} · Hover points for totals</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <div class="trend-legend">
              <span><i class="dot emerald"></i> Collection</span>
              <span><i class="dot rose"></i> Expenses</span>
              <span><i class="dot sky"></i> Handed Over</span>
            </div>
            <div class="seg-toggle">
              <button type="button" class="${dashChartRange === "weekly" ? "active" : ""}" data-dash-range="weekly">Weekly</button>
              <button type="button" class="${dashChartRange === "monthly" ? "active" : ""}" data-dash-range="monthly">Monthly</button>
            </div>
          </div>
        </div>
        <div class="trend-svg-stage">
          ${buildTrendSvg(series)}
        </div>
      </div>

      <div class="docked-accounts-box">
        <div class="section-head" style="margin-bottom:10px">
          <h3 class="section-title">Docked Account Balances</h3>
          <span style="font-size:0.76rem;color:var(--text-soft)">${fmtMoney(metrics.totalLiquid)} liquid</span>
        </div>
        <div>
          <div class="account-tile">
            <div>
              <div style="font-size:0.78rem;color:var(--text-soft)">Hand Cash Drawer</div>
              <div style="font-size:0.72rem;color:var(--text-dim)">Physical cash in hand</div>
            </div>
            <strong style="font-size:1.05rem;color:var(--emerald)">${fmtMoney(metrics.cashInHand)}</strong>
          </div>
          <div class="account-tile">
            <div>
              <div style="font-size:0.78rem;color:var(--text-soft)">Mobile Banking</div>
              <div style="font-size:0.72rem;color:var(--text-dim)">bKash / Nagad wallet</div>
            </div>
            <strong style="font-size:1.05rem;color:var(--sky)">${fmtMoney(metrics.mobileBalance)}</strong>
          </div>
          <div class="account-tile">
            <div>
              <div style="font-size:0.78rem;color:var(--text-soft)">Bank Account</div>
              <div style="font-size:0.72rem;color:var(--text-dim)">Deposited institutional funds</div>
            </div>
            <strong style="font-size:1.05rem;color:var(--violet)">${fmtMoney(metrics.bankBalance)}</strong>
          </div>
        </div>
      </div>
    </div>

    </details>

    <details class="more-fold"><summary>🗓 Daily money log</summary>
    ${dailyLogHtml}
    </details>
  `;

  // Inline quick-entry handlers
  const typeSel = document.getElementById("ie-type");
  typeSel.onchange = () => {
    quickMode = typeSel.value;
    renderDashboard(container);
    setTimeout(() => document.getElementById("ie-amt")?.focus(), 15);
  };
  const advKindSel = document.getElementById("ie-adv-kind");
  const salaryMonthInp = document.getElementById("ie-salary-month");
  if (advKindSel && salaryMonthInp) {
    const syncMonth = () => {
      const show = advKindSel.value === "noReturn";
      salaryMonthInp.style.display = show ? "" : "none";
      salaryMonthInp.placeholder = "Month (optional)";
      if (!show) salaryMonthInp.value = "";
    };
    advKindSel.onchange = syncMonth;
    syncMonth();
  }

  const sessSel = document.getElementById("ie-sess");
  if (sessSel) {
    sessSel.onchange = () => {
      if (sessSel.value.toLowerCase().includes("former")) {
        const catSel = document.getElementById("ie-cat");
        if (catSel && [...catSel.options].some(o => o.value === "Certificate Fee")) {
          catSel.value = "Certificate Fee";
        }
      }
    };
  }

  document.getElementById("inline-quick-form").onsubmit = ev => {
    ev.preventDefault();
    const amt = money(document.getElementById("ie-amt").value);
    const note = (document.getElementById("ie-note").value || "").trim();
    const channel = document.getElementById("ie-ch").value || "cash";
    if (amt <= 0) {
      showToast("Enter a valid amount", "error");
      return;
    }
    const nowIso = new Date().toISOString();
    const baseEntry = {
      id: uid("TX"),
      board,
      date: todayStr(),
      amount: amt,
      channel,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      versions: []
    };

    // Main and Fine are full peer boards — same entry types, zero cross-board link
    if (quickMode === "income") {
      baseEntry.type = "income";
      baseEntry.functionId = `${board}-fn-income`;
      baseEntry.session = document.getElementById("ie-sess")?.value || sessions[0];
      baseEntry.category = document.getElementById("ie-cat")?.value || feeCats[0] || (board === "fine" ? "General Fine" : "General Collection");
      baseEntry.note = note || baseEntry.category;
    } else if (quickMode === "expense") {
      baseEntry.type = "expense";
      baseEntry.functionId = `${board}-fn-expenses`;
      baseEntry.category = document.getElementById("ie-cat")?.value || expCats[0] || "Photocopy";
      baseEntry.note = note || baseEntry.category;
    } else if (quickMode === "principal") {
      baseEntry.type = "principal";
      baseEntry.functionId = `${board}-fn-principal`;
      baseEntry.sourceChannel = channel;
      baseEntry.note = note || "Handed over to Principal";
    } else {
      baseEntry.type = "change";
      baseEntry.changeTarget = "hold";
      baseEntry.functionId = `${board}-fn-hold`;
      baseEntry.holder = note || "Advance Recipient";
      baseEntry.note = note || "Advance given out";
      baseEntry.returns = [];
      const advKind = document.getElementById("ie-adv-kind")?.value || "expectReturn";
      const salaryMonth = (document.getElementById("ie-salary-month")?.value || "").trim();
      baseEntry.handoverKind = advKind;
      baseEntry.expectReturn = advKind === "expectReturn";
      // noReturn + forExpense: money will not come back → counts as expense now → cuts Still to hand over
      const cutsStillToHand = advKind === "noReturn" || advKind === "forExpense";
      baseEntry.forExpense = cutsStillToHand || advKind === "expensePartial";
      if (salaryMonth) baseEntry.salaryMonth = salaryMonth;
      if (advKind === "noReturn") {
        baseEntry.category = baseEntry.category || "Salary / no return";
        if (salaryMonth) {
          baseEntry.note = [note || "Salary / paid out — no return", `Month ${salaryMonth}`].filter(Boolean).join(" · ");
        } else {
          baseEntry.note = note || "Paid out — no return expected";
        }
      }
      if (cutsStillToHand) {
        const spentAmt = Math.round(amt * 100) / 100;
        const spentNote = advKind === "noReturn"
          ? (salaryMonth ? `No return (salary/paid) · ${salaryMonth}` : "No return — cuts Still to hand over")
          : "Full expense at give-out — not coming back";
        baseEntry.returns = [{
          id: uid("RT"), amount: spentAmt, kind: "spent", date: baseEntry.date,
          channel: channel, note: spentNote,
          createdAt: new Date().toISOString()
        }];
        baseEntry.settled = true;
        baseEntry.expectReturn = false;
        baseEntry.forExpense = true;
      }
    }

    state.entries.unshift(baseEntry);
    commit(`Quick-added ${baseEntry.type}`, `${baseEntry.note} (${fmtMoney(amt)})`, board);
    showToast(`Saved ${fmtMoney(amt)} to ${board === "fine" ? "Fine" : "Main"} Board`);
    renderDashboard(container);
    setTimeout(() => document.getElementById("ie-amt")?.focus(), 20);
  };

  const legacyBtn = document.getElementById("btn-legacy-import");
  if (legacyBtn) legacyBtn.onclick = () => openLegacyImportModal(() => renderApp());
  document.getElementById("btn-more-entry").onclick = () => {
    openEntryModal({
      presetType: quickMode === "hold" ? "change" : quickMode,
      presetChangeTarget: quickMode === "hold" ? "hold" : ""
    });
  };

  container.querySelectorAll("[data-dash-range]").forEach(btn => {
    btn.onclick = () => {
      dashChartRange = btn.dataset.dashRange;
      renderDashboard(container);
    };
  });

  // Quick action triggers
  container.querySelectorAll("[data-quick]").forEach(btn => {
    btn.onclick = () => openEntryModal({ presetType: btn.dataset.quick, presetChangeTarget: btn.dataset.target || "" });
  });
  document.getElementById("btn-manage-fns").onclick = () => openFunctionManagerModal(board);
  document.getElementById("btn-toggle-edit-layout").onclick = () => {
    layoutEditMode = !layoutEditMode;
    renderApp();
  };
  document.getElementById("btn-close-acc").onclick = () => openCloseAccountabilityModal();

  // —— Physical cash verification ——
  container.querySelectorAll(".cv-verify-btn").forEach(btn => {
    btn.onclick = () => {
      const pool = btn.dataset.pool;
      const safeId = safeDomId(pool);
      const input = document.getElementById(`cv-phys-${safeId}`) || container.querySelector(`.cv-phys-input[data-pool="${pool}"]`);
      const val = money(input?.value);
      if (!state.cashVerifications) state.cashVerifications = {};
      if (!state.cashVerifications[pool]) state.cashVerifications[pool] = { physical: null, checkedAt: null, note: "" };
      // Save the count as a permanent snapshot: what was counted, what the system expected at that moment, and the
      // difference. History is never overwritten — it is the proof "I counted on this day and it matched / was short".
      const cvRec = state.cashVerifications[pool];
      const expectedNow = expectedPhysicalCash(pool);
      const nowIso = new Date().toISOString();
      cvRec.physical = val;
      cvRec.checkedAt = nowIso;
      cvRec.expectedAtCount = expectedNow;
      (cvRec.history ||= []).unshift({ at: nowIso, physical: val, expected: expectedNow, diff: Math.round((val - expectedNow) * 100) / 100 });
      const boardForAudit = (pool === "main" || pool === "fine") ? pool : board;
      commit(`Verified physical cash (${pool})`, `${fmtMoney(val)} counted`, boardForAudit);
      const st = cashVerifyStatus(pool);
      if (st.status === "short") showToast(st.label, "error");
      else if (st.status === "matched") showToast("✓ Cash matched!", "success");
      else showToast(st.label || "Verified", "info");
      renderDashboard(container);
    };
  });

  // Clear Fine carry given-out (phantom balance after Accountability Done)
  const clearFineCarryBtn = document.getElementById("btn-clear-fine-carry-hold");
  if (clearFineCarryBtn) {
    clearFineCarryBtn.onclick = () => {
      const carry = state.boards.fine.carry || {};
      const amt = Math.round(((Number(carry.pendingHold) || 0) + (Number(carry.heldMoney) || 0)) * 100) / 100;
      if (!(amt > 0)) return;
      if (!confirm(`Clear Fine carry given-out of ${fmtMoney(amt)}?\n\nUse only if this is an old leftover with no real person still holding Fine cash. This is logged in history.`)) return;
      const before = structuredCloneSafe(carry);
      state.boards.fine.carry = {
        ...carry,
        pendingHold: 0,
        heldMoney: 0
      };
      commit("Cleared Fine carry given-out", fmtMoney(amt), "fine", {
        entityType: "boardCarry",
        entityId: "fine",
        before,
        after: structuredCloneSafe(state.boards.fine.carry)
      });
      showToast(`Cleared Fine carry given-out ${fmtMoney(amt)}`);
      renderDashboard(container);
    };
  }

  // Fine ↔ Main loans removed — boards are fully separate. Team/temp borrows stay available if UI is shown.
  const loanCardAdd = document.getElementById("btn-loan-card-add");
  if (loanCardAdd) {
    loanCardAdd.onclick = () => openCrossPoolBorrowModal(() => renderDashboard(container));
  }

  // —— Secondary Fine accounts (separate Fine by reason) ——
  const newSecFineBtn = document.getElementById("btn-new-sec-fine");
  if (newSecFineBtn) {
    newSecFineBtn.onclick = () => openNewSecondaryFineModal(() => renderDashboard(container));
  }
  container.querySelectorAll(".sec-fine-collect").forEach(btn => {
    btn.onclick = () => openSecondaryFineCollectModal(btn.dataset.id, () => renderDashboard(container));
  });
  container.querySelectorAll(".sec-fine-remove").forEach(btn => {
    btn.onclick = () => {
      const pool = (state.holdingPools || []).find(p => p.id === btn.dataset.id);
      if (!pool || pool.deletedAt) return;
      const title = pool.title || pool.name || "Fine card";
      softDeleteEntity(state.holdingPools, pool.id, "holdingPool", "fine");
      showToast(`Removed “${title}” — restore anytime from Archive (history kept)`);
      renderDashboard(container);
    };
  });

  // —— Return unpaid borrow ——
  container.querySelectorAll(".borrow-return-btn").forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.borrowId;
      const b = (state.crossPoolBorrows || []).find(x => x.id === id);
      if (!b || b.status === "RETURNED") return;
      b.status = "RETURNED";
      b.returnedAt = new Date().toISOString();
      b.updatedAt = b.returnedAt;
      commit("Returned cross-pool borrow", `${fmtMoney(b.amount)} back to ${b.source}`, "main", {
        entityType: "crossPoolBorrow", entityId: id
      });
      showToast(`Returned ${fmtMoney(b.amount)} to ${b.source === "fine" ? "Fine Cash" : "Temporary Money"}`);
      renderDashboard(container);
    };
  });

  // —— Settle / return change entries ——
  container.querySelectorAll("[data-return-id]").forEach(btn => {
    btn.onclick = () => openReturnModal(btn.dataset.returnId);
  });

  // —— Personal notes & reminders (no money impact) ——
  const noteForm = document.getElementById("dash-note-form");
  if (noteForm) {
    noteForm.onsubmit = e => {
      e.preventDefault();
      const fd = new FormData(noteForm);
      const text = String(fd.get("text") || "").trim();
      if (!text) return;
      addReminder(text, { pinned: !!fd.get("pinned") });
      showToast("Note saved");
      renderDashboard(container);
    };
  }
  container.querySelectorAll(".note-done-btn").forEach(btn => {
    btn.onclick = () => {
      updateReminder(btn.dataset.id, { done: btn.dataset.done === "1" });
      renderDashboard(container);
    };
  });
  container.querySelectorAll(".note-pin-btn").forEach(btn => {
    btn.onclick = () => {
      updateReminder(btn.dataset.id, { pinned: btn.dataset.pin === "1" });
      renderDashboard(container);
    };
  });
  container.querySelectorAll(".note-edit-btn").forEach(btn => {
    btn.onclick = () => {
      const row = (state.reminders || []).find(r => r.id === btn.dataset.id);
      if (!row) return;
      const next = window.prompt("Edit note", row.text || "");
      if (next == null) return;
      const text = next.trim();
      if (!text) {
        showToast("Note cannot be empty", "error");
        return;
      }
      updateReminder(row.id, { text });
      showToast("Note updated");
      renderDashboard(container);
    };
  });
  container.querySelectorAll(".note-del-btn").forEach(btn => {
    btn.onclick = () => {
      if (!window.confirm("Remove this note? (Soft-delete — recoverable from history)")) return;
      softDeleteEntity(state.reminders, btn.dataset.id, "reminders", null);
      showToast("Note removed");
      renderDashboard(container);
    };
  });

  // —— Daily map date change ——
  const dailyDate = document.getElementById("daily-map-date");
  if (dailyDate) {
    dailyDate.onchange = () => {
      selectedDailyDate = dailyDate.value || todayStr();
      renderDashboard(container);
    };
  }

  // Print daily mapping
  const printBtn = document.getElementById("btn-print-daily");
  if (printBtn) {
    printBtn.onclick = () => window.print();
  }

  // Full accountability summary print (clean page for Principal / records)
  const openPrint = () => openAccountabilityPrintSummary(board, metrics);
  const printSumBtn = document.getElementById("btn-print-summary");
  if (printSumBtn) printSumBtn.onclick = openPrint;
  const printSumBar = document.getElementById("btn-print-summary-bar");
  if (printSumBar) printSumBar.onclick = openPrint;

  const addCardBtn = document.getElementById("btn-add-card");
  if (addCardBtn) addCardBtn.onclick = () => openFormulaCardModal(null);

  const exitEditBtn = document.getElementById("btn-exit-edit-mode");
  if (exitEditBtn) exitEditBtn.onclick = () => {
    layoutEditMode = false;
    renderApp();
  };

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

  // Card toolbar controls & drag-and-drop ordering (only active when layoutEditMode is enabled)
  let dragId = null;
  container.querySelectorAll(".kpi-card").forEach(el => {
    const id = el.dataset.cardId;
    const card = cards.find(c => c.id === id);
    if (!card) return;

    el.querySelectorAll("[data-act]").forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === "fn-details") {
          openFunctionDetailsModal(btn.dataset.fn, board);
          return;
        }
        if (!layoutEditMode) return;
        if (act === "shrink") { card.cols = Math.max(3, (Number(card.cols) || 4) - 1); commit("Resized card", card.title, board); renderDashboard(container); }
        else if (act === "grow") { card.cols = Math.min(12, (Number(card.cols) || 4) + 1); commit("Resized card", card.title, board); renderDashboard(container); }
        else if (act === "tall") { card.rows = ((Number(card.rows) || 1) % 3) + 1; commit("Resized card height", card.title, board); renderDashboard(container); }
        else if (act === "edit") openFormulaCardModal(card);
        else if (act === "hide") { card.hidden = true; commit("Hid card", card.title, board); showToast(`Hidden "${card.title}"`); renderDashboard(container); }
      };
    });

    if (layoutEditMode) {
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
    }
  });
}

/**
 * Modal: Main uses Fine / Team cash for a Main expense.
 * Records (1) unpaid borrow IOU so Fine still “owns” the money until repaid,
 * and optionally (2) the Main expense in the same step so nothing is lost.
 */
/**
 * Printable accountability summary for one board (Main or Fine).
 * Opens a clean window with the equation, breakdowns, open advances, and sign lines.
 */
function openAccountabilityPrintSummary(board, metrics) {
  const m = metrics || computeBoardMetrics(board);
  const label = board === "fine" ? "Fine" : "Main";
  const givenOut = m.stillToGetBack || 0;
  const expenses = m.expenses || 0;
  const totalOut = Math.round((givenOut + expenses) * 100) / 100;
  const handed = m.handedOverTotal || 0;
  const stillTo = m.stillToGivePrincipal || 0;
  const collected = m.collection || 0;
  const left = m.availableBalance || 0;
  const printedAt = new Date().toLocaleString();
  const day = todayStr();

  // Open advances still out (expect return)
  const openAdvances = (state.entries || []).filter(
    e => e.board === board && !e.closedId && !e.deletedAt &&
      (e.type === "held" || (e.type === "change" && (e.changeTarget || "hold") === "hold"))
  );
  const advanceRows = [];
  for (const e of openAdvances) {
    const st = changeStatus(e);
    if (st.outstanding <= 0.004) continue;
    const noReturn = e.forExpense === true || e.expectReturn === false || e.handoverKind === "noReturn" || e.handoverKind === "forExpense";
    if (noReturn && st.outstanding <= 0.004) continue;
    advanceRows.push({
      who: (e.holder || e.note || "Unknown").trim() || "Unknown",
      amount: st.outstanding,
      date: e.date || "",
      kind: e.handoverKind === "noReturn" ? "No return" : (noReturn ? "For expense" : "Expect return"),
      month: e.salaryMonth || "",
      note: e.note || e.reason || ""
    });
  }

  // Expense categories
  const expCats = Object.entries(m.expenseCats || {})
    .filter(([, a]) => (Number(a) || 0) > 0.004)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15);

  // Recent principal handovers (open cycle)
  const principalRows = (state.entries || [])
    .filter(e => e.board === board && e.type === "principal" && !e.deletedAt && !e.closedId)
    .slice(0, 12)
    .map(e => ({
      date: e.date || "",
      amount: Number(e.amount) || 0,
      note: e.note || "",
      receivedBy: e.receivedBy || "",
      receipt: e.receiptNo || ""
    }));

  const cash = m.cashInHand || 0;
  const mobile = m.mobileBalance || 0;
  const bank = m.bankBalance || 0;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${label} Accountability Summary — ${day}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #111; margin: 24px; font-size: 13px; line-height: 1.45; }
    h1 { font-size: 1.35rem; margin: 0 0 4px; }
    h2 { font-size: 1rem; margin: 18px 0 8px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
    .meta { color: #444; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: 600; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .eq { width: 100%; max-width: 520px; }
    .eq td:last-child { font-weight: 600; }
    .sum-row td { background: #f9fafb; font-weight: 700; }
    .highlight td { background: #fff7ed; font-weight: 700; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .box { border: 1px solid #ccc; border-radius: 6px; padding: 10px 12px; }
    .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 36px; }
    .sign div { border-top: 1px solid #333; padding-top: 6px; min-height: 56px; }
    .muted { color: #666; font-size: 0.9em; }
    @media print {
      body { margin: 12px; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="padding:8px 14px;margin-bottom:12px;cursor:pointer">Print / Save as PDF</button>
  <h1>${label} board — Accountability Summary</h1>
  <div class="meta">Date of summary: <strong>${day}</strong> · Printed: ${printedAt} · Board: <strong>${label} only</strong> (not mixed with ${label === "Main" ? "Fine" : "Main"})</div>

  <h2>1. Running totals</h2>
  <table class="eq">
    <tr><td>Collected (this board)</td><td class="num">${fmtMoney(collected)}</td></tr>
    <tr><td>Advance given out (not with me)</td><td class="num">${fmtMoney(givenOut)}</td></tr>
    <tr><td>+ All expenses</td><td class="num">${fmtMoney(expenses)}</td></tr>
    <tr class="sum-row"><td>= Total out of hand</td><td class="num">${fmtMoney(totalOut)}</td></tr>
    <tr><td>Already handed to Principal</td><td class="num">${fmtMoney(handed)}</td></tr>
    <tr class="highlight"><td>Still to hand over</td><td class="num">${fmtMoney(stillTo)}</td></tr>
    <tr class="sum-row"><td>Left with me now</td><td class="num">${fmtMoney(left)}</td></tr>
  </table>
  <p class="muted">Given out ${fmtMoney(givenOut)} + Expenses ${fmtMoney(expenses)} = Total out ${fmtMoney(totalOut)} · Handed ${fmtMoney(handed)} · Still to hand over ${fmtMoney(stillTo)}</p>

  <div class="grid">
    <div class="box">
      <h2 style="margin-top:0">2. Channels (left with me)</h2>
      <table>
        <tr><td>Hand cash</td><td class="num">${fmtMoney(cash)}</td></tr>
        <tr><td>Mobile (bKash / Nagad)</td><td class="num">${fmtMoney(mobile)}</td></tr>
        <tr><td>Bank</td><td class="num">${fmtMoney(bank)}</td></tr>
        <tr class="sum-row"><td>Total available</td><td class="num">${fmtMoney(left)}</td></tr>
      </table>
    </div>
    <div class="box">
      <h2 style="margin-top:0">3. Expense categories</h2>
      ${expCats.length ? `<table>
        <thead><tr><th>Category</th><th class="num">Amount</th></tr></thead>
        <tbody>
          ${expCats.map(([c, a]) => `<tr><td>${esc(c)}</td><td class="num">${fmtMoney(a)}</td></tr>`).join("")}
          <tr class="sum-row"><td>Total expenses</td><td class="num">${fmtMoney(expenses)}</td></tr>
        </tbody>
      </table>` : `<p class="muted">No expenses recorded on this board.</p>`}
    </div>
  </div>

  <h2>4. Advance given out — still open</h2>
  ${advanceRows.length ? `<table>
    <thead><tr><th>Date</th><th>Who</th><th>Kind</th><th>Month</th><th>Note</th><th class="num">Outstanding</th></tr></thead>
    <tbody>
      ${advanceRows.map(r => `<tr>
        <td>${esc(r.date)}</td>
        <td>${esc(r.who)}</td>
        <td>${esc(r.kind)}</td>
        <td>${esc(r.month || "—")}</td>
        <td>${esc(r.note)}</td>
        <td class="num">${fmtMoney(r.amount)}</td>
      </tr>`).join("")}
      <tr class="sum-row"><td colspan="5">Total still out</td><td class="num">${fmtMoney(givenOut)}</td></tr>
    </tbody>
  </table>` : `<p class="muted">No open advances on this board.</p>`}

  <h2>5. Handed to Principal (recent, open cycle)</h2>
  ${principalRows.length ? `<table>
    <thead><tr><th>Date</th><th>Received by</th><th>Receipt</th><th>Note</th><th class="num">Amount</th></tr></thead>
    <tbody>
      ${principalRows.map(r => `<tr>
        <td>${esc(r.date)}</td>
        <td>${esc(r.receivedBy || "—")}</td>
        <td>${esc(r.receipt || "—")}</td>
        <td>${esc(r.note)}</td>
        <td class="num">${fmtMoney(r.amount)}</td>
      </tr>`).join("")}
      <tr class="sum-row"><td colspan="4">Total handed (open cycle)</td><td class="num">${fmtMoney(handed)}</td></tr>
    </tbody>
  </table>` : `<p class="muted">No principal handovers in the open cycle.</p>`}

  <div class="sign">
    <div><strong>Prepared by</strong><br><span class="muted">Name &amp; signature</span></div>
    <div><strong>Received / checked by Principal</strong><br><span class="muted">Name, date &amp; signature</span></div>
  </div>
  <p class="muted" style="margin-top:20px">This is a personal accountability record for the ${label} board only. It does not move real money.</p>
  <script>setTimeout(function(){ window.print(); }, 300);</script>
</body>
</html>`;

  const w = window.open("", "_blank", "noopener,noreferrer,width=900,height=1000");
  if (!w) {
    showToast("Allow pop-ups to print the summary", "error");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function openCrossPoolBorrowModal(onDone, presetSource = null) {
  const allPools = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt);
  const secFines = allPools.filter(p => p.kind === "secondaryFine");
  const teamPools = allPools.filter(p => p.kind !== "secondaryFine");
  const secOpts = secFines.map(p =>
    `<option value="hold:${esc(p.id)}" ${presetSource === p.id ? "selected" : ""}>🟠 Second Fine: ${esc(p.title || p.name || "Fine")}</option>`
  ).join("");
  const teamOpts = teamPools.map(p =>
    `<option value="hold:${esc(p.id)}">🟣 Team: ${esc(p.name || p.title || "Pool")}</option>`
  ).join("");
  const expCats = state.expenseCategories || [];
  const catOpts = expCats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");

  openModal(`
    <div class="section-head">
      <h3 class="section-title">＋ Main took Team / Temp cash</h3>
      <button type="button" class="btn sm" data-close-modal>✕</button>
    </div>
    <form id="cross-borrow-form" style="display:flex;flex-direction:column;gap:12px;padding:4px 0 8px">
      <p style="margin:0;font-size:0.85rem;color:var(--text-soft)">
        Main can take cash from <strong>Team / Temp</strong> pools only. Fine money is completely separate and cannot be loaned to Main.
      </p>
      <label>Cash came from (loan source)
        <select id="cb-source" required>
          ${teamOpts || '<option value="temporary">🟣 Temporary</option>'}
        </select>
      </label>
      <label>Loan amount (৳) — even 0.01 is OK
        <input type="number" step="0.01" min="0.01" id="cb-amt" required placeholder="e.g. 200" inputmode="decimal">
      </label>
      <label>Purpose (what it was for)
        <input type="text" id="cb-purpose" placeholder="e.g. Photocopy for office — given to Caha" required>
      </label>
      <label>Given to / who held the cash (optional)
        <input type="text" id="cb-holder" placeholder="e.g. Caha">
      </label>
      <label>Date
        <input type="date" id="cb-date" value="${todayStr()}">
      </label>
      <label style="display:flex;align-items:flex-start;gap:8px;font-size:0.86rem">
        <input type="checkbox" id="cb-make-expense" checked style="margin-top:3px">
        <span>Also record <strong>Main expense</strong> now — Main ledger shows expense; Fine/Team show unpaid loan. Uncheck for pure loan (cash held on Main, repay later).</span>
      </label>
      <div id="cb-expense-fields">
        <label>Expense category
          <select id="cb-exp-cat">
            ${catOpts || '<option value="Photocopy">Photocopy</option>'}
          </select>
        </label>
        <label style="margin-top:8px;display:block">Note on Main expense (optional)
          <input type="text" id="cb-exp-note" placeholder="e.g. Paid from Fine cash — repay Fine later">
        </label>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn" data-close-modal>Cancel</button>
        <button type="submit" class="btn primary">Save relation</button>
      </div>
    </form>
  `);

  document.querySelectorAll("[data-close-modal]").forEach(b => {
    b.onclick = () => closeModal();
  });
  const expBox = document.getElementById("cb-expense-fields");
  const expChk = document.getElementById("cb-make-expense");
  if (expChk && expBox) {
    expChk.onchange = () => { expBox.style.display = expChk.checked ? "block" : "none"; };
  }

  document.getElementById("cross-borrow-form").onsubmit = ev => {
    ev.preventDefault();
    const rawSource = document.getElementById("cb-source").value;
    let source = "temporary";
    let sourcePoolId = null;
    let sourceLabel = "Temporary";
    // Fine is never a loan source — Main and Fine stay fully separate
    if (rawSource === "fine") {
      showToast("Fine cannot be loaned to Main — boards are completely separate", "error");
      return;
    }
    if (rawSource.startsWith("hold:")) {
      sourcePoolId = rawSource.slice(5);
      const hp = (state.holdingPools || []).find(p => p.id === sourcePoolId);
      if (hp?.kind === "secondaryFine") {
        showToast("Fine cards cannot be loaned to Main — boards are completely separate", "error");
        return;
      }
      source = "temporary";
      sourceLabel = hp ? `Team: ${hp.name || hp.title || "Pool"}` : "Temporary";
    } else {
      source = "temporary";
      sourceLabel = "Temporary";
    }
    const amount = money(document.getElementById("cb-amt").value);
    const purpose = (document.getElementById("cb-purpose").value || "").trim();
    const holder = (document.getElementById("cb-holder").value || "").trim();
    const date = document.getElementById("cb-date").value || todayStr();
    const makeExpense = !!document.getElementById("cb-make-expense")?.checked;
    const expCat = (document.getElementById("cb-exp-cat")?.value || "Photocopy").trim();
    const expNote = (document.getElementById("cb-exp-note")?.value || "").trim();
    if (amount <= 0 || !purpose) {
      showToast("Amount and purpose required", "error");
      return;
    }
    const now = new Date().toISOString();
    const borrowId = uid("BOR");
    let expenseId = null;

    if (makeExpense) {
      expenseId = uid("TX");
      const noteParts = [
        expNote || purpose,
        holder ? `given to ${holder}` : "",
        `cash from ${sourceLabel} (borrow ${borrowId})`
      ].filter(Boolean);
      const expense = {
        id: expenseId,
        board: "main",
        type: "expense",
        amount,
        date,
        channel: "cash",
        category: expCat || "Photocopy",
        note: noteParts.join(" · "),
        holder: holder || "",
        linkedBorrowId: borrowId,
        fundSource: "received",
        deletedAt: null,
        versions: [],
        createdAt: now,
        updatedAt: now
      };
      state.entries.unshift(expense);
    }

    const borrow = {
      id: borrowId,
      source,
      sourcePoolId,
      destination: "main",
      amount,
      purpose,
      holder: holder || "",
      date,
      status: "UNPAID",
      linkedExpenseId: expenseId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    if (!state.crossPoolBorrows) state.crossPoolBorrows = [];
    state.crossPoolBorrows.unshift(borrow);

    commit(
      "Cross-pool borrow",
      `Main borrowed ${fmtMoney(amount)} from ${sourceLabel} for ${purpose}${makeExpense ? " · Main expense recorded" : ""}`,
      "main",
      { entityType: "crossPoolBorrow", entityId: borrow.id, after: structuredCloneSafe(borrow) }
    );
    closeModal();
    showToast(
      makeExpense
        ? `Main expense ${fmtMoney(amount)} + Fine/Team loan linked — repay later`
        : `Borrowed ${fmtMoney(amount)} from ${sourceLabel} — UNPAID`
    );
    if (typeof onDone === "function") onDone();
  };
}

/** Optional Fine card on Fine board — separate total by reason; soft-delete + history. */
function openNewSecondaryFineModal(onDone) {
  openModal(`
    <div class="section-head">
      <h3 class="section-title">+ Add Fine card</h3>
      <button type="button" class="btn sm" data-close-modal>✕</button>
    </div>
    <form id="sec-fine-new-form" style="display:flex;flex-direction:column;gap:12px;padding:4px 0 8px">
      <p style="margin:0;font-size:0.85rem;color:var(--text-soft)">
        Adds an <strong>optional card</strong> on this Fine board for another total (by reason).
        Not a new Fine system. Primary Fine stays as it is. Remove later = soft-delete (full history kept).
      </p>
      <label>Card name (required)
        <input type="text" id="sf-name" required placeholder="e.g. Library desk / Special drive" maxlength="80">
      </label>
      <label>Reason / note (optional)
        <input type="text" id="sf-reason" placeholder="Why this total is separate" maxlength="200">
      </label>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button type="button" class="btn" data-close-modal>Cancel</button>
        <button type="submit" class="btn primary">Add card</button>
      </div>
    </form>
  `);
  document.querySelectorAll("[data-close-modal]").forEach(b => { b.onclick = () => closeModal(); });
  document.getElementById("sec-fine-new-form").onsubmit = ev => {
    ev.preventDefault();
    const name = (document.getElementById("sf-name").value || "").trim();
    const reason = (document.getElementById("sf-reason").value || "").trim();
    if (!name) { showToast("Enter a name", "error"); return; }
    const pool = {
      id: uid("SF"),
      title: name,
      name,
      kind: "secondaryFine",
      reason,
      items: [],
      deletedAt: null,
      closedAt: null,
      createdAt: new Date().toISOString(),
      versions: []
    };
    (state.holdingPools ||= []).unshift(pool);
    commit("Added Fine card", name, "fine", {
      entityType: "holdingPool",
      entityId: pool.id,
      after: structuredCloneSafe(pool)
    });
    closeModal();
    showToast(`Fine card “${name}” added`);
    if (typeof onDone === "function") onDone();
  };
}

/** Collect into a Second Fine account (does not mix with Primary Fine). */
function openSecondaryFineCollectModal(poolId, onDone) {
  const pool = (state.holdingPools || []).find(p => p.id === poolId && !p.deletedAt);
  if (!pool) { showToast("Second Fine not found", "error"); return; }
  const title = pool.title || pool.name || "Second Fine";
  openModal(`
    <div class="section-head">
      <h3 class="section-title">+ Collect into ${esc(title)}</h3>
      <button type="button" class="btn sm" data-close-modal>✕</button>
    </div>
    <form id="sec-fine-collect-form" style="display:flex;flex-direction:column;gap:12px;padding:4px 0 8px">
      <p style="margin:0;font-size:0.84rem;color:var(--text-soft)">
        This collection stays only in <strong>${esc(title)}</strong> — not added to Primary Fine total.
      </p>
      <label>Amount (৳)
        <input type="number" step="0.01" min="0.01" id="sfc-amt" required inputmode="decimal" placeholder="0.00">
      </label>
      <label>Channel
        <select id="sfc-ch">
          <option value="cash">Hand Cash</option>
          <option value="mobile">Mobile</option>
          <option value="bank">Bank</option>
        </select>
      </label>
      <label>Note (student / roll / reason)
        <input type="text" id="sfc-note" placeholder="Optional">
      </label>
      <label>Date
        <input type="date" id="sfc-date" value="${todayStr()}">
      </label>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button type="button" class="btn" data-close-modal>Cancel</button>
        <button type="submit" class="btn primary">Save collection</button>
      </div>
    </form>
  `);
  document.querySelectorAll("[data-close-modal]").forEach(b => { b.onclick = () => closeModal(); });
  document.getElementById("sec-fine-collect-form").onsubmit = ev => {
    ev.preventDefault();
    const amount = money(document.getElementById("sfc-amt").value);
    if (amount <= 0) { showToast("Enter a valid amount", "error"); return; }
    const item = {
      id: uid("SFI"),
      kind: "in",
      amount,
      channel: document.getElementById("sfc-ch").value || "cash",
      note: (document.getElementById("sfc-note").value || "").trim(),
      date: document.getElementById("sfc-date").value || todayStr(),
      createdAt: new Date().toISOString(),
      deletedAt: null
    };
    if (!Array.isArray(pool.items)) pool.items = [];
    pool.items.unshift(item);
    commit("Second Fine collection", `${title}: ${fmtMoney(amount)}`, "fine", {
      entityType: "holdingPool", entityId: pool.id
    });
    closeModal();
    showToast(`Collected ${fmtMoney(amount)} into ${title}`);
    if (typeof onDone === "function") onDone();
  };
}
