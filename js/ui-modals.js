import { state, commit, uid, todayStr } from "./store.js";
import { computeBoardMetrics, evaluateFormula, FORMULA_VARIABLES, fmtMoney } from "./engine.js";
import * as Sync from "./services/github-sync.js";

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

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${existing ? "Edit Entry" : "New Entry"} (${board.toUpperCase()} Board)</h3>
      <button class="btn sm" id="m-cancel">✕</button>
    </div>
    <form id="entry-form">
      <div class="form-grid">
        <div class="field">
          <label>Entry Type</label>
          <select name="type" id="f-type">
            <option value="income" ${type === "income" ? "selected" : ""}>Collect Income</option>
            <option value="expense" ${type === "expense" ? "selected" : ""}>Voucher / Expense</option>
            <option value="principal" ${type === "principal" ? "selected" : ""}>Give to Principal / Sir</option>
            <option value="transfer" ${type === "transfer" ? "selected" : ""}>Channel Transfer (Cash ↔ Mobile)</option>
            <option value="change" ${type === "change" ? "selected" : ""}>Pending Change / Lend Hold</option>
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
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      closedId: existing?.closedId || null
    };

    if (existing) {
      const idx = state.entries.findIndex(x => x.id === existing.id);
      if (idx >= 0) state.entries[idx] = record;
      commit("Edited entry", `${record.type} ৳${record.amount}`, board);
      showToast("Entry updated");
    } else {
      state.entries.unshift(record);
      commit("Added entry", `${record.type} ৳${record.amount} (${record.category || record.channel})`, board);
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
