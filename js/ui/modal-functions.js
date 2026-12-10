/**
 * Functions, Sections & Function-Details Modals
 * Manages custom functions, section headings, function-to-function arithmetic links,
 * and drill-down function detail views.
 */
import { state, commit, uid, allFunctions, activeFunctions, allHeadings } from "../store.js";
import { computeFunctionDashboard, fmtMoney, changeStatus } from "../engine.js";
import { esc, openModal, closeModal, showToast } from "./modal-core.js";
import { openEntryModal, openReturnModal } from "./modal-entries.js";

/** Opens the Function & Section Manager modal for configuring custom workflows. */
export function openFunctionManagerModal(board = state.activeBoard) {
  const fns = allFunctions(board).filter(f => !f.deletedAt);
  const headings = allHeadings(board).filter(h => !h.deletedAt);
  const typeLabels = {
    income: "Collection (adds money)",
    expense: "Expense (spends money)",
    principal: "Handover to Principal",
    change: "Pending Return",
    held: "Held by Someone Else",
    transfer: "Channel Transfer",
    custom: "Custom / Tracking"
  };

  openModal(`
    <div class="section-head">
      <h3 class="section-title">Functions & Sections — ${board.toUpperCase()} Board</h3>
      <button class="btn sm" id="fm-close">✕</button>
    </div>
    <p style="font-size:0.83rem;color:var(--text-soft);margin-top:0">
      Functions are the actions you record money under (e.g. Tuition Collection, Exam Fee, Held Money, Principal Handover). Built-in functions can be renamed or temporarily paused, while custom functions can be freely added, linked, or removed.
    </p>

    <div class="section-box" style="padding:12px">
      <div class="section-head" style="margin-bottom:8px">
        <strong style="font-size:0.88rem">Functions (${fns.length})</strong>
        <button class="btn sm primary" id="fm-new-fn">+ New Custom Function</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:270px;overflow-y:auto">
        ${fns.map(fn => {
          const isSystem = fn.kind === "system";
          const linkDesc = (fn.links || []).map(l => {
            const target = fns.find(x => x.id === l.targetId);
            return `${l.op} ${target ? target.name : l.targetId}${l.factor && l.factor !== 1 ? " ×" + l.factor : ""}`;
          }).join(", ");
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-soft)">
              <div>
                <div style="font-weight:700;font-size:0.87rem;display:flex;align-items:center;gap:6px">
                  <span class="dot ${esc(fn.accent || "sky")}"></span>
                  ${esc(fn.name)}
                  ${isSystem ? `<span class="badge principal">Core</span>` : `<span class="badge income">Custom</span>`}
                  ${fn.enabled === false ? `<span class="badge expense">Paused</span>` : ""}
                </div>
                <div style="font-size:0.76rem;color:var(--text-soft);margin-top:2px">
                  ${typeLabels[fn.entryType] || fn.entryType}
                  ${linkDesc ? ` · Links: <strong>${esc(linkDesc)}</strong>` : ""}
                </div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap">
                <button class="btn sm fm-details" data-id="${esc(fn.id)}">Details</button>
                <button class="btn sm fm-edit" data-id="${esc(fn.id)}">Edit</button>
                <button class="btn sm fm-toggle" data-id="${esc(fn.id)}">${fn.enabled === false ? "Enable" : "Pause"}</button>
                ${!isSystem ? `<button class="btn sm danger fm-del" data-id="${esc(fn.id)}">Delete</button>` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <div class="section-box" style="padding:12px;margin-top:12px">
      <div class="section-head" style="margin-bottom:8px">
        <strong style="font-size:0.88rem">Sections / Headings (${headings.length})</strong>
      </div>
      <form id="fm-add-heading" style="display:flex;gap:8px;margin-bottom:8px">
        <input type="text" name="name" required placeholder="Add heading (e.g. Monthly Tuition, Admission, Exam)" style="flex:1">
        <button class="btn sm primary" type="submit">+ Add Heading</button>
      </form>
      <div style="display:flex;flex-wrap:wrap;gap:6px">
        ${headings.length === 0 ? `<span style="font-size:0.8rem;color:var(--text-dim)">No custom headings yet.</span>` :
          headings.map(h => `
            <span class="badge income" style="padding:5px 10px;gap:6px">
              ${esc(h.name)}
              <button type="button" class="fm-del-h" data-id="${esc(h.id)}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700">×</button>
            </span>
          `).join("")}
      </div>
    </div>
  `);

  document.getElementById("fm-close").onclick = closeModal;
  document.getElementById("fm-new-fn").onclick = () => openFunctionEditorModal(null, board);

  document.querySelectorAll(".fm-details").forEach(btn => {
    btn.onclick = () => openFunctionDetailsModal(btn.dataset.id, board);
  });
  document.querySelectorAll(".fm-edit").forEach(btn => {
    const fn = fns.find(x => x.id === btn.dataset.id);
    btn.onclick = () => openFunctionEditorModal(fn, board);
  });
  document.querySelectorAll(".fm-toggle").forEach(btn => {
    btn.onclick = () => {
      const fn = (state.functions || []).find(x => x.id === btn.dataset.id);
      if (!fn) return;
      if (fn.kind === "system") {
        showToast("Core functions stay active so your balance never breaks", "error");
        return;
      }
      fn.enabled = fn.enabled === false;
      fn.updatedAt = new Date().toISOString();
      commit("Toggled function", `${fn.name}: ${fn.enabled ? "enabled" : "paused"}`, board);
      openFunctionManagerModal(board);
      window.dispatchEvent(new Event("fas-render"));
    };
  });
  document.querySelectorAll(".fm-del").forEach(btn => {
    btn.onclick = () => {
      const fn = (state.functions || []).find(x => x.id === btn.dataset.id);
      if (!fn || fn.kind === "system") return;
      if (!confirm(`Delete custom function "${fn.name}"? Existing entries keep their numbers.`)) return;
      fn.deletedAt = new Date().toISOString();
      fn.updatedAt = fn.deletedAt;
      state.boards[board].cards = (state.boards[board].cards || []).filter(c => c.functionId !== fn.id);
      commit("Deleted custom function", fn.name, board);
      showToast("Custom function deleted");
      openFunctionManagerModal(board);
      window.dispatchEvent(new Event("fas-render"));
    };
  });

  document.getElementById("fm-add-heading").onsubmit = e => {
    e.preventDefault();
    const name = new FormData(e.target).get("name").trim();
    if (!name) return;
    (state.headings ||= []).push({
      id: uid("HDG"),
      board,
      name,
      sortOrder: headings.length + 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    commit("Added heading", name, board);
    openFunctionManagerModal(board);
    window.dispatchEvent(new Event("fas-render"));
  };
  document.querySelectorAll(".fm-del-h").forEach(btn => {
    btn.onclick = () => {
      const h = (state.headings || []).find(x => x.id === btn.dataset.id);
      if (!h) return;
      h.deletedAt = new Date().toISOString();
      h.updatedAt = h.deletedAt;
      commit("Removed heading", h.name, board);
      openFunctionManagerModal(board);
      window.dispatchEvent(new Event("fas-render"));
    };
  });
}

/** Opens the editor for creating or modifying a single function and its link rules. */
export function openFunctionEditorModal(existing = null, board = state.activeBoard) {
  const isSystem = existing?.kind === "system";
  const otherFns = activeFunctions(board).filter(f => f.id !== existing?.id);
  const existingLinks = existing?.links || [];

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${existing ? `Edit Function: ${esc(existing.name)}` : "New Custom Function"}</h3>
      <button class="btn sm" id="fe-close">✕</button>
    </div>
    <form id="fe-form">
      <div class="form-grid">
        <div class="field full">
          <label>Function Name</label>
          <input type="text" name="name" required value="${esc(existing?.name || "")}" placeholder="e.g. Lab Fee, Book Fund, Security Deposit">
        </div>
        <div class="field">
          <label>How This Function Behaves</label>
          <select name="entryType" ${isSystem ? "disabled" : ""}>
            <option value="income" ${(existing?.entryType || "income") === "income" ? "selected" : ""}>Collection (adds to board balance)</option>
            <option value="expense" ${existing?.entryType === "expense" ? "selected" : ""}>Expense (deducts from balance)</option>
            <option value="held" ${existing?.entryType === "held" ? "selected" : ""}>Held by Someone Else</option>
            <option value="change" ${existing?.entryType === "change" ? "selected" : ""}>Pending Return (money to get back)</option>
            <option value="principal" ${existing?.entryType === "principal" ? "selected" : ""}>Handover to Principal</option>
            <option value="custom" ${existing?.entryType === "custom" ? "selected" : ""}>Custom / Tracking Only</option>
          </select>
        </div>
        <div class="field">
          <label>Indicator Color</label>
          <select name="accent">
            ${["emerald", "sky", "violet", "rose", "amber"].map(c => `<option value="${c}" ${(existing?.accent || "sky") === c ? "selected" : ""}>${c}</option>`).join("")}
          </select>
        </div>
        ${!existing ? `
        <div class="field full">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" name="createCard" checked>
            Create a dashboard KPI card for this function automatically
          </label>
        </div>` : ""}
      </div>

      ${!isSystem ? `
      <div class="section-box" style="padding:10px;margin-top:10px">
        <div class="section-head" style="margin-bottom:6px">
          <strong style="font-size:0.84rem">Link Rules (optional: add / subtract / multiply / divide)</strong>
          <button type="button" class="btn sm" id="fe-add-link">+ Add Link</button>
        </div>
        <div id="fe-links" style="display:flex;flex-direction:column;gap:6px">
          ${existingLinks.map(l => renderLinkRow(l, otherFns)).join("")}
        </div>
      </div>` : `<p style="font-size:0.78rem;color:var(--text-dim);margin-top:8px">Core function behavior is protected so your balance and reconciliation always stay reliable.</p>`}

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button type="button" class="btn" id="fe-back">Back</button>
        <button type="submit" class="btn primary">Save Function</button>
      </div>
    </form>
  `);

  document.getElementById("fe-close").onclick = closeModal;
  document.getElementById("fe-back").onclick = () => openFunctionManagerModal(board);

  const addLinkBtn = document.getElementById("fe-add-link");
  if (addLinkBtn) {
    addLinkBtn.onclick = () => {
      if (!otherFns.length) {
        showToast("No other functions to link to", "error");
        return;
      }
      const box = document.getElementById("fe-links");
      box.insertAdjacentHTML("beforeend", renderLinkRow({ op: "add", targetId: otherFns[0].id, factor: 1 }, otherFns));
      bindRemoveLinks();
    };
  }
  const bindRemoveLinks = () => {
    document.querySelectorAll(".fe-rm-link").forEach(b => { b.onclick = () => b.closest(".fe-link-row").remove(); });
  };
  bindRemoveLinks();

  document.getElementById("fe-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get("name").trim();
    if (!name) return;

    const links = [];
    document.querySelectorAll(".fe-link-row").forEach(row => {
      const targetId = row.querySelector("[name=linkTarget]").value;
      const op = row.querySelector("[name=linkOp]").value;
      const factor = Number(row.querySelector("[name=linkFactor]").value) || 1;
      if (targetId) links.push({ targetId, op, factor });
    });

    if (existing) {
      const fn = (state.functions || []).find(x => x.id === existing.id);
      if (fn) {
        fn.name = name;
        fn.accent = fd.get("accent");
        if (!isSystem) {
          fn.entryType = fd.get("entryType");
          fn.links = links;
        }
        fn.updatedAt = new Date().toISOString();
      }
      commit("Updated function", name, board);
    } else {
      const id = uid("FN");
      const entryType = fd.get("entryType");
      (state.functions ||= []).push({
        id,
        board,
        name,
        kind: "custom",
        entryType,
        affectsBalance: entryType === "income" ? "add" : entryType === "expense" ? "subtract" : entryType === "held" ? "held" : entryType === "change" ? "pending" : "tracking",
        accent: fd.get("accent"),
        enabled: true,
        sortOrder: allFunctions(board).length + 1,
        links,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      if (fd.get("createCard")) {
        state.boards[board].cards.push({
          id: uid("CARD"),
          title: name,
          subtitle: "Custom function total",
          formula: `functionTotal:${id}`,
          cols: 4,
          rows: 1,
          accent: fd.get("accent"),
          format: "currency",
          hidden: false,
          autoHideZero: false,
          functionId: id
        });
      }
      commit("Created custom function", name, board);
    }
    openFunctionManagerModal(board);
    window.dispatchEvent(new Event("fas-render"));
  };
}

function renderLinkRow(link, otherFns) {
  return `
    <div class="fe-link-row" style="display:flex;gap:6px;align-items:center">
      <select name="linkOp" style="width:120px">
        ${[["add", "Add (+)"], ["sub", "Subtract (-)"], ["mul", "Multiply (×)"], ["div", "Divide (÷)"], ["track", "Track only"]].map(([v, l]) =>
          `<option value="${v}" ${link.op === v ? "selected" : ""}>${l}</option>`
        ).join("")}
      </select>
      <select name="linkTarget" style="flex:1">
        ${otherFns.map(f => `<option value="${esc(f.id)}" ${link.targetId === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
      </select>
      <input type="number" step="0.01" name="linkFactor" value="${esc(link.factor ?? 1)}" style="width:76px" title="Factor">
      <button type="button" class="btn sm danger fe-rm-link">✕</button>
    </div>
  `;
}

/** Opens the drill-down Function Details view showing original, settled, and remaining totals. */
export function openFunctionDetailsModal(functionId, board = state.activeBoard) {
  const dash = computeFunctionDashboard(functionId, board);
  if (!dash) return;
  const chLabels = { cash: "Hand Cash", mobile: "Mobile", bank: "Bank" };

  openModal(`
    <div class="section-head">
      <div>
        <h3 class="section-title">${esc(dash.name)} — Details (${board.toUpperCase()})</h3>
        <span style="font-size:0.78rem;color:var(--text-soft)">${dash.transactionCount} open transaction(s)</span>
      </div>
      <div style="display:flex;gap:6px">
        <button class="btn sm primary" id="fd-add">+ Add Entry</button>
        <button class="btn sm" id="fd-close">✕</button>
      </div>
    </div>

    <div class="kpi-grid" style="margin-bottom:12px">
      <article class="kpi-card" style="grid-column:span 4">
        <div class="kpi-title"><span class="dot sky"></span>${esc(dash.labels.total)}</div>
        <div class="kpi-value" style="font-size:1.3rem">${fmtMoney(dash.originalTotal)}</div>
      </article>
      <article class="kpi-card" style="grid-column:span 4">
        <div class="kpi-title"><span class="dot emerald"></span>${esc(dash.labels.settled)}</div>
        <div class="kpi-value" style="font-size:1.3rem">${dash.labels.settled === "—" ? "—" : fmtMoney(dash.settledOrPaid)}</div>
      </article>
      <article class="kpi-card" style="grid-column:span 4">
        <div class="kpi-title"><span class="dot amber"></span>${esc(dash.labels.remaining)}</div>
        <div class="kpi-value" style="font-size:1.3rem">${fmtMoney(dash.remaining)}</div>
      </article>
    </div>

    <div class="table-wrap" style="max-height:300px;overflow-y:auto">
      <table>
        <thead>
          <tr><th>Date</th><th>Party / Note</th><th>Channel</th><th class="num">Amount</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          ${dash.transactions.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:18px">No open entries under this function yet.</td></tr>` :
            dash.transactions.map(t => {
              const isChangeOrHeld = t.type === "change" || t.type === "held";
              const st = isChangeOrHeld ? changeStatus(t) : null;
              const statusTxt = isChangeOrHeld
                ? (st.outstanding <= 0 ? "Settled" : `Out: ${fmtMoney(st.outstanding)}`)
                : (t.settled ? "Settled" : "Open");
              return `
                <tr>
                  <td>${esc(t.date)}</td>
                  <td>${esc(t.holder || t.owner || t.note || t.category || "—")}</td>
                  <td>${esc(chLabels[t.channel] || t.channel)}</td>
                  <td class="num"><strong>${fmtMoney(t.amount)}</strong></td>
                  <td>${statusTxt}</td>
                  <td class="num">
                    ${isChangeOrHeld && st.outstanding > 0 ? `<button class="btn sm primary fd-settle" data-id="${esc(t.id)}">${t.type === "held" ? "Settle" : "Return"}</button>` : ""}
                  </td>
                </tr>
              `;
            }).join("")}
        </tbody>
      </table>
    </div>
  `);

  document.getElementById("fd-close").onclick = closeModal;
  document.getElementById("fd-add").onclick = () => {
    closeModal();
    openEntryModal({ presetType: dash.entryType, functionId });
  };
  document.querySelectorAll(".fd-settle").forEach(btn => {
    btn.onclick = () => openReturnModal(btn.dataset.id);
  });
}
