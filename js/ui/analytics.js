/**
 * Analytics & Breakdown View
 * Smooth velocity charts + day-by-day arrow relation graph + category breakdowns.
 */
import { state, escapeHtml } from "../store.js";
import {
  computeBoardMetrics,
  computeMonthlyHistory,
  computeWeeklyHistory,
  computeDailyRelationHistory,
  fmtMoney
} from "../engine.js";
import { formatDateWithDay } from "./helpers.js";

const esc = escapeHtml;
let chartRange = "monthly"; // "weekly" | "monthly"
let relationDays = 14;

function renderSmoothTrendSvg(points) {
  const w = 780;
  const h = 185;
  const padL = 18;
  const padR = 18;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(1, ...points.flatMap(p => [p.collection, p.expenses, p.handedOver]));
  const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW;

  const mapSeries = key => points.map((pt, i) => ({
    x: padL + i * stepX,
    y: padT + plotH - ((Number(pt[key]) || 0) / maxVal) * plotH,
    val: Number(pt[key]) || 0,
    label: pt.label
  }));

  const smooth = pts => {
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

  const colPts = mapSeries("collection");
  const expPts = mapSeries("expenses");
  const priPts = mapSeries("handedOver");
  const colLine = smooth(colPts);
  const expLine = smooth(expPts);
  const priLine = smooth(priPts);
  const areaPath = `${colLine} L ${colPts[colPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${colPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const grid = [0, 0.5, 1].map(r => {
    const y = (padT + plotH * r).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(255,255,255,0.07)" stroke-dasharray="4 4" />`;
  }).join("");

  const labels = colPts.map(p =>
    `<text x="${p.x.toFixed(1)}" y="${h - 5}" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="600">${esc(p.label)}</text>`
  ).join("");

  const dots = (pts, color, titlePrefix, radius = 4) => pts.map(p =>
    `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${radius}" fill="${color}" stroke="#0f1419" stroke-width="2"><title>${esc(p.label)} ${titlePrefix}: ${fmtMoney(p.val)}</title></circle>`
  ).join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:190px;overflow:visible" aria-label="Cashflow trend">
      <defs>
        <linearGradient id="anaColGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#34d399" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${grid}
      <path d="${areaPath}" fill="url(#anaColGrad)" />
      <path d="${priLine}" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-dasharray="5 4" />
      <path d="${expLine}" fill="none" stroke="#fb7185" stroke-width="2.4" />
      <path d="${colLine}" fill="none" stroke="#34d399" stroke-width="3" />
      ${dots(priPts, "#38bdf8", "Handed Over", 3.5)}
      ${dots(expPts, "#fb7185", "Expenses", 3.5)}
      ${dots(colPts, "#34d399", "Collection", 4)}
      ${labels}
    </svg>
  `;
}

/** Day-by-day horizontal timeline with colored relation arrows between successive days. */
function renderDayRelationGraph(days) {
  if (!days.length) return `<p class="empty-hint">No daily history yet.</p>`;

  const maxAbs = Math.max(1, ...days.map(d => Math.max(
    d.collection, d.expenses, d.handedOver, Math.abs(d.net), d.borrowIn, d.borrowOut
  )));

  const nodes = days.map((d, i) => {
    const netCls = d.net > 0.005 ? "net-pos" : d.net < -0.005 ? "net-neg" : "net-flat";
    const barIn = Math.round((d.collection / maxAbs) * 100);
    const barOut = Math.round(((d.expenses + d.handedOver) / maxAbs) * 100);
    const topArrows = d.arrows.slice(0, 4).map(a => {
      const cls =
        a.type === "in" || a.type === "borrow-in" ? "arr-in" :
        a.type === "out" || a.type === "borrow-out" ? "arr-out" :
        a.type === "principal" ? "arr-prin" : "arr-adv";
      const arrow =
        a.type === "in" || a.type === "borrow-in" ? "↓" :
        a.type === "principal" ? "→" : "↑";
      return `<span class="rel-chip ${cls}" title="${esc(a.label)}">${arrow} ${esc(a.label.slice(0, 18))}: ${fmtMoney(a.amount)}</span>`;
    }).join("");

    return `
      <div class="rel-day-node" data-iso="${esc(d.iso)}">
        <div class="rel-day-head">
          <strong>${esc(d.weekday)}</strong>
          <span>${esc(d.iso.slice(5))}</span>
        </div>
        <div class="rel-bars">
          <div class="rel-bar in" style="width:${barIn}%" title="Collection"></div>
          <div class="rel-bar out" style="width:${barOut}%" title="Outflows"></div>
        </div>
        <div class="rel-amounts">
          <span class="c-in">+${fmtMoney(d.collection)}</span>
          <span class="c-out">−${fmtMoney(d.expenses + d.handedOver)}</span>
        </div>
        <div class="rel-net ${netCls}">Net ${fmtMoney(d.net)}</div>
        <div class="rel-chips">${topArrows || `<span class="rel-chip muted">No moves</span>`}</div>
        ${d.borrowIn || d.borrowOut ? `<div class="rel-borrow">
          ${d.borrowIn ? `<span class="arr-in">⇄ in ${fmtMoney(d.borrowIn)}</span>` : ""}
          ${d.borrowOut ? `<span class="arr-out">⇄ out ${fmtMoney(d.borrowOut)}</span>` : ""}
        </div>` : ""}
      </div>
      ${i < days.length - 1 ? `<div class="rel-arrow-bridge" aria-hidden="true">
        <svg viewBox="0 0 40 24" width="40" height="24"><path d="M4 12 H28" stroke="url(#relGrad)" stroke-width="2.5" fill="none" marker-end="url(#relArrowHead)"/></svg>
      </div>` : ""}
    `;
  }).join("");

  return `
    <div class="rel-timeline-wrap">
      <svg width="0" height="0" aria-hidden="true">
        <defs>
          <linearGradient id="relGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#38bdf8"/>
            <stop offset="100%" stop-color="#a855f7"/>
          </linearGradient>
          <marker id="relArrowHead" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#a855f7"/>
          </marker>
        </defs>
      </svg>
      <div class="rel-timeline">
        ${nodes}
      </div>
    </div>
  `;
}

export function renderAnalytics(container) {
  const board = state.activeBoard;
  const metrics = computeBoardMetrics(board);
  const series = chartRange === "weekly"
    ? computeWeeklyHistory(board, 7)
    : computeMonthlyHistory(board, 6).reverse();
  const relation = computeDailyRelationHistory(board, relationDays);

  const renderBars = (obj, colorVar) => {
    const rows = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((s, [, v]) => s + v, 0) || 1;
    if (!rows.length) return `<p style="font-size:0.82rem;color:var(--text-dim)">No recorded data yet.</p>`;
    return rows.map(([k, v]) => {
      const pct = Math.min(100, Math.round((v / total) * 100));
      return `
        <div class="ana-bar-row">
          <div class="ana-bar-labels">
            <span>${esc(k)}</span>
            <strong>${fmtMoney(v)} (${pct}%)</strong>
          </div>
          <div class="ana-bar-track">
            <div class="ana-bar-fill" style="width:${pct}%;background:${colorVar}"></div>
          </div>
        </div>
      `;
    }).join("");
  };

  container.innerHTML = `
    <div class="section-box ana-hero">
      <div class="section-head">
        <div>
          <h3 class="section-title">${chartRange === "weekly" ? "Weekly (Last 7 Days)" : "6-Month"} Cashflow Graph — ${board === "fine" ? "Fine" : "Main"}</h3>
          <span class="trend-legend" style="margin-top:4px;display:flex;gap:12px;flex-wrap:wrap">
            <span><i class="dot emerald"></i> Collection</span>
            <span><i class="dot rose"></i> Expenses</span>
            <span><i class="dot sky"></i> Handed Over</span>
          </span>
        </div>
        <div class="seg-toggle">
          <button type="button" class="${chartRange === "weekly" ? "active" : ""}" data-ana-range="weekly">Weekly</button>
          <button type="button" class="${chartRange === "monthly" ? "active" : ""}" data-ana-range="monthly">Monthly</button>
        </div>
      </div>
      <div style="padding-top:6px">${renderSmoothTrendSvg(series)}</div>
    </div>

    <div class="section-box ana-relation-box">
      <div class="section-head" style="flex-wrap:wrap;gap:10px">
        <div>
          <h3 class="section-title">Day-by-Day Money Relations (Arrow Timeline)</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">
            Each day → next day. Green chips = money in · Rose = out · Sky = principal · Amber = advances · Purple = borrows
          </span>
        </div>
        <div class="seg-toggle">
          <button type="button" class="${relationDays === 7 ? "active" : ""}" data-rel-days="7">7 days</button>
          <button type="button" class="${relationDays === 14 ? "active" : ""}" data-rel-days="14">14 days</button>
          <button type="button" class="${relationDays === 30 ? "active" : ""}" data-rel-days="30">30 days</button>
        </div>
      </div>
      ${renderDayRelationGraph(relation)}
    </div>

    <div class="split-2">
      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Collection by Academic Session</h3>
        </div>
        ${renderBars(metrics.sessionBreakdown, "var(--emerald)")}
      </div>
      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Collection by Fee Category</h3>
        </div>
        ${renderBars(metrics.categoryBreakdown, "var(--sky)")}
      </div>
    </div>

    <div class="section-box">
      <div class="section-head"><h3 class="section-title">Event &amp; Occasion Summary</h3></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Event</th><th class="num">Collection</th><th class="num">Expenses</th><th class="num">Advances</th><th class="num">Still Due</th></tr>
          </thead>
          <tbody>
            ${Object.keys(metrics.eventBreakdown || {}).length
              ? Object.entries(metrics.eventBreakdown).map(([ev, row]) => `
                <tr>
                  <td><strong>${esc(ev)}</strong></td>
                  <td class="num c-in">${fmtMoney(row.collection)}</td>
                  <td class="num c-out">${fmtMoney(row.expenses)}</td>
                  <td class="num">${fmtMoney(row.givenOut)}</td>
                  <td class="num">${fmtMoney(row.stillToGetBack)}</td>
                </tr>
              `).join("")
              : `<tr><td colspan="5" style="color:var(--text-dim);text-align:center;padding:16px">No event activity yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-ana-range]").forEach(btn => {
    btn.onclick = () => {
      chartRange = btn.dataset.anaRange;
      renderAnalytics(container);
    };
  });
  container.querySelectorAll("[data-rel-days]").forEach(btn => {
    btn.onclick = () => {
      relationDays = Number(btn.dataset.relDays) || 14;
      renderAnalytics(container);
    };
  });
}
