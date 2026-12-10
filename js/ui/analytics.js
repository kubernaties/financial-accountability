/**
 * Analytics & Breakdown View Renderer
 * Features the smooth multi-line SVG velocity graph (with Weekly & Monthly toggle),
 * academic session breakdowns (2026-2027, 2025-2026, Former / Ex-Student Bokeya & Documents),
 * fee/fine category distributions, and event-wise summaries.
 */
import { state, escapeHtml } from "../store.js";
import { computeBoardMetrics, computeMonthlyHistory, computeWeeklyHistory, fmtMoney } from "../engine.js";

const esc = escapeHtml;
let chartRange = "monthly"; // "weekly" | "monthly"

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
    `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${radius}" fill="${color}" stroke="#13161f" stroke-width="2"><title>${esc(p.label)} ${titlePrefix}: ${fmtMoney(p.val)}</title></circle>`
  ).join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:190px;overflow:visible">
      <defs>
        <linearGradient id="anaColGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.30"/>
          <stop offset="100%" stop-color="#34d399" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${grid}
      <path d="${areaPath}" fill="url(#anaColGrad)" />
      <path d="${priLine}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 3" />
      <path d="${expLine}" fill="none" stroke="#fb7185" stroke-width="2.3" />
      <path d="${colLine}" fill="none" stroke="#34d399" stroke-width="3" />
      ${dots(priPts, "#38bdf8", "Handed Over", 3.5)}
      ${dots(expPts, "#fb7185", "Expenses", 3.5)}
      ${dots(colPts, "#34d399", "Collection", 4.2)}
      ${labels}
    </svg>
  `;
}

/** Renders visual analytics and breakdown tables for the active board. */
export function renderAnalytics(container) {
  const board = state.activeBoard;
  const metrics = computeBoardMetrics(board);
  const series = chartRange === "weekly"
    ? computeWeeklyHistory(board, 7)
    : computeMonthlyHistory(board, 6).reverse();

  const renderBars = (obj, colorVar) => {
    const rows = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]);
    const total = rows.reduce((s, [, v]) => s + v, 0) || 1;
    if (!rows.length) return `<p style="font-size:0.82rem;color:var(--text-dim)">No recorded data yet.</p>`;
    return rows.map(([k, v]) => {
      const pct = Math.min(100, Math.round((v / total) * 100));
      return `
        <div style="margin-bottom:9px">
          <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px">
            <span>${esc(k)}</span>
            <strong>${fmtMoney(v)} (${pct}%)</strong>
          </div>
          <div style="height:7px;background:var(--bg-soft);border-radius:999px;overflow:hidden">
            <div style="width:${pct}%;height:100%;background:${colorVar}"></div>
          </div>
        </div>
      `;
    }).join("");
  };

  container.innerHTML = `
    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">${chartRange === "weekly" ? "Weekly (Last 7 Days)" : "6-Month"} Cashflow Summary Graph — ${board === "fine" ? "Fine" : "Main"} Board</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">Collection (emerald) · Expenses (rose) · Handed Over (sky) — Hover points for exact amounts</span>
        </div>
        <div class="seg-toggle">
          <button type="button" class="${chartRange === "weekly" ? "active" : ""}" data-ana-range="weekly">Weekly Summary</button>
          <button type="button" class="${chartRange === "monthly" ? "active" : ""}" data-ana-range="monthly">Monthly Summary</button>
        </div>
      </div>
      <div style="padding-top:6px">
        ${renderSmoothTrendSvg(series)}
      </div>
    </div>

    <div class="split-2">
      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Collection by Academic Session</h3>
          <span style="font-size:0.74rem;color:var(--text-soft)">2026-2027 · 2025-2026 · Former / Bokeya</span>
        </div>
        ${renderBars(metrics.sessionBreakdown, "var(--emerald)")}
      </div>
      <div class="section-box">
        <div class="section-head">
          <h3 class="section-title">Collection by Fee / Document Category</h3>
          <span style="font-size:0.74rem;color:var(--text-soft)">Includes Certificate, Testimonial &amp; Marksheet</span>
        </div>
        ${renderBars(metrics.categoryBreakdown, "var(--sky)")}
      </div>
    </div>

    <div class="section-box">
      <div class="section-head"><h3 class="section-title">Event &amp; Occasion Summary</h3></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Event / Occasion</th><th class="num">Collection</th><th class="num">Expenses</th><th class="num">Advances Given</th><th class="num">Still to Get Back</th></tr>
          </thead>
          <tbody>
            ${Object.entries(metrics.eventBreakdown).map(([ev, row]) => `
              <tr>
                <td><strong>${esc(ev)}</strong></td>
                <td class="num">${fmtMoney(row.collection)}</td>
                <td class="num">${fmtMoney(row.expenses)}</td>
                <td class="num">${fmtMoney(row.givenOut)}</td>
                <td class="num">${fmtMoney(row.stillToGetBack)}</td>
              </tr>
            `).join("")}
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
}
