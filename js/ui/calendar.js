/**
 * Month calendar — Main and Fine stay separate; filter by board.
 * Click a day for full detail. Optional show of soft-deleted rows (history kept).
 * Read-only for data — never mutates entries.
 */
import { state, escapeHtml, todayStr } from "../store.js";
import { fmtMoney } from "../engine.js";

const esc = escapeHtml;
let ym = todayStr().slice(0, 7);
let picked = null;
let boardFilter = "all"; // all | main | fine | team
let showDeleted = false;

function classifyEntry(e) {
  const a = Number(e.amount) || 0;
  const fine = e.board === "fine";
  const tag = fine ? "Fine" : "Main";
  const map = {
    income: [fine ? "p-fine" : "p-in", `${fine ? "F" : ""}+${fmtShort(a)}`, `${tag} collection`, "in"],
    expense: [fine ? "p-fine-exp" : "p-exp", `−${fmtShort(a)}`, `${tag} expense`, "out"],
    principal: [fine ? "p-fine-out" : "p-out", `→${fmtShort(a)}`, `${tag} handed over`, "out"],
    change: [fine ? "p-fine-hold" : "p-hold", `Out ${fmtShort(a)}`, `${tag} given out / change`, "hold"],
    held: [fine ? "p-fine-hold" : "p-hold", `Out ${fmtShort(a)}`, `${tag} held`, "hold"],
    transfer: ["p-xfer", `⇄${fmtShort(a)}`, `${tag} transfer`, "xfer"],
    custom: ["p-xfer", `·${fmtShort(a)}`, `${tag} custom`, "other"]
  };
  return map[e.type] || null;
}

function fmtShort(a) {
  const n = Number(a) || 0;
  if (n >= 1000) return (Math.round(n / 100) / 10) + "k";
  return String(Math.round(n * 100) / 100);
}

function dayItems(ds) {
  const out = [];
  for (const e of state.entries || []) {
    if (e.date !== ds) continue;
    if (e.deletedAt && !showDeleted) continue;
    if (!e.deletedAt && e.deletedAt) continue;
    if (boardFilter === "main" && e.board === "fine") continue;
    if (boardFilter === "fine" && e.board !== "fine") continue;
    if (boardFilter === "team") continue;
    const t = classifyEntry(e);
    if (!t) continue;
    out.push({
      cls: t[0] + (e.deletedAt ? " cal-deleted" : ""),
      label: t[1],
      what: t[2],
      note: e.note || e.holder || e.category || "",
      amt: Number(e.amount) || 0,
      board: e.board || "main",
      type: e.type,
      channel: e.channel || "",
      deleted: !!e.deletedAt,
      flow: t[3],
      id: e.id
    });
  }
  if (boardFilter === "all" || boardFilter === "team") {
    for (const p of state.holdingPools || []) {
      if (p.deletedAt && !showDeleted) continue;
      for (const i of p.items || []) {
        if (i.date !== ds) continue;
        if (i.deletedAt && !showDeleted) continue;
        out.push({
          cls: "p-temp" + (i.deletedAt || p.deletedAt ? " cal-deleted" : ""),
          label: `T${i.kind === "out" ? "−" : "+"}${fmtShort(i.amount)}`,
          what: `Team: ${p.title || p.name || "Pool"}`,
          note: i.person || i.note || "",
          amt: Number(i.amount) || 0,
          board: "team",
          type: i.kind === "out" ? "out" : "in",
          channel: "",
          deleted: !!(i.deletedAt || p.deletedAt),
          flow: i.kind === "out" ? "out" : "in",
          id: i.id
        });
      }
    }
  }
  return out;
}

function dayTotals(items) {
  let inn = 0, out = 0, hold = 0;
  for (const i of items) {
    if (i.deleted) continue;
    if (i.flow === "in") inn += i.amt;
    else if (i.flow === "out") out += i.amt;
    else if (i.flow === "hold") hold += i.amt;
  }
  return { inn, out, hold, net: inn - out };
}

function monthTotals(y, m) {
  const days = new Date(y, m, 0).getDate();
  let inn = 0, out = 0, hold = 0, activeDays = 0;
  for (let d = 1; d <= days; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`;
    const items = dayItems(ds);
    const t = dayTotals(items);
    if (items.some(i => !i.deleted)) activeDays++;
    inn += t.inn;
    out += t.out;
    hold += t.hold;
  }
  return { inn, out, hold, net: inn - out, activeDays };
}

export function renderCalendar(container) {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const title = first.toLocaleString("en-US", { month: "long", year: "numeric" });
  const totals = monthTotals(y, m);
  const filterLabel = boardFilter === "all" ? "All boards" : boardFilter === "main" ? "Main only" : boardFilter === "fine" ? "Fine only" : "Team only";

  let cells = "";
  for (let i = 0; i < first.getDay(); i++) cells += `<div class="cal-day empty"></div>`;
  for (let d = 1; d <= days; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`;
    const items = dayItems(ds);
    const live = items.filter(i => !i.deleted);
    const t = dayTotals(items);
    const has = live.length > 0;
    cells += `<div class="cal-day ${ds === todayStr() ? "today" : ""} ${ds === picked ? "picked" : ""} ${has ? "has-data" : ""}" data-day="${ds}">
      <div class="cal-num-row"><span class="cal-num">${d}</span>${has ? `<span class="cal-day-net ${t.net >= 0 ? "pos" : "neg"}">${t.net >= 0 ? "+" : ""}${fmtShort(t.net)}</span>` : ""}</div>
      ${live.slice(0, 3).map(i => `<span class="cal-pill ${i.cls}" title="${esc(i.what)}">${esc(i.label)}</span>`).join("")}
      ${live.length > 3 ? `<span class="cal-more">+${live.length - 3}</span>` : ""}
    </div>`;
  }

  const det = picked ? dayItems(picked) : [];
  const detLive = det.filter(i => !i.deleted);
  const detDel = det.filter(i => i.deleted);
  const detTot = dayTotals(det);

  container.innerHTML = `
    <div class="section-box cal-wrap">
      <div class="section-head">
        <h3 class="section-title">📅 ${esc(title)}</h3>
        <div class="cal-nav">
          <button class="btn sm" id="cal-prev" title="Previous month">‹</button>
          <button class="btn sm" id="cal-today">Today</button>
          <button class="btn sm" id="cal-next" title="Next month">›</button>
          <input type="month" id="cal-jump" class="cal-jump" value="${esc(ym)}" title="Jump to month">
        </div>
      </div>

      <div class="cal-toolbar">
        <div class="seg-toggle cal-board-filter">
          <button type="button" class="btn sm ${boardFilter === "all" ? "primary" : ""}" data-cf="all">All</button>
          <button type="button" class="btn sm ${boardFilter === "main" ? "primary" : ""}" data-cf="main">Main</button>
          <button type="button" class="btn sm ${boardFilter === "fine" ? "primary" : ""}" data-cf="fine">Fine</button>
          <button type="button" class="btn sm ${boardFilter === "team" ? "primary" : ""}" data-cf="team">Team</button>
        </div>
        <label class="cal-show-del"><input type="checkbox" id="cal-show-del" ${showDeleted ? "checked" : ""}> Show deleted (history)</label>
        <span class="cal-filter-label">${esc(filterLabel)}</span>
      </div>

      <div class="cal-month-summary">
        <div class="cal-sum-tile"><span>In</span><strong class="pos">${fmtMoney(totals.inn)}</strong></div>
        <div class="cal-sum-tile"><span>Out</span><strong class="neg">${fmtMoney(totals.out)}</strong></div>
        <div class="cal-sum-tile"><span>Given out</span><strong>${fmtMoney(totals.hold)}</strong></div>
        <div class="cal-sum-tile"><span>Net</span><strong class="${totals.net >= 0 ? "pos" : "neg"}">${fmtMoney(totals.net)}</strong></div>
        <div class="cal-sum-tile"><span>Active days</span><strong>${totals.activeDays}</strong></div>
      </div>

      <div class="cal-legend">
        <span><i class="lg p-in"></i> Main in</span>
        <span><i class="lg p-exp"></i> Main out</span>
        <span><i class="lg p-fine"></i> Fine in</span>
        <span><i class="lg p-fine-exp"></i> Fine out</span>
        <span><i class="lg p-hold"></i> Given out</span>
        <span><i class="lg p-temp"></i> Team</span>
      </div>

      <div class="cal-grid">
        ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(h => `<div class="cal-head">${h}</div>`).join("")}
        ${cells}
      </div>
    </div>

    ${picked ? `
    <div class="section-box cal-detail">
      <div class="section-head">
        <h3 class="section-title">${esc(picked)}${picked === todayStr() ? " · Today" : ""}</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="pill emerald">In ${fmtMoney(detTot.inn)}</span>
          <span class="pill rose">Out ${fmtMoney(detTot.out)}</span>
          ${detTot.hold > 0.004 ? `<span class="pill amber">Out standing ${fmtMoney(detTot.hold)}</span>` : ""}
          <button class="btn sm" id="cal-clear-day">Clear selection</button>
        </div>
      </div>
      ${detLive.length ? `
        <table class="ledger-table cal-day-table">
          <thead><tr><th>Board</th><th>What</th><th>Note</th><th>Channel</th><th class="num">Amount</th></tr></thead>
          <tbody>
            ${detLive.map(i => `
              <tr>
                <td><span class="pill ${i.board === "fine" ? "amber" : i.board === "team" ? "sky" : "emerald"}">${esc(i.board)}</span></td>
                <td>${esc(i.what)}</td>
                <td>${esc(i.note)}</td>
                <td>${esc(i.channel || "—")}</td>
                <td class="num ${i.flow === "in" ? "pos" : i.flow === "out" ? "neg" : ""}">${fmtMoney(i.amt)}</td>
              </tr>`).join("")}
          </tbody>
        </table>` : `<p class="mm-meta">No active entries this day${boardFilter !== "all" ? " for this filter" : ""}.</p>`}
      ${showDeleted && detDel.length ? `
        <div class="cal-deleted-block">
          <div class="mm-label">Deleted (kept in history) — ${detDel.length}</div>
          <table class="ledger-table cal-day-table">
            <tbody>
              ${detDel.map(i => `
                <tr class="cal-row-deleted">
                  <td><span class="pill">${esc(i.board)}</span></td>
                  <td>${esc(i.what)}</td>
                  <td>${esc(i.note)}</td>
                  <td class="num">${fmtMoney(i.amt)}</td>
                  <td><span class="pill rose">deleted</span></td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>` : ""}
    </div>` : `
    <div class="section-box">
      <p class="mm-meta" style="margin:0">Click any day to see Main / Fine / Team entries for that date. Boards stay separate in the list.</p>
    </div>`}
  `;

  const go = delta => {
    const d = new Date(y, m - 1 + delta, 1);
    ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    picked = null;
    renderCalendar(container);
  };
  container.querySelector("#cal-prev").onclick = () => go(-1);
  container.querySelector("#cal-next").onclick = () => go(1);
  container.querySelector("#cal-today").onclick = () => {
    ym = todayStr().slice(0, 7);
    picked = todayStr();
    renderCalendar(container);
  };
  const jump = container.querySelector("#cal-jump");
  if (jump) {
    jump.onchange = () => {
      if (jump.value && /^\d{4}-\d{2}$/.test(jump.value)) {
        ym = jump.value;
        picked = null;
        renderCalendar(container);
      }
    };
  }
  container.querySelectorAll("[data-cf]").forEach(btn => {
    btn.onclick = () => {
      boardFilter = btn.dataset.cf;
      renderCalendar(container);
    };
  });
  const delChk = container.querySelector("#cal-show-del");
  if (delChk) {
    delChk.onchange = () => {
      showDeleted = delChk.checked;
      renderCalendar(container);
    };
  }
  container.querySelectorAll("[data-day]").forEach(c => {
    c.onclick = () => {
      picked = c.dataset.day;
      renderCalendar(container);
    };
  });
  const clearBtn = container.querySelector("#cal-clear-day");
  if (clearBtn) clearBtn.onclick = () => { picked = null; renderCalendar(container); };
}
