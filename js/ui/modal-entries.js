/**
 * Transaction Entry & Pending-Return Settlement Modals
 * Handles creating/editing ledger entries and settling advances / pending change returns.
 */
import {
  state,
  commit,
  uid,
  todayStr,
  activeFunctions,
  activeHeadings,
  pushVersion, structuredCloneSafe
} from "../store.js";
import { changeStatus, fmtMoney, computeBoardMetrics } from "../engine.js";
import { esc, openModal, closeModal, showToast } from "./modal-core.js";

/** Opens the modal for adding a new ledger transaction or editing an existing one. */
export function openEntryModal(preset = {}, existing = null) {
  const board = existing?.board || state.activeBoard;
  const type = existing?.type || preset.presetType || "income";
  const channel = existing?.channel || preset.presetChannel || "cash";
  const sourceChannel = existing?.sourceChannel || preset.presetSourceChannel || channel;
  const feeCats = state.feeCategories[board] || [];
  const expCats = state.expenseCategories || [];
  const fns = activeFunctions(board);
  const headings = activeHeadings(board);
  const defaultFnId = existing?.functionId || preset.functionId ||
    (fns.find(f => f.entryType === type)?.id || "");

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${existing ? "Edit Entry" : "New Entry"} (${board.toUpperCase()} Board)</h3>
      <button class="btn sm" id="m-cancel">✕</button>
    </div>
    <form id="entry-form">
      <div class="form-grid">
        <div class="field">
          <label>Amount (৳)</label>
          <input type="number" step="0.01" min="0.01" name="amount" required autofocus value="${esc(existing?.amount ?? "")}" placeholder="0.00">
        </div>
        <details class="field full" style="grid-column:1/-1">
          <summary style="cursor:pointer;color:var(--text-soft);font-size:0.82rem">More options (function, heading, whose money) — optional</summary>
          <div class="form-grid" style="margin-top:8px">
        <div class="field">
          <label>Function</label>
          <select name="functionId" id="f-function">
            ${fns.map(f => `<option value="${esc(f.id)}" data-etype="${esc(f.entryType)}" data-ctarget="${esc(f.changeTarget || "")}" ${defaultFnId === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
            <option value="" ${!defaultFnId ? "selected" : ""}>— Classic type only —</option>
          </select>
        </div>
        <div class="field">
          <label>Heading / Section (optional)</label>
          <select name="headingId">
            <option value="">— none —</option>
            ${headings.map(h => `<option value="${esc(h.id)}" ${existing?.headingId === h.id ? "selected" : ""}>${esc(h.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Whose money / Party</label>
          <select name="owner">
            <option value="">— not specified —</option>
            ${(state.accounts || []).map(a => `<option value="${esc(a.name)}" ${existing?.owner === a.name ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
          </select>
        </div>
          </div>
        </details>
        <div class="field">
          <label>Entry Type</label>
          <select name="type" id="f-type">
            <option value="income" ${type === "income" ? "selected" : ""}>Collection (Receive money)</option>
            <option value="expense" ${type === "expense" ? "selected" : ""}>Expense (from collection)</option>
            <option value="principal" ${type === "principal" ? "selected" : ""}>Handover to Principal / Institution</option>
            <option value="transfer" ${type === "transfer" ? "selected" : ""}>Transfer (channel move)</option>
            <option value="change" ${type === "change" ? "selected" : ""}>Given Out / Change (not with me until returned)</option>
            ${existing?.type === "held" ? `<option value="held" selected>Hold (old entry)</option>` : ""}
            <option value="custom" ${type === "custom" ? "selected" : ""}>Custom / Tracking</option>
          </select>
        </div>
        <div class="field">
          <label>Date</label>
          <input type="date" name="date" required value="${esc(existing?.date || todayStr())}">
        </div>
        <div class="field" id="wrap-channel">
          <label id="lbl-channel">Payment / Receiving Channel</label>
          <select name="channel" id="f-channel">
            <option value="cash" ${channel === "cash" ? "selected" : ""}>Hand Cash</option>
            <option value="mobile" ${channel === "mobile" ? "selected" : ""}>Mobile Banking (bKash / Nagad / Rocket)</option>
            <option value="bank" ${channel === "bank" ? "selected" : ""}>Bank Account</option>
          </select>
        </div>

        <div class="field" id="wrap-source-channel" style="display:none">
          <label>Deduct From (Where Money Came From)</label>
          <select name="sourceChannel">
            <option value="cash" ${sourceChannel === "cash" ? "selected" : ""}>Hand Cash (e.g. Collected Cash → Sent Mobile)</option>
            <option value="mobile" ${sourceChannel === "mobile" ? "selected" : ""}>Mobile Banking Balance</option>
            <option value="bank" ${sourceChannel === "bank" ? "selected" : ""}>Bank Balance</option>
          </select>
        </div>

        <div class="field" id="wrap-to-channel" style="display:none">
          <label>Transfer To Channel</label>
          <select name="toChannel">
            <option value="mobile" ${existing?.toChannel === "mobile" ? "selected" : ""}>Mobile Banking (bKash / Nagad)</option>
            <option value="cash" ${existing?.toChannel === "cash" ? "selected" : ""}>Hand Cash</option>
            <option value="bank" ${existing?.toChannel === "bank" ? "selected" : ""}>Bank Account</option>
          </select>
        </div>

        <div class="field" id="wrap-session">
          <label>Academic Session</label>
          <select name="session">
            ${state.sessions.map(s => `<option value="${esc(s)}" ${(existing?.session || preset.presetSession || state.sessions[state.sessions.length - 1]) === s ? "selected" : ""}>${esc(s)}</option>`).join("")}
          </select>
        </div>

        <div class="field" id="wrap-category">
          <label id="lbl-category">Category</label>
          <input list="cat-list" name="category" value="${esc(existing?.category || preset.presetCategory || "")}" placeholder="Select or type category">
          <datalist id="cat-list">
            ${[...feeCats, ...expCats].map(c => `<option value="${esc(c)}">`).join("")}
          </datalist>
        </div>

        <div class="field" id="wrap-voucher" style="display:none">
          <label>Voucher No. (Optional)</label>
          <input type="text" name="voucherNo" value="${esc(existing?.voucherNo || "")}" placeholder="e.g. V-104">
        </div>

        <!-- PROOF of handover: who at the institution received the money and any receipt/reference number. -->
        <div class="field" id="wrap-received-by" style="display:none">
          <label>Received by (Principal / office person)</label>
          <input type="text" name="receivedBy" value="${esc(existing?.receivedBy || "")}" placeholder="e.g. Principal Sir, Accounts office">
        </div>
        <div class="field" id="wrap-receipt-no" style="display:none">
          <label>Receipt / Reference No. (optional)</label>
          <input type="text" name="receiptNo" value="${esc(existing?.receiptNo || "")}" placeholder="e.g. R-2026-045 or bKash TrxID">
        </div>

        <div class="field" id="wrap-event">
          <label>Event / Occasion (optional)</label>
          <input list="event-list" name="event" value="${esc(existing?.event || preset.presetEvent || "")}" placeholder="e.g. Admission, Annual Sports, Exam…">
          <datalist id="event-list">${(state.events || []).map(c => `<option value="${esc(c)}">`).join("")}</datalist>
        </div>

        <div class="field" id="wrap-reason" style="display:none">
          <label>Reason for giving the money</label>
          <input list="reason-list" name="reason" value="${esc(existing?.reason || "")}" placeholder="e.g. Advance for work, Principal's order">
          <datalist id="reason-list">${(state.reasons || []).map(c => `<option value="${esc(c)}">`).join("")}</datalist>
        </div>

        <div class="field" id="wrap-holder" style="display:none">
          <label>Who is holding the money? (someone other than you)</label>
          <input type="text" name="holder" value="${esc(existing?.holder || "")}" placeholder="Person's name (e.g. Karim Sir)">
        </div>

        <div class="field full" id="wrap-advance-kind" style="display:none">
          <label>Advance type</label>
          <select name="advanceKind" id="f-advance-kind">
            <option value="expectReturn" ${(existing?.handoverKind !== "expense" && existing?.handoverKind !== "noReturn" && existing?.handoverKind !== "expensePartial" && existing?.forExpense !== true && existing?.expectReturn !== false) ? "selected" : ""}>1) Expect full return — money comes back (stays in Still to hand over)</option>
            <option value="noReturn" ${existing?.handoverKind === "noReturn" ? "selected" : ""}>2) No return — salary / paid out (cuts Still to hand over now)</option>
            <option value="forExpense" ${(existing?.handoverKind === "expense" || existing?.handoverKind === "forExpense" || ((existing?.forExpense === true || existing?.expectReturn === false) && existing?.handoverKind !== "expensePartial" && existing?.handoverKind !== "noReturn")) ? "selected" : ""}>3) Full expense now — will NOT come back</option>
            <option value="expensePartial" ${existing?.handoverKind === "expensePartial" ? "selected" : ""}>4) For expense + change may return</option>
          </select>
          <div id="wrap-salary-month" style="margin-top:8px;display:${existing?.handoverKind === "noReturn" ? "block" : "none"}">
            <label>Month (optional — e.g. salary month)</label>
            <input type="month" name="salaryMonth" value="${esc(existing?.salaryMonth || "")}" placeholder="Optional">
          </div>
          <p style="margin:6px 0 0;font-size:0.78rem;color:var(--text-dim)">
            (1) Expect return — does <strong>not</strong> cut Still to hand over until settled.<br>
            (2) No return / salary — <strong>immediately</strong> cuts Still to hand over (optional month).<br>
            (3) Full expense now — same effect as (2), counts as expense.<br>
            (4) Partial: e.g. gave ৳200 → spent ৳180 → ৳20 back.
          </p>
        </div>

        <div class="field full" id="wrap-principal-kind" style="display:none">
          <label>Handover type</label>
          <select name="principalKind">
            <option value="toPrincipal" ${(existing?.principalKind || "toPrincipal") === "toPrincipal" ? "selected" : ""}>Normal handover to Principal (collection handed over)</option>
            <option value="withNote" ${existing?.principalKind === "withNote" ? "selected" : ""}>Handover with extra note (still counts as handed over)</option>
          </select>
          <p style="margin:6px 0 0;font-size:0.78rem;color:var(--text-dim)">For work advances use <strong>Give Out / Advance</strong>, not Principal handover.</p>
        </div>

        <div class="field" id="wrap-change-target" style="display:none">
          <label>Change / Hold Type</label>
          <select name="changeTarget">
            <option value="student" ${(existing?.changeTarget || preset.presetChangeTarget) === "student" ? "selected" : ""}>Student change (money to give back to student)</option>
            <option value="principal" ${(existing?.changeTarget || preset.presetChangeTarget) === "principal" ? "selected" : ""}>Principal change (money to give back to Principal)</option>
            <option value="hold" ${(existing?.changeTarget || preset.presetChangeTarget) === "hold" ? "selected" : ""}>Given to a person (work / purchase / Principal's order) — returns all or some</option>
          </select>
        </div>

        <div class="field full">
          <label>Student / Payee / Note</label>
          <input type="text" name="note" value="${esc(existing?.note || "")}" placeholder="Student name, ID, mobile trx ID, or voucher detail">
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="m-cancel-2">Cancel</button>
        <button type="submit" class="btn primary">${existing ? "Save Changes" : "Save Entry"}</button>
      </div>
    </form>
  `);

  const typeSel = document.getElementById("f-type");
  const syncFields = () => {
    const t = typeSel.value;
    document.getElementById("wrap-session").style.display = t === "income" ? "flex" : "none";
    document.getElementById("wrap-category").style.display = (t === "income" || t === "expense") ? "flex" : "none";
    document.getElementById("wrap-voucher").style.display = t === "expense" ? "flex" : "none";
    document.getElementById("wrap-received-by").style.display = t === "principal" ? "flex" : "none";
    document.getElementById("wrap-receipt-no").style.display = t === "principal" ? "flex" : "none";
    document.getElementById("wrap-source-channel").style.display = t === "principal" ? "flex" : "none";
    document.getElementById("wrap-to-channel").style.display = t === "transfer" ? "flex" : "none";
    document.getElementById("wrap-change-target").style.display = t === "change" ? "flex" : "none";
    const pk = document.getElementById("wrap-principal-kind");
    if (pk) pk.style.display = t === "principal" ? "flex" : "none";

    const ctNow = document.querySelector('#entry-form select[name="changeTarget"]');
    document.getElementById("wrap-event").style.display = t === "transfer" ? "none" : "flex";
    document.getElementById("wrap-reason").style.display = (t === "change" || t === "held") ? "flex" : "none";
    const showHolder = (t === "held" || (t === "change" && ctNow && ctNow.value === "hold"));
    document.getElementById("wrap-holder").style.display = showHolder ? "flex" : "none";
    const advKind = document.getElementById("wrap-advance-kind");
    if (advKind) advKind.style.display = showHolder ? "flex" : "none";

    document.getElementById("lbl-channel").textContent =
      t === "principal" ? "Sent to Principal Via" :
      t === "held" ? "Money taken out of" :
      t === "transfer" ? "Transfer From Channel" : "Channel";
  };

  const fnSel = document.getElementById("f-function");
  const ctSel = document.querySelector('#entry-form select[name="changeTarget"]');

  // Keep Function dropdown and Entry Type dropdown synchronized
  fnSel.addEventListener("change", () => {
    const opt = fnSel.selectedOptions[0];
    if (!opt || !opt.value) return;
    if (opt.dataset.etype) typeSel.value = opt.dataset.etype;
    if (opt.dataset.ctarget && ctSel) ctSel.value = opt.dataset.ctarget;
    syncFields();
  });

  typeSel.addEventListener("change", () => {
    const cur = fnSel.selectedOptions[0];
    if (!cur || cur.dataset.etype !== typeSel.value) {
      const match = [...fnSel.options].find(o => o.value && o.dataset.etype === typeSel.value);
      fnSel.value = match ? match.value : "";
      if (match?.dataset.ctarget && ctSel) ctSel.value = match.dataset.ctarget;
    }
    syncFields();
  });

  if (ctSel) ctSel.addEventListener("change", syncFields);
  syncFields();

  const advKindSel = document.getElementById("f-advance-kind");
  const salaryWrap = document.getElementById("wrap-salary-month");
  if (advKindSel && salaryWrap) {
    const syncSalaryMonth = () => {
      salaryWrap.style.display = advKindSel.value === "noReturn" ? "block" : "none";
    };
    advKindSel.addEventListener("change", syncSalaryMonth);
    syncSalaryMonth();
  }

  document.getElementById("m-cancel").onclick = closeModal;
  document.getElementById("m-cancel-2").onclick = closeModal;

  document.getElementById("entry-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const t = fd.get("type");
    const cat = (fd.get("category") || "").trim();
    const sess = t === "income" ? (fd.get("session") || "").trim() : "";
    const amountNum = Number(fd.get("amount"));

    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showToast("Enter an amount greater than 0", "error");
      return;
    }
    if (t === "held" && !(fd.get("holder") || "").trim()) {
      showToast("Enter who is holding the money", "error");
      return;
    }
    if (t === "transfer" && fd.get("channel") === fd.get("toChannel")) {
      showToast("Transfer From and To channels must be different", "error");
      return;
    }

    /*
     * WHY there is no hard "insufficient balance" block:
     * In real life the person can spend or hand over money even when no collection is recorded — they may use their
     * OWN pocket, receive money from someone, or simply forgot to record an income. Refusing would force wrong records.
     * So the app never blocks; it asks WHERE the money came from and records the answer as a visible funding entry
     * (fundSource "own"/"received"), or flags the entry `unfunded` so the Money Flow map shows it as unexplained.
     */
    const finishSave = fund => {
    // Remember new custom categories, events, reasons, or sessions
    if (t === "income" && cat && !state.feeCategories[board].includes(cat)) state.feeCategories[board].push(cat);
    if (t === "expense" && cat && !state.expenseCategories.includes(cat)) state.expenseCategories.push(cat);
    const evName = (fd.get("event") || "").trim();
    const reasonName = (fd.get("reason") || "").trim();
    if (evName && !(state.events || []).includes(evName)) (state.events ||= []).push(evName);
    if ((t === "change" || t === "held") && reasonName && !(state.reasons || []).includes(reasonName)) (state.reasons ||= []).push(reasonName);
    if (t === "income" && sess && !state.sessions.includes(sess)) state.sessions.push(sess);

    const record = {
      id: existing?.id || uid("TX"),
      board,
      type: t,
      amount: Math.round(amountNum * 100) / 100,
      date: fd.get("date"),
      channel: fd.get("channel"),
      sourceChannel: t === "principal" ? (fd.get("sourceChannel") || fd.get("channel")) : fd.get("channel"),
      fromChannel: fd.get("channel"),
      toChannel: fd.get("toChannel") || "mobile",
      session: sess,
      category: (t === "income" || t === "expense") ? cat : "",
      voucherNo: (fd.get("voucherNo") || "").trim(),
      receivedBy: t === "principal" ? (fd.get("receivedBy") || "").trim() : "",
      receiptNo: t === "principal" ? (fd.get("receiptNo") || "").trim() : "",
      unfunded: existing ? !!existing.unfunded : fund?.kind === "none",
      changeTarget: t === "change" ? (fd.get("changeTarget") || "student") : (existing?.changeTarget || null),
      settled: t === "change" ? (existing?.settled || false) : false,
      returns: existing?.returns || [],
      holder: (t === "held" || (t === "change" && (fd.get("changeTarget") || "") === "hold")) ? (fd.get("holder") || "").trim() : "",
      note: (fd.get("note") || "").trim(),
      event: t === "transfer" ? "" : evName,
      reason: (t === "change" || t === "held") ? reasonName : "",
      functionId: fd.get("functionId") || null,
      headingId: fd.get("headingId") || null,
      owner: (fd.get("owner") || "").trim() || null,
      // Advance kind: expect return | no return (salary) | full expense | partial
      ...(function () {
        const isAdv = t === "held" || (t === "change" && (fd.get("changeTarget") || "") === "hold");
        const kind = isAdv ? (fd.get("advanceKind") || "expectReturn") : null;
        const salaryMonth = isAdv ? (fd.get("salaryMonth") || "").trim() : "";
        const cuts = kind === "noReturn" || kind === "forExpense";
        return {
          handoverKind: isAdv ? kind : (existing?.handoverKind || null),
          expectReturn: isAdv ? kind === "expectReturn" : (existing?.expectReturn ?? true),
          forExpense: isAdv ? (cuts || kind === "expensePartial") : (existing?.forExpense ?? false),
          salaryMonth: salaryMonth || (existing?.salaryMonth || null)
        };
      })(),
      principalKind: t === "principal" ? (fd.get("principalKind") || "toPrincipal") : (existing?.principalKind || null),
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      closedId: existing?.closedId || null,
      deletedAt: existing?.deletedAt || null,
      versions: existing?.versions || []
    };

    // No-return (salary/paid) or full expense: count as spent the moment you give → cuts Still to hand over
    if (!existing && (record.handoverKind === "forExpense" || record.handoverKind === "noReturn") && (record.type === "held" || (record.type === "change" && record.changeTarget === "hold"))) {
      const spentAmt = Math.round((Number(record.amount) || 0) * 100) / 100;
      if (spentAmt > 0) {
        const spentNote = record.handoverKind === "noReturn"
          ? (record.salaryMonth ? `No return (salary/paid) · ${record.salaryMonth}` : "No return — cuts Still to hand over")
          : "Full expense at give-out — not coming back";
        record.returns = [{
          id: uid("RT"),
          amount: spentAmt,
          kind: "spent",
          date: record.date,
          channel: record.channel || "cash",
          note: spentNote,
          createdAt: new Date().toISOString()
        }];
        record.settled = true;
        record.expectReturn = false;
        record.forExpense = true;
        if (record.handoverKind === "noReturn" && !record.note) {
          record.note = record.salaryMonth
            ? `Salary / paid out — no return · ${record.salaryMonth}`
            : "Paid out — no return expected";
        }
      }
    }

    if (existing) {
      const idx = state.entries.findIndex(x => x.id === existing.id);
      if (idx >= 0) {
        pushVersion(state.entries[idx], "edit");
        const before = structuredCloneSafe(state.entries[idx]);
        Object.assign(state.entries[idx], record);
        commit("Edited entry", `${record.type} ৳${record.amount}`, board, {
          entityType: "transaction",
          entityId: record.id,
          before,
          after: structuredCloneSafe(state.entries[idx])
        });
      }
      showToast("Entry updated");
    } else {
      // A funding entry makes the money's real origin visible instead of leaving a silent negative balance.
      if (fund && (fund.kind === "own" || fund.kind === "received")) {
        const nowIso = new Date().toISOString();
        const fundRec = {
          id: uid("TX"), board, type: "income", amount: Math.round(fund.gap * 100) / 100,
          date: record.date, channel: fund.channel, sourceChannel: fund.channel, fromChannel: fund.channel, toChannel: "mobile",
          session: "", category: fund.kind === "own" ? "Own money added" : "Received from other source",
          voucherNo: "", changeTarget: null, settled: false, returns: [],
          holder: fund.kind === "received" ? (fund.name || "") : "",
          note: `Funding for ${record.type} ৳${record.amount}${fund.name ? " — from " + fund.name : ""}${record.note ? " (" + record.note + ")" : ""}`,
          event: record.event || "", reason: "", functionId: null, headingId: null, owner: null,
          fundSource: fund.kind, createdAt: nowIso, updatedAt: nowIso, closedId: null, deletedAt: null, versions: []
        };
        state.entries.unshift(fundRec);
        commit("Added funding entry", `${fund.kind === "own" ? "Own money" : "Other source"} ৳${fundRec.amount} to cover ${record.type}`, board, {
          entityType: "transaction", entityId: fundRec.id, after: structuredCloneSafe(fundRec)
        });
      }
      state.entries.unshift(record);
      commit("Added entry", `${record.type} ৳${record.amount} (${record.category || record.channel})`, board, {
        entityType: "transaction",
        entityId: record.id,
        after: structuredCloneSafe(record)
      });
      showToast("Saved to " + board.toUpperCase());
    }
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
    };

    const needsFunds = !existing && (t === "expense" || t === "principal" || (t === "change" && (fd.get("changeTarget") || "") === "hold"));
    if (needsFunds) {
      const chKey = t === "principal" ? (fd.get("sourceChannel") || fd.get("channel")) : fd.get("channel");
      const m = computeBoardMetrics(board);
      const bal = chKey === "mobile" ? m.mobileBalance : chKey === "bank" ? m.bankBalance : m.cashInHand;
      if (bal < amountNum) {
        const gap = Math.round(Math.min(amountNum, amountNum - bal) * 100) / 100;
        showFundingPanel({ gap, bal, chKey, board, finish: finishSave });
        return;
      }
    }
    finishSave(null);
  };
}

/**
 * Inline panel (inside the entry form) asking where money came from when the recorded balance is too small.
 * Keeps everything the user already typed; "Back" just removes the panel.
 */
function showFundingPanel({ gap, bal, chKey, board, finish }) {
  const form = document.getElementById("entry-form");
  if (!form || document.getElementById("fund-panel")) return;
  const chLabel = { cash: "cash", mobile: "mobile banking", bank: "bank" }[chKey] || "cash";
  const panel = document.createElement("div");
  panel.id = "fund-panel";
  panel.className = "section-box";
  panel.style.cssText = "margin-top:12px;border-color:rgba(251,191,36,0.5)";
  panel.innerHTML = `
    <strong>This is ${fmtMoney(gap)} more than the recorded ${chLabel} balance (${fmtMoney(bal)}).</strong>
    <div style="font-size:0.82rem;color:var(--text-soft);margin:4px 0 10px">Where did this money come from? Pick one so your record stays true.</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      <button type="button" class="btn emerald" id="fund-own">My own pocket</button>
      <button type="button" class="btn sky" id="fund-recv">Someone gave it / other source</button>
      <button type="button" class="btn" id="fund-forgot">I forgot to record an income</button>
      <button type="button" class="btn amber" id="fund-none">Save anyway (source unknown)</button>
      <button type="button" class="btn" id="fund-back">← Back</button>
    </div>
    <input type="text" id="fund-name" placeholder="Who gave it? (optional, for 'other source')" style="margin-top:10px;width:100%">
    <div style="font-size:0.74rem;color:var(--text-dim);margin-top:6px">Money from the Fine or Temporary pool for Main? Use “⇄ Borrow / Payback” on the dashboard first.</div>`;
  form.appendChild(panel);
  const go = kind => finish({ kind, gap, channel: chKey, name: (document.getElementById("fund-name").value || "").trim() });
  document.getElementById("fund-own").onclick = () => go("own");
  document.getElementById("fund-recv").onclick = () => go("received");
  document.getElementById("fund-none").onclick = () => go("none");
  document.getElementById("fund-forgot").onclick = () => { closeModal(); openEntryModal({ presetType: "income" }); };
  document.getElementById("fund-back").onclick = () => panel.remove();
  void board;
}

/**
 * Opens the settlement dialog for a given-out advance or pending change entry.
 * Records both money that came back into the till and money spent on work.
 */
export function openReturnModal(txId) {
  const tx = state.entries.find(x => x.id === txId);
  if (!tx) return;
  const st = changeStatus(tx);
  if (st.outstanding <= 0) {
    showToast("Nothing outstanding on this entry");
    return;
  }

  const isHeld = tx.type === "held";
  const isHold = isHeld || (tx.changeTarget || "hold") === "hold";
  const who = tx.holder || tx.note ? ` — ${esc(tx.holder || tx.note)}` : "";
  const out = st.outstanding;

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${isHold ? "Settle Money Given Out" : "Record Return"} (${tx.board.toUpperCase()})${who}</h3>
      <button class="btn sm" id="rt-close">✕</button>
    </div>
    ${tx.reason || tx.event ? `<p style="font-size:0.8rem;color:var(--text-soft);margin:0 0 8px">${tx.reason ? "Reason: <strong>" + esc(tx.reason) + "</strong>" : ""}${tx.reason && tx.event ? " · " : ""}${tx.event ? "Event: <strong>" + esc(tx.event) + "</strong>" : ""}</p>` : ""}
    <div class="form-grid" style="margin-bottom:10px">
      <div class="field"><label>Given out</label><div><strong>${fmtMoney(st.amount)}</strong></div></div>
      <div class="field"><label>Came back so far</label><div><strong>${fmtMoney(st.returned)}</strong></div></div>
      ${isHold ? `<div class="field"><label>Spent on work so far</label><div><strong>${fmtMoney(st.spent)}</strong></div></div>` : ""}
      <div class="field"><label>Still not with you</label><div><strong style="color:var(--amber)">${fmtMoney(out)}</strong></div></div>
    </div>
    <p style="font-size:0.8rem;color:var(--text-soft);margin:0 0 10px">Until you settle, this amount is <strong>not counted as with you</strong> (same idea as an expense for your balance). Money that comes back increases “Left with me now”; money spent on the work becomes a real expense.</p>
    <form id="rt-form">
      <div class="form-grid">
        ${isHold ? `
        <div class="field full" style="background:rgba(56,189,248,0.08);padding:10px;border-radius:10px;margin-bottom:4px">
          <p style="margin:0;font-size:0.8rem;color:var(--text-soft)">
            <strong>Example:</strong> You gave <strong>${fmtMoney(st.amount)}</strong>.
            He buys the product for ৳180 and brings change → put <strong>Spent = 180</strong>, <strong>Came back = 20</strong>.
            Expense becomes ৳180; change returns to Available.
          </p>
        </div>
        <div class="field">
          <label>Amount spent on product / work (৳) — this becomes Real Expense</label>
          <input type="number" step="0.01" min="0" max="${out}" name="spent" id="rt-spent" value="" placeholder="e.g. 180" inputmode="decimal">
        </div>
        <div class="field">
          <label>Change / money that came back now (৳) — even 0.01 is OK</label>
          <input type="number" step="0.01" min="0" max="${out}" name="amount" id="rt-back" value="" placeholder="e.g. 20" inputmode="decimal">
        </div>` : `
        <div class="field">
          <label>Amount that came back now (৳) — even 0.01 is OK</label>
          <input type="number" step="0.01" min="0" max="${out}" name="amount" id="rt-back" value="" placeholder="0.00 or any part" inputmode="decimal">
        </div>`}
        <div class="field">
          <label>Date</label>
          <input type="date" name="date" required value="${todayStr()}">
        </div>
        ${isHold ? `
        <div class="field">
          <label>Returned money goes into</label>
          <select name="channel">
            ${["cash", "mobile", "bank"].map(c => `<option value="${c}" ${(tx.channel || "cash") === c ? "selected" : ""}>${{ cash: "Hand Cash", mobile: "Mobile Banking", bank: "Bank Account" }[c]}</option>`).join("")}
          </select>
        </div>` : ""}
        <div class="field full">
          <label>Note for yourself (reminder — what happened / what is still due)</label>
          <textarea name="note" rows="3" placeholder="e.g. He returned ৳500 today, still has receipt for the rest — ask on Sunday">${esc(tx.note || "")}</textarea>
        </div>
      </div>
      <p id="rt-hint" style="font-size:0.8rem;color:var(--text-soft);margin:8px 0 0"></p>
      <p style="font-size:0.76rem;color:var(--text-dim);margin:6px 0 0">
        ${isHold
          ? "Spent = Real Expense (product / work). Came back = change returns to Available (not income). Left blank stays outstanding until next settle."
          : "This reduces the outstanding amount and adds it back to this board's Available Balance. It is not income or an expense."}
      </p>
      ${(tx.returns || []).length ? `
        <h4 class="section-title" style="font-size:0.85rem;margin-top:12px">Previous settlements</h4>
        <div style="font-size:0.8rem;color:var(--text-soft)">${tx.returns.filter(r => !r.deletedAt).map(r => `${esc(r.date)} · ${r.kind === "spent" ? "Spent" : "Came back"} ${fmtMoney(r.amount)}${r.note ? ` · ${esc(r.note)}` : ""}`).join("<br>")}</div>` : ""}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="rt-cancel">Cancel</button>
        <button type="submit" class="btn primary">Save Settlement</button>
      </div>
    </form>
  `);

  const backEl = document.getElementById("rt-back");
  const spentEl = document.getElementById("rt-spent");
  const hint = document.getElementById("rt-hint");
  const refreshHint = () => {
    const b = Number(backEl.value) || 0, sp = Number(spentEl?.value) || 0;
    const left = Math.round((out - b - sp) * 100) / 100;
    hint.innerHTML = left < -0.004
      ? `<span style="color:var(--rose)">Too much: back + spent is ${fmtMoney(b + sp)} but only ${fmtMoney(out)} is outstanding.</span>`
      : `After saving, still to get back: <strong>${fmtMoney(left)}</strong>`;
  };
  backEl.oninput = refreshHint;
  if (spentEl) spentEl.oninput = refreshHint;
  refreshHint();

  document.getElementById("rt-close").onclick = closeModal;
  document.getElementById("rt-cancel").onclick = closeModal;
  document.getElementById("rt-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const back = Math.round((Number(fd.get("amount")) || 0) * 100) / 100;
    const spent = isHold ? Math.round((Number(fd.get("spent")) || 0) * 100) / 100 : 0;
    const fresh = changeStatus(tx);

    if (back < 0 || spent < 0 || back + spent <= 0) {
      showToast("Enter an amount that came back or was spent", "error");
      return;
    }
    if (back + spent > fresh.outstanding + 0.001) {
      showToast(`Back + spent cannot be more than the outstanding ${fmtMoney(fresh.outstanding)}`, "error");
      return;
    }

    const before = structuredCloneSafe(tx);
    pushVersion(tx, "return-recorded");
    if (!Array.isArray(tx.returns) || !tx.returns.length) {
      tx.returns = fresh.list.map(r => ({
        id: uid("RET"),
        amount: r.amount,
        date: tx.date,
        channel: r.channel || tx.channel || "cash",
        note: "",
        at: new Date().toISOString()
      }));
    }

    const note = (fd.get("note") || "").trim();
    const common = { date: fd.get("date"), note, at: new Date().toISOString() };
    if (back > 0) tx.returns.push({ id: uid("RET"), kind: "returned", amount: back, channel: isHold ? fd.get("channel") : (tx.channel || "cash"), ...common });
    if (spent > 0) tx.returns.push({ id: uid("RET"), kind: "spent", amount: spent, channel: tx.channel || "cash", ...common });
    // Keep latest personal reminder note on the entry itself (does not change balances)
    if (note) tx.note = note;

    tx.settled = changeStatus(tx).outstanding <= 0.004;
    tx.updatedAt = new Date().toISOString();

    const detail = `${tx.board.toUpperCase()} came back ${fmtMoney(back)}${spent > 0 ? ` · spent ${fmtMoney(spent)}` : ""}${tx.holder ? ` (${tx.holder})` : ""}${note ? ` · ${note.slice(0, 60)}` : ""}`;
    commit(isHold ? "Given-out money settled" : "Pending return received", detail, tx.board, {
      entityType: "transaction", entityId: tx.id, before, after: structuredCloneSafe(tx)
    });
    showToast(
      tx.settled
        ? "Fully settled — nothing left to get back"
        : `Saved partial return. Still not with you: ${fmtMoney(changeStatus(tx).outstanding)}`
    );
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
  };
}
