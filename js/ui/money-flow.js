/**
 * Visual Money Flow & Accountability Map — board-aware renderer.
 * The ACTIVE board sits in the middle (Fine board → Fine in the centre, Main board → Main in the centre)
 * and every place where money is missing is drawn as its own red box.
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

/** Rows for "where is the money missing" — shared by Main and Fine. */
function missingNodes(verify, recon, label) {
  const nodes = [];
  const short = verify.status === "short" ? Math.abs(verify.diff) : 0;
  const gap = recon && recon.status === "shortage" ? Math.abs(recon.gap) : 0;
  if (short > 0) {
    nodes.push({ color: "red", dashed: true, label: "⚠️ CASH MISSING", value: "−" + fmtMoney(short), sub: "counted less than expected" });
  }
  if (gap > 0) {
    nodes.push({ color: "red", dashed: true, label: "⚠️ LEDGER GAP", value: "−" + fmtMoney(gap), sub: "check missing voucher/entry" });
  }
  if (!nodes.length) {
    if (verify.status === "unchecked") {
      nodes.push({ color: "grey", dashed: true, label: "Count " + label + " cash", value: "not verified yet", plain: true });
    } else if (verify.status === "surplus") {
      nodes.push({ color: "sky", dashed: true, label: "Extra cash", value: "+" + fmtMoney(verify.diff), sub: "more than expected" });
    } else {
      nodes.push({ color: "green", dashed: true, label: "Nothing missing ✓", value: "cash matches", plain: true });
    }
  }
  return { nodes, short, gap };
}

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

/**
 * @param {object} p { board, metrics, recon, mainV, fineV, tempV, unpaidBorrows }
 * @returns {string} HTML for the whole section box
 */
export function buildMoneyFlowHtml({ board, metrics, recon, mainV, fineV, tempV, unpaidBorrows, caseSummary }) {
  const lentFine = unpaidBorrows.filter(b => b.source === "fine").reduce((s, b) => s + b.amount, 0);
  const lentTemp = unpaidBorrows.filter(b => b.source !== "fine").reduce((s, b) => s + b.amount, 0);
  let svg, title, lines;
  // Money that came from somewhere other than normal collections is drawn as its own source — never hidden inside "collected".
  const own = metrics.ownMoneyIn || 0, recvd = metrics.receivedOtherIn || 0, unfunded = metrics.unfundedTotal || 0;
  const extraSources = [];
  if (own > 0) extraSources.push({ color: "green", label: "Own Pocket Added", value: fmtMoney(own), arrow: true });
  if (recvd > 0) extraSources.push({ color: "purple", label: "Other Source In", value: fmtMoney(recvd), arrow: true });
  const sourceLines = () => {
    const out = [];
    if (unfunded > 0) out.push({ tone: "bad", html: `<strong>${fmtMoney(unfunded)}</strong> was spent or handed over with <strong>no recorded money source</strong> — find where it came from (Ledger → “Source found”).` });
    if (own > 0 || recvd > 0) out.push({ tone: "warn", html: `${fmtMoney(own + recvd)} here did not come from collections (own pocket ${fmtMoney(own)}, other sources ${fmtMoney(recvd)}). Keep proof of it.` });
    return out;
  };
  const staleLine = v => v.stale ? [{ tone: "warn", html: `Entries moved <strong>${fmtMoney(v.movedSince)}</strong> since the last count — the count result still holds for that moment; recount for a fresh check.` }] : [];

  if (board === "fine") {
    title = "Fine Board — Money Flow & Where Money Is Missing";
    const miss = missingNodes(fineV, recon, "Fine");
    const right = [
      { color: "rose", label: "Spent (Expenses)", value: fmtMoney(metrics.expenses) },
      { color: "green", label: "Given to Principal", value: fmtMoney(metrics.handedOverTotal) },
      { color: "amber", label: "Still To Give Principal", value: fmtMoney(metrics.stillToGivePrincipal) }
    ];
    if (metrics.stillToGetBack > 0) right.push({ color: "green", label: "Who Owes Me", value: fmtMoney(metrics.stillToGetBack) });
    const heldChange = (metrics.pendingStudent || 0) + (metrics.pendingPrincipal || 0);
    if (heldChange > 0) right.push({ color: "amber", label: "Change To Give Back", value: fmtMoney(heldChange) });
    if (lentFine > 0) right.push({ color: "orange", label: "Lent to Main (unpaid)", value: fmtMoney(lentFine), dashed: true });
    right.push(...miss.nodes);

    svg = buildSvg({
      centerTitle: "FINE CASH",
      centerValue: "Expected " + fmtMoney(fineV.expected),
      centerSub: fineV.physical == null ? "not counted yet" : "Counted " + fmtMoney(fineV.physical),
      centerColor: "orange",
      left: [{ color: "orange", label: "Fines Collected", value: fmtMoney(metrics.collection - own - recvd), arrow: true }, ...extraSources],
      right
    });

    lines = [];
    if (miss.short > 0) lines.push({ tone: "bad", html: `Physical Fine cash is <strong>${fmtMoney(miss.short)} short</strong> (expected ${fmtMoney(fineV.expectedAtCount ?? fineV.expected)} at the time of counting, counted ${fmtMoney(fineV.physical)}).` });
    if (miss.gap > 0) lines.push({ tone: "bad", html: `Fine ledger vs bKash/bank/cash channels has a <strong>${fmtMoney(miss.gap)} gap</strong> — a voucher or entry is probably missing.` });
    if (lentFine > 0) lines.push({ tone: "warn", html: `${fmtMoney(lentFine)} of Fine cash is with Main (unpaid) — not missing, but not in the Fine drawer.` });
    lines.push(...sourceLines(), ...staleLine(fineV));
    if (caseSummary && caseSummary.outstanding > 0) lines.push({ tone: "warn", html: `${caseSummary.unpaidCount} fine case(s) still unpaid: <strong>${fmtMoney(caseSummary.outstanding)}</strong> not yet collected (see ⚖ Fine Cases).` });
    if (!lines.length) lines.push(fineV.status === "unchecked"
      ? { tone: "warn", html: "Count the physical Fine cash below to check whether any money is missing." }
      : { tone: "ok", html: "Every taka of Fine money is accounted for." });
  } else {
    title = "Main Board — Money Flow & Where Money Is Missing";
    const miss = missingNodes(mainV, recon, "Main");
    const right = [
      { color: "green", label: "Who Owes Me", value: fmtMoney(metrics.stillToGetBack || 0) },
      { color: "rose", label: "Who I Owe / Principal", value: fmtMoney(metrics.stillToGivePrincipal || 0) },
      { color: "amber", label: "Student Change Back", value: fmtMoney(metrics.pendingStudent || 0) },
      ...miss.nodes
    ];
    svg = buildSvg({
      centerTitle: "MAIN INCOME",
      centerValue: fmtMoney(mainV.expected),
      centerSub: mainV.physical == null ? "not counted yet" : "Counted " + fmtMoney(mainV.physical),
      centerColor: "sky",
      left: [
        { color: "orange", label: "Fine Cash", value: fmtMoney(fineV.expected), arrow: lentFine > 0, arrowLabel: "borrow " + fmtMoney(lentFine) },
        { color: "purple", label: "Temporary", value: fmtMoney(tempV.expected), arrow: lentTemp > 0, arrowLabel: "borrow " + fmtMoney(lentTemp) },
        ...extraSources
      ],
      right
    });

    lines = [];
    if (miss.short > 0) lines.push({ tone: "bad", html: `Physical Main cash is <strong>${fmtMoney(miss.short)} short</strong>.` });
    if (miss.gap > 0) lines.push({ tone: "bad", html: `Main ledger vs channels has a <strong>${fmtMoney(miss.gap)} gap</strong>.` });
    lines.push(...sourceLines(), ...staleLine(mainV));
    if (!lines.length) lines.push(mainV.status === "unchecked"
      ? { tone: "warn", html: "Count the physical Main cash below to check whether any money is missing." }
      : { tone: "ok", html: "Every taka of Main money is accounted for." });
  }

  return `
    <div class="section-box money-flow-box money-flow-${board}">
      <div class="section-head">
        <h3 class="section-title">Visual Money Flow &amp; Accountability Map</h3>
        <span style="font-size:0.76rem;color:var(--text-soft)">${esc(title)}</span>
      </div>
      <div class="money-flow-stage">${svg}</div>
      ${summaryHtml(lines)}
    </div>`;
}
