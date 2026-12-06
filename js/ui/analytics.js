/**
 * Analytics & Breakdown View Renderer
 * Displays monthly bar comparisons, academic session breakdowns, fee/expense category distributions,
 * and event-wise summaries for the active board.
 */
import { state, escapeHtml } from "../store.js";
import { computeBoardMetrics, computeMonthlyHistory, fmtMoney } from "../engine.js";

const esc = escapeHtml;

/** Renders visual analytics and breakdown tables for the active board. */
export function renderAnalytics(container) {
  const board = state.activeBoard;
  const metrics = computeBoardMetrics(board);
  const months = computeMonthlyHistory(board, 6).reverse();
  const maxVal = Math.max(1, ...months.flatMap(m => [m.collection, m.expenses, m.handedOver]));

  const renderBars = (title, obj, colorVar) => {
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
          <h3 class="section-title">6-Month Cashflow Trend — ${board === "fine" ? "Fine" : "Main"} Board</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">Collection (emerald) vs Expenses (rose) vs Handed Over (sky)</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(${months.length},1fr);gap:12px;align-items:end;height:180px;padding:12px 6px 4px;border-bottom:1px solid var(--border)">
        ${months.map(m => {
          const hCol = Math.round((m.collection / maxVal) * 140);
          const hExp = Math.round((m.expenses / maxVal) * 140);
          const hPri = Math.round((m.handedOver / maxVal) * 140);
          return `
            <div style="display:flex;flex-direction:column;align-items:center;gap:6px">
              <div style="display:flex;align-items:flex-end;gap:4px;height:142px">
                <div title="Collection: ${fmtMoney(m.collection)}" style="width:14px;height:${Math.max(2, hCol)}px;background:var(--emerald);border-radius:4px 4px 0 0"></div>
                <div title="Expenses: ${fmtMoney(m.expenses)}" style="width:14px;height:${Math.max(2, hExp)}px;background:var(--rose);border-radius:4px 4px 0 0"></div>
                <div title="Handed Over: ${fmtMoney(m.handedOver)}" style="width:14px;height:${Math.max(2, hPri)}px;background:var(--sky);border-radius:4px 4px 0 0"></div>
              </div>
              <span style="font-size:0.75rem;color:var(--text-soft);font-weight:600">${esc(m.label)}</span>
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <div class="split-2">
      <div class="section-box">
        <div class="section-head"><h3 class="section-title">Collection by Academic Session</h3></div>
        ${renderBars("Session", metrics.sessionBreakdown, "var(--emerald)")}
      </div>
      <div class="section-box">
        <div class="section-head"><h3 class="section-title">Collection by Fee / Fine Category</h3></div>
        ${renderBars("Category", metrics.categoryBreakdown, "var(--sky)")}
      </div>
    </div>

    <div class="section-box">
      <div class="section-head"><h3 class="section-title">Event & Occasion Summary</h3></div>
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
}
