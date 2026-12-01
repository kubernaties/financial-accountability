/**
 * Closed Cycles & Audit Log View Renderer
 * Displays archived accountability closing snapshots and the full chronological audit trail.
 */
import { state, escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";

const esc = escapeHtml;

/** Renders the Closed Cycles archive and recent Audit Trail for the active board. */
export function renderArchive(container) {
  const board = state.activeBoard;
  const closings = (state.closings || []).filter(c => c.board === board);
  const logs = (state.auditLog || []).filter(l => !l.board || l.board === board).slice(0, 40);

  container.innerHTML = `
    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">Closed Accountability Cycles — ${board === "fine" ? "Fine" : "Main"} Board (${closings.length})</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">Historical settlements archived via "Accountability Done"</span>
        </div>
      </div>
      ${closings.length === 0 ? `<p style="font-size:0.83rem;color:var(--text-dim)">No closed cycles yet. When you finish settling with the Principal, click "Accountability Done" on the Dashboard.</p>` :
        `<div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Entries</th><th class="num">Closed Collection</th><th class="num">Closed Expenses</th><th class="num">Handed Over</th><th>Carry Forward</th><th>Note</th></tr>
            </thead>
            <tbody>
              ${closings.map(c => `
                <tr>
                  <td><strong>${esc(c.date)}</strong></td>
                  <td>${c.entryCount}</td>
                  <td class="num">${fmtMoney(c.closedIncome)}</td>
                  <td class="num">${fmtMoney(c.closedExpenses)}</td>
                  <td class="num">${fmtMoney(c.closedPrincipal)}</td>
                  <td style="font-size:0.76rem">
                    Owe Principal: ${fmtMoney(c.carryNext?.iOweSir || 0)} · Student Chg: ${fmtMoney(c.carryNext?.changeToStudent || 0)}
                  </td>
                  <td>${esc(c.note || "—")}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>`}
    </div>

    <div class="section-box">
      <div class="section-head">
        <h3 class="section-title">Recent Audit Trail (${logs.length})</h3>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Action</th><th>Detail</th></tr></thead>
          <tbody>
            ${logs.map(l => `
              <tr>
                <td style="font-size:0.76rem;color:var(--text-soft)">${esc(new Date(l.at).toLocaleString())}</td>
                <td><strong>${esc(l.action)}</strong></td>
                <td>${esc(l.detail)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
