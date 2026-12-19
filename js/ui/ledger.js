/**
 * Ledger Table View Renderer
 * Provides searchable, filterable transaction management for the active board
 * with inline Edit, Settle/Return, and Soft-Delete actions.
 */
import { state, commit, escapeHtml, pushVersion } from "../store.js";
import { fmtMoney, changeStatus } from "../engine.js";
import { openEntryModal, openReturnModal, showToast } from "./modals.js";

const esc = escapeHtml;
let filterType = "all";
let filterChannel = "all";
let filterScope = "open";
let searchQuery = "";

/** Renders the filterable transaction ledger table for the active board. */
export function renderLedger(container) {
  const board = state.activeBoard;
  const typeLabels = {
    income: "Collection",
    expense: "Expense",
    principal: "Handover",
    transfer: "Transfer",
    change: "Pending / Advance",
    held: "Held Money",
    custom: "Custom"
  };
  const chLabels = { cash: "Hand Cash", mobile: "Mobile", bank: "Bank" };

  const filtered = state.entries.filter(e => {
    if (e.board !== board || e.deletedAt) return false;
    if (filterScope === "open" && e.closedId) return false;
    if (filterScope === "closed" && !e.closedId) return false;
    if (filterType !== "all" && e.type !== filterType) return false;
    if (filterChannel !== "all" && e.channel !== filterChannel) return false;
    if (searchQuery) {
      const hay = `${e.category} ${e.note} ${e.holder} ${e.owner} ${e.event} ${e.reason} ${e.session} ${e.voucherNo} ${e.receiptNo || ""} ${e.receivedBy || ""} ${e.date}`.toLowerCase();
      if (!hay.includes(searchQuery.toLowerCase())) return false;
    }
    return true;
  });

  const ledTotals = filtered.reduce((acc, e) => {
    const amt = Number(e.amount) || 0;
    if (e.type === "income") acc.income += amt;
    else if (e.type === "expense") acc.expense += amt;
    else if (e.type === "principal") acc.principal += amt;
    else if (e.type === "change" || e.type === "held") acc.change += amt;
    acc.count += 1;
    return acc;
  }, { income: 0, expense: 0, principal: 0, change: 0, count: 0 });

  container.innerHTML = `
    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">${board === "fine" ? "Fine" : "Main"} Collection Ledger (${filtered.length})</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">Filtered transactions for the active board</span>
        </div>
        <button class="btn primary" id="led-add">+ New Entry</button>
      </div>

      <div class="filter-bar">
        <input type="search" id="led-search" value="${esc(searchQuery)}" placeholder="Search student, note, category, session, voucher..." style="flex:1;min-width:200px">
        <select id="led-scope">
          <option value="open" ${filterScope === "open" ? "selected" : ""}>Open Cycle Only</option>
          <option value="closed" ${filterScope === "closed" ? "selected" : ""}>Closed / Archived</option>
          <option value="all" ${filterScope === "all" ? "selected" : ""}>All Entries</option>
        </select>
        <select id="led-type">
          <option value="all" ${filterType === "all" ? "selected" : ""}>All Types</option>
          <option value="income" ${filterType === "income" ? "selected" : ""}>Collection</option>
          <option value="expense" ${filterType === "expense" ? "selected" : ""}>Expense</option>
          <option value="principal" ${filterType === "principal" ? "selected" : ""}>Handover</option>
          <option value="change" ${filterType === "change" ? "selected" : ""}>Pending / Advance</option>
          <option value="transfer" ${filterType === "transfer" ? "selected" : ""}>Transfer</option>
        </select>
        <select id="led-channel">
          <option value="all" ${filterChannel === "all" ? "selected" : ""}>All Channels</option>
          <option value="cash" ${filterChannel === "cash" ? "selected" : ""}>Hand Cash</option>
          <option value="mobile" ${filterChannel === "mobile" ? "selected" : ""}>Mobile Banking</option>
          <option value="bank" ${filterChannel === "bank" ? "selected" : ""}>Bank</option>
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Category / Detail</th>
              <th>Channel</th>
              <th>Session / Event</th>
              <th class="num">Amount</th>
              <th class="num">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:var(--text-dim);padding:28px">
                <div style="font-size:1.05rem;font-weight:700;margin-bottom:6px">No matching entries</div>
                <div style="font-size:0.85rem">Try clearing search, or click <strong>+ New Entry</strong> to record a collection / expense.</div>
              </td></tr>` :
              filtered.map(e => {
                const isChangeOrHeld = e.type === "change" || e.type === "held";
                const st = isChangeOrHeld ? changeStatus(e) : null;
                const badgeCls = ["income", "expense", "principal", "change", "transfer"].includes(e.type) ? e.type : "change";
                return `
                  <tr>
                    <td>${esc(e.date)}${e.closedId ? `<div style="font-size:0.7rem;color:var(--text-dim)">Closed</div>` : ""}</td>
                    <td><span class="badge ${badgeCls}">${esc(typeLabels[e.type] || e.type)}</span></td>
                    <td>
                      <strong>${esc(e.category || e.holder || e.note || "—")}</strong>
                      ${e.note && e.category ? `<div style="font-size:0.76rem;color:var(--text-soft)">${esc(e.note)}</div>` : ""}
                      ${e.unfunded ? `<div style="font-size:0.74rem;color:#fca5a5">⚠ No recorded money source — find where this money came from</div>` : ""}
                      ${e.fundSource ? `<div style="font-size:0.74rem;color:#7dd3fc">${e.fundSource === "own" ? "Own pocket" : "Other source"}</div>` : ""}
                      ${isChangeOrHeld ? `<div style="font-size:0.74rem;color:${st.outstanding > 0 ? "var(--amber)" : "var(--emerald)"}">${st.outstanding > 0 ? `Out: ${fmtMoney(st.outstanding)}` : "Settled ✔"}</div>` : ""}
                    </td>
                    <td>${esc(chLabels[e.channel] || e.channel)}${e.type === "transfer" ? ` → ${esc(chLabels[e.toChannel] || e.toChannel)}` : ""}</td>
                    <td>${esc([e.session, e.event, e.voucherNo, e.receiptNo && "Receipt " + e.receiptNo, e.receivedBy && "to " + e.receivedBy].filter(Boolean).join(" · ") || "—")}</td>
                    <td class="num"><strong>${fmtMoney(e.amount)}</strong></td>
                    <td class="num" style="white-space:nowrap">
                      ${isChangeOrHeld && st.outstanding > 0 ? `<button class="btn sm primary" data-ret="${esc(e.id)}">Settle</button>` : ""}
                      ${e.unfunded ? `<button class="btn sm amber" data-fixsrc="${esc(e.id)}" title="Record where the money came from">Source found</button>` : ""}
                      <button class="btn sm" data-edit="${esc(e.id)}">Edit</button>
                      <button class="btn sm danger" data-del="${esc(e.id)}">✕</button>
                    </td>
                  </tr>
                `;
              }).join("")}
          </tbody>
          ${filtered.length ? `<tfoot>
            <tr class="ledger-totals">
              <td colspan="5"><strong>Filtered totals (${ledTotals.count})</strong>
                <span style="margin-left:10px;font-size:0.8rem;color:var(--text-soft)">
                  In ${fmtMoney(ledTotals.income)} · Out ${fmtMoney(ledTotals.expense)} · Principal ${fmtMoney(ledTotals.principal)} · Advances ${fmtMoney(ledTotals.change)}
                </span>
              </td>
              <td class="num"><strong>${fmtMoney(ledTotals.income - ledTotals.expense)}</strong></td>
              <td></td>
            </tr>
          </tfoot>` : ""}
        </table>
      </div>
    </div>
  `;

  document.getElementById("led-add").onclick = () => openEntryModal();
  document.getElementById("led-search").oninput = e => { searchQuery = e.target.value; renderLedger(container); };
  document.getElementById("led-scope").onchange = e => { filterScope = e.target.value; renderLedger(container); };
  document.getElementById("led-type").onchange = e => { filterType = e.target.value; renderLedger(container); };
  document.getElementById("led-channel").onchange = e => { filterChannel = e.target.value; renderLedger(container); };

  container.querySelectorAll("[data-ret]").forEach(b => { b.onclick = () => openReturnModal(b.dataset.ret); });
  container.querySelectorAll("[data-edit]").forEach(b => {
    b.onclick = () => {
      const tx = state.entries.find(x => x.id === b.dataset.edit);
      if (tx) openEntryModal({}, tx);
    };
  });
  // Clears the "unknown source" flag once the person has worked out where the money came from (kept in history).
  container.querySelectorAll("[data-fixsrc]").forEach(b => {
    b.onclick = () => {
      const tx = state.entries.find(x => x.id === b.dataset.fixsrc);
      if (!tx) return;
      const src = (prompt("Where did this money come from? (this is saved on the entry)") || "").trim();
      if (!src) return;
      pushVersion(tx, "source-found");
      tx.unfunded = false;
      tx.note = [tx.note, `Source: ${src}`].filter(Boolean).join(" · ");
      tx.updatedAt = new Date().toISOString();
      commit("Source found", `${tx.type} ${fmtMoney(tx.amount)} ← ${src}`, board, { entityType: "transaction", entityId: tx.id });
      renderLedger(container);
    };
  });
  container.querySelectorAll("[data-del]").forEach(b => {
    b.onclick = () => {
      const tx = state.entries.find(x => x.id === b.dataset.del);
      if (!tx || !confirm(`Delete this ${tx.type} entry of ${fmtMoney(tx.amount)}?\n\nIt is never permanently removed — restore from History / Archive anytime.`)) return;
      const snapBefore = {
        id: tx.id, board: tx.board, type: tx.type, amount: tx.amount,
        date: tx.date, note: tx.note, category: tx.category, channel: tx.channel
      };
      pushVersion(tx, "delete");
      tx.deletedAt = new Date().toISOString();
      tx.updatedAt = tx.deletedAt;
      commit("Deleted entry", `${tx.board || board} · ${tx.type} ${fmtMoney(tx.amount)}`, tx.board || board, {
        entityType: "transaction",
        entityId: tx.id,
        before: snapBefore,
        after: { ...snapBefore, deletedAt: tx.deletedAt }
      });
      showToast("Entry moved to trash — full history kept");
      renderLedger(container);
    };
  });
}
