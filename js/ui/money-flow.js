/**
 * Visual Money Flow & Accountability Map — board-aware renderer.
 * The ACTIVE board sits in the middle (Fine board → Fine in the centre, Main board → Main in the centre)
 * and every place where money is missing is drawn as its own red box.
 * DYNAMIC: a box is drawn only when its amount is not zero — nothing is shown just to fill space.
 * Presentational only: receives already-computed numbers, never mutates state.
 */
import { escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";

const esc = escapeHtml;

const COLORS = {
  orange: { stroke: "#f59e0b", fill: "rgba(245,158,11,0.15)", t1: "#fbbf24", t2: "#fcd34d" },
  purple: { stroke: "#a855f7", fill: "rgba(168,85,247,0.15)", t1: "#c084fc", t2: "#d8b4fe" },
  sky:    { stroke: "#38bdf8", fill: "rgba(56,189,248,0.18)", t1: "#7dd3fc", t2: "#bae6fd" },
  green:  { stroke: "#10b981", fill: "rgba(16,185,129,0.12)", t1: "#6ee7b7", t2: "#a7f3d0" },
  rose:   { stroke: "#f43f5e", fill: "rgba(244,63,94,0.12)",  t1: "#fb7185", t2: "#fda4af" },
  amber:  { stroke: "#fbbf24", fill: "rgba(251,191,36,0.12)", t1: "#fcd34d", t2: "#fde68a" },
  red:    { stroke: "#ef4444", fill: "rgba(239,68,68,0.20)",  t1: "#fca5a5", t2: "#fecaca" },
  grey:   { stroke: "#94a3b8", fill: "rgba(148,163,184,0.10)", t1: "#cbd5e1", t2: "#e2e8f0" }
};

/** Generic centre-and-sides SVG. left/right = [{label,value,color,dashed,arrow,arrowLabel,sub}] */
function buildSvg({ centerTitle, centerValue, centerSub, centerColor, left, right }) {
  const pitch = 60, nodeH = 48;
  const h = Math.max(280, 24 + right.length * pitch);
  const cy = h / 2;
  const cBox = { x: 320, y: cy - 40, w: 180, h: 80 };
  const cc = COLORS[centerColor];

  const used = new Set([centerColor]);
  [...left, ...right].forEach(n => used.add(n.color));
  const markers = [...used].map(k => `<marker id="mf-a-${k}" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="${COLORS[k].stroke}"/></marker>`).join("");

  const node = (n, x, y, w) => {
    const c = COLORS[n.color];
    const dash = n.dashed ? ' stroke-dasharray="6 3"' : "";
    const sw = n.color === "red" ? 2 : 1.5;
    const cx = x + w / 2;
    const subLine = n.sub ? `<text x="${cx}" y="${y + 43}" text-anchor="middle" fill="${c.t2}" font-size="9" opacity="0.85">${esc(n.sub)}</text>` : "";
    return `
      <rect x="${x}" y="${y}" width="${w}" height="${nodeH}" rx="10" fill="${c.fill}" stroke="${c.stroke}" stroke-width="${sw}"${dash}/>
      <text x="${cx}" y="${y + 19}" text-anchor="middle" fill="${c.t1}" font-size="12" font-weight="700">${esc(n.label)}</text>
      <text x="${cx}" y="${y + (n.sub ? 33 : 36)}" text-anchor="middle" fill="${c.t2}" font-size="${n.plain ? 11 : 12}">${esc(n.value)}</text>
      ${subLine}`;
  };

  // Left nodes (sources)
  let leftSvg = "";
  left.forEach((n, i) => {
    const y = (h * (i + 1)) / (left.length + 1) - nodeH / 2;
    leftSvg += node(n, 20, y, 150);
    if (n.arrow) {
      const c = COLORS[n.color];
      const endY = cBox.y + 14 + (left.length === 1 ? 26 : (i * 52) / (left.length - 1));
      const sy = y + nodeH / 2;
      leftSvg += `<path d="M170 ${sy} C240 ${sy}, 280 ${endY}, 320 ${endY}" fill="none" stroke="${c.stroke}" stroke-width="2.5" marker-end="url(#mf-a-${n.color})"/>`;
      if (n.arrowLabel) leftSvg += `<text x="240" y="${sy + (sy < cy ? -8 : 16)}" text-anchor="middle" fill="${c.t1}" font-size="11" font-weight="700">${esc(n.arrowLabel)}</text>`;
    }
  });

  // Right nodes (where money goes / where it is missing)
  let rightSvg = "";
  right.forEach((n, i) => {
    const y = 12 + i * pitch;
    rightSvg += node(n, 680, y, 220);
    const c = COLORS[n.color];
    const sy = cBox.y + 8 + ((i + 0.5) * (cBox.h - 16)) / right.length;
    const ey = y + nodeH / 2;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : "";
    rightSvg += `<path d="M500 ${sy} C590 ${sy}, 620 ${ey}, 680 ${ey}" fill="none" stroke="${c.stroke}" stroke-width="2"${dash} marker-end="url(#mf-a-${n.color})"/>`;
  });

  return `
    <svg viewBox="0 0 920 ${h}" class="money-flow-svg" aria-label="Money flow diagram">
      <defs>${markers}</defs>
      ${leftSvg}
      <rect x="${cBox.x}" y="${cBox.y}" width="${cBox.w}" height="${cBox.h}" rx="14" fill="${cc.fill}" stroke="${cc.stroke}" stroke-width="2.5"/>
      <text x="${cBox.x + 90}" y="${cBox.y + 30}" text-anchor="middle" fill="${cc.t1}" font-size="15" font-weight="800">${esc(centerTitle)}</text>
      <text x="${cBox.x + 90}" y="${cBox.y + 53}" text-anchor="middle" fill="${cc.t2}" font-size="13">${esc(centerValue)}</text>
      ${centerSub ? `<text x="${cBox.x + 90}" y="${cBox.y + 69}" text-anchor="middle" fill="${cc.t2}" font-size="10" opacity="0.85">${esc(centerSub)}</text>` : ""}
      ${rightSvg}
    </svg>`;
}

/** Plain-language "where is the money" lines under the diagram. */
function summaryHtml(lines) {
  return `<ul class="mf-lines">${lines.map(l => `<li class="mf-${l.tone}">${l.html}</li>`).join("")}</ul>`;
}

const pos = n => (Number(n) || 0) > 0.004;

/** Cash-position rows across all pools, side by side (never netted together). Zero rows are not shown. */
function overviewHtml({ mainV, fineV, teamVs, byBoard }) {
  const rows = [];
  const add = (label, amount, tone, sub) => { if (pos(amount)) rows.push(`<div class="mf-ov-row ${tone}"><span>${esc(label)}${sub ? `<small> ${esc(sub)}</small>` : ""}</span><strong>${fmtMoney(amount)}</strong></div>`); };
  const left = [];
  add("Main cash with me", mainV.expected, "ok");
  add("Fine cash with me", fineV.expected, "ok");
  for (const t of teamVs) add(`${t.name} (team) cash`, t.v.expected, "ok");
  add("Principal owes me (Main)", byBoard.main.currentSirOwesMe, "info");
  add("Principal owes me (Fine)", byBoard.fine.currentSirOwesMe, "info");
  const miss = [];
  const m = (label, v) => { if (v.status === "short") miss.push([label, Math.abs(v.diff)]); };
  m("Missing from Main", mainV); m("Missing from Fine", fineV);
  for (const t of teamVs) m(`Missing from ${t.name} (team)`, t.v);
  const unf = (byBoard.main.unfundedTotal || 0) + (byBoard.fine.unfundedTotal || 0);
  for (const [l, a] of miss) add(l, a, "bad");
  add("Spent with no known source (other / own pocket?)", unf, "warn");
  if (!rows.length) return "";
  return `<div class="mf-overview"><div class="mm-label">Where everything stands — each pool separate</div>${rows.join("")}</div>`;
}

/**
 * @param {object} p { board, metrics, recon, mainV, fineV, unpaidBorrows, caseSummary, teamVs, byBoard }
 * @returns {string} HTML for the whole section box
 */
export function buildMoneyFlowHtml({ board, metrics: m, recon, mainV, fineV, unpaidBorrows, caseSummary, teamVs = [], byBoard }) {
  const isFine = board === "fine";
  const nm = isFine ? "Fine" : "Main";
  const v = isFine ? fineV : mainV;
  const own = m.ownMoneyIn || 0, recvd = m.receivedOtherIn || 0, unfunded = m.unfundedTotal || 0;
  const fineLent = unpaidBorrows.filter(b => b.source === "fine").reduce((s, b) => s + b.amount, 0);
  const lentOut = unpaidBorrows.filter(b => b.source === board).reduce((s, b) => s + b.amount, 0);
  const borrowedFine = !isFine ? fineLent : 0;
  const borrowedTeam = !isFine ? unpaidBorrows.filter(b => b.source !== "fine").reduce((s, b) => s + b.amount, 0) : 0;
  const short = v.status === "short" ? Math.abs(v.diff) : 0;
  const gap = recon && recon.status === "shortage" ? Math.abs(recon.gap) : 0;

  // Fine board is intentionally simple: collection in → still Fine's money (drawer or lent to Main)
  const left = isFine ? [
    { color: "orange", label: "Fine Collection (total)", value: fmtMoney(m.collection), arrow: true, ok: m.collection },
    { color: "green", label: "Own Pocket Added", value: fmtMoney(own), arrow: true, ok: own },
    { color: "purple", label: "Other Source In", value: fmtMoney(recvd), arrow: true, ok: recvd }
  ].filter(n => pos(n.ok)) : [
    { color: "sky", label: "Collected", value: fmtMoney(m.collection - own - recvd), arrow: true, ok: m.collection - own - recvd },
    { color: "green", label: "Own Pocket Added", value: fmtMoney(own), arrow: true, ok: own },
    { color: "purple", label: "Other Source In", value: fmtMoney(recvd), arrow: true, ok: recvd },
    { color: "orange", label: "Borrowed from Fine", value: fmtMoney(borrowedFine), arrow: true, ok: borrowedFine },
    { color: "purple", label: "Borrowed from Team", value: fmtMoney(borrowedTeam), arrow: true, ok: borrowedTeam }
  ].filter(n => pos(n.ok));

  const topCat = (() => { const rows = Object.entries(m.expenseCats || {}).sort((a, b) => b[1] - a[1]); return rows[0] ? `mostly ${rows[0][0]}` : ""; })();
  const right = isFine ? [
    { color: "orange", label: "Still in Fine drawer", value: fmtMoney(v.expected), sub: v.physical == null ? "count cash to match" : "expected now", ok: v.expected || 1 },
    { color: "sky", label: "→ Main expense (loan)", value: fmtMoney(fineLent), sub: "still Fine’s money until Main repays", ok: fineLent },
    { color: "sky", label: "Handed Over", value: fmtMoney(m.handedOverTotal), ok: m.handedOverTotal },
    { color: "amber", label: "Given Out (not with me)", value: fmtMoney(m.stillToGetBack), sub: "until returned", ok: m.stillToGetBack },
    { color: "rose", label: "Fine-board expense only", value: fmtMoney(m.expenses), sub: "rare — prefer Main expense + loan", ok: m.expenses },
    { color: "red", label: "⚠️ CASH MISSING", value: "−" + fmtMoney(short), sub: "counted less than expected", dashed: true, ok: short },
    { color: "sky", label: "Extra cash", value: "+" + fmtMoney(v.diff || 0), sub: "more than expected", dashed: true, ok: v.status === "surplus" ? v.diff : 0 },
    { color: "grey", label: "Count Fine cash", value: "not counted yet", plain: true, dashed: true, ok: v.status === "unchecked" && (m.txCount > 0 || fineLent > 0) ? 1 : 0 }
  ].filter(n => pos(n.ok)) : [
    { color: "rose", label: "Spent (Expenses)", value: fmtMoney(m.expenses), sub: topCat, ok: m.expenses },
    { color: "sky", label: "Handed Over", value: fmtMoney(m.handedOverTotal), ok: m.handedOverTotal },
    { color: "amber", label: "Given Out (not with me)", value: fmtMoney(m.stillToGetBack), sub: "counts like spent until returned", ok: m.stillToGetBack },
    { color: "amber", label: "Change to Give Back", value: fmtMoney((m.pendingStudent || 0) + (m.pendingPrincipal || 0)), ok: (m.pendingStudent || 0) + (m.pendingPrincipal || 0) },
    { color: "green", label: "Principal Owes Me", value: fmtMoney(m.currentSirOwesMe), ok: m.currentSirOwesMe },
    { color: "orange", label: "Lent to others (unpaid)", value: fmtMoney(lentOut), dashed: true, ok: lentOut },
    { color: "red", label: "⚠️ CASH MISSING", value: "−" + fmtMoney(short), sub: "counted less than expected", dashed: true, ok: short },
    { color: "red", label: "⚠️ LEDGER GAP", value: "−" + fmtMoney(gap), sub: "check missing voucher/entry", dashed: true, ok: gap },
    { color: "red", label: "No Known Source", value: fmtMoney(unfunded), sub: "spent without recorded money", dashed: true, ok: unfunded },
    { color: "sky", label: "Extra cash", value: "+" + fmtMoney(v.diff || 0), sub: "more than expected", dashed: true, ok: v.status === "surplus" ? v.diff : 0 },
    { color: "grey", label: `Count ${nm} cash`, value: "not counted yet", plain: true, dashed: true, ok: v.status === "unchecked" && (m.txCount > 0) ? 1 : 0 }
  ].filter(n => pos(n.ok));

  const lines = [];
  if (short > 0) lines.push({ tone: "bad", html: `Physical ${nm} cash is <strong>${fmtMoney(short)} short</strong> (expected ${fmtMoney(v.expectedAtCount ?? v.expected)} when counted, counted ${fmtMoney(v.physical)}).` });
  if (gap > 0) lines.push({ tone: "bad", html: `${nm} ledger vs cash/bKash/bank has a <strong>${fmtMoney(gap)} gap</strong> — a voucher or entry is probably missing.` });
  if (unfunded > 0) lines.push({ tone: "bad", html: `<strong>${fmtMoney(unfunded)}</strong> was spent or handed over with <strong>no recorded money source</strong> — find where it came from (Ledger → “Source found”).` });
  if (own > 0 || recvd > 0) lines.push({ tone: "warn", html: `${fmtMoney(own + recvd)} here did not come from collections (own pocket ${fmtMoney(own)}, other sources ${fmtMoney(recvd)}). Keep proof of it.` });
  if (isFine && fineLent > 0) {
    const parts = unpaidBorrows.filter(b => b.source === "fine").map(b => {
      const exp = b.linkedExpenseId ? null : null;
      return `${fmtMoney(b.amount)}${b.purpose ? " · " + esc(b.purpose) : ""}`;
    });
    lines.push({
      tone: "ok",
      html: `<strong>${fmtMoney(fineLent)}</strong> of Fine cash → <strong>Main expense (loan)</strong>. Still Fine’s money until Main repays. Relation: Fine collection stays Fine; the spend is recorded on Main.${parts.length ? "<br>" + parts.map(p => "→ " + p).join("<br>") : ""}`
    });
  } else if (lentOut > 0) {
    lines.push({ tone: "warn", html: `${fmtMoney(lentOut)} of ${nm} cash is with others (unpaid) — not missing, but not in the drawer.` });
  }
  if (!isFine && (m.stillToGetBack || 0) > 0) {
    lines.push({
      tone: "ok",
      html: `<strong>${fmtMoney(m.stillToGetBack)}</strong> is given out and <strong>not with you</strong> — it already reduces “Left with me now”, same idea as an expense, until you settle (money back or spent on the work). Out of my hand total (expenses + advances still out): <strong>${fmtMoney(m.outOfMyHand || (m.expenses + m.stillToGetBack))}</strong>.`
    });
  }
  if (isFine) {
    lines.push({
      tone: "ok",
      html: `Fine board is simple: <strong>collection total</strong> vs <strong>what you still have</strong> (drawer + money lent to Main). Main expenses paid with Fine cash show as arrows here — not as Fine spending away your Fine total.`
    });
  }
  if (v.stale) lines.push({ tone: "warn", html: `Entries moved <strong>${fmtMoney(v.movedSince)}</strong> since the last count — recount for a fresh check.` });
  if (isFine && caseSummary && caseSummary.outstanding > 0) lines.push({ tone: "warn", html: `${caseSummary.unpaidCount} fine case(s) still unpaid: <strong>${fmtMoney(caseSummary.outstanding)}</strong> not yet collected (see ⚖ Fine Cases).` });
  if (!lines.length && v.status === "matched") lines.push({ tone: "ok", html: `Every taka of ${nm} money is accounted for.` });

  const ov = overviewHtml({ mainV, fineV, teamVs, byBoard: byBoard || { main: m, fine: m } });
  if (!left.length && !right.length && !ov) {
    return `<div class="section-box money-flow-box"><div class="section-head"><h3 class="section-title">Visual Money Flow &amp; Accountability Map</h3></div><p class="mm-meta">Nothing to draw yet — the map fills in as you record money.</p></div>`;
  }
  const svg = (left.length || right.length) ? buildSvg({
    centerTitle: nm.toUpperCase() + (isFine ? " CASH" : " INCOME"),
    centerValue: fmtMoney(v.expected),
    centerSub: v.physical == null ? "not counted yet" : "Counted " + fmtMoney(v.physical),
    centerColor: isFine ? "orange" : "sky", left, right
  }) : "";
  return `
    <div class="section-box money-flow-box money-flow-${board}">
      <div class="section-head">
        <h3 class="section-title">Visual Money Flow &amp; Accountability Map</h3>
        <span style="font-size:0.76rem;color:var(--text-soft)">${nm} Board · only non-zero boxes are drawn</span>
      </div>
      ${svg ? `<div class="money-flow-stage">${svg}</div>` : ""}
      ${lines.length ? summaryHtml(lines) : ""}
      ${ov}
    </div>`;
}
