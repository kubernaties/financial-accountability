/**
 * Month calendar (from the old app, now covering any month): every day shows what came in, went out, was handed over,
 * given out or held for a team. Click a day for its entries. Read-only — it never changes data.
 */
import { state, escapeHtml, todayStr } from "../store.js";
import { fmtMoney } from "../engine.js";

const esc = escapeHtml;
let ym = todayStr().slice(0, 7);
let picked = null;

function dayItems(ds) {
  const out = [];
  for (const e of state.entries) {
    if (e.deletedAt || e.date !== ds) continue;
    const a = Number(e.amount) || 0, fine = e.board === "fine", tag = fine ? "Fine" : "Main";
    const t = { income: [fine ? "p-fine" : "p-in", `${fine ? "F" : ""}+${a}`, `${tag} collection`], expense: ["p-exp", `−${a}`, `${tag} expense`], principal: ["p-out", `→${a}`, `${tag} handed over`], change: ["p-hold", `Out ${a}`, `${tag} given out / change`], held: ["p-hold", `Out ${a}`, `${tag} held`], transfer: [null], custom: [null] }[e.type];
    if (t && t[0]) out.push({ cls: t[0], label: t[1], what: t[2], note: e.note || e.holder || "", amt: a });
  }
  for (const p of state.holdingPools || []) {
    if (p.deletedAt) continue;
    for (const i of p.items || []) {
      if (i.deletedAt || i.date !== ds) continue;
      out.push({ cls: "p-temp", label: `T${i.kind === "out" ? "−" : "+"}${i.amount}`, what: `Team: ${p.title}`, note: i.person || i.note || "", amt: Number(i.amount) || 0 });
    }
  }
  return out;
}

export function renderCalendar(container) {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const title = first.toLocaleString("en-US", { month: "long", year: "numeric" });
  let cells = "";
  for (let i = 0; i < first.getDay(); i++) cells += `<div class="cal-day empty"></div>`;
  for (let d = 1; d <= days; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`;
    const items = dayItems(ds);
    cells += `<div class="cal-day ${ds === todayStr() ? "today" : ""} ${ds === picked ? "picked" : ""}" data-day="${ds}"><div class="cal-num">${d}</div>${items.slice(0, 3).map(i => `<span class="cal-pill ${i.cls}">${esc(i.label)}</span>`).join("")}${items.length > 3 ? `<span class="cal-more">+${items.length - 3}</span>` : ""}</div>`;
  }
  const det = picked ? dayItems(picked) : [];
  container.innerHTML = `
    <div class="section-box">
      <div class="section-head"><h3 class="section-title">📅 ${esc(title)}</h3>
        <div style="display:flex;gap:6px"><button class="btn sm" id="cal-prev">‹</button><button class="btn sm" id="cal-today">Today</button><button class="btn sm" id="cal-next">›</button></div></div>
      <div class="cal-grid">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(h => `<div class="cal-head">${h}</div>`).join("")}${cells}</div>
    </div>
    ${picked ? `<div class="section-box"><div class="section-head"><h3 class="section-title">${esc(picked)}</h3></div>${det.length ? `<table class="ledger-table"><tbody>${det.map(i => `<tr><td>${esc(i.what)}</td><td>${esc(i.note)}</td><td class="num">${fmtMoney(i.amt)}</td></tr>`).join("")}</tbody></table>` : `<p class="mm-meta">No entries this day.</p>`}</div>` : ""}`;
  const go = delta => { const d = new Date(y, m - 1 + delta, 1); ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; picked = null; renderCalendar(container); };
  container.querySelector("#cal-prev").onclick = () => go(-1);
  container.querySelector("#cal-next").onclick = () => go(1);
  container.querySelector("#cal-today").onclick = () => { ym = todayStr().slice(0, 7); picked = todayStr(); renderCalendar(container); };
  container.querySelectorAll("[data-day]").forEach(c => { c.onclick = () => { picked = c.dataset.day; renderCalendar(container); }; });
}
