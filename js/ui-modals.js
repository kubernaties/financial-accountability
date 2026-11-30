import {
  state,
  commit,
  uid,
  todayStr,
  activeFunctions,
  allFunctions,
  activeHeadings,
  pushVersion,
  restoreVersion,
  softDeleteEntity
} from "./store.js";
import {
  computeBoardMetrics,
  computeFunctionDashboard,
  computeReconciliation,
  evaluateFormula,
  FORMULA_VARIABLES,
  fmtMoney,
  functionOpenTotal
} from "./engine.js";
import * as Sync from "./services/github-sync.js";

export { activeFunctions, allFunctions, activeHeadings };

const root = () => document.getElementById("modal-root");

export function closeModal() {
  root().innerHTML = "";
}

export function showToast(msg, type = "info") {
  const stack = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function openModal(html) {
  root().innerHTML = `<div class="modal-backdrop" id="mb-close"><div class="modal-card">${html}</div></div>`;
  document.getElementById("mb-close").addEventListener("click", e => {
    if (e.target.id === "mb-close") closeModal();
  });
}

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
            ${fns.map(f => `<option value="${f.id}" ${(defaultFnId === f.id) ? "selected" : ""}>${f.name}</option>`).join("")}
            <option value="" ${!defaultFnId ? "selected" : ""}>— Classic type only —</option>
          </select>
        </div>
        <div class="field">
          <label>Heading / Section (optional)</label>
          <select name="headingId">
            <option value="">— none —</option>
            ${headings.map(h => `<option value="${h.id}" ${existing?.headingId === h.id ? "selected" : ""}>${h.name}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Entry Type</label>
          <select name="type" id="f-type">
            <option value="income" ${type === "income" ? "selected" : ""}>Collect Income</option>
            <option value="expense" ${type === "expense" ? "selected" : ""}>Voucher / Expense</option>
            <option value="principal" ${type === "principal" ? "selected" : ""}>Give to Principal / Sir</option>
            <option value="transfer" ${type === "transfer" ? "selected" : ""}>Channel Transfer (Cash ↔ Mobile)</option>
            <option value="change" ${type === "change" ? "selected" : ""}>Pending Change / Lend Hold</option>
            <option value="custom" ${type === "custom" ? "selected" : ""}>Custom / Tracking</option>
          </select>
        </div>
        <div class="field">
          <label>Amount (৳)</label>
          <input type="number" step="0.01" min="0.01" name="amount" required value="${existing?.amount || ""}" placeholder="0.00">
        </div>
        <div class="field">
          <label>Date</label>
          <input type="date" name="date" required value="${existing?.date || todayStr()}">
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
            ${state.sessions.map(s => `<option value="${s}" ${(existing?.session || preset.presetSession || "2025-2026") === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>

        <div class="field" id="wrap-category">
          <label id="lbl-category">Fee / Expense Category</label>
          <input list="cat-list" name="category" value="${existing?.category || preset.presetCategory || ""}" placeholder="Select or type category">
          <datalist id="cat-list">
            ${[...feeCats, ...expCats].map(c => `<option value="${c}">`).join("")}
          </datalist>
        </div>

        <div class="field" id="wrap-voucher" style="display:none">
          <label>Voucher No. (Optional)</label>
          <input type="text" name="voucherNo" value="${existing?.voucherNo || ""}" placeholder="e.g. V-104">
        </div>

        <div class="field" id="wrap-change-target" style="display:none">
          <label>Change / Hold Type</label>
          <select name="changeTarget">
            <option value="student" ${(existing?.changeTarget || preset.presetChangeTarget) === "student" ? "selected" : ""}>Change to Return to Student</option>
            <option value="principal" ${(existing?.changeTarget || preset.presetChangeTarget) === "principal" ? "selected" : ""}>Change to Return to Principal</option>
            <option value="hold" ${(existing?.changeTarget || preset.presetChangeTarget) === "hold" ? "selected" : ""}>Lent Out / Person Owes Me</option>
          </select>
        </div>

        <div class="field full">
          <label>Student / Payee / Note</label>
          <input type="text" name="note" value="${existing?.note || ""}" placeholder="Student name, ID, mobile trx ID, or voucher detail">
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
    document.getElementById("lbl-channel").textContent =
      t === "principal" ? "Sent to Principal Via" :
      t === "transfer" ? "Transfer From Channel" : "Channel";
  };
  typeSel.addEventListener("change", syncFields);
  syncFields();

  document.getElementById("m-cancel").onclick = closeModal;
  document.getElementById("m-cancel-2").onclick = closeModal;

  document.getElementById("entry-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const t = fd.get("type");
    const cat = (fd.get("category") || "").trim();
    const sess = (fd.get("session") || "").trim();

    if (t === "income" && cat && !state.feeCategories[board].includes(cat)) {
      state.feeCategories[board].push(cat);
    }
    if (t === "expense" && cat && !state.expenseCategories.includes(cat)) {
      state.expenseCategories.push(cat);
    }
    if (sess && !state.sessions.includes(sess)) {
      state.sessions.push(sess);
    }

    const record = {
      id: existing?.id || uid("TX"),
      board,
      type: t,
      amount: Number(fd.get("amount")),
      date: fd.get("date"),
      channel: fd.get("channel"),
      sourceChannel: fd.get("sourceChannel") || fd.get("channel"),
      fromChannel: fd.get("channel"),
      toChannel: fd.get("toChannel") || "mobile",
      session: sess,
      category: cat,
      voucherNo: (fd.get("voucherNo") || "").trim(),
      changeTarget: fd.get("changeTarget") || "student",
      settled: existing?.settled || false,
      note: (fd.get("note") || "").trim(),
      functionId: fd.get("functionId") || null,
      headingId: fd.get("headingId") || null,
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

export function openFormulaCardModal(existingCard = null) {
  const board = state.activeBoard;
  const metrics = computeBoardMetrics(board);

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${existingCard ? "Edit Card & Formula" : "Add Custom Formula Card"}</h3>
      <button class="btn sm" id="fc-close">✕</button>
    </div>
    <form id="fc-form">
      <div class="form-grid">
        <div class="field full">
          <label>Card Title</label>
          <input type="text" name="title" required value="${existingCard?.title || ""}" placeholder="e.g. Net Cash After Student Change">
        </div>
        <div class="field">
          <label>Width (Columns: 3 to 12)</label>
          <select name="cols">
            ${[3, 4, 6, 8, 9, 12].map(c => `<option value="${c}" ${(existingCard?.cols || 4) === c ? "selected" : ""}>${c} / 12 cols</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Height (Row Span)</label>
          <select name="rows">
            <option value="1" ${(existingCard?.rows || 1) === 1 ? "selected" : ""}>Standard (1 row)</option>
            <option value="2" ${(existingCard?.rows || 1) === 2 ? "selected" : ""}>Tall (2 rows)</option>
            <option value="3" ${(existingCard?.rows || 1) === 3 ? "selected" : ""}>Extra Tall (3 rows)</option>
          </select>
        </div>
        <div class="field">
          <label>Indicator Dot Color</label>
          <select name="accent">
            ${["emerald", "sky", "violet", "rose", "amber"].map(col =>
              `<option value="${col}" ${(existingCard?.accent || "sky") === col ? "selected" : ""}>${col}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Display Format</label>
          <select name="format">
            <option value="currency" ${(existingCard?.format || "currency") === "currency" ? "selected" : ""}>Currency (৳)</option>
            <option value="number" ${existingCard?.format === "number" ? "selected" : ""}>Plain Number / Count</option>
          </select>
        </div>
        <div class="field full">
          <label>Math Formula (+, -, *, /, parentheses)</label>
          <input type="text" id="fc-formula" name="formula" required value="${existingCard?.formula || "income - expenses"}" placeholder="e.g. cashInHand - changeToStudent">
          <div class="var-chips">
            ${FORMULA_VARIABLES.map(v => `<button type="button" class="var-chip" data-var="${v.key}" title="${v.label}">${v.key}</button>`).join("")}
          </div>
          <div id="fc-preview" style="font-size:0.83rem;color:var(--accent);font-weight:600"></div>
        </div>
        <div class="field full">
          <label>Subtitle (Optional — use {variableName} for live numbers)</label>
          <input type="text" name="subtitle" value="${existingCard?.subtitle || ""}" placeholder="e.g. Cash: ৳{cashInHand}">
        </div>
        <div class="field full">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" name="autoHideZero" ${existingCard?.autoHideZero ? "checked" : ""}>
            Hide automatically when value is ৳0.00 (reduces clutter)
          </label>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="fc-cancel">Cancel</button>
        <button type="submit" class="btn primary">Save Card</button>
      </div>
    </form>
  `);

  const fInput = document.getElementById("fc-formula");
  const prev = document.getElementById("fc-preview");
  const updatePrev = () => {
    try {
      const val = evaluateFormula(fInput.value, metrics);
      prev.textContent = `Live Preview = ${fmtMoney(val)} (${val.toFixed(2)})`;
      prev.style.color = "var(--accent)";
    } catch (err) {
      prev.textContent = err.message;
      prev.style.color = "var(--rose)";
    }
  };
  fInput.addEventListener("input", updatePrev);
  updatePrev();

  document.querySelectorAll(".var-chip").forEach(btn => {
    btn.onclick = () => {
      fInput.value = `${fInput.value} ${btn.dataset.var}`.trim();
      updatePrev();
      fInput.focus();
    };
  });

  document.getElementById("fc-close").onclick = closeModal;
  document.getElementById("fc-cancel").onclick = closeModal;

  document.getElementById("fc-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const formula = fd.get("formula").trim();
    try {
      evaluateFormula(formula, metrics);
    } catch (err) {
      showToast(err.message, "error");
      return;
    }
    const cardData = {
      id: existingCard?.id || uid("CARD"),
      title: fd.get("title").trim(),
      subtitle: fd.get("subtitle").trim(),
      formula,
      cols: Number(fd.get("cols")),
      rows: Number(fd.get("rows")) || 1,
      accent: fd.get("accent"),
      format: fd.get("format"),
      hidden: existingCard?.hidden || false,
      autoHideZero: !!fd.get("autoHideZero")
    };
    const cards = state.boards[board].cards;
    if (existingCard) {
      const idx = cards.findIndex(c => c.id === existingCard.id);
      if (idx >= 0) cards[idx] = cardData;
    } else {
      cards.push(cardData);
    }
    commit("Saved dashboard card", cardData.title, board);
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
  };
}

export function openCloseAccountabilityModal() {
  const board = state.activeBoard;
  const openEntries = state.entries.filter(e => e.board === board && !e.closedId);
  const metrics = computeBoardMetrics(board);

  openModal(`
    <div class="section-head">
      <h3 class="section-title">Accountability Done — Close ${board.toUpperCase()} Cycle</h3>
      <button class="btn sm" id="ca-close">✕</button>
    </div>
    <p style="font-size:0.84rem;color:var(--text-soft);margin-top:0">
      Select which entries to close and archive. Your active ${board.toUpperCase()} dashboard will reset fresh to <strong>৳0.00</strong> and carry forward only the exact remaining balances below.
    </p>
    <form id="ca-form">
      <div class="section-box" style="padding:10px;max-height:190px;overflow-y:auto">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px">
          <strong style="font-size:0.82rem">Open Entries (${openEntries.length})</strong>
          <label style="font-size:0.8rem;cursor:pointer"><input type="checkbox" id="ca-all" checked> Select All</label>
        </div>
        ${openEntries.length === 0 ? `<div style="color:var(--text-dim);font-size:0.82rem">No open entries — you can still adjust carry-forward balances below.</div>` :
          openEntries.map(e => `
            <label style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border-subtle);font-size:0.82rem;cursor:pointer">
              <span><input type="checkbox" class="ca-item" value="${e.id}" checked> [${e.date}] ${e.type.toUpperCase()} · ${e.category || e.channel} ${e.note ? `(${e.note})` : ""}</span>
              <strong>${fmtMoney(e.amount)}</strong>
            </label>
          `).join("")}
      </div>

      <div class="form-grid" style="margin-top:12px">
        <div class="field">
          <label>Carry Forward: I Owe Principal / Sir (৳)</label>
          <input type="number" step="0.01" min="0" name="iOweSir" value="${metrics.stillToGivePrincipal.toFixed(2)}">
        </div>
        <div class="field">
          <label>Carry Forward: Principal / Sir Owes Me (৳)</label>
          <input type="number" step="0.01" min="0" name="sirOwesMe" value="${metrics.currentSirOwesMe.toFixed(2)}">
        </div>
        <div class="field">
          <label>Carry Forward: Change to Return to Principal (৳)</label>
          <input type="number" step="0.01" min="0" name="changeToPrincipal" value="${metrics.changeToPrincipal.toFixed(2)}">
        </div>
        <div class="field">
          <label>Carry Forward: Change to Return to Student (৳)</label>
          <input type="number" step="0.01" min="0" name="changeToStudent" value="${metrics.changeToStudent.toFixed(2)}">
        </div>
        <div class="field full">
          <label>Settlement / Closing Note</label>
          <input type="text" name="note" placeholder="e.g. Settled with Principal Sir on desk, leftover change noted">
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="ca-cancel">Cancel</button>
        <button type="submit" class="btn primary">Confirm Accountability Done & Reset Fresh</button>
      </div>
    </form>
  `);

  const allBox = document.getElementById("ca-all");
  if (allBox) {
    allBox.onchange = () => {
      document.querySelectorAll(".ca-item").forEach(cb => { cb.checked = allBox.checked; });
    };
  }
  document.getElementById("ca-close").onclick = closeModal;
  document.getElementById("ca-cancel").onclick = closeModal;

  document.getElementById("ca-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const selectedIds = new Set([...document.querySelectorAll(".ca-item:checked")].map(cb => cb.value));
    const closingId = uid("CLS");

    let closedIncome = 0;
    let closedExpenses = 0;
    let closedPrincipal = 0;

    for (const entry of state.entries) {
      if (entry.board === board && !entry.closedId && selectedIds.has(entry.id)) {
        entry.closedId = closingId;
        if (entry.type === "income") closedIncome += Number(entry.amount) || 0;
        if (entry.type === "expense") closedExpenses += Number(entry.amount) || 0;
        if (entry.type === "principal") closedPrincipal += Number(entry.amount) || 0;
      }
    }

    const carryNext = {
      iOweSir: Number(fd.get("iOweSir")) || 0,
      sirOwesMe: Number(fd.get("sirOwesMe")) || 0,
      changeToPrincipal: Number(fd.get("changeToPrincipal")) || 0,
      changeToStudent: Number(fd.get("changeToStudent")) || 0
    };

    state.boards[board].carry = carryNext;
    state.closings.unshift({
      id: closingId,
      board,
      closedAt: new Date().toISOString(),
      date: todayStr(),
      entryCount: selectedIds.size,
      closedIncome,
      closedExpenses,
      closedPrincipal,
      carryNext,
      note: (fd.get("note") || "").trim()
    });

    commit("Accountability Closed", `${board.toUpperCase()} closed (${selectedIds.size} entries)`, board);
    showToast(`${board.toUpperCase()} accountability closed & started fresh!`);
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
  };
}

export function openGitHubSyncModal() {
  const inf = Sync.info();
  openModal(`
    <div class="section-head">
      <h3 class="section-title">GitHub Cloud Sync & Backup</h3>
      <button class="btn sm" id="gh-close">✕</button>
    </div>
    <p style="font-size:0.84rem;color:var(--text-soft);margin-top:0">
      Sync all boards, custom formulas, vouchers, and closed accountability history to your private GitHub repository (<code>data/studio-state.json</code> + daily backups).
    </p>
    <div class="section-box" style="padding:12px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span>Status: <strong>${inf.label}</strong></span>
        ${inf.connected ? `<button class="btn sm primary" id="gh-sync-now">Sync Now</button>` : ""}
      </div>
      ${inf.hasVault && !inf.connected ? `
        <form id="gh-unlock-form" style="margin-top:10px;display:flex;gap:8px">
          <input type="password" id="gh-unlock-pass" placeholder="Enter passphrase to unlock sync" required style="flex:1">
          <button class="btn primary" type="submit">Unlock</button>
        </form>
      ` : ""}
    </div>

    <form id="gh-connect-form">
      <div class="form-grid">
        <div class="field">
          <label>Private Data Repository (owner/repo)</label>
          <input type="text" name="repo" required value="${inf.repo || Sync.DEFAULT_REPO}" placeholder="username/financial-data">
        </div>
        <div class="field">
          <label>Branch</label>
          <input type="text" name="branch" value="${inf.branch || "main"}">
        </div>
        <div class="field full">
          <label>GitHub Personal Access Token (Fine-grained: Contents Read & Write)</label>
          <input type="password" name="token" placeholder="github_pat_..." required>
        </div>
        <div class="field">
          <label>Encryption Passphrase (min 6 chars)</label>
          <input type="password" name="passphrase" placeholder="Secret vault passphrase" required>
        </div>
        <div class="field" style="justify-content:center">
          <label><input type="checkbox" name="encrypt" checked> AES-256-GCM Encrypt Data</label>
          <label><input type="checkbox" name="remember" checked> Remember on this browser</label>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-top:12px">
        <div style="display:flex;gap:6px">
          ${inf.hasVault ? `<button type="button" class="btn sm" id="gh-dl-conn">Download connection.json</button>` : ""}
          ${inf.hasVault ? `<button type="button" class="btn sm danger" id="gh-disconnect">Disconnect</button>` : ""}
        </div>
        <button type="submit" class="btn primary">Connect & Sync GitHub</button>
      </div>
    </form>
  `);

  document.getElementById("gh-close").onclick = closeModal;
  if (document.getElementById("gh-sync-now")) {
    document.getElementById("gh-sync-now").onclick = () => Sync.syncNow("auto");
  }
  if (document.getElementById("gh-unlock-form")) {
    document.getElementById("gh-unlock-form").onsubmit = async e => {
      e.preventDefault();
      try {
        await Sync.unlockWithPassphrase(document.getElementById("gh-unlock-pass").value, true);
        closeModal();
      } catch (err) {
        showToast(err.message, "error");
      }
    };
  }
  if (document.getElementById("gh-dl-conn")) {
    document.getElementById("gh-dl-conn").onclick = () => {
      const blob = new Blob([Sync.exportConnectionFile()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "connection.json";
      a.click();
    };
  }
  if (document.getElementById("gh-disconnect")) {
    document.getElementById("gh-disconnect").onclick = () => {
      Sync.disconnect();
      showToast("Disconnected GitHub sync");
      closeModal();
    };
  }
  document.getElementById("gh-connect-form").onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await Sync.connect({
        repo: fd.get("repo"),
        branch: fd.get("branch"),
        token: fd.get("token"),
        passphrase: fd.get("passphrase"),
        encrypt: !!fd.get("encrypt"),
        remember: !!fd.get("remember")
      });
      showToast("Connected & synced with GitHub!");
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}

/* ========== Manage Functions & Headings ========== */

export function openManageFunctionsModal() {
  const board = state.activeBoard;
  const fns = allFunctions(board);
  const headings = (state.headings || []).filter(h => h.board === board);

  openModal(`
    <div class="section-head">
      <h3 class="section-title">Manage Functions & Headings (${board.toUpperCase()})</h3>
      <button class="btn sm" id="mf-close">✕</button>
    </div>
    <p style="font-size:0.82rem;color:var(--text-soft);margin:0 0 12px">
      Enable, disable, rename, create, and link any financial function. Soft-deleted items stay in history forever.
    </p>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
      <button class="btn sm emerald" id="mf-new-fn">+ New Function</button>
      <button class="btn sm sky" id="mf-new-heading">+ New Heading / Section</button>
    </div>

    <div class="section-box" style="margin-bottom:14px">
      <h4 class="section-title" style="font-size:0.95rem">Headings / Sections</h4>
      ${!headings.length ? `<p style="color:var(--text-dim);font-size:0.82rem">No custom headings yet. Create one for groups such as “Money to Give to Principal”.</p>` : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${headings.map(h => `
                <tr style="${h.deletedAt ? "opacity:0.5" : ""}">
                  <td><strong>${escapeHtml(h.name)}</strong>
                    ${h.description ? `<div style="font-size:0.75rem;color:var(--text-dim)">${escapeHtml(h.description)}</div>` : ""}
                  </td>
                  <td>${h.deletedAt ? `<span class="pill">Deleted</span>` : `<span class="pill" style="background:var(--green-soft)">Active</span>`}</td>
                  <td style="white-space:nowrap">
                    <button class="btn sm" data-h-details="${h.id}">Details</button>
                    <button class="btn sm" data-h-edit="${h.id}">Edit</button>
                    ${!h.deletedAt ? `<button class="btn sm danger" data-h-del="${h.id}">Delete</button>` : ""}
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}
    </div>

    <div class="section-box">
      <h4 class="section-title" style="font-size:0.95rem">Functions</h4>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Affects</th>
              <th>Enabled</th>
              <th>Open Total</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${fns.map(f => {
              const total = functionOpenTotal(f.id, board);
              return `
                <tr style="${f.deletedAt ? "opacity:0.45" : ""}">
                  <td>
                    <strong>${escapeHtml(f.name)}</strong>
                    ${f.kind === "system" ? `<span class="pill">System</span>` : `<span class="pill">Custom</span>`}
                    ${f.description ? `<div style="font-size:0.74rem;color:var(--text-dim)">${escapeHtml(f.description)}</div>` : ""}
                  </td>
                  <td>${f.entryType || "—"}</td>
                  <td>${f.affectsBalance || "personal"}</td>
                  <td>
                    ${f.kind === "system" ? `<span class="pill" title="Protected system function">Protected On</span>` : `
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
                      <input type="checkbox" data-fn-toggle="${f.id}" ${f.enabled !== false && !f.deletedAt ? "checked" : ""} ${f.deletedAt ? "disabled" : ""}>
                      ${f.enabled !== false && !f.deletedAt ? "On" : "Off"}
                    </label>`}
                  </td>
                  <td>${fmtMoney(total)}</td>
                  <td style="white-space:nowrap">
                    <button class="btn sm" data-fn-details="${f.id}">Details</button>
                    <button class="btn sm" data-fn-edit="${f.id}">${f.kind === "system" ? "Rename" : "Edit"}</button>
                    ${!f.deletedAt && f.kind !== "system" ? `<button class="btn sm danger" data-fn-del="${f.id}">Archive</button>` : ""}
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `);

  document.getElementById("mf-close").onclick = closeModal;

  document.getElementById("mf-new-fn").onclick = () => openEditFunctionModal(null);
  document.getElementById("mf-new-heading").onclick = () => openEditHeadingModal(null);

  document.querySelectorAll("[data-fn-toggle]").forEach(cb => {
    cb.onchange = () => {
      const f = state.functions.find(x => x.id === cb.dataset.fnToggle);
      if (!f) return;
      if (f.kind === "system") {
        showToast("Protected system functions cannot be disabled", "error");
        openManageFunctionsModal();
        return;
      }
      const before = JSON.parse(JSON.stringify(f));
      pushVersion(f, "toggle-enabled");
      f.enabled = cb.checked;
      f.updatedAt = new Date().toISOString();
      commit(cb.checked ? "Enabled function" : "Disabled function", f.name, board, {
        entityType: "function", entityId: f.id, before, after: JSON.parse(JSON.stringify(f))
      });
      openManageFunctionsModal();
    };
  });

  document.querySelectorAll("[data-fn-edit]").forEach(btn => {
    btn.onclick = () => {
      const f = state.functions.find(x => x.id === btn.dataset.fnEdit);
      if (f) openEditFunctionModal(f);
    };
  });
  document.querySelectorAll("[data-fn-details]").forEach(btn => {
    btn.onclick = () => openFunctionDetailsModal(btn.dataset.fnDetails);
  });
  document.querySelectorAll("[data-fn-del]").forEach(btn => {
    btn.onclick = () => {
      const f = state.functions.find(x => x.id === btn.dataset.fnDel);
      if (f?.kind === "system") {
        showToast("Protected system functions cannot be archived or deleted", "error");
        return;
      }
      if (!confirm("Archive this function? History is kept forever and you can restore later.")) return;
      softDeleteEntity(state.functions, btn.dataset.fnDel, "function", board);
      openManageFunctionsModal();
    };
  });

  document.querySelectorAll("[data-h-edit]").forEach(btn => {
    btn.onclick = () => {
      const h = state.headings.find(x => x.id === btn.dataset.hEdit);
      if (h) openEditHeadingModal(h);
    };
  });
  document.querySelectorAll("[data-h-details]").forEach(btn => {
    btn.onclick = () => openHeadingDetailsModal(btn.dataset.hDetails);
  });
  document.querySelectorAll("[data-h-del]").forEach(btn => {
    btn.onclick = () => {
      if (!confirm("Soft-delete this heading? Records and history remain.")) return;
      softDeleteEntity(state.headings, btn.dataset.hDel, "heading", board);
      openManageFunctionsModal();
    };
  });
}

function escapeHtml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function openEditFunctionModal(existing = null) {
  const board = state.activeBoard;
  const isProtected = existing?.kind === "system";
  const otherFns = allFunctions(board).filter(f => !f.deletedAt && (!existing || f.id !== existing.id));
  const links = existing?.links || [];

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${existing ? (isProtected ? "Rename Protected Function" : "Edit Function") : "Create Function"}</h3>
      <button class="btn sm" id="ef-close">✕</button>
    </div>
    ${isProtected ? `<p style="font-size:0.82rem;color:var(--amber);margin:0 0 10px">Protected system function — display name can be renamed, but type, balance impact, and core calculation rules cannot be changed.</p>` : ""}
    <form id="ef-form">
      <div class="form-grid">
        <div class="field full">
          <label>Display Name (anything you want)</label>
          <input type="text" name="name" required value="${escapeHtml(existing?.name || "")}" placeholder="e.g. Money to Give to Principal, Secondary Income…">
        </div>
        <div class="field">
          <label>Entry Type Behavior ${isProtected ? "(locked)" : ""}</label>
          <select name="entryType" ${isProtected ? "disabled" : ""}>
            ${["income", "expense", "principal", "transfer", "change", "custom"].map(t =>
              `<option value="${t}" ${(existing?.entryType || "custom") === t ? "selected" : ""}>${t}</option>`
            ).join("")}
          </select>
        </div>
        <div class="field">
          <label>Affects Balance ${isProtected ? "(locked)" : ""}</label>
          <select name="affectsBalance" ${isProtected ? "disabled" : ""}>
            <option value="personal" ${(existing?.affectsBalance || "personal") === "personal" ? "selected" : ""}>Personal available balance</option>
            <option value="separate" ${existing?.affectsBalance === "separate" ? "selected" : ""}>Separate balance (e.g. Principal money)</option>
            <option value="tracking" ${existing?.affectsBalance === "tracking" ? "selected" : ""}>Tracking only (no personal impact)</option>
          </select>
        </div>
        <div class="field" id="ef-change-target-wrap" style="display:${(existing?.entryType === "change") ? "flex" : "none"}">
          <label>Change / Hold Target</label>
          <select name="changeTarget">
            <option value="student" ${existing?.changeTarget === "student" ? "selected" : ""}>Student</option>
            <option value="principal" ${existing?.changeTarget === "principal" ? "selected" : ""}>Principal</option>
            <option value="hold" ${existing?.changeTarget === "hold" ? "selected" : ""}>Hold / Lent</option>
          </select>
        </div>
        <div class="field full">
          <label>Description (optional)</label>
          <input type="text" name="description" value="${escapeHtml(existing?.description || "")}" placeholder="What this function is for">
        </div>
        <div class="field full">
          <label>Link to other function (optional)</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select name="linkTarget" style="flex:1">
              <option value="">— none —</option>
              ${otherFns.map(f => `<option value="${f.id}" ${links[0]?.targetId === f.id ? "selected" : ""}>${escapeHtml(f.name)}</option>`).join("")}
            </select>
            <select name="linkOp">
              <option value="add" ${links[0]?.op === "add" ? "selected" : ""}>Add</option>
              <option value="sub" ${links[0]?.op === "sub" ? "selected" : ""}>Subtract</option>
              <option value="mul" ${links[0]?.op === "mul" ? "selected" : ""}>Multiply</option>
              <option value="div" ${links[0]?.op === "div" ? "selected" : ""}>Divide</option>
              <option value="transfer" ${links[0]?.op === "transfer" ? "selected" : ""}>Transfer</option>
              <option value="track" ${links[0]?.op === "track" ? "selected" : ""}>Track only</option>
            </select>
          </div>
          <p style="font-size:0.75rem;color:var(--text-dim);margin:4px 0 0">When an amount is recorded on this function, the linked function is updated with the chosen operation.</p>
        </div>
        <div class="field">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" name="enabled" ${existing?.enabled !== false ? "checked" : ""}>
            Enabled
          </label>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="ef-cancel">Cancel</button>
        <button type="submit" class="btn primary">Save Function</button>
      </div>
    </form>
  `);

  document.getElementById("ef-close").onclick = () => openManageFunctionsModal();
  document.getElementById("ef-cancel").onclick = () => openManageFunctionsModal();

  const typeSel = document.querySelector('#ef-form select[name="entryType"]');
  typeSel.onchange = () => {
    document.getElementById("ef-change-target-wrap").style.display = typeSel.value === "change" ? "flex" : "none";
  };

  document.getElementById("ef-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = (fd.get("name") || "").trim();
    if (!name) return;
    const linkTarget = fd.get("linkTarget");
    const linksArr = linkTarget ? [{ targetId: linkTarget, op: fd.get("linkOp") || "add" }] : [];

    if (existing) {
      const before = JSON.parse(JSON.stringify(existing));
      pushVersion(existing, "edit");
      existing.name = name;
      existing.description = (fd.get("description") || "").trim();
      if (!isProtected) {
        existing.entryType = fd.get("entryType");
        existing.affectsBalance = fd.get("affectsBalance");
        existing.changeTarget = fd.get("changeTarget") || existing.changeTarget;
        existing.links = linksArr;
        existing.enabled = !!fd.get("enabled");
      }
      existing.updatedAt = new Date().toISOString();
      commit(isProtected ? "Renamed protected function" : "Edited function", name, board, {
        entityType: "function", entityId: existing.id, before, after: JSON.parse(JSON.stringify(existing))
      });
    } else {
      const fn = {
        id: uid("FN"),
        name,
        board,
        kind: "custom",
        entryType: fd.get("entryType") || "custom",
        affectsBalance: fd.get("affectsBalance") || "tracking",
        changeTarget: fd.get("changeTarget") || null,
        description: (fd.get("description") || "").trim(),
        links: linksArr,
        enabled: !!fd.get("enabled"),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
        versions: []
      };
      state.functions.push(fn);
      commit("Created function", name, board, {
        entityType: "function", entityId: fn.id, after: JSON.parse(JSON.stringify(fn))
      });
    }
    openManageFunctionsModal();
  };
}

export function openEditHeadingModal(existing = null) {
  const board = state.activeBoard;
  openModal(`
    <div class="section-head">
      <h3 class="section-title">${existing ? "Edit Heading" : "Create Heading / Section"}</h3>
      <button class="btn sm" id="eh-close">✕</button>
    </div>
    <form id="eh-form">
      <div class="form-grid">
        <div class="field full">
          <label>Heading Name</label>
          <input type="text" name="name" required value="${escapeHtml(existing?.name || "")}" placeholder="e.g. Money to Give to Principal">
        </div>
        <div class="field full">
          <label>Description (optional)</label>
          <input type="text" name="description" value="${escapeHtml(existing?.description || "")}" placeholder="This money is not personal income">
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="eh-cancel">Cancel</button>
        <button type="submit" class="btn primary">Save Heading</button>
      </div>
    </form>
  `);
  document.getElementById("eh-close").onclick = () => openManageFunctionsModal();
  document.getElementById("eh-cancel").onclick = () => openManageFunctionsModal();
  document.getElementById("eh-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = (fd.get("name") || "").trim();
    if (!name) return;
    if (existing) {
      const before = JSON.parse(JSON.stringify(existing));
      pushVersion(existing, "edit");
      existing.name = name;
      existing.description = (fd.get("description") || "").trim();
      existing.updatedAt = new Date().toISOString();
      commit("Edited heading", name, board, {
        entityType: "heading", entityId: existing.id, before, after: JSON.parse(JSON.stringify(existing))
      });
    } else {
      const h = {
        id: uid("HDG"),
        name,
        board,
        description: (fd.get("description") || "").trim(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
        versions: []
      };
      state.headings.push(h);
      commit("Created heading", name, board, {
        entityType: "heading", entityId: h.id, after: JSON.parse(JSON.stringify(h))
      });
    }
    openManageFunctionsModal();
  };
}

export function openFunctionDetailsModal(functionId) {
  const board = state.activeBoard;
  const f = state.functions.find(x => x.id === functionId);
  if (!f) return;
  const metrics = computeBoardMetrics(board);
  const dash = computeFunctionDashboard(functionId, board) || {};
  const total = dash.originalTotal ?? metrics.functionTotals?.[f.id] ?? functionOpenTotal(f.id, board);
  const remaining = dash.remaining ?? total;
  const settled = dash.settledOrPaid ?? 0;
  const labels = dash.labels || { total: "Original Total", settled: "Settled", remaining: "Remaining" };
  const txs = (dash.transactions && dash.transactions.length)
    ? dash.transactions
    : state.entries
        .filter(e => e.functionId === f.id || (!e.functionId && e.type === f.entryType && e.board === board))
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const hist = state.audit.filter(a => a.entityId === f.id || (a.detail || "").includes(f.name)).slice(0, 40);

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${escapeHtml(f.name)} — Details</h3>
      <button class="btn sm" id="fd-close">✕</button>
    </div>
    <div class="form-grid" style="margin-bottom:12px">
      <div class="field"><label>Status</label><div>${f.deletedAt ? "Archived" : (f.enabled === false ? "Disabled" : "Enabled")} · ${f.kind === "system" ? "Protected system" : "Custom"}</div></div>
      <div class="field"><label>${labels.total}</label><div style="font-size:1.15rem;font-weight:700;color:var(--accent)">${fmtMoney(total)}</div></div>
      <div class="field"><label>${labels.settled}</label><div style="font-size:1.05rem;font-weight:600">${fmtMoney(settled)}</div></div>
      <div class="field"><label>${labels.remaining}</label><div style="font-size:1.15rem;font-weight:700;color:var(--green)">${fmtMoney(remaining)}</div></div>
      <div class="field"><label>Affects</label><div>${f.affectsBalance || "personal"}</div></div>
      <div class="field"><label>Entry Type</label><div>${f.entryType}${f.kind === "system" ? " (locked)" : ""}</div></div>
      <div class="field full"><label>Description</label><div>${escapeHtml(f.description || "—")}</div></div>
      <div class="field full"><label>Links / calculation rules</label><div>${
        (f.links || []).length
          ? f.links.map(l => {
              const t = state.functions.find(x => x.id === l.targetId);
              return `${l.op} → ${t ? t.name : l.targetId}`;
            }).join(", ")
          : "None"
      }</div></div>
    </div>

    <h4 class="section-title" style="font-size:0.9rem">Transactions (${txs.length})</h4>
    <div class="table-wrap" style="max-height:220px;overflow:auto;margin-bottom:14px">
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Channel</th><th>Note</th><th></th></tr></thead>
        <tbody>
          ${txs.slice(0, 80).map(e => `
            <tr style="${e.deletedAt ? "opacity:0.5" : ""}">
              <td>${e.date}</td>
              <td>${e.type}</td>
              <td>${fmtMoney(e.amount)}</td>
              <td>${e.channel || "—"}</td>
              <td>${escapeHtml(e.note || e.category || "")}</td>
              <td><button class="btn sm" data-tx-hist="${e.id}">History</button></td>
            </tr>
          `).join("") || `<tr><td colspan="6" style="color:var(--text-dim)">No transactions yet</td></tr>`}
        </tbody>
      </table>
    </div>

    <h4 class="section-title" style="font-size:0.9rem">Versions & Config History</h4>
    <div class="table-wrap" style="max-height:180px;overflow:auto">
      <table>
        <thead><tr><th>When</th><th>Reason / Action</th><th></th></tr></thead>
        <tbody>
          ${(f.versions || []).map((v, i) => `
            <tr>
              <td style="font-size:0.78rem">${new Date(v.at).toLocaleString()}</td>
              <td>${escapeHtml(v.reason || "snapshot")}</td>
              <td><button class="btn sm" data-restore-fn="${i}">Restore this version</button></td>
            </tr>
          `).join("") || `<tr><td colspan="3" style="color:var(--text-dim)">No prior versions</td></tr>`}
          ${hist.map(a => `
            <tr>
              <td style="font-size:0.78rem">${new Date(a.at).toLocaleString()}</td>
              <td><strong>${escapeHtml(a.action)}</strong> — ${escapeHtml(a.detail || "")}</td>
              <td></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
      <button class="btn" id="fd-back">Back to Manage</button>
      <button class="btn primary" id="fd-edit">Edit Function</button>
    </div>
  `);

  document.getElementById("fd-close").onclick = closeModal;
  document.getElementById("fd-back").onclick = () => openManageFunctionsModal();
  document.getElementById("fd-edit").onclick = () => openEditFunctionModal(f);
  document.querySelectorAll("[data-restore-fn]").forEach(btn => {
    btn.onclick = () => {
      if (!confirm("Restore this earlier version? A new history entry will be created; later history is kept.")) return;
      restoreVersion(f, Number(btn.dataset.restoreFn), "function", board);
      openFunctionDetailsModal(functionId);
    };
  });
  document.querySelectorAll("[data-tx-hist]").forEach(btn => {
    btn.onclick = () => openTransactionHistoryModal(btn.dataset.txHist);
  });
}

export function openHeadingDetailsModal(headingId) {
  const board = state.activeBoard;
  const h = state.headings.find(x => x.id === headingId);
  if (!h) return;
  const metrics = computeBoardMetrics(board);
  const total = metrics.headingTotals?.[h.id] || 0;
  const txs = state.entries.filter(e => e.headingId === h.id).sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${escapeHtml(h.name)} — Heading Details</h3>
      <button class="btn sm" id="hd-close">✕</button>
    </div>
    <p style="color:var(--text-soft);font-size:0.85rem">${escapeHtml(h.description || "")}</p>
    <div style="font-size:1.3rem;font-weight:700;margin:10px 0;color:var(--accent)">Total: ${fmtMoney(total)}</div>
    <div class="table-wrap" style="max-height:280px;overflow:auto">
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Note</th></tr></thead>
        <tbody>
          ${txs.map(e => `<tr><td>${e.date}</td><td>${e.type}</td><td>${fmtMoney(e.amount)}</td><td>${escapeHtml(e.note || "")}</td></tr>`).join("") ||
            `<tr><td colspan="4" style="color:var(--text-dim)">No linked transactions</td></tr>`}
        </tbody>
      </table>
    </div>
    <div style="margin-top:12px;display:flex;justify-content:flex-end;gap:8px">
      <button class="btn" id="hd-back">Back</button>
      <button class="btn primary" id="hd-edit">Edit Heading</button>
    </div>
  `);
  document.getElementById("hd-close").onclick = closeModal;
  document.getElementById("hd-back").onclick = () => openManageFunctionsModal();
  document.getElementById("hd-edit").onclick = () => openEditHeadingModal(h);
}

export function openTransactionHistoryModal(txId) {
  const e = state.entries.find(x => x.id === txId);
  if (!e) return;
  const hist = state.audit.filter(a => a.entityId === txId).slice(0, 30);
  openModal(`
    <div class="section-head">
      <h3 class="section-title">Transaction History</h3>
      <button class="btn sm" id="th-close">✕</button>
    </div>
    <div class="form-grid" style="margin-bottom:10px">
      <div class="field"><label>Amount</label><div>${fmtMoney(e.amount)}</div></div>
      <div class="field"><label>Type</label><div>${e.type}</div></div>
      <div class="field"><label>Date</label><div>${e.date}</div></div>
      <div class="field"><label>Status</label><div>${e.deletedAt ? "Soft-deleted" : (e.closedId ? "Closed" : "Open")}</div></div>
      <div class="field full"><label>Note</label><div>${escapeHtml(e.note || "—")}</div></div>
    </div>
    <h4 class="section-title" style="font-size:0.9rem">Versions</h4>
    <div class="table-wrap">
      <table>
        <thead><tr><th>When</th><th>Reason</th><th></th></tr></thead>
        <tbody>
          ${(e.versions || []).map((v, i) => `
            <tr>
              <td style="font-size:0.78rem">${new Date(v.at).toLocaleString()}</td>
              <td>${escapeHtml(v.reason)}</td>
              <td><button class="btn sm" data-restore-tx="${i}">Restore</button></td>
            </tr>
          `).join("") || `<tr><td colspan="3" style="color:var(--text-dim)">No prior versions</td></tr>`}
        </tbody>
      </table>
    </div>
    <h4 class="section-title" style="font-size:0.9rem;margin-top:12px">Audit trail</h4>
    <div class="table-wrap" style="max-height:160px;overflow:auto">
      <table>
        <thead><tr><th>Time</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody>
          ${hist.map(a => `
            <tr>
              <td style="font-size:0.78rem">${new Date(a.at).toLocaleString()}</td>
              <td>${escapeHtml(a.action)}</td>
              <td>${escapeHtml(a.detail || "")}</td>
            </tr>
          `).join("") || `<tr><td colspan="3" style="color:var(--text-dim)">No audit rows for this id</td></tr>`}
        </tbody>
      </table>
    </div>
  `);
  document.getElementById("th-close").onclick = closeModal;
  document.querySelectorAll("[data-restore-tx]").forEach(btn => {
    btn.onclick = () => {
      if (!confirm("Restore this transaction version? Later history is preserved.")) return;
      restoreVersion(e, Number(btn.dataset.restoreTx), "transaction", e.board);
      openTransactionHistoryModal(txId);
    };
  });
}

export function openFullHistoryModal(initialFilter = "") {
  const board = state.activeBoard;
  let filter = initialFilter;
  const renderList = () => {
    const q = filter.toLowerCase().trim();
    const rows = state.audit.filter(a => {
      if (!q) return true;
      return (a.action || "").toLowerCase().includes(q) ||
        (a.detail || "").toLowerCase().includes(q) ||
        (a.entityType || "").toLowerCase().includes(q) ||
        (a.board || "").toLowerCase().includes(q);
    }).slice(0, 200);
    return rows.map(a => `
      <tr>
        <td style="font-size:0.76rem;color:var(--text-dim)">${new Date(a.at).toLocaleString()}</td>
        <td><span class="pill">${(a.board || "").toUpperCase()}</span></td>
        <td><strong>${escapeHtml(a.action)}</strong></td>
        <td>${escapeHtml(a.detail || "")}</td>
        <td>${a.entityType ? `<span class="pill">${a.entityType}</span>` : "—"}</td>
        <td>
          ${a.entityId && a.entityType === "function" ? `<button class="btn sm" data-open-fn="${a.entityId}">Open</button>` : ""}
          ${a.entityId && a.entityType === "heading" ? `<button class="btn sm" data-open-hd="${a.entityId}">Open</button>` : ""}
          ${a.entityId && a.entityType === "transaction" ? `<button class="btn sm" data-open-tx="${a.entityId}">Open</button>` : ""}
        </td>
      </tr>
    `).join("") || `<tr><td colspan="6" style="color:var(--text-dim)">No matching history</td></tr>`;
  };

  openModal(`
    <div class="section-head">
      <h3 class="section-title">Complete History</h3>
      <button class="btn sm" id="fh-close">✕</button>
    </div>
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <input type="search" id="fh-search" placeholder="Search action, detail, entity…" value="${escapeHtml(filter)}" style="flex:1;min-width:180px">
      <button class="btn sm" id="fh-refresh">Search</button>
    </div>
    <div class="table-wrap" style="max-height:420px;overflow:auto">
      <table>
        <thead><tr><th>Time</th><th>Board</th><th>Action</th><th>Detail</th><th>Entity</th><th></th></tr></thead>
        <tbody id="fh-body">${renderList()}</tbody>
      </table>
    </div>
  `);

  const refresh = () => {
    filter = document.getElementById("fh-search").value;
    document.getElementById("fh-body").innerHTML = renderList();
    bindOpenButtons();
  };
  const bindOpenButtons = () => {
    document.querySelectorAll("[data-open-fn]").forEach(b => b.onclick = () => openFunctionDetailsModal(b.dataset.openFn));
    document.querySelectorAll("[data-open-hd]").forEach(b => b.onclick = () => openHeadingDetailsModal(b.dataset.openHd));
    document.querySelectorAll("[data-open-tx]").forEach(b => b.onclick = () => openTransactionHistoryModal(b.dataset.openTx));
  };
  document.getElementById("fh-close").onclick = closeModal;
  document.getElementById("fh-refresh").onclick = refresh;
  document.getElementById("fh-search").onkeydown = e => { if (e.key === "Enter") refresh(); };
  bindOpenButtons();
}
