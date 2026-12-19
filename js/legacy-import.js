/**
 * One-click import of data from the OLD app (financial-accountability, storage key `fa_college_state_v5`).
 * Purely additive: nothing existing is changed or removed, every imported row carries `legacyId`, so pressing the
 * button twice never duplicates entries. Old rows that have no safe equivalent are listed in the result, not dropped silently.
 */
import { state, uid, commit } from "./store.js";
import { expectedPhysicalCash } from "./engine.js";

export const LEGACY_STORAGE_KEY = "fa_college_state_v5";

/** Reads the old app's saved data from this browser (works when both apps share one github.io address). */
export function readLegacyFromBrowser() {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

const num = v => Math.round((Number(v) || 0) * 100) / 100;
const iso = d => (d ? `${String(d).slice(0, 10)}T12:00:00.000Z` : new Date().toISOString());

/** Pure mapper: legacy state → { entries, pools, personal, verify, skipped }. */
export function mapLegacy(legacy) {
  const entries = [], pools = [], personal = [], skipped = [], verify = {};
  const base = (board, lid, o) => ({
    id: uid("TX"), board, date: o.date || new Date().toISOString().slice(0, 10), amount: num(o.amount), channel: "cash",
    note: o.note || "", createdAt: iso(o.date), updatedAt: iso(o.date), deletedAt: null, closedId: null, returns: [], versions: [],
    legacyId: lid, importedFromOld: true, ...o.extra
  });

  for (const board of ["main", "fine"]) {
    const s = legacy?.[board];
    if (!s) continue;
    if (num(s.openingBalance) > 0) {
      entries.push(base(board, `${board}-opening`, { date: undefined, amount: s.openingBalance, note: "Opening balance carried forward (old app)", extra: { type: "income", category: "Opening Balance", fundSource: "received" } }));
    }
    for (const c of s.collections || []) if (num(c.amount) > 0) entries.push(base(board, `${board}-col-${c.id}`, { ...c, extra: { type: "income", category: board === "fine" ? "General Fine" : "General Collection" } }));
    for (const h of s.handovers || []) if (num(h.amount) > 0) entries.push(base(board, `${board}-ho-${h.id}`, { ...h, extra: { type: "principal" } }));
    for (const x of s.expenses || []) if (num(x.amount) > 0) entries.push(base(board, `${board}-exp-${x.id}`, { ...x, extra: { type: "expense" } }));
    for (const a of s.advances || []) {
      if (num(a.given) <= 0) continue;
      const ret = Math.min(num(a.returned), num(a.given));
      entries.push(base(board, `${board}-adv-${a.id}`, {
        date: a.date, amount: a.given, note: `Advance to ${a.person || "someone"}`,
        extra: { type: "change", changeTarget: "hold", holder: a.person || "", settled: ret >= num(a.given),
          returns: ret > 0 ? [{ id: uid("RET"), amount: ret, kind: "back", channel: "cash", date: a.date, note: "Returned (old app)" }] : [] }
      }));
    }
    for (const l of s.changeLogs || []) {
      if (num(l.amount) <= 0) continue;
      if (l.direction === "i_owe") {
        entries.push(base(board, `${board}-chg-${l.id}`, {
          date: l.date, amount: l.amount, note: `${l.person || ""} ${l.note || ""}`.trim(),
          extra: { type: "change", changeTarget: "student", holder: l.person || "", settled: !!l.settled,
            returns: l.settled ? [{ id: uid("RET"), amount: num(l.amount), kind: "back", channel: "cash", date: l.date }] : [] }
        }));
      } else {
        skipped.push(`${board === "fine" ? "Fine" : "Main"} “they return to me” ${num(l.amount)} (${l.person || "?"}) — add it as Give Out / Advance if cash really left the drawer`);
      }
    }
    if (s.verify && s.verify.actual != null && (s.verify.lastChecked && !/not checked|fresh/i.test(s.verify.lastChecked) || num(s.verify.actual) > 0)) {
      const t = new Date(s.verify.lastChecked);
      verify[board] = { physical: num(s.verify.actual), at: isNaN(t) ? new Date().toISOString() : t.toISOString() };
    }
  }

  const temp = legacy?.temporary;
  if (temp) {
    if (num(temp.openingBalance) > 0) pools.push({ legacyId: "temp-opening", title: "Carried forward (old app)", purpose: "", date: undefined, received: temp.openingBalance, spent: 0, note: "Opening balance", done: false });
    for (const ev of temp.events || []) {
      if (num(ev.received) <= 0 && num(ev.returnedOrSpent) <= 0) continue;
      pools.push({ legacyId: `temp-${ev.id}`, title: ev.eventName || "Event", purpose: ev.note || "", date: ev.date, received: num(ev.received), spent: num(ev.returnedOrSpent), done: !!ev.done });
    }
  }
  for (const p of legacy?.personal?.entries || []) if (num(p.amount) > 0) personal.push({ legacyId: `personal-${p.id}`, date: p.date, amount: num(p.amount), note: p.note || "" });
  if ((legacy?.principalDirect || []).length) skipped.push(`${legacy.principalDirect.length} old “Principal Direct” row(s) — that feature was removed`);
  if ((legacy?.transfers || []).length) skipped.push(`${legacy.transfers.length} transfer(s) between old streams — use ⇄ Borrow / Payback for real money moved between Main, Fine and a team pool`);
  return { entries, pools, personal, verify, skipped };
}

/** Applies the mapping to the live state. Returns a short summary for the toast / dialog. */
export function importLegacy(legacy) {
  const m = mapLegacy(legacy);
  const have = new Set([...(state.entries || []), ...(state.holdingPools || []), ...(state.personalExpenses || [])].map(x => x.legacyId).filter(Boolean));
  let added = 0, dup = 0;
  for (const e of m.entries) { if (have.has(e.legacyId)) { dup++; continue; } state.entries.push(e); added++; }

  let poolsAdded = 0;
  for (const p of m.pools) {
    if (have.has(p.legacyId)) { dup++; continue; }
    const items = [];
    const day = p.date || new Date().toISOString().slice(0, 10);
    const item = (kind, amount, note) => ({ id: uid("HPI"), kind, amount, date: day, person: kind === "in" ? "Received" : "Submitted / spent", channel: "Hand Cash", note, createdAt: iso(day), deletedAt: null });
    if (p.received > 0) items.push(item("in", p.received, p.note || "Received (old app)"));
    if (p.spent > 0) items.push(item("out", p.spent, "Submitted / spent (old app)"));
    (state.holdingPools ||= []).unshift({ id: uid("POOL"), legacyId: p.legacyId, title: p.title, purpose: p.purpose, date: day, items, closedAt: p.done && p.received - p.spent <= 0 ? iso(day) : null, deletedAt: null, createdAt: iso(day), updatedAt: iso(day) });
    poolsAdded++;
  }
  let personalAdded = 0;
  for (const p of m.personal) {
    if (have.has(p.legacyId)) { dup++; continue; }
    (state.personalExpenses ||= []).unshift({ id: uid("PEXP"), legacyId: p.legacyId, kind: "expense", amount: p.amount, date: p.date, category: "Imported", channel: "cash", note: p.note, createdAt: iso(p.date), updatedAt: iso(p.date), deletedAt: null });
    personalAdded++;
  }

  // Keep the old physical count as a real count record (snapshot of what was expected at that moment).
  const counts = [];
  for (const [board, v] of Object.entries(m.verify)) {
    const cv = (state.cashVerifications[board] ||= { physical: null, checkedAt: null, note: "" });
    if (added === 0 || (cv.history || []).some(h => h.legacy)) continue;
    const expected = expectedPhysicalCash(board);
    cv.physical = v.physical; cv.checkedAt = v.at; cv.expectedAtCount = expected;
    (cv.history ||= []).unshift({ at: v.at, physical: v.physical, expected, diff: Math.round((v.physical - expected) * 100) / 100, legacy: true });
    counts.push(`${board}: counted ${v.physical}, expected ${expected}`);
  }

  commit("Imported data from old app", `${added} entries, ${poolsAdded} team pools, ${personalAdded} personal rows`, "main", {});
  return { added, duplicates: dup, poolsAdded, personalAdded, counts, skipped: m.skipped };
}
