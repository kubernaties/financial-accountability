/**
 * Option 3: Dark Analytics & Trend Dashboard Renderer
 * Features the 4-board top switcher (Main, Fine, Personal, Temp Holding),
 * Weekly (7-day) & Monthly (6-month) smooth SVG velocity charts, docked account cards,
 * universal 1-line "lighting on dark" inline quick-entry bar, and gated Customize Layout mode.
 */
import { state, commit, escapeHtml, uid, todayStr } from "../store.js";
import { computeBoardMetrics, computeMonthlyHistory, computeWeeklyHistory, computeReconciliation, evaluateFormula, interpolateSubtitle, fmtMoney, changeStatus, expectedPhysicalCash, cashVerifyStatus, unpaidCrossPoolBorrows, computeDailyMapping } from "../engine.js";
import { openFormulaCardModal, openEntryModal, openCloseAccountabilityModal, openReturnModal, openFunctionManagerModal, openFunctionDetailsModal, showToast } from "./modals.js";
import { openModal, closeModal } from "./modal-core.js";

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
  else if (activeTab === "analytics") renderAnalytics(viewRoot);
  else if (activeTab === "archive") renderArchive(viewRoot);
  else if (activeTab === "personal") renderPersonalDashboard(viewRoot);
  else if (activeTab === "holding") renderHoldingPoolsDashboard(viewRoot);
  else if (activeTab === "settings") renderSettings(viewRoot);
  else renderDashboard(viewRoot);
}

const esc = escapeHtml;

/** e.g. "2026-12-12" -> "Saturday" */
function weekdayName(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T12:00:00");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: "long" });
}

function formatDateWithDay(dateStr) {
  if (!dateStr) return "";
  const day = weekdayName(dateStr);
  return day ? `${day}, ${dateStr}` : dateStr;
}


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
  const persV = cashVerifyStatus("personal");
  const unpaidBorrows = unpaidCrossPoolBorrows();
  const dailyMap = computeDailyMapping(todayStr());

  const activeHoldingPools = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt);
  const teamVerifyCards = activeHoldingPools.map(p => ({
    pool: "hold:" + p.id,
    title: "🟣 " + (p.name || "Team Pool"),
    colorClass: "cv-temp",
    colorHex: "#a855f7",
    v: cashVerifyStatus("hold:" + p.id),
    poolName: p.name || "Team Pool"
  }));

  const verifyBadge = (v) => {
    if (v.status === "matched") return `<span class="cv-badge ok">${esc(v.label)}</span>`;
    if (v.status === "short") return `<span class="cv-badge danger">${esc(v.label)}</span>`;
    if (v.status === "surplus") return `<span class="cv-badge info">${esc(v.label)}</span>`;
    return `<span class="cv-badge neutral">Not verified yet</span>`;
  };

  const buildVerifyCard = (pool, title, colorClass, colorHex, v, priority = false) => {
    const safeId = String(pool).replace(/[^a-zA-Z0-9_-]/g, "_");
    const physVal = v.physical != null ? String(v.physical) : "";
    const checked = state.cashVerifications?.[pool]?.checkedAt
      ? new Date(state.cashVerifications[pool].checkedAt).toLocaleString()
      : "Never";
    return `
      <article class="cash-verify-card ${colorClass}${priority ? " cv-priority" : ""}" data-pool="${esc(pool)}">
        <div class="cv-header" style="border-color:${colorHex}">
          <span class="cv-title">${esc(title)}${priority ? ' <span class="cv-prio-tag">FOCUS</span>' : ""}</span>
          ${verifyBadge(v)}
        </div>
        <div class="cv-body">
          <div class="cv-expected">
            <span class="cv-label">System Expected (Hand Cash)</span>
            <strong class="cv-amount">${fmtMoney(v.expected)}</strong>
          </div>
          <div class="cv-input-row">
            <label class="cv-label" for="cv-phys-${esc(safeId)}">Actual Physical Cash on Hand (৳)</label>
            <div class="cv-input-group">
              <input type="number" step="0.01" id="cv-phys-${esc(safeId)}" class="cv-phys-input" data-pool="${esc(pool)}" value="${esc(physVal)}" placeholder="Count & type total ৳">
              <button type="button" class="btn sm primary cv-verify-btn" data-pool="${esc(pool)}">Verify Cash</button>
            </div>
          </div>
          <div class="cv-meta">Last checked: ${esc(checked)}</div>
        </div>
      </article>
    `;
  };

  // Priority order: active board first, then others, each team pool as its own card
  const orderedVerifyCards = [];
  const pushCard = (pool, title, colorClass, colorHex, v, isPrio) => {
    orderedVerifyCards.push(buildVerifyCard(pool, title, colorClass, colorHex, v, isPrio));
  };

  if (board === "fine") {
    pushCard("fine", "🟠 FINE CASH", "cv-fine", "#f59e0b", fineV, true);
    pushCard("main", "🔵 MAIN INCOME", "cv-main", "#38bdf8", mainV, false);
  } else {
    pushCard("main", "🔵 MAIN INCOME", "cv-main", "#38bdf8", mainV, true);
    pushCard("fine", "🟠 FINE CASH", "cv-fine", "#f59e0b", fineV, false);
  }
  // Each team / temporary holding pool = separate card
  for (const tc of teamVerifyCards) {
    pushCard(tc.pool, tc.title, tc.colorClass, tc.colorHex, tc.v, false);
  }
  if (!teamVerifyCards.length) {
    pushCard("temporary", "🟣 TEMPORARY / TEAM (none open)", "cv-temp", "#a855f7", cashVerifyStatus("temporary"), false);
  }
  pushCard("personal", "🟢 PERSONAL / OTHER", "cv-pers", "#10b981", persV, false);

  const verifyCardsHtml = `
    <div class="cash-verify-grid">
      ${orderedVerifyCards.join("")}
    </div>
  `;

  // Unpaid cross-pool borrowings list
  const borrowsHtml = unpaidBorrows.length ? `
    <div class="section-box unpaid-borrows-box">
      <div class="section-head">
        <h3 class="section-title">Unpaid Cross-Pool Borrowings</h3>
        <span class="pill amber">${unpaidBorrows.length} unpaid</span>
      </div>
      <div class="borrow-list">
        ${unpaidBorrows.map(b => {
          let srcLabel = "Temporary Money (Purple)";
          if (b.source === "fine") srcLabel = "Fine Cash (Orange)";
          else if (b.sourcePoolId) {
            const hp = (state.holdingPools || []).find(p => p.id === b.sourcePoolId);
            srcLabel = hp ? `Team: ${hp.name || "Pool"}` : "Temporary Money";
          }
          const dayLabel = formatDateWithDay(b.date);
          return `
          <div class="borrow-row" data-borrow-id="${esc(b.id)}">
            <div class="borrow-info">
              <strong>Main borrowed ${fmtMoney(b.amount)} from ${esc(srcLabel)}</strong>
              <span class="borrow-purpose">${esc(b.purpose || "No purpose noted")} · ${esc(dayLabel)}</span>
              <span class="pill rose">UNPAID</span>
            </div>
            <button type="button" class="btn sm emerald borrow-return-btn" data-borrow-id="${esc(b.id)}">Return Cash</button>
          </div>`;
        }).join("")}
      </div>
    </div>
  ` : `
    <div class="section-box unpaid-borrows-box" style="opacity:0.75">
      <div class="section-head"><h3 class="section-title">Unpaid Cross-Pool Borrowings</h3><span class="pill emerald">None</span></div>
      <p style="margin:0;font-size:0.85rem;color:var(--text-soft)">No unpaid borrows between Fine / Temporary → Main.</p>
    </div>
  `;

  // Visual money flow SVG
  const borrowFromFine = unpaidBorrows.filter(b => b.source === "fine").reduce((s, b) => s + b.amount, 0);
  const borrowFromTemp = unpaidBorrows.filter(b => b.source === "temporary").reduce((s, b) => s + b.amount, 0);
  const whoOwesMe = metrics.stillToGetBack || 0;
  const whoIOwe = metrics.stillToGivePrincipal || 0;
  const studentChange = metrics.pendingStudent || 0;
  const mainShort = mainV.status === "short" ? Math.abs(mainV.diff) : 0;

  const moneyFlowSvg = `
    <div class="section-box money-flow-box">
      <div class="section-head">
        <h3 class="section-title">Visual Money Flow &amp; Accountability Map</h3>
        <span style="font-size:0.76rem;color:var(--text-soft)">Live relationships across pools</span>
      </div>
      <div class="money-flow-stage">
        <svg viewBox="0 0 920 280" class="money-flow-svg" aria-label="Money flow diagram">
          <defs>
            <marker id="arrowOrange" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#f59e0b"/></marker>
            <marker id="arrowPurple" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#a855f7"/></marker>
            <marker id="arrowGreen" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#10b981"/></marker>
            <marker id="arrowRed" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#f43f5e"/></marker>
            <marker id="arrowAmber" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#fbbf24"/></marker>
            <filter id="glowOrange"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <filter id="glowPurple"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          </defs>
          <!-- Source pools left -->
          <rect x="20" y="40" width="150" height="56" rx="12" fill="rgba(245,158,11,0.15)" stroke="#f59e0b" stroke-width="2"/>
          <text x="95" y="65" text-anchor="middle" fill="#fbbf24" font-size="13" font-weight="700">Fine Cash</text>
          <text x="95" y="82" text-anchor="middle" fill="#fcd34d" font-size="11">${fmtMoney(fineV.expected)}</text>

          <rect x="20" y="160" width="150" height="56" rx="12" fill="rgba(168,85,247,0.15)" stroke="#a855f7" stroke-width="2"/>
          <text x="95" y="185" text-anchor="middle" fill="#c084fc" font-size="13" font-weight="700">Temporary</text>
          <text x="95" y="202" text-anchor="middle" fill="#d8b4fe" font-size="11">${fmtMoney(tempV.expected)}</text>

          <!-- Center Main -->
          <rect x="320" y="90" width="180" height="80" rx="14" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="2.5"/>
          <text x="410" y="122" text-anchor="middle" fill="#7dd3fc" font-size="15" font-weight="800">MAIN INCOME</text>
          <text x="410" y="145" text-anchor="middle" fill="#bae6fd" font-size="13">${fmtMoney(mainV.expected)}</text>

          <!-- Right targets -->
          <rect x="680" y="20" width="200" height="48" rx="10" fill="rgba(16,185,129,0.12)" stroke="#10b981" stroke-width="1.5"/>
          <text x="780" y="40" text-anchor="middle" fill="#6ee7b7" font-size="12" font-weight="700">Who Owes Me</text>
          <text x="780" y="56" text-anchor="middle" fill="#a7f3d0" font-size="11">${fmtMoney(whoOwesMe)}</text>

          <rect x="680" y="85" width="200" height="48" rx="10" fill="rgba(244,63,94,0.12)" stroke="#f43f5e" stroke-width="1.5"/>
          <text x="780" y="105" text-anchor="middle" fill="#fb7185" font-size="12" font-weight="700">Who I Owe / Principal</text>
          <text x="780" y="121" text-anchor="middle" fill="#fda4af" font-size="11">${fmtMoney(whoIOwe)}</text>

          <rect x="680" y="150" width="200" height="48" rx="10" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" stroke-width="1.5"/>
          <text x="780" y="170" text-anchor="middle" fill="#fcd34d" font-size="12" font-weight="700">Student Change Back</text>
          <text x="780" y="186" text-anchor="middle" fill="#fde68a" font-size="11">${fmtMoney(studentChange)}</text>

          ${mainShort > 0 ? `
          <rect x="680" y="215" width="200" height="48" rx="10" fill="rgba(239,68,68,0.2)" stroke="#ef4444" stroke-width="2" stroke-dasharray="6 3"/>
          <text x="780" y="235" text-anchor="middle" fill="#fca5a5" font-size="12" font-weight="800">⚠️ MISSING CASH</text>
          <text x="780" y="252" text-anchor="middle" fill="#fecaca" font-size="12">−${fmtMoney(mainShort)}</text>
          ` : `
          <rect x="680" y="215" width="200" height="48" rx="10" fill="rgba(16,185,129,0.08)" stroke="#34d399" stroke-width="1" stroke-dasharray="4 3"/>
          <text x="780" y="242" text-anchor="middle" fill="#6ee7b7" font-size="12" font-weight="600">Physical cash OK</text>
          `}

          <!-- Arrows left → center -->
          ${borrowFromFine > 0 ? `
          <path d="M170 68 C240 68, 280 110, 320 120" fill="none" stroke="#f59e0b" stroke-width="2.5" marker-end="url(#arrowOrange)" filter="url(#glowOrange)"/>
          <text x="240" y="58" text-anchor="middle" fill="#fbbf24" font-size="11" font-weight="700">borrow ${fmtMoney(borrowFromFine)}</text>
          ` : ""}
          ${borrowFromTemp > 0 ? `
          <path d="M170 188 C240 188, 280 150, 320 140" fill="none" stroke="#a855f7" stroke-width="2.5" marker-end="url(#arrowPurple)" filter="url(#glowPurple)"/>
          <text x="240" y="210" text-anchor="middle" fill="#c084fc" font-size="11" font-weight="700">borrow ${fmtMoney(borrowFromTemp)}</text>
          ` : ""}

          <!-- Arrows center → right -->
          <path d="M500 110 C580 80, 620 50, 680 44" fill="none" stroke="#10b981" stroke-width="2" marker-end="url(#arrowGreen)"/>
          <path d="M500 130 C580 120, 620 110, 680 109" fill="none" stroke="#f43f5e" stroke-width="2" marker-end="url(#arrowRed)"/>
          <path d="M500 150 C580 165, 620 170, 680 174" fill="none" stroke="#fbbf24" stroke-width="2" marker-end="url(#arrowAmber)"/>
          ${mainShort > 0 ? `<path d="M500 160 C580 200, 620 230, 680 239" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="5 3" marker-end="url(#arrowRed)"/>` : ""}
        </svg>
      </div>
    </div>
  `;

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

  const peopleIouHtml = `
    <div class="iou-grid">
      <div class="section-box iou-card">
        <div class="section-head"><h3 class="section-title">Who Owes Me</h3><span class="pill emerald">${fmtMoney(metrics.stillToGetBack)}</span></div>
        ${whoOwesEntries.length ? whoOwesEntries.map(e => {
          const st = changeStatus(e);
          const personName = (e.holder || e.person || e.note || "Unknown").trim() || "Unknown";
          const dayLabel = formatDateWithDay(e.date);
          return `<div class="iou-row">
            <div>
              <strong>${esc(personName)}</strong>
              <div class="iou-meta">${esc(dayLabel)}${e.reason ? " · " + esc(e.reason) : ""}</div>
            </div>
            <div class="iou-actions"><strong>${fmtMoney(st.outstanding)}</strong>
              <button type="button" class="btn sm" data-return-id="${esc(e.id)}">Settle / Mark Paid</button>
            </div>
          </div>`;
        }).join("") : `<p class="empty-hint">No outstanding advances.</p>`}
      </div>
      <div class="section-box iou-card">
        <div class="section-head"><h3 class="section-title">Who I Owe</h3><span class="pill rose">${fmtMoney(metrics.stillToGivePrincipal)}</span></div>
        <div class="iou-row">
          <div><strong>Principal (still to hand over)</strong><div class="iou-meta">Net position after collection − expenses − handed</div></div>
          <div class="iou-actions"><strong>${fmtMoney(metrics.stillToGivePrincipal)}</strong></div>
        </div>
        ${metrics.pendingPrincipal > 0 ? `<div class="iou-row">
          <div><strong>Change owed to Principal</strong></div>
          <div class="iou-actions"><strong>${fmtMoney(metrics.pendingPrincipal)}</strong></div>
        </div>` : ""}
      </div>
      <div class="section-box iou-card">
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
        }).join("") : `<p class="empty-hint">No pending student change.</p>`}
      </div>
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
        <input type="date" id="daily-map-date" value="${esc(dailyMap.date)}" style="max-width:160px">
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
    if (card.autoHideZero && !errText && Math.abs(rawVal) < 0.005) {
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

  container.innerHTML = `
    <div class="recon-banner ${recon.status}">
      <span>${recon.status === "ok" ? "✔" : "⚠"} ${esc(recon.message)}</span>
      <span style="font-size:0.78rem;opacity:0.85">Drawer: ${fmtMoney(metrics.totalLiquid)} · ${metrics.txCount} open entries</span>
    </div>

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

        <button type="submit" class="btn primary" style="white-space:nowrap">+ Save</button>
        <button type="button" class="btn sm" id="btn-more-entry" title="Open full modal with Event, Voucher No., or Student Change">More…</button>
      </form>
    </div>

    <div class="quick-bar">
      <button class="btn" data-quick="change" data-target="student">+ Student Change</button>
      <button class="btn" data-quick="transfer">⇄ Channel Transfer</button>
      <button class="btn amber" id="btn-cross-borrow">⇄ Borrow / Payback</button>
      <button class="btn" id="btn-manage-fns">⚙ Functions &amp; Headings</button>
      <button class="btn ${layoutEditMode ? "sky" : ""}" id="btn-toggle-edit-layout">${layoutEditMode ? "✔ Done Layout" : "✎ Customize Layout"}</button>
      <button class="btn danger" id="btn-close-acc" style="margin-left:auto">✔ Accountability Done</button>
    </div>

    ${borrowsHtml}
    ${moneyFlowSvg}
    ${peopleIouHtml}
    ${dailyLogHtml}

    ${layoutEditMode ? `
      <div class="layout-edit-banner">
        <span><strong>Layout Edit Mode Active:</strong> Drag cards to reorder, use <strong>− / +</strong> to resize width, <strong>↕</strong> for height, <strong>✎</strong> to edit formulas, or <strong>👁</strong> to hide.</span>
        <div style="display:flex;gap:8px">
          <button class="btn sm" id="btn-add-card">+ Add Custom Card</button>
          <button class="btn sm primary" id="btn-exit-edit-mode">✔ Save &amp; Lock Layout</button>
        </div>
      </div>
    ` : ""}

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

    <div class="kpi-grid ${layoutEditMode ? "edit-mode" : ""}" id="kpi-grid">
      ${visibleCardsHtml}
    </div>

    ${(layoutEditMode && (hiddenCards.length || autoHiddenCards.length)) ? `
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:14px;font-size:0.78rem;color:var(--text-soft)">
        ${hiddenCards.length ? `<span>Hidden cards:</span>${hiddenCards.map(c => `<button class="btn sm" data-unhide="${esc(c.id)}">+ Show "${esc(c.title)}"</button>`).join("")}` : ""}
        ${autoHiddenCards.length ? `<span>Zero-value auto-hidden (${autoHiddenCards.length}): ${autoHiddenCards.map(c => esc(c.title)).join(", ")}</span>` : ""}
      </div>
    ` : ""}

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Still to Get Back &amp; Pending Returns (${openReturns.length})</h3>
        <span style="font-size:0.78rem;color:var(--text-soft)">${fmtMoney(metrics.stillToGetBack + metrics.holdingForOthers)} total open</span>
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
  `;

  // Inline quick-entry handlers
  const typeSel = document.getElementById("ie-type");
  typeSel.onchange = () => {
    quickMode = typeSel.value;
    renderDashboard(container);
    setTimeout(() => document.getElementById("ie-amt")?.focus(), 15);
  };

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
    const amt = Math.round((Number(document.getElementById("ie-amt").value) || 0) * 100) / 100;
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

    if (quickMode === "income") {
      baseEntry.type = "income";
      baseEntry.functionId = `${board}-fn-income`;
      baseEntry.session = document.getElementById("ie-sess")?.value || sessions[0];
      baseEntry.category = document.getElementById("ie-cat")?.value || feeCats[0] || "General Collection";
      baseEntry.note = note || baseEntry.category;
    } else if (quickMode === "expense") {
      baseEntry.type = "expense";
      baseEntry.functionId = `${board}-fn-expenses`;
      baseEntry.category = document.getElementById("ie-cat")?.value || expCats[0] || "Miscellaneous Voucher";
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
    }

    state.entries.unshift(baseEntry);
    commit(`Quick-added ${baseEntry.type}`, `${baseEntry.note} (${fmtMoney(amt)})`, board);
    showToast(`Saved ${fmtMoney(amt)} to ${board === "fine" ? "Fine" : "Main"} Board`);
    renderDashboard(container);
    setTimeout(() => document.getElementById("ie-amt")?.focus(), 20);
  };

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
      const safeId = String(pool).replace(/[^a-zA-Z0-9_-]/g, "_");
      const input = document.getElementById(`cv-phys-${safeId}`) || container.querySelector(`.cv-phys-input[data-pool="${pool}"]`);
      const val = Math.round((Number(input?.value) || 0) * 100) / 100;
      if (!state.cashVerifications) state.cashVerifications = {};
      if (!state.cashVerifications[pool]) state.cashVerifications[pool] = { physical: null, checkedAt: null, note: "" };
      state.cashVerifications[pool].physical = val;
      state.cashVerifications[pool].checkedAt = new Date().toISOString();
      const boardForAudit = (pool === "main" || pool === "fine") ? pool : board;
      commit(`Verified physical cash (${pool})`, `${fmtMoney(val)} counted`, boardForAudit);
      const st = cashVerifyStatus(pool);
      if (st.status === "short") showToast(st.label, "error");
      else if (st.status === "matched") showToast("✓ Cash matched!", "success");
      else showToast(st.label || "Verified", "info");
      renderDashboard(container);
    };
  });

  // —— Cross-pool borrow modal ——
  const borrowBtn = document.getElementById("btn-cross-borrow");
  if (borrowBtn) {
    borrowBtn.onclick = () => openCrossPoolBorrowModal(() => renderDashboard(container));
  }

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

  // —— Daily map date change ——
  const dailyDate = document.getElementById("daily-map-date");
  if (dailyDate) {
    dailyDate.onchange = () => {
      // Re-render with selected date by temporarily computing mapping — full re-render uses today by default;
      // for simplicity re-render dashboard (mapping always uses todayStr in template; enhance if needed)
      renderDashboard(container);
    };
  }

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

/** Modal to record a cross-pool borrow (Fine or Temporary → Main). */
function openCrossPoolBorrowModal(onDone) {
  const teamPools = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt);
  const teamOpts = teamPools.map(p =>
    `<option value="hold:${esc(p.id)}">🟣 Team: ${esc(p.name || "Pool")}</option>`
  ).join("");

  openModal(`
    <div class="modal-card" style="max-width:480px">
      <div class="modal-head">
        <h2>⇄ Borrow / Payback</h2>
        <button type="button" class="icon-btn" data-close-modal>×</button>
      </div>
      <form id="cross-borrow-form" class="modal-body" style="display:flex;flex-direction:column;gap:12px">
        <p style="margin:0;font-size:0.85rem;color:var(--text-soft)">
          Pull cash from Fine Cash or a specific Team / Temporary pool into Main for an urgent expense.
          This is <strong>not</strong> Main income — it stays an unpaid IOU until returned.
        </p>
        <label>Source Pool
          <select id="cb-source" required>
            <option value="fine">🟠 Fine Cash</option>
            ${teamOpts || '<option value="temporary">🟣 Temporary (no open teams)</option>'}
          </select>
        </label>
        <label>Amount (৳)
          <input type="number" step="0.01" min="0.01" id="cb-amt" required placeholder="e.g. 5000">
        </label>
        <label>Purpose / Expense Linked
          <input type="text" id="cb-purpose" placeholder="e.g. Exam Printing, Generator Fuel" required>
        </label>
        <label>Date
          <input type="date" id="cb-date" value="${todayStr()}">
        </label>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn" data-close-modal>Cancel</button>
          <button type="submit" class="btn primary">Record Borrow</button>
        </div>
      </form>
    </div>
  `);

  document.querySelectorAll("[data-close-modal]").forEach(b => {
    b.onclick = () => closeModal();
  });

  document.getElementById("cross-borrow-form").onsubmit = ev => {
    ev.preventDefault();
    const rawSource = document.getElementById("cb-source").value;
    let source = rawSource;
    let sourcePoolId = null;
    let sourceLabel = "Fine Cash";
    if (rawSource === "fine") {
      source = "fine";
      sourceLabel = "Fine Cash";
    } else if (rawSource.startsWith("hold:")) {
      source = "temporary";
      sourcePoolId = rawSource.slice(5);
      const hp = (state.holdingPools || []).find(p => p.id === sourcePoolId);
      sourceLabel = hp ? `Team: ${hp.name || "Pool"}` : "Temporary";
    } else {
      source = "temporary";
      sourceLabel = "Temporary";
    }
    const amount = Math.round((Number(document.getElementById("cb-amt").value) || 0) * 100) / 100;
    const purpose = (document.getElementById("cb-purpose").value || "").trim();
    const date = document.getElementById("cb-date").value || todayStr();
    if (amount <= 0 || !purpose) {
      showToast("Amount and purpose required", "error");
      return;
    }
    const now = new Date().toISOString();
    const borrow = {
      id: uid("BOR"),
      source,
      sourcePoolId,
      destination: "main",
      amount,
      purpose,
      date,
      status: "UNPAID",
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };
    if (!state.crossPoolBorrows) state.crossPoolBorrows = [];
    state.crossPoolBorrows.unshift(borrow);
    commit(
      "Cross-pool borrow",
      `Main borrowed ${fmtMoney(amount)} from ${sourceLabel} for ${purpose}`,
      "main",
      { entityType: "crossPoolBorrow", entityId: borrow.id }
    );
    closeModal();
    showToast(`Borrowed ${fmtMoney(amount)} from ${sourceLabel} — UNPAID`);
    if (typeof onDone === "function") onDone();
  };
}
