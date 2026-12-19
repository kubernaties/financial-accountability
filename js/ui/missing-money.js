/**
 * "Where is the missing money?" panel — presentational only (numbers come from engine.computeMissingMoneyTrace).
 * When everything matches it is one calm line; when cash is short it narrows the search instead of just saying "missing".
 */
import { escapeHtml } from "../store.js";
import { fmtMoney } from "../engine.js";

const esc = escapeHtml;
const row = (x, why) => `
  <div class="mm-row">
    <div><strong>${esc(x.label)}</strong> <span class="mm-meta">${esc(x.date)}${x.note ? " · " + esc(x.note) : ""}${why ? ` · <em>${esc(why)}</em>` : ""}</span></div>
    <strong class="mm-amt ${x.signed < 0 ? "out" : "in"}">${x.signed < 0 ? "−" : "+"}${fmtMoney(x.amount)}</strong>
  </div>`;

export function buildMissingMoneyHtml(t) {
  const name = t.board === "fine" ? "Fine" : "Main";
  if (t.status === "unchecked") {
    return `<div class="mm-box mm-neutral"><strong>🔎 ${name} cash not counted yet.</strong> <span>${esc(t.verdict)}</span></div>`;
  }
  if (t.status === "matched" && !t.gap) {
    return `<div class="mm-box mm-ok"><strong>✔ Nothing missing in ${name}.</strong> <span>Counted ${fmtMoney(t.counted)} = expected.</span></div>`;
  }
  const tone = t.missing > 0 ? "mm-bad" : t.status === "surplus" ? "mm-info" : "mm-bad";
  const headline = t.missing > 0 ? `${fmtMoney(t.missing)} short in ${name} cash` : t.gap > 0 ? `${fmtMoney(t.gap)} channel gap in ${name}` : `${fmtMoney(t.counted - t.expected)} extra in ${name} cash`;
  const hits = [
    ...t.exact.map(x => row(x, "same amount as the shortage")),
    ...t.doubled.map(x => row(x, "twice this = shortage → maybe entered as in/out the wrong way")),
    ...t.swapped.map(x => row(x, "swapping two digits gives the shortage")),
    ...t.pairs.map(p => `<div class="mm-pair">${p.map(x => row(x)).join("")}<div class="mm-meta">these two add up to exactly ${fmtMoney(t.missing)}</div></div>`)
  ];
  const w = t.window;

  // Fine-specific: missing cash is often money took for expense / loan to Main — surface that first
  const fineLoanHint = (t.board === "fine" && t.missing > 0)
    ? `<div class="mm-block" style="border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);border-radius:10px;padding:10px;margin-bottom:10px">
        <div class="mm-label" style="color:#fbbf24">Fine cash short — check money took for expense first</div>
        <p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-soft)">
          Fine has <strong>no own expenses</strong>. If Fine cash was took for expense, record it with
          <strong>＋ Fine money took for expense / Main took</strong>. That creates a loan: Fine still owns the money until returned.
          Physical Fine stays completely separate from Main. Open took amounts appear under “Fine money took for expense”.
        </p>
      </div>`
    : "";

  return `
  <section class="mm-box ${tone}">
    <div class="mm-head"><h3>🔎 ${esc(headline)}</h3>${w ? `<span class="mm-pill">${w.suspects} to check · ${w.cleared} cleared</span>` : ""}</div>
    <p class="mm-verdict">${esc(t.verdict)}</p>
    ${fineLoanHint}
    ${hits.length ? `<div class="mm-block"><div class="mm-label">Re-check these first</div>${hits.join("")}</div>` : (t.missing > 0 ? `<p class="mm-meta">No single entry matches the amount — look through the list below, newest cash movements first.</p>` : "")}
    ${t.hints.map(h => `<p class="mm-hint ${esc(h.tone)}">${esc(h.text)}</p>`).join("")}
    ${t.suspects.length ? `<details class="mm-block"><summary>All ${t.suspects.length} cash movement${t.suspects.length === 1 ? "" : "s"} that could explain it</summary>${t.suspects.slice(0, 25).map(x => row(x)).join("")}${t.suspects.length > 25 ? `<p class="mm-meta">+${t.suspects.length - 25} smaller ones — see the Ledger.</p>` : ""}</details>` : ""}
    ${t.notMissing.length ? `<div class="mm-block"><div class="mm-label">Not missing — money that exists elsewhere</div>${t.notMissing.map(n => `<div class="mm-row"><span>${esc(n.label)}</span><strong>${fmtMoney(n.amount)}</strong></div>`).join("")}</div>` : ""}
  </section>`;
}
