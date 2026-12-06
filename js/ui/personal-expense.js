/**
 * Separated Personal Money Expense Dashboard
 * Completely isolated from institutional Main & Fine accountability boards.
 * Features a 1-second quick-add bar, automatic current-month reset & total,
 * category pills, monthly archive selector, and zero-clutter hover-only edit/delete.
 */
import { state, commit, uid, todayStr, escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";
import { openModal, closeModal, showToast } from "./modal-core.js";

const esc = escapeHtml;
let selectedMonth = "";
let searchText = "";
let selectedCat = "All";

const PERSONAL_CATS = [
  "Food & Tea",
  "Transport & Rickshaw",
  "Mobile & Data",
  "Groceries & Home",
  "Shopping & Bills",
  "Health & Medicine",
  "Family / Gift",
  "Other Personal"
];

/** Renders the isolated Personal Money Expense Dashboard into `container`. */
export function renderPersonalDashboard(container) {
  const currentMonth = todayStr().slice(0, 7);
  if (!selectedMonth) selectedMonth = currentMonth;

  const allItems = (state.personalExpenses || []).filter(p => !p.deletedAt);
  const availableMonths = [...new Set([currentMonth, ...allItems.map(p => (p.date || "").slice(0, 7)).filter(Boolean)])].sort().reverse();
  if (!availableMonths.includes(selectedMonth)) selectedMonth = currentMonth;

  const monthItems = allItems
    .filter(p => (p.date || "").startsWith(selectedMonth))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || "").localeCompare(a.createdAt || ""));

  const filteredItems = monthItems.filter(p => {
    if (selectedCat !== "All" && (p.category || "Other Personal") !== selectedCat) return false;
    if (searchText) {
      const hay = `${p.note || ""} ${p.category || ""} ${p.channel || ""} ${p.date || ""}`.toLowerCase();
      if (!hay.includes(searchText.toLowerCase())) return false;
    }
    return true;
  });

  const monthTotal = monthItems.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const todayTotal = monthItems
    .filter(p => p.date === todayStr())
    .reduce((s, p) => s + (Number(p.amount) || 0), 0);

  // Category breakdown for the selected month
  const byCat = {};
  for (const p of monthItems) {
    const c = p.category || "Other Personal";
    byCat[c] = (byCat[c] || 0) + (Number(p.amount) || 0);
  }
  const topCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  const monthLabel = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric"
  });

  container.innerHTML = `
    <div class="personal-hero">
      <div class="personal-hero-top">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span class="pill sky">100% Separated Personal Wallet</span>
            <span style="font-size:0.77rem;color:var(--text-soft)">Never touches Main or Fine institutional boards</span>
          </div>
          <div class="personal-big-num">${fmtMoney(monthTotal)}</div>
          <div style="font-size:0.82rem;color:var(--text-soft);margin-top:2px">
            Spent in <strong>${esc(monthLabel)}</strong> · Today: <strong style="color:var(--sky)">${fmtMoney(todayTotal)}</strong> · ${monthItems.length} entries
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <label style="font-size:0.78rem;color:var(--text-soft)">Month:</label>
          <select id="pers-month-sel" style="background:var(--surface);border:1px solid var(--border);color:var(--text);padding:7px 11px;border-radius:9px;font-size:0.84rem">
            ${availableMonths.map(m => {
              const lbl = new Date(`${m}-01T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
              return `<option value="${esc(m)}" ${m === selectedMonth ? "selected" : ""}>${esc(lbl)}${m === currentMonth ? " (Current)" : ""}</option>`;
            }).join("")}
          </select>
        </div>
      </div>

      <form id="pers-quick-form" class="quick-expense-form">
        <input type="number" step="0.01" min="0.01" id="pers-amt" placeholder="Amount (৳)" required autocomplete="off">
        <input type="text" id="pers-note" placeholder="What did you spend on? (e.g. Lunch, Rickshaw, Mobile recharge...)" autocomplete="off">
        <div style="display:flex;gap:8px">
          <select id="pers-cat" style="background:rgba(12,14,19,0.85);border:1px solid rgba(56,189,248,0.35);color:var(--text);padding:9px 10px;border-radius:9px;font-size:0.84rem">
            ${PERSONAL_CATS.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
          </select>
          <button type="submit" class="btn primary" style="white-space:nowrap">+ Add Expense</button>
        </div>
      </form>
    </div>

    ${topCats.length ? `
      <div class="section-box" style="padding:13px 16px">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <button type="button" class="btn sm ${selectedCat === "All" ? "sky" : ""}" data-pcat="All">All (${fmtMoney(monthTotal)})</button>
          ${topCats.map(([cat, sum]) => `
            <button type="button" class="btn sm ${selectedCat === cat ? "sky" : ""}" data-pcat="${esc(cat)}">
              ${esc(cat)}: <strong>${fmtMoney(sum)}</strong>
            </button>
          `).join("")}
        </div>
      </div>
    ` : ""}

    <div class="section-box">
      <div class="section-head">
        <div>
          <h3 class="section-title">Personal Expense Log — ${esc(monthLabel)} (${filteredItems.length})</h3>
          <span style="font-size:0.77rem;color:var(--text-dim)">Auto-resets every new month · Hover any row to edit or delete</span>
        </div>
        <input type="search" id="pers-search" value="${esc(searchText)}" placeholder="Filter personal expenses..." style="background:var(--surface-soft);border:1px solid var(--border);color:var(--text);padding:6px 11px;border-radius:8px;font-size:0.82rem;min-width:210px">
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Note / Description</th>
              <th class="num">Amount</th>
              <th class="num" style="width:110px"></th>
            </tr>
          </thead>
          <tbody>
            ${filteredItems.length === 0 ? `
              <tr><td colspan="5" style="text-align:center;color:var(--text-dim);padding:26px">No personal expenses recorded for this month yet. Type an amount above and press Enter.</td></tr>
            ` : filteredItems.map(item => `
              <tr>
                <td>${esc(item.date)}</td>
                <td><span class="pill">${esc(item.category || "Other Personal")}</span></td>
                <td><strong>${esc(item.note || "Personal Expense")}</strong></td>
                <td class="num"><strong style="color:var(--rose)">${fmtMoney(item.amount)}</strong></td>
                <td class="num">
                  <span class="hover-actions">
                    <button type="button" class="btn xs" data-pedit="${esc(item.id)}">Edit</button>
                    <button type="button" class="btn xs danger" data-pdel="${esc(item.id)}">✕</button>
                  </span>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("pers-month-sel").onchange = e => {
    selectedMonth = e.target.value;
    selectedCat = "All";
    renderPersonalDashboard(container);
  };

  document.getElementById("pers-search").oninput = e => {
    searchText = e.target.value;
    renderPersonalDashboard(container);
  };

  container.querySelectorAll("[data-pcat]").forEach(btn => {
    btn.onclick = () => {
      selectedCat = btn.dataset.pcat;
      renderPersonalDashboard(container);
    };
  });

  document.getElementById("pers-quick-form").onsubmit = e => {
    e.preventDefault();
    const amt = Math.round((Number(document.getElementById("pers-amt").value) || 0) * 100) / 100;
    const note = (document.getElementById("pers-note").value || "").trim();
    const category = document.getElementById("pers-cat").value || "Other Personal";
    if (amt <= 0) {
      showToast("Enter a valid amount", "error");
      return;
    }
    const entryDate = selectedMonth === todayStr().slice(0, 7) ? todayStr() : `${selectedMonth}-01`;
    const rec = {
      id: uid("PEXP"),
      amount: amt,
      date: entryDate,
      category,
      note: note || category,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null
    };
    (state.personalExpenses ||= []).unshift(rec);
    commit("Added personal expense", `${rec.note} (${fmtMoney(amt)})`, "personal");
    showToast(`Added personal expense: ${fmtMoney(amt)}`);
    renderPersonalDashboard(container);
    setTimeout(() => document.getElementById("pers-amt")?.focus(), 20);
  };

  container.querySelectorAll("[data-pedit]").forEach(btn => {
    btn.onclick = () => {
      const item = (state.personalExpenses || []).find(x => x.id === btn.dataset.pedit);
      if (!item) return;
      openModal(`
        <div class="section-head">
          <h3 class="section-title">Edit Personal Expense</h3>
          <button class="btn sm" id="pe-close">✕</button>
        </div>
        <form id="pe-edit-form">
          <div class="form-grid">
            <div class="field">
              <label>Amount (৳)</label>
              <input type="number" step="0.01" min="0.01" name="amount" required value="${esc(item.amount)}">
            </div>
            <div class="field">
              <label>Date</label>
              <input type="date" name="date" required value="${esc(item.date)}">
            </div>
            <div class="field">
              <label>Category</label>
              <select name="category">
                ${PERSONAL_CATS.map(c => `<option value="${esc(c)}" ${item.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
              </select>
            </div>
            <div class="field full">
              <label>Note</label>
              <input type="text" name="note" value="${esc(item.note || "")}">
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
            <button type="button" class="btn" id="pe-cancel">Cancel</button>
            <button type="submit" class="btn primary">Save Changes</button>
          </div>
        </form>
      `);
      document.getElementById("pe-close").onclick = closeModal;
      document.getElementById("pe-cancel").onclick = closeModal;
      document.getElementById("pe-edit-form").onsubmit = ev => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        item.amount = Math.round((Number(fd.get("amount")) || 0) * 100) / 100;
        item.date = fd.get("date");
        item.category = fd.get("category");
        item.note = (fd.get("note") || "").trim() || item.category;
        item.updatedAt = new Date().toISOString();
        commit("Edited personal expense", `${item.note} (${fmtMoney(item.amount)})`, "personal");
        closeModal();
        showToast("Personal expense updated");
        renderPersonalDashboard(container);
      };
    };
  });

  container.querySelectorAll("[data-pdel]").forEach(btn => {
    btn.onclick = () => {
      const item = (state.personalExpenses || []).find(x => x.id === btn.dataset.pdel);
      if (!item || !confirm(`Delete personal expense "${item.note}" (${fmtMoney(item.amount)})?`)) return;
      item.deletedAt = new Date().toISOString();
      item.updatedAt = item.deletedAt;
      commit("Deleted personal expense", `${item.note} (${fmtMoney(item.amount)})`, "personal");
      showToast("Personal expense deleted");
      renderPersonalDashboard(container);
    };
  });
}
