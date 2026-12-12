/**
 * Dashboard Formula Card & Accountability Closing Modals
 * Handles custom KPI card creation/editing and end-of-cycle accountability closing with carry-forwards.
 */
import { state, commit, uid, todayStr } from "../store.js";
import { computeBoardMetrics, evaluateFormula, FORMULA_VARIABLES, fmtMoney, changeStatus } from "../engine.js";
import { triggerXmasShower } from "../christmas-game.js";
import { esc, openModal, closeModal, showToast } from "./modal-core.js";

/** Opens the modal to create or edit a customizable KPI formula card. */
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
          <input type="text" name="title" required value="${esc(existingCard?.title || "")}" placeholder="e.g. Net Cash After Student Change">
        </div>
        <div class="field">
          <label>Width (Columns: 3 to 12)</label>
          <select name="cols">
            ${[...new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, Number(existingCard?.cols) || 4])].sort((a, b) => a - b).map(c => `<option value="${c}" ${(existingCard?.cols || 4) === c ? "selected" : ""}>${c} / 12 cols</option>`).join("")}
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
          <input type="text" id="fc-formula" name="formula" required value="${esc(existingCard?.formula || "collection - expenses")}" placeholder="e.g. cashInHand - pendingStudent">
          <div class="var-chips">
            ${FORMULA_VARIABLES.map(v => `<button type="button" class="var-chip" data-var="${v.key}" title="${v.label}">${v.key}</button>`).join("")}
          </div>
          <div id="fc-preview" style="font-size:0.83rem;color:var(--accent);font-weight:600"></div>
        </div>
        <div class="field full">
          <label>Subtitle (Optional — use {variableName} for live numbers)</label>
          <input type="text" name="subtitle" value="${esc(existingCard?.subtitle || "")}" placeholder="e.g. Cash: ৳{cashInHand}">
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
      autoHideZero: !!fd.get("autoHideZero"),
      ...(existingCard?.functionId ? { functionId: existingCard.functionId } : {})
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

/** Opens the end-of-cycle accountability closing dialog with carry-forward adjustments. */
export function openCloseAccountabilityModal() {
  const board = state.activeBoard;
  const openEntries = state.entries.filter(e => e.board === board && !e.closedId && !e.deletedAt);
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
              <span><input type="checkbox" class="ca-item" value="${e.id}" checked> [${esc(e.date)}] ${e.type.toUpperCase()} · ${esc(e.category || e.channel)} ${e.note ? `(${esc(e.note)})` : ""}</span>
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
        <div class="field">
          <label>Carry Forward: Money on Hold / Lent Out (৳)</label>
          <input type="number" step="0.01" min="0" name="pendingHold" value="${metrics.pendingHold.toFixed(2)}">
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
    if (!selectedIds.size && !confirm("No entries are selected. Close the cycle with only the carry-forward balances?")) return;

    const closingId = uid("CLS");
    let closedIncome = 0;
    let closedExpenses = 0;
    let closedPrincipal = 0;

    for (const entry of state.entries) {
      if (entry.board === board && !entry.closedId && selectedIds.has(entry.id)) {
        entry.closedId = closingId;
        entry.updatedAt = new Date().toISOString();
        if (entry.type === "income") closedIncome += Number(entry.amount) || 0;
        if (entry.type === "expense") closedExpenses += Number(entry.amount) || 0;
        if (entry.type === "change" || entry.type === "held") closedExpenses += changeStatus(entry).spent;
        if (entry.type === "principal") closedPrincipal += Number(entry.amount) || 0;
      }
    }

    const carryNext = {
      iOweSir: Number(fd.get("iOweSir")) || 0,
      sirOwesMe: Number(fd.get("sirOwesMe")) || 0,
      changeToPrincipal: Number(fd.get("changeToPrincipal")) || 0,
      changeToStudent: Number(fd.get("changeToStudent")) || 0,
      pendingHold: Number(fd.get("pendingHold")) || 0,
      heldMoney: Number(state.boards[board].carry?.heldMoney) || 0
    };

    const prevCarry = JSON.parse(JSON.stringify(state.boards[board].carry || {}));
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
      prevCarry,
      createdAt: new Date().toISOString(),
      note: (fd.get("note") || "").trim()
    });

    commit("Accountability Closed", `${board.toUpperCase()} closed (${selectedIds.size} entries)`, board, {
      entityType: "closing", entityId: closingId, before: { carry: prevCarry }, after: { carry: carryNext }
    });
    showToast(`${board.toUpperCase()} accountability closed & started fresh!`);
    triggerXmasShower();
    closeModal();
    window.dispatchEvent(new Event("fas-render"));
  };
}
