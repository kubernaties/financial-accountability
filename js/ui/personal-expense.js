/**
 * Separated Personal Money Dashboard (Option 3 Analytics + Income & Expense)
 * Completely isolated from institutional Main & Fine accountability boards.
 * Features Weekly & Monthly smooth SVG trend graphs, Docked Personal Wallet balances,
 * 1-line "lighting on dark" quick-add for both Income & Expenses, and auto-monthly reset.
 */
import { state, commit, uid, todayStr, escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";
import { openModal, closeModal, showToast } from "./modal-core.js";

const esc = escapeHtml;
let selectedMonth = "";
let searchText = "";
let selectedCat = "All";
let persChartRange = "monthly"; // "weekly" | "monthly"
let persQuickKind = "expense"; // "expense" | "income"

const PERSONAL_EXPENSE_CATS = [
  "Food & Tea",
  "Transport & Rickshaw",
  "Mobile & Data",
  "Groceries & Home",
  "Shopping & Bills",
  "Health & Medicine",
  "Family / Gift",
  "Other Personal"
];

const PERSONAL_INCOME_CATS = [
  "Salary / Honorarium",
  "Tuition / Coaching",
  "Allowance / Pocket Money",
  "Bonus / Gift Received",
  "Refund / Returned",
  "Other Personal Income"
];

function buildPersonalTrendSvg(points) {
  const w = 640;
  const h = 165;
  const padL = 16;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(1, ...points.flatMap(p => [p.income, p.expense]));
  const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW;

  const mapSeries = key => points.map((pt, i) => ({
    x: padL + i * stepX,
    y: padT + plotH - ((Number(pt[key]) || 0) / maxVal) * plotH,
    val: Number(pt[key]) || 0,
    label: pt.label
  }));

  const smooth = pts => {
    if (!pts.length) return "";
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const incPts = mapSeries("income");
  const expPts = mapSeries("expense");
  const incLine = smooth(incPts);
  const expLine = smooth(expPts);
  const areaPath = `${incLine} L ${incPts[incPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${incPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const grid = [0, 0.5, 1].map(r => {
    const y = (padT + plotH * r).toFixed(1);
    return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4" />`;
  }).join("");

  const labels = incPts.map(p =>
    `<text x="${p.x.toFixed(1)}" y="${h - 4}" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="600">${esc(p.label)}</text>`
  ).join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="persIncGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#34d399" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${grid}
      <path d="${areaPath}" fill="url(#persIncGrad)" />
      <path d="${expLine}" fill="none" stroke="#fb7185" stroke-width="2.3" />
      <path d="${incLine}" fill="none" stroke="#34d399" stroke-width="2.8" />
      ${expPts.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#fb7185" stroke="#13161f" stroke-width="1.5"><title>${esc(p.label)} Expense: ${fmtMoney(p.val)}</title></circle>`).join("")}
      ${incPts.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#34d399" stroke="#13161f" stroke-width="2"><title>${esc(p.label)} Income: ${fmtMoney(p.val)}</title></circle>`).join("")}
      ${labels}
    </svg>
  `;
}

function getPersonalSeries(allItems, range) {
  const now = new Date();
  const p = n => String(n).padStart(2, "0");
  if (range === "weekly") {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      const label = d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
      days.push({ key: iso, label, income: 0, expense: 0 });
    }
    for (const item of allItems) {
      const row = days.find(x => x.key === String(item.date).slice(0, 10));
      if (!row) continue;
      if ((item.kind || "expense") === "income") row.income += Number(item.amount) || 0;
      else row.expense += Number(item.amount) || 0;
    }
    return days;
  }

  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${p(d.getMonth() + 1)}`;
    const label = d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    months.push({ key: ym, label, income: 0, expense: 0 });
  }
  for (const item of allItems) {
    const row = months.find(x => x.key === String(item.date).slice(0, 7));
    if (!row) continue;
    if ((item.kind || "expense") === "income") row.income += Number(item.amount) || 0;
    else row.expense += Number(item.amount) || 0;
  }
  return months;
}

/** Renders the isolated Personal Money Dashboard into `container`. */
export function renderPersonalDashboard(container) {
  const currentMonth = todayStr().slice(0, 7);
  if (!selectedMonth) selectedMonth = currentMonth;

  const allItems = (state.personalExpenses || []).filter(p => !p.deletedAt);
  const availableMonths = [...new Set([currentMonth, ...allItems.map(p => (p.date || "").slice(0, 7)).filter(Boolean)])].sort().reverse();
  if (!availableMonths.includes(selectedMonth)) selectedMonth = currentMonth;

  // Wallet channel balances across all personal records
  let pCash = 0, pMobile = 0, pBank = 0;
  for (const item of allItems) {
    const sign = (item.kind || "expense") === "income" ? 1 : -1;
    const amt = Number(item.amount) || 0;
    const ch = item.channel || "cash";
    if (ch === "mobile") pMobile += sign * amt;
    else if (ch === "bank") pBank += sign * amt;
    else pCash += sign * amt;
  }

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

  const monthIncome = monthItems.filter(p => (p.kind || "expense") === "income").reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const monthExpense = monthItems.filter(p => (p.kind || "expense") !== "income").reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const monthNet = monthIncome - monthExpense;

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

  const activeCats = persQuickKind === "income" ? PERSONAL_INCOME_CATS : PERSONAL_EXPENSE_CATS;
  const series = getPersonalSeries(allItems, persChartRange);

  container.innerHTML = `
    <!-- 1-Line Lighting-on-Dark Personal Income & Expense Quick-Add Strip -->
    
    <div class="section-box" style="border-color:rgba(16,185,129,0.4);background:rgba(16,185,129,0.08);margin-bottom:12px">
      <strong style="color:#6ee7b7">Private Personal Wallet</strong>
      <p style="margin:4px 0 0;font-size:0.85rem;color:var(--text-soft)">This money is <strong>only yours</strong>. It is never mixed with Main, Fine, or Team college funds. College history does not include Personal activity.</p>
    </div>
<div class="inline-entry-strip">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px;flex-wrap:wrap;gap:8px">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="pill sky">100% Separated Personal Wallet</span>
          <span style="font-size:0.78rem;color:var(--text-soft)">${esc(monthLabel)}: Income <strong style="color:var(--emerald)">${fmtMoney(monthIncome)}</strong> · Spent <strong style="color:var(--rose)">${fmtMoney(monthExpense)}</strong> · Net <strong style="color:${monthNet >= 0 ? "var(--sky)" : "var(--rose)"}">${fmtMoney(monthNet)}</strong></span>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <label style="font-size:0.78rem;color:var(--text-soft)">Month:</label>
          <select id="pers-month-sel">
            ${availableMonths.map(m => {
              const lbl = new Date(`${m}-01T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
              return `<option value="${esc(m)}" ${m === selectedMonth ? "selected" : ""}>${esc(lbl)}${m === currentMonth ? " (Current)" : ""}</option>`;
            }).join("")}
          </select>
        </div>
      </div>

      <form id="pers-quick-form" class="inline-entry-row">
        <select id="pers-kind" class="ie-type" aria-label="Personal Type">
          <option value="expense" ${persQuickKind === "expense" ? "selected" : ""}>− Personal Expense</option>
          <option value="income" ${persQuickKind === "income" ? "selected" : ""}>+ Personal Income</option>
        </select>
        <input type="number" step="0.01" min="0.01" id="pers-amt" class="ie-amt" placeholder="Amount (৳)" required autocomplete="off">
        <input type="text" id="pers-note" class="ie-note" placeholder="${persQuickKind === "income" ? "Income source (e.g. Salary, Tuition, Allowance...)" : "What did you spend on? (e.g. Lunch, Rickshaw, Mobile recharge...)"}" autocomplete="off">
        <select id="pers-cat" class="ie-cat">
          ${activeCats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
        </select>
        <select id="pers-ch" class="ie-ch">
          <option value="cash">Hand Cash</option>
          <option value="mobile">Mobile (bKash/Nagad)</option>
          <option value="bank">Bank Account</option>
        </select>
        <button type="submit" class="btn primary" style="white-space:nowrap">${persQuickKind === "income" ? "+ Add Income" : "+ Add Expense"}</button>
      </form>
    </div>

    <!-- Option 3 Trend Graph + Docked Personal Wallet Balances -->
    <div class="analytics-hero-grid">
      <div class="trend-chart-box">
        <div class="section-head" style="margin-bottom:4px">
          <div>
            <h3 class="section-title">Personal Cashflow Velocity</h3>
            <span style="font-size:0.77rem;color:var(--text-soft)">${persChartRange === "weekly" ? "Last 7 days summary" : "6-month Income vs Expense"}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <div class="trend-legend">
              <span><i class="dot emerald"></i> Income</span>
              <span><i class="dot rose"></i> Expense</span>
            </div>
            <div class="seg-toggle">
              <button type="button" class="${persChartRange === "weekly" ? "active" : ""}" data-pers-range="weekly">Weekly</button>
              <button type="button" class="${persChartRange === "monthly" ? "active" : ""}" data-pers-range="monthly">Monthly</button>
            </div>
          </div>
        </div>
        <div class="trend-svg-stage">
          ${buildPersonalTrendSvg(series)}
        </div>
      </div>

      <div class="docked-accounts-box">
        <div class="section-head" style="margin-bottom:10px">
          <h3 class="section-title">Personal Wallet Balances</h3>
          <span style="font-size:0.76rem;color:var(--text-soft)">${fmtMoney(pCash + pMobile + pBank)} net</span>
        </div>
        <div>
          <div class="account-tile">
            <div>
              <div style="font-size:0.78rem;color:var(--text-soft)">Personal Hand Cash</div>
              <div style="font-size:0.72rem;color:var(--text-dim)">Wallet &amp; pocket cash</div>
            </div>
            <strong style="font-size:1.05rem;color:var(--emerald)">${fmtMoney(pCash)}</strong>
          </div>
          <div class="account-tile">
            <div>
              <div style="font-size:0.78rem;color:var(--text-soft)">Personal Mobile Banking</div>
              <div style="font-size:0.72rem;color:var(--text-dim)">Personal bKash / Nagad</div>
            </div>
            <strong style="font-size:1.05rem;color:var(--sky)">${fmtMoney(pMobile)}</strong>
          </div>
          <div class="account-tile">
            <div>
              <div style="font-size:0.78rem;color:var(--text-soft)">Personal Bank Account</div>
              <div style="font-size:0.72rem;color:var(--text-dim)">Savings / personal bank</div>
            </div>
            <strong style="font-size:1.05rem;color:var(--violet)">${fmtMoney(pBank)}</strong>
          </div>
        </div>
      </div>
    </div>

    ${topCats.length ? `
      <div class="section-box" style="padding:13px 16px">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <button type="button" class="btn sm ${selectedCat === "All" ? "sky" : ""}" data-pcat="All">All (${monthItems.length})</button>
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
          <h3 class="section-title">Personal Ledger — ${esc(monthLabel)} (${filteredItems.length})</h3>
          <span style="font-size:0.77rem;color:var(--text-dim)">Auto-resets every new month · Hover any row to edit or delete</span>
        </div>
        <input type="search" id="pers-search" value="${esc(searchText)}" placeholder="Filter personal entries..." style="min-width:210px">
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Category</th>
              <th>Channel</th>
              <th>Note / Description</th>
              <th class="num">Amount</th>
              <th class="num" style="width:110px"></th>
            </tr>
          </thead>
          <tbody>
            ${filteredItems.length === 0 ? `
              <tr><td colspan="7" style="text-align:center;color:var(--text-dim);padding:26px">No personal income or expenses recorded for this month yet. Type an amount above and press Enter.</td></tr>
            ` : filteredItems.map(item => {
              const isInc = (item.kind || "expense") === "income";
              return `
                <tr>
                  <td>${esc(item.date)}</td>
                  <td><span class="pill ${isInc ? "income" : "expense"}">${isInc ? "+ Income" : "− Expense"}</span></td>
                  <td><span class="pill">${esc(item.category || "Other Personal")}</span></td>
                  <td>${esc((item.channel || "cash").toUpperCase())}</td>
                  <td><strong>${esc(item.note || (isInc ? "Personal Income" : "Personal Expense"))}</strong></td>
                  <td class="num"><strong style="color:${isInc ? "var(--emerald)" : "var(--rose)"}">${isInc ? "+" : "-"}${fmtMoney(item.amount)}</strong></td>
                  <td class="num">
                    <span class="hover-actions">
                      <button type="button" class="btn xs" data-pedit="${esc(item.id)}">Edit</button>
                      <button type="button" class="btn xs danger" data-pdel="${esc(item.id)}">✕</button>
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

  document.getElementById("pers-kind").onchange = e => {
    persQuickKind = e.target.value;
    renderPersonalDashboard(container);
    setTimeout(() => document.getElementById("pers-amt")?.focus(), 15);
  };

  container.querySelectorAll("[data-pers-range]").forEach(btn => {
    btn.onclick = () => {
      persChartRange = btn.dataset.persRange;
      renderPersonalDashboard(container);
    };
  });

  document.getElementById("pers-month-sel").onchange = e => {
    selectedMonth = e.target.value;
    selectedCat = "All";
    renderPersonalDashboard(container);
  };

  document.getElementById("pers-search").oninput = e => {
    searchText = e.target.value;
    renderPersonalDashboard(container);
    const search = document.getElementById("pers-search");
    search?.focus();
    search?.setSelectionRange(search.value.length, search.value.length);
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
    const category = document.getElementById("pers-cat").value || activeCats[0];
    const channel = document.getElementById("pers-ch").value || "cash";
    if (amt <= 0) {
      showToast("Enter a valid amount", "error");
      return;
    }
    const entryDate = selectedMonth === todayStr().slice(0, 7) ? todayStr() : `${selectedMonth}-01`;
    const rec = {
      id: uid("PEXP"),
      kind: persQuickKind,
      amount: amt,
      date: entryDate,
      category,
      channel,
      note: note || category,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null
    };
    (state.personalExpenses ||= []).unshift(rec);
    commit(`Added personal ${persQuickKind}`, `${rec.note} (${fmtMoney(amt)})`, "personal");
    showToast(`Added personal ${persQuickKind}: ${fmtMoney(amt)}`);
    renderPersonalDashboard(container);
    setTimeout(() => document.getElementById("pers-amt")?.focus(), 20);
  };

  container.querySelectorAll("[data-pedit]").forEach(btn => {
    btn.onclick = () => {
      const item = (state.personalExpenses || []).find(x => x.id === btn.dataset.pedit);
      if (!item) return;
      const allCats = [...new Set([...PERSONAL_EXPENSE_CATS, ...PERSONAL_INCOME_CATS])];
      openModal(`
        <div class="section-head">
          <h3 class="section-title">Edit Personal Entry</h3>
          <button class="btn sm" id="pe-close">✕</button>
        </div>
        <form id="pe-edit-form">
          <div class="form-grid">
            <div class="field">
              <label>Type</label>
              <select name="kind">
                <option value="expense" ${(item.kind || "expense") === "expense" ? "selected" : ""}>− Personal Expense</option>
                <option value="income" ${item.kind === "income" ? "selected" : ""}>+ Personal Income</option>
              </select>
            </div>
            <div class="field">
              <label>Amount (৳)</label>
              <input type="number" step="0.01" min="0.01" name="amount" required value="${esc(item.amount)}">
            </div>
            <div class="field">
              <label>Date</label>
              <input type="date" name="date" value="${esc(item.date)}">
            </div>
            <div class="field">
              <label>Channel</label>
              <select name="channel">
                <option value="cash" ${(item.channel || "cash") === "cash" ? "selected" : ""}>Hand Cash</option>
                <option value="mobile" ${item.channel === "mobile" ? "selected" : ""}>Mobile (bKash/Nagad)</option>
                <option value="bank" ${item.channel === "bank" ? "selected" : ""}>Bank Account</option>
              </select>
            </div>
            <div class="field">
              <label>Category</label>
              <select name="category">
                ${allCats.map(c => `<option value="${esc(c)}" ${item.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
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
        const amount = Math.round((Number(fd.get("amount")) || 0) * 100) / 100;
        if (!(amount > 0)) {
          showToast("Enter an amount greater than 0", "error");
          return;
        }
        item.kind = fd.get("kind") || "expense";
        item.amount = amount;
        item.date = (fd.get("date") || "").trim() || todayStr();
        item.channel = fd.get("channel") || "cash";
        item.category = fd.get("category");
        item.note = (fd.get("note") || "").trim() || item.category;
        item.updatedAt = new Date().toISOString();
        commit("Edited personal entry", `${item.note} (${fmtMoney(item.amount)})`, "personal");
        closeModal();
        showToast("Personal entry updated");
        renderPersonalDashboard(container);
      };
    };
  });

  container.querySelectorAll("[data-pdel]").forEach(btn => {
    btn.onclick = () => {
      const item = (state.personalExpenses || []).find(x => x.id === btn.dataset.pdel);
      if (!item || !confirm(`Delete personal entry "${item.note}" (${fmtMoney(item.amount)})?`)) return;
      item.deletedAt = new Date().toISOString();
      item.updatedAt = item.deletedAt;
      commit("Deleted personal entry", `${item.note} (${fmtMoney(item.amount)})`, "personal");
      showToast("Personal entry deleted");
      renderPersonalDashboard(container);
    };
  });
}
