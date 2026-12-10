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
  pushVersion
} from "../store.js";
import { changeStatus, fmtMoney } from "../engine.js";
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
        <div class="field">
          <label>Entry Type</label>
          <select name="type" id="f-type">
            <option value="income" ${type === "income" ? "selected" : ""}>Collection (Receive money)</option>
            <option value="expense" ${type === "expense" ? "selected" : ""}>Expense (from collection)</option>
            <option value="principal" ${type === "principal" ? "selected" : ""}>Handover to Principal / Institution</option>
            <option value="transfer" ${type === "transfer" ? "selected" : ""}>Transfer (channel move)</option>
            <option value="change" ${type === "change" ? "selected" : ""}>Given Out / Change (money to get back)</option>
            ${existing?.type === "held" ? `<option value="held" selected>Hold (old entry)</option>` : ""}
            <option value="custom" ${type === "custom" ? "selected" : ""}>Custom / Tracking</option>
          </select>
        </div>
        <div class="field">
          <label>Amount (৳)</label>
          <input type="number" step="0.01" min="0.01" name="amount" required value="${esc(existing?.amount ?? "")}" placeholder="0.00">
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
    document.getElementById("wrap-source-channel").style.display = t === "principal" ? "flex" : "none";
    document.getElementById("wrap-to-channel").style.display = t === "transfer" ? "flex" : "none";
    document.getElementById("wrap-change-target").style.display = t === "change" ? "flex" : "none";

    const ctNow = document.querySelector('#entry-form select[name="changeTarget"]');
    document.getElementById("wrap-event").style.display = t === "transfer" ? "none" : "flex";
    document.getElementById("wrap-reason").style.display = (t === "change" || t === "held") ? "flex" : "none";
    document.getElementById("wrap-holder").style.display =
      (t === "held" || (t === "change" && ctNow && ctNow.value === "hold")) ? "flex" : "none";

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
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      closedId: existing?.closedId || null,
      deletedAt: existing?.deletedAt || null,
      versions: existing?.versions || []
    };

    if (existing) {
      const idx = state.entries.findIndex(x => x.id === existing.id);
      if (idx >= 0) {
        pushVersion(state.entries[idx], "edit");
        const before = JSON.parse(JSON.stringify(state.entries[idx]));
        Object.assign(state.entries[idx], record);
        commit("Edited entry", `${record.type} ৳${record.amount}`, board, {
          entityType: "transaction",
          entityId: record.id,
          before,
          after: JSON.parse(JSON.stringify(state.entries[idx]))
        });
      }
      showToast("Entry updated");
    } else {
      state.entries.unshift(record);
      commit("Added entry", `${record.type} ৳${record.amount} (${record.category || record.channel})`, board, {
        entityType: "transaction",
        entityId: record.id,
        after: JSON.parse(JSON.stringify(record))
      });
      showToast("Saved to " + board.toUpperCase());
    }
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
  };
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
      <div class="field"><label>Still to get back</label><div><strong style="color:var(--amber)">${fmtMoney(out)}</strong></div></div>
    </div>
    <form id="rt-form">
      <div class="form-grid">
        <div class="field">
          <label>Amount that came back now (৳)</label>
          <input type="number" step="0.01" min="0" max="${out}" name="amount" id="rt-back" value="${out}">
        </div>
        ${isHold ? `
        <div class="field">
          <label>Amount spent on the work (৳)</label>
          <input type="number" step="0.01" min="0" max="${out}" name="spent" id="rt-spent" value="0">
        </div>` : ""}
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
          <label>Note (optional)</label>
          <input type="text" name="note" placeholder="e.g. returned by hand, bill attached">
        </div>
      </div>
      <p id="rt-hint" style="font-size:0.8rem;color:var(--text-soft);margin:8px 0 0"></p>
      <p style="font-size:0.76rem;color:var(--text-dim);margin:6px 0 0">
        ${isHold
          ? "Came back = money returns to this board's Available Balance (not income). Spent = counted as an expense of this board. Whatever is neither stays as 'still to get back'."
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

    const before = JSON.parse(JSON.stringify(tx));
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

    tx.settled = changeStatus(tx).outstanding <= 0.004;
    tx.updatedAt = new Date().toISOString();

    const detail = `${tx.board.toUpperCase()} came back ${fmtMoney(back)}${spent > 0 ? ` · spent ${fmtMoney(spent)}` : ""}${tx.holder ? ` (${tx.holder})` : tx.note ? ` (${tx.note})` : ""}`;
    commit(isHold ? "Given-out money settled" : "Pending return received", detail, tx.board, {
      entityType: "transaction", entityId: tx.id, before, after: JSON.parse(JSON.stringify(tx))
    });
    showToast(tx.settled ? "Fully settled — nothing left to get back" : `Saved. Still to get back ${fmtMoney(changeStatus(tx).outstanding)}`);
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
  };
}
