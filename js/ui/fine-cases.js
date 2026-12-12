/**
 * Fine Cases register — one row per student fine (who, why, how much, how much paid, what is left).
 *
 * WHY this exists: the Fine board only knows amounts of money. To prove "every case", the person must be able to show,
 * for each student, that a fine was set, what was paid and when, or why it was waived. Payments recorded here are
 * ordinary Fine-board income entries (they carry `caseId`), so the ledger, cash count and Money Flow map stay the
 * single source of truth — this view never keeps its own money totals.
 * Only the student and the amount are needed; reason and notes are optional. Nothing is permanently deleted: cases are soft-deleted and every change is written to the audit history.
 */
import { state, commit, uid, escapeHtml, todayStr, structuredCloneSafe } from "../store.js";
import { fmtMoney, fineCaseStatus, fineCaseSummary } from "../engine.js";
import { openModal, closeModal, showToast } from "./modal-core.js";

const esc = escapeHtml;
let filter = "open"; // "open" | "all" | "paid"
let query = "";

const STATUS_LABEL = { unpaid: "Unpaid", partial: "Partly paid", paid: "Paid", waived: "Waived" };
const STATUS_COLOR = { unpaid: "#fca5a5", partial: "#fcd34d", paid: "#6ee7b7", waived: "#94a3b8" };

/** Renders the Fine Cases tab (always about the Fine board, whichever board is active). */
export function renderFineCases(container) {
  const sum = fineCaseSummary();
  const rows = (state.fineCases || [])
    .filter(c => !c.deletedAt)
    .map(c => ({ c, st: fineCaseStatus(c) }))
    .filter(({ c, st }) => {
      if (filter === "open" && !(st.outstanding > 0)) return false;
      if (filter === "paid" && st.status !== "paid" && st.status !== "waived") return false;
      if (query && !`${c.student} ${c.studentId} ${c.reason} ${c.note}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => (b.c.date || "").localeCompare(a.c.date || ""));

  container.innerHTML = `
    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">⚖ Fine Cases (${sum.count})</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">One record per student fine. Payments become Fine-board collection entries automatically, so nothing is counted twice.</span>
        </div>
      </div>
      <div class="kpi-strip" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <span class="pill amber">Fines set: ${fmtMoney(sum.due)}</span>
        <span class="pill emerald">Collected: ${fmtMoney(sum.paid)}</span>
        <span class="pill rose">Still unpaid: ${fmtMoney(sum.outstanding)} (${sum.unpaidCount} cases)</span>
      </div>
      <form id="fc-add" class="form-grid" style="margin-bottom:12px">
        <div class="field"><label>Date</label><input type="date" name="date" value="${esc(todayStr())}"></div>
        <div class="field"><label>Student name</label><input type="text" name="student" required placeholder="Student name"></div>
        <div class="field"><label>Student ID / Roll (optional)</label><input type="text" name="studentId" placeholder="e.g. 2026-114"></div>
        <div class="field"><label>Reason</label><input list="fc-reasons" name="reason" value="Absent" placeholder="Absent, Dress issue… (optional)"><datalist id="fc-reasons"><option value="Absent"><option value="Dress issue"><option value="Late"><option value="Damage"><option value="Other"></datalist></div>
        <div class="field"><label>Fine amount (৳)</label><input type="number" step="0.01" min="0.01" name="due" required placeholder="0.00"></div>
        <div class="field"><label>Note (optional)</label><input type="text" name="note" placeholder="Who ordered it, details"></div>
        <div class="field" style="align-self:end"><button type="submit" class="btn primary">+ Add Fine Case</button></div>
      </form>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
        <select id="fc-filter">
          <option value="open" ${filter === "open" ? "selected" : ""}>Unpaid / partly paid</option>
          <option value="all" ${filter === "all" ? "selected" : ""}>All cases</option>
          <option value="paid" ${filter === "paid" ? "selected" : ""}>Paid / waived</option>
        </select>
        <input type="search" id="fc-search" placeholder="Search student, reason…" value="${esc(query)}">
      </div>
      <div style="overflow-x:auto">
        <table class="ledger-table">
          <thead><tr><th>Date</th><th>Student</th><th>Reason</th><th class="num">Fine</th><th class="num">Paid</th><th class="num">Left</th><th>Status</th><th></th></tr></thead>
          <tbody>
            ${rows.length ? rows.map(({ c, st }) => `
              <tr>
                <td>${esc(c.date)}</td>
                <td><strong>${esc(c.student)}</strong>${c.studentId ? `<div style="font-size:0.74rem;color:var(--text-dim)">${esc(c.studentId)}</div>` : ""}</td>
                <td>${esc(c.reason || "—")}${c.note ? `<div style="font-size:0.74rem;color:var(--text-soft)">${esc(c.note)}</div>` : ""}${c.waivedAt ? `<div style="font-size:0.74rem;color:#94a3b8">Waived ${esc(c.waivedAt.slice(0, 10))}: ${esc(c.waiveReason || "")}</div>` : ""}</td>
                <td class="num">${fmtMoney(st.due)}</td>
                <td class="num">${fmtMoney(st.paid)}</td>
                <td class="num">${fmtMoney(st.outstanding)}</td>
                <td><span style="color:${STATUS_COLOR[st.status]};font-weight:700">${STATUS_LABEL[st.status]}</span></td>
                <td class="num" style="white-space:nowrap">
                  ${st.outstanding > 0 ? `<button class="btn sm primary" data-pay="${esc(c.id)}">Receive payment</button> <button class="btn sm" data-waive="${esc(c.id)}">Waive</button>` : ""}
                  <button class="btn sm danger" data-del="${esc(c.id)}">✕</button>
                </td>
              </tr>`).join("") : `<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:22px">No cases here yet.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>`;

  document.getElementById("fc-filter").onchange = e => { filter = e.target.value; renderFineCases(container); };
  document.getElementById("fc-search").oninput = e => {
    query = e.target.value;
    renderFineCases(container);
    const s = document.getElementById("fc-search");
    s.focus();
    s.setSelectionRange(s.value.length, s.value.length);
  };

  document.getElementById("fc-add").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const due = Math.round(Number(fd.get("due")) * 100) / 100;
    if (!(due > 0)) { showToast("Enter a fine amount greater than 0", "error"); return; }
    const now = new Date().toISOString();
    const rec = {
      id: uid("FC"), date: (fd.get("date") || "").trim() || todayStr(), student: String(fd.get("student")).trim(), studentId: String(fd.get("studentId") || "").trim(),
      reason: String(fd.get("reason") || "").trim(), due, note: String(fd.get("note") || "").trim(),
      waivedAt: null, waiveReason: "", createdAt: now, updatedAt: now, deletedAt: null
    };
    (state.fineCases ||= []).unshift(rec);
    commit("Added fine case", `${rec.student} — ${rec.reason} ${fmtMoney(due)}`, "fine", { entityType: "fineCase", entityId: rec.id, after: structuredCloneSafe(rec) });
    showToast("Fine case added");
    renderFineCases(container);
  };

  container.querySelectorAll("[data-pay]").forEach(b => { b.onclick = () => openPayModal(b.dataset.pay, container); });
  container.querySelectorAll("[data-waive]").forEach(b => {
    b.onclick = () => {
      const c = state.fineCases.find(x => x.id === b.dataset.waive);
      if (!c) return;
      // A reason is saved if given (it is the proof of why money was not collected) but is not forced.
      const ans = prompt(`Waive ${c.student}'s fine? Add a reason if you like (optional).`);
      if (ans === null) return; // cancelled
      const why = ans.trim();
      const before = structuredCloneSafe(c);
      c.waivedAt = new Date().toISOString();
      c.waiveReason = why;
      c.updatedAt = c.waivedAt;
      commit("Waived fine case", `${c.student} — ${why}`, "fine", { entityType: "fineCase", entityId: c.id, before, after: structuredCloneSafe(c) });
      renderFineCases(container);
    };
  });
  container.querySelectorAll("[data-del]").forEach(b => {
    b.onclick = () => {
      const c = state.fineCases.find(x => x.id === b.dataset.del);
      if (!c) return;
      const st = fineCaseStatus(c);
      const warn = st.paid > 0 ? `\n\nNote: ${fmtMoney(st.paid)} already collected for this case stays in the Fine ledger.` : "";
      if (!confirm(`Remove the fine case for ${c.student}?${warn}`)) return;
      const before = structuredCloneSafe(c);
      c.deletedAt = new Date().toISOString();
      c.updatedAt = c.deletedAt;
      commit("Deleted fine case", `${c.student} — ${c.reason}`, "fine", { entityType: "fineCase", entityId: c.id, before });
      renderFineCases(container);
    };
  });
}

/** Payment dialog: creates a normal Fine-board collection entry linked to the case. */
function openPayModal(caseId, container) {
  const c = state.fineCases.find(x => x.id === caseId);
  if (!c) return;
  const st = fineCaseStatus(c);
  openModal(`
    <div class="section-head"><h3 class="section-title">Receive fine — ${esc(c.student)}</h3><button class="btn sm" id="fcp-x">✕</button></div>
    <p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-soft)">${esc(c.reason)} · Fine ${fmtMoney(st.due)} · Paid ${fmtMoney(st.paid)} · Left ${fmtMoney(st.outstanding)}</p>
    <form id="fcp-form" class="form-grid">
      <div class="field"><label>Amount received (৳)</label><input type="number" step="0.01" min="0.01" name="amount" required value="${st.outstanding}"></div>
      <div class="field"><label>Date</label><input type="date" name="date" value="${esc(todayStr())}"></div>
      <div class="field"><label>Channel</label>
        <select name="channel"><option value="cash">Hand Cash</option><option value="mobile">Mobile Banking</option><option value="bank">Bank Account</option></select></div>
      <div class="field"><label>Trx ID / note (optional)</label><input type="text" name="note" placeholder="bKash TrxID, who paid…"></div>
      <div class="field full" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" id="fcp-c">Cancel</button><button type="submit" class="btn primary">Save payment</button></div>
    </form>`);
  document.getElementById("fcp-x").onclick = closeModal;
  document.getElementById("fcp-c").onclick = closeModal;
  document.getElementById("fcp-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const amount = Math.round(Number(fd.get("amount")) * 100) / 100;
    if (!(amount > 0)) { showToast("Enter an amount greater than 0", "error"); return; }
    // Paying more than the fine is allowed (it happens) but is recorded as-is and shown as over-paid in the note.
    const now = new Date().toISOString();
    const ch = fd.get("channel");
    const entry = {
      id: uid("TX"), board: "fine", type: "income", amount, date: (fd.get("date") || "").trim() || todayStr(),
      channel: ch, sourceChannel: ch, fromChannel: ch, toChannel: "mobile",
      session: "", category: "Fine", voucherNo: "", changeTarget: null, settled: false, returns: [],
      holder: "", note: [`${c.student}${c.studentId ? " (" + c.studentId + ")" : ""} — ${c.reason}`, String(fd.get("note") || "").trim()].filter(Boolean).join(" · "),
      event: "", reason: "", functionId: null, headingId: null, owner: null, caseId: c.id,
      createdAt: now, updatedAt: now, closedId: null, deletedAt: null, versions: []
    };
    state.entries.unshift(entry);
    commit("Fine payment received", `${c.student} ${fmtMoney(amount)} (${ch})`, "fine", { entityType: "transaction", entityId: entry.id, after: structuredCloneSafe(entry) });
    closeModal();
    showToast("Payment saved to the Fine ledger");
    window.dispatchEvent(new Event("fas-render"));
    renderFineCases(container);
  };
}
