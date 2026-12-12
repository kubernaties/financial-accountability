/**
 * Separated Temporary Money Holding Dashboard
 * Completely isolated from institutional Main & Fine boards and Personal Expenses.
 * Allows creating unlimited separate temporary holding buckets (e.g. Excursion Fund,
 * Teacher Farewell Contribution, Event Collection, Staff Pooling) with individual
 * contributors/entries, disbursements/expenses out of that bucket, and 1-click Close/Archive.
 */
import { state, commit, uid, todayStr, escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";
import { openModal, closeModal, showToast } from "./modal-core.js";

const esc = escapeHtml;
let poolFilter = "active"; // "active" | "closed"
let activePoolId = null;

function computePoolStats(pool) {
  const items = (pool.items || []).filter(i => !i.deletedAt);
  const totalIn = items.filter(i => i.kind !== "out").reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalOut = items.filter(i => i.kind === "out").reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const balance = Math.round((totalIn - totalOut) * 100) / 100;
  return { items, totalIn, totalOut, balance };
}

/** Renders the isolated Temporary Money Holding Pools Dashboard into `container`. */
export function renderHoldingPoolsDashboard(container) {
  const allPools = (state.holdingPools || []).filter(p => !p.deletedAt);
  const activePools = allPools.filter(p => !p.closedAt);
  const closedPools = allPools.filter(p => Boolean(p.closedAt));

  const totalHeldAcrossActive = activePools.reduce((s, p) => s + computePoolStats(p).balance, 0);
  const shownPools = poolFilter === "closed" ? closedPools : activePools;

  if (activePoolId && !allPools.some(p => p.id === activePoolId)) {
    activePoolId = null;
  }
  const focusedPool = activePoolId ? allPools.find(p => p.id === activePoolId) : null;

  container.innerHTML = `
    <div class="section-box" style="background:linear-gradient(135deg, rgba(167,139,250,0.10) 0%, rgba(56,189,248,0.06) 100%);border-color:rgba(167,139,250,0.32)">
      <div class="section-head" style="margin-bottom:6px">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span class="pill violet">Separated Temporary Holding Vault</span>
            <span style="font-size:0.77rem;color:var(--text-soft)">Isolated from Main Board, Fine Board &amp; Personal Wallet</span>
          </div>
          <h2 style="margin:2px 0;font-size:1.55rem;font-weight:800;letter-spacing:-0.02em">
            ${fmtMoney(totalHeldAcrossActive)} <span style="font-size:0.88rem;font-weight:500;color:var(--text-soft)">currently held across ${activePools.length} active pool${activePools.length === 1 ? "" : "s"}</span>
          </h2>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn sm ${poolFilter === "active" ? "violet" : ""}" id="hp-tab-active">Active Pools (${activePools.length})</button>
          <button type="button" class="btn sm ${poolFilter === "closed" ? "violet" : ""}" id="hp-tab-closed">Closed / Settled (${closedPools.length})</button>
          <button type="button" class="btn primary" id="hp-new-pool">+ New Holding Pool</button>
        </div>
      </div>
    </div>

    ${focusedPool ? renderFocusedPoolDetail(focusedPool) : ""}

    <div class="pool-grid">
      ${shownPools.length === 0 ? `
        <div class="section-box" style="grid-column:1 / -1;text-align:center;padding:32px 18px">
          <p style="color:var(--text-soft);margin:0 0 12px">
            ${poolFilter === "closed"
              ? "No closed temporary holding pools yet."
              : "No active temporary holding pools yet. Create a separate pool for excursions, farewell funds, staff collections, or temporary money you are holding."}
          </p>
          ${poolFilter === "active" ? `<button type="button" class="btn primary" id="hp-empty-create">+ Create First Holding Pool</button>` : ""}
        </div>
      ` : shownPools.map(pool => {
        const st = computePoolStats(pool);
        const pctUsed = st.totalIn > 0 ? Math.min(100, Math.round((st.totalOut / st.totalIn) * 100)) : 0;
        const isSelected = focusedPool?.id === pool.id;
        return `
          <article class="pool-card" style="${isSelected ? "border-color:var(--violet);box-shadow:0 0 0 1px rgba(167,139,250,0.35)" : ""}">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <strong style="font-size:1rem;color:var(--text)">${esc(pool.title)}</strong>
                  <div style="font-size:0.75rem;color:var(--text-soft)">${esc(pool.purpose || "Temporary holding bucket")} · Created ${esc(pool.date || "")}</div>
                </div>
                <span class="pill ${pool.closedAt ? "" : "violet"}">${pool.closedAt ? "Closed" : "Active"}</span>
              </div>

              <div style="margin:12px 0 4px">
                <div style="font-size:0.74rem;color:var(--text-dim)">Remaining Held Balance</div>
                <div style="font-size:1.45rem;font-weight:700;color:${st.balance < 0 ? "var(--rose)" : "var(--text)"}">${fmtMoney(st.balance)}</div>
              </div>

              <div class="pool-bar"><div class="pool-bar-fill" style="width:${pctUsed}%"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--text-soft)">
                <span>Received: <strong style="color:var(--emerald)">${fmtMoney(st.totalIn)}</strong></span>
                <span>Spent / Returned: <strong style="color:var(--rose)">${fmtMoney(st.totalOut)}</strong></span>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding-top:8px;border-top:1px solid var(--border-subtle)">
              <button type="button" class="btn sm ${isSelected ? "violet" : ""}" data-hp-open="${esc(pool.id)}">
                ${isSelected ? "Viewing Details" : `Open (${st.items.length} entries)`}
              </button>
              <div style="display:flex;gap:5px">
                ${!pool.closedAt ? `<button type="button" class="btn sm primary" data-hp-quick-in="${esc(pool.id)}">+ In</button>` : ""}
                ${!pool.closedAt ? `<button type="button" class="btn sm" data-hp-quick-out="${esc(pool.id)}">− Out</button>` : ""}
                <button type="button" class="btn sm danger" data-hp-del="${esc(pool.id)}" title="Delete pool">✕</button>
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;

  document.getElementById("hp-tab-active").onclick = () => { poolFilter = "active"; renderHoldingPoolsDashboard(container); };
  document.getElementById("hp-tab-closed").onclick = () => { poolFilter = "closed"; renderHoldingPoolsDashboard(container); };
  document.getElementById("hp-new-pool").onclick = () => openNewPoolModal(container);
  const emptyCreate = document.getElementById("hp-empty-create");
  if (emptyCreate) emptyCreate.onclick = () => openNewPoolModal(container);

  container.querySelectorAll("[data-hp-open]").forEach(btn => {
    btn.onclick = () => {
      activePoolId = activePoolId === btn.dataset.hpOpen ? null : btn.dataset.hpOpen;
      renderHoldingPoolsDashboard(container);
    };
  });

  container.querySelectorAll("[data-hp-quick-in]").forEach(btn => {
    btn.onclick = () => openPoolItemModal(btn.dataset.hpQuickIn, "in", container);
  });

  container.querySelectorAll("[data-hp-quick-out]").forEach(btn => {
    btn.onclick = () => openPoolItemModal(btn.dataset.hpQuickOut, "out", container);
  });

  container.querySelectorAll("[data-hp-del]").forEach(btn => {
    btn.onclick = () => {
      const p = (state.holdingPools || []).find(x => x.id === btn.dataset.hpDel);
      if (!p || !confirm(`Delete holding pool "${p.title}" and all its entries?`)) return;
      p.deletedAt = new Date().toISOString();
      p.updatedAt = p.deletedAt;
      if (activePoolId === p.id) activePoolId = null;
      commit("Deleted temporary holding pool", p.title, "holding");
      showToast("Holding pool deleted");
      renderHoldingPoolsDashboard(container);
    };
  });

  // Wire focused pool detail buttons if open
  if (focusedPool) {
    const closeDetailBtn = document.getElementById("hp-detail-close");
    if (closeDetailBtn) closeDetailBtn.onclick = () => { activePoolId = null; renderHoldingPoolsDashboard(container); };

    const addInBtn = document.getElementById("hp-detail-in");
    if (addInBtn) addInBtn.onclick = () => openPoolItemModal(focusedPool.id, "in", container);

    const addOutBtn = document.getElementById("hp-detail-out");
    if (addOutBtn) addOutBtn.onclick = () => openPoolItemModal(focusedPool.id, "out", container);

    const toggleLockBtn = document.getElementById("hp-detail-toggle-close");
    if (toggleLockBtn) {
      toggleLockBtn.onclick = () => {
        if (focusedPool.closedAt) {
          focusedPool.closedAt = null;
          commit("Reopened temporary holding pool", focusedPool.title, "holding");
          showToast("Holding pool reopened");
        } else {
          if (!confirm(`Mark "${focusedPool.title}" as Closed / Settled?`)) return;
          focusedPool.closedAt = new Date().toISOString();
          commit("Closed temporary holding pool", focusedPool.title, "holding");
          showToast("Holding pool closed & archived");
        }
        focusedPool.updatedAt = new Date().toISOString();
        renderHoldingPoolsDashboard(container);
      };
    }

    container.querySelectorAll("[data-hp-item-del]").forEach(btn => {
      btn.onclick = () => {
        const it = (focusedPool.items || []).find(x => x.id === btn.dataset.hpItemDel);
        if (!it || !confirm(`Remove entry "${it.person || it.note}" (${fmtMoney(it.amount)})?`)) return;
        it.deletedAt = new Date().toISOString();
        focusedPool.updatedAt = it.deletedAt;
        commit("Deleted holding pool entry", `${focusedPool.title}: ${fmtMoney(it.amount)}`, "holding");
        renderHoldingPoolsDashboard(container);
      };
    });
  }
}

function renderFocusedPoolDetail(pool) {
  const st = computePoolStats(pool);
  const sorted = [...st.items].sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));
  return `
    <div class="section-box" style="border-color:rgba(167,139,250,0.45);margin-bottom:18px">
      <div class="section-head">
        <div>
          <h3 class="section-title">${esc(pool.title)} — Ledger &amp; Contributors</h3>
          <span style="font-size:0.78rem;color:var(--text-soft)">${esc(pool.purpose || "Separate holding account")} · Held Balance: <strong>${fmtMoney(st.balance)}</strong></span>
        </div>
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          ${!pool.closedAt ? `<button type="button" class="btn sm emerald" id="hp-detail-in">+ Receive / Add Money</button>` : ""}
          ${!pool.closedAt ? `<button type="button" class="btn sm rose" id="hp-detail-out">− Spend / Return Money</button>` : ""}
          <button type="button" class="btn sm" id="hp-detail-toggle-close">${pool.closedAt ? "Reopen Pool" : "✔ Close & Settle Pool"}</button>
          <button type="button" class="btn sm" id="hp-detail-close">✕</button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Flow</th>
              <th>Person / Contributor</th>
              <th>Note / Channel</th>
              <th class="num">Amount</th>
              <th class="num" style="width:70px"></th>
            </tr>
          </thead>
          <tbody>
            ${sorted.length === 0 ? `
              <tr><td colspan="6" style="text-align:center;color:var(--text-dim);padding:20px">No entries in this pool yet. Click "+ Receive / Add Money" to record contributions or held cash.</td></tr>
            ` : sorted.map(it => {
              const isOut = it.kind === "out";
              return `
                <tr>
                  <td>${esc(it.date)}</td>
                  <td><span class="pill ${isOut ? "expense" : "income"}">${isOut ? "Paid Out / Spent" : "Received / Held"}</span></td>
                  <td><strong>${esc(it.person || "—")}</strong></td>
                  <td>${esc(it.note || "—")} <span style="font-size:0.74rem;color:var(--text-dim)">(${esc(it.channel || "Cash")})</span></td>
                  <td class="num"><strong style="color:${isOut ? "var(--rose)" : "var(--emerald)"}">${isOut ? "−" : "+"}${fmtMoney(it.amount)}</strong></td>
                  <td class="num">
                    <span class="hover-actions">
                      <button type="button" class="btn xs danger" data-hp-item-del="${esc(it.id)}">✕</button>
                    </span>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openNewPoolModal(container) {
  openModal(`
    <div class="section-head">
      <h3 class="section-title">Create Separate Temporary Holding Pool</h3>
      <button class="btn sm" id="np-close">✕</button>
    </div>
    <form id="np-form">
      <div class="form-grid">
        <div class="field full">
          <label>Pool / Fund Title</label>
          <input type="text" name="title" required placeholder="e.g. Teachers Picnic Fund, Farewell Gift Collection, Event Deposit...">
        </div>
        <div class="field">
          <label>Purpose / Holder Note (optional)</label>
          <input type="text" name="purpose" placeholder="e.g. Holding temporarily until Friday">
        </div>
        <div class="field">
          <label>Start Date</label>
          <input type="date" name="date" value="${todayStr()}">
        </div>
        <div class="field">
          <label>Initial Amount Held (optional, ৳)</label>
          <input type="number" step="0.01" min="0" name="initialAmount" placeholder="0.00">
        </div>
        <div class="field">
          <label>From Whom (if initial amount)</label>
          <input type="text" name="initialPerson" placeholder="e.g. Staff / Committee">
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button type="button" class="btn" id="np-cancel">Cancel</button>
        <button type="submit" class="btn primary">Create Holding Pool</button>
      </div>
    </form>
  `);

  document.getElementById("np-close").onclick = closeModal;
  document.getElementById("np-cancel").onclick = closeModal;
  document.getElementById("np-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = (fd.get("title") || "").trim();
    if (!title) return;
    const initAmt = Math.round((Number(fd.get("initialAmount")) || 0) * 100) / 100;
    const items = [];
    if (initAmt > 0) {
      items.push({
        id: uid("HPI"),
        kind: "in",
        amount: initAmt,
        date: (fd.get("date") || "").trim() || todayStr(),
        person: (fd.get("initialPerson") || "").trim() || "Initial Deposit",
        channel: "Hand Cash",
        note: "Opening balance",
        createdAt: new Date().toISOString(),
        deletedAt: null
      });
    }
    const pool = {
      id: uid("POOL"),
      title,
      purpose: (fd.get("purpose") || "").trim(),
      date: (fd.get("date") || "").trim() || todayStr(),
      items,
      closedAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    (state.holdingPools ||= []).unshift(pool);
    activePoolId = pool.id;
    poolFilter = "active";
    commit("Created temporary holding pool", title, "holding");
    closeModal();
    showToast(`Created pool "${title}"`);
    renderHoldingPoolsDashboard(container);
  };
}

function openPoolItemModal(poolId, kind, container) {
  const pool = (state.holdingPools || []).find(p => p.id === poolId);
  if (!pool) return;
  const isOut = kind === "out";

  openModal(`
    <div class="section-head">
      <h3 class="section-title">${isOut ? "Pay Out / Spend from" : "Receive / Hold Money in"} "${esc(pool.title)}"</h3>
      <button class="btn sm" id="hpi-close">✕</button>
    </div>
    <form id="hpi-form">
      <div class="form-grid">
        <div class="field">
          <label>Amount (৳)</label>
          <input type="number" step="0.01" min="0.01" name="amount" required placeholder="0.00">
        </div>
        <div class="field">
          <label>Date</label>
          <input type="date" name="date" value="${todayStr()}">
        </div>
        <div class="field">
          <label>${isOut ? "Paid To / Spent On" : "Received From (Person / Group)"}</label>
          <input type="text" name="person" required placeholder="${isOut ? "e.g. Returned to Karim Sir / Catering" : "e.g. Rahim Sir / Batch 2025"}">
        </div>
        <div class="field">
          <label>Channel</label>
          <select name="channel">
            <option value="Hand Cash">Hand Cash</option>
            <option value="Mobile Banking">Mobile Banking (bKash / Nagad)</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
        <div class="field full">
          <label>Note (optional)</label>
          <input type="text" name="note" placeholder="Any detail or receipt note">
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button type="button" class="btn" id="hpi-cancel">Cancel</button>
        <button type="submit" class="btn primary">${isOut ? "Save Payout" : "Save Held Money"}</button>
      </div>
    </form>
  `);

  document.getElementById("hpi-close").onclick = closeModal;
  document.getElementById("hpi-cancel").onclick = closeModal;
  document.getElementById("hpi-form").onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const amt = Math.round((Number(fd.get("amount")) || 0) * 100) / 100;
    if (amt <= 0) {
      showToast("Enter a valid amount", "error");
      return;
    }
    (pool.items ||= []).unshift({
      id: uid("HPI"),
      kind: isOut ? "out" : "in",
      amount: amt,
      date: (fd.get("date") || "").trim() || todayStr(),
      person: (fd.get("person") || "").trim(),
      channel: fd.get("channel") || "Hand Cash",
      note: (fd.get("note") || "").trim(),
      createdAt: new Date().toISOString(),
      deletedAt: null
    });
    pool.updatedAt = new Date().toISOString();
    activePoolId = pool.id;
    commit(isOut ? "Holding pool payout" : "Holding pool receipt", `${pool.title}: ${fmtMoney(amt)}`, "holding");
    closeModal();
    showToast(isOut ? `Recorded payout of ${fmtMoney(amt)}` : `Added ${fmtMoney(amt)} to "${pool.title}"`);
    renderHoldingPoolsDashboard(container);
  };
}
