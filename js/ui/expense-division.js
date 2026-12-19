/**
 * "Where did the expenses go & how much do I still have?" — presentational, zero rows are never drawn.
 * Also shows the three-bucket visual: Real Expense | Expect Return (red) | Pending for Expense.
 */
import { escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";
import { loanAgeInfo } from "./helpers.js";

const esc = escapeHtml;
const pos = n => (Number(n) || 0) > 0.004;

export function buildExpenseDivisionHtml(d) {
  const nm = d.board === "fine" ? "Fine" : "Main";
  const q = d.equation;
  const b = d.buckets || { realExpense: 0, expectReturn: 0, pendingForExpense: 0, moneyLeftMain: 0, expectReturnList: [], pendingExpenseList: [] };

  // ——— Three-bucket visual (Main board only — this is the clear picture the owner asked for) ———
  let bucketsHtml = "";
  if ((d.board === "main" || d.board === "fine") && (pos(b.realExpense) || pos(b.expectReturn) || pos(b.pendingForExpense))) {
    const listRows = (list) => list.length
      ? list.slice(0, 8).map(x => {
          const age = loanAgeInfo(x.date);
          return `
          <div class="bucket-item ${age.rowClass}">
            <span class="bucket-who">${esc(x.who)}</span>
            <span class="bucket-meta">${esc(x.date || "")}${x.purpose ? " · " + esc(x.purpose) : ""}${age.level !== "ok" ? " · " + esc(age.label) : ""}</span>
            ${age.level !== "ok" ? `<span class="pill ${age.pillClass}" style="font-size:0.65rem">⏱</span>` : ""}
            <strong class="bucket-amt">${fmtMoney(x.amount)}</strong>
            <button type="button" class="btn sm" data-return-id="${esc(x.id)}">Settle</button>
          </div>`;
        }).join("") + (list.length > 8 ? `<div class="bucket-more">+${list.length - 8} more — see Given Out panel</div>` : "")
      : `<div class="bucket-empty">None</div>`;

    bucketsHtml = `
    <div class="section-box money-buckets-box">
      <div class="section-head">
        <h3 class="section-title">Money picture — ${nm} (visual calculation)</h3>
        <span class="pill">${fmtMoney(b.moneyLeftMain)} left the board</span>
      </div>
      <p style="margin:0 0 12px;font-size:0.8rem;color:var(--text-soft)">
        Three separate totals so nothing is mixed. Real Expense = <strong>voucher expenses + advance spent</strong> (sum).
        B = NOT calculated as expense yet. C = given for expense but not yet confirmed.
      </p>
      <div class="money-buckets-grid">
        <div class="money-bucket bucket-real">
          <div class="bucket-label">A. Real Expense</div>
          <div class="bucket-value">${fmtMoney(b.realExpense)}</div>
          <div class="bucket-hint">Voucher expenses + advance spent (product/work). Sum of both.</div>
        </div>
        <div class="money-bucket bucket-expect ${pos(b.expectReturn) ? "bucket-hot" : ""}">
          <div class="bucket-label">B. Not calculated yet (expect return) <span class="pill rose">RED</span></div>
          <div class="bucket-value">${fmtMoney(b.expectReturn)}</div>
          <div class="bucket-hint">Not expense. Someone has it — you expect it back (even ৳0.01 partial is ok).</div>
          ${pos(b.expectReturn) ? `<div class="bucket-list">${listRows(b.expectReturnList, "rose")}</div>` : ""}
        </div>
        <div class="money-bucket bucket-pending ${pos(b.pendingForExpense) ? "bucket-warm" : ""}">
          <div class="bucket-label">C. Given for expense — not yet confirmed</div>
          <div class="bucket-value">${fmtMoney(b.pendingForExpense)}</div>
          <div class="bucket-hint">Given for work (photocopy, banner…). Becomes Real Expense when you settle as spent.</div>
          ${pos(b.pendingForExpense) ? `<div class="bucket-list">${listRows(b.pendingExpenseList, "amber")}</div>` : ""}
        </div>
      </div>
      <div class="money-buckets-total">
        <span>A + B + C = money that left Main</span>
        <strong>${fmtMoney(b.moneyLeftMain)}</strong>
      </div>
      <div class="money-buckets-eq">
        <span>Collected ${fmtMoney(q.collected)}</span>
        <span>− Real Expense ${fmtMoney(b.realExpense)}</span>
        <span>− Expect Return ${fmtMoney(b.expectReturn)}</span>
        <span>− Pending for Expense ${fmtMoney(b.pendingForExpense)}</span>
        <span>− Handed over ${fmtMoney(q.handedOver)}</span>
        <span class="eq-result">= Still with me ${fmtMoney(q.left)}</span>
      </div>
    </div>`;
  }

  // Fine board: full peer of Main — no cross-board loans or transfers
  if (d.board === "fine") {
    const eqFine = [
      ["Collected", q.collected, "plus"],
      ["Voucher expenses", -(q.voucherExpenses || 0), "minus"],
      ["Advance spent", -(q.advanceSpentExpenses || 0), "minus"],
      ["Total expenses", -(q.expenses || 0), "minus"],
      ["Handed over", -q.handedOver, "minus"],
      ["Given out, still to get back", -q.givenOut, "minus"]
    ].filter(r => pos(Math.abs(r[1])));
    if (!eqFine.length && !bucketsHtml) return "";
    return (bucketsHtml || "") + `
    <div class="section-box expdiv-box">
      <div class="section-head"><h3 class="section-title">Fine — expenses & what I still have</h3>
        <span class="pill emerald">${fmtMoney(q.collected)} collected</span>
        <span class="pill ${q.left < 0 ? "rose" : "emerald"}">${fmtMoney(q.left)} left</span></div>
      <p style="margin:0 0 8px;font-size:0.82rem;color:var(--text-soft)">
        Fine is a full board on its own (collection, expenses, handover, advances). No link to Main.
      </p>
      <div class="mm-label">How Fine stands</div>
      ${eqFine.map(([l, a]) => `<div class="mm-row"><span>${esc(l)}</span><strong class="mm-amt ${a < 0 ? "out" : "in"}">${a < 0 ? "−" : ""}${fmtMoney(Math.abs(a))}</strong></div>`).join("")}
      <div class="mm-row expdiv-total"><span>Still with Fine</span><strong>${fmtMoney(q.left)}</strong></div>
    </div>`;
  }

  const eq = [
    ["Collected", q.collected, "plus"],
    ["Voucher expenses", -(q.voucherExpenses || 0), "minus"],
    ["Advance spent (from given-out)", -(q.advanceSpentExpenses || 0), "minus"],
    ["Total expenses (voucher + advance)", -q.expenses, "minus"],
    ["Handed over", -q.handedOver, "minus"],
    ["Given out, still to get back", -q.givenOut, "minus"],
    ["Change I still owe", -q.changeOwed, "minus"]
  ].filter(r => pos(Math.abs(r[1])));
  if (!eq.length && !bucketsHtml) return "";
  const max = Math.max(...(d.rows || []).map(r => r.amount), 1);
  return `
  ${bucketsHtml}
  <div class="section-box expdiv-box">
    <div class="section-head"><h3 class="section-title">Expenses &amp; what I still have — ${nm}</h3>
      <span class="pill ${q.left < 0 ? "rose" : "emerald"}">${fmtMoney(q.left)} still with me</span></div>
    <div class="expdiv-grid">
      ${d.rows.length ? `<div><div class="mm-label">Expense division (${fmtMoney(d.total)})</div>
        ${d.rows.map(r => `<div class="expdiv-row"><div class="expdiv-top"><span>${esc(r.label)}</span><strong>${fmtMoney(r.amount)} <small>${r.pct}%</small></strong></div><div class="expdiv-bar"><i style="width:${Math.max(3, (r.amount / max) * 100)}%"></i></div></div>`).join("")}</div>` : ""}
      <div><div class="mm-label">How much I still have</div>
        ${eq.map(([l, a]) => `<div class="mm-row"><span>${esc(l)}</span><strong class="mm-amt ${a < 0 ? "out" : "in"}">${a < 0 ? "−" : ""}${fmtMoney(Math.abs(a))}</strong></div>`).join("")}
        <div class="mm-row expdiv-total"><span>Still with me</span><strong>${fmtMoney(q.left)}</strong></div>
        ${pos(d.principalOwesMe) ? `<div class="mm-row"><span>Principal owes me</span><strong class="mm-amt in">${fmtMoney(d.principalOwesMe)}</strong></div>` : ""}
      </div>
    </div>
  </div>`;
}
