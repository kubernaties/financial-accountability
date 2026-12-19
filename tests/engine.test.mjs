/**
 * Plain Node tests (run: node --test tests/). They protect the promises this app makes to its owner:
 * a count is never turned into a false shortage, money sources are visible, and Fine cases add up.
 */
import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
globalThis.document = { addEventListener() {}, getElementById() { return null; }, hidden: false };
globalThis.window = { addEventListener() {}, dispatchEvent() {} };

const { state } = await import("../js/store.js");
const E = await import("../js/engine.js");

const entry = (o) => ({ id: "T" + Math.random(), board: "fine", type: "income", amount: 0, date: "2026-12-01", channel: "cash", deletedAt: null, closedId: null, returns: [], versions: [], ...o });

test("a count stays true after later entries (no false shortage)", () => {
  state.entries = [entry({ amount: 3000 })];
  const exp = E.expectedPhysicalCash("fine");
  state.cashVerifications.fine = { physical: 2700, checkedAt: "x", expectedAtCount: exp, history: [] };
  const before = E.cashVerifyStatus("fine");
  assert.equal(before.status, "short"); assert.equal(before.diff, -300);
  state.entries.unshift(entry({ type: "expense", amount: 300 }));
  const after = E.cashVerifyStatus("fine");
  assert.equal(after.diff, -300); assert.equal(after.stale, true);
});

test("own-pocket funding and unfunded spending are tracked separately", () => {
  state.entries = [entry({ amount: 500, fundSource: "own" }), entry({ type: "expense", amount: 700, unfunded: true })];
  const m = E.computeBoardMetrics("fine");
  assert.equal(m.ownMoneyIn, 500); assert.equal(m.unfundedTotal, 700); assert.equal(m.cashInHand, -200);
});

test("fine case balance comes from linked collection entries; waived has nothing left", () => {
  const c = { id: "FC1", due: 200, waivedAt: null, deletedAt: null };
  state.fineCases = [c];
  state.entries = [entry({ amount: 50, caseId: "FC1" }), entry({ amount: 70, caseId: "FC1" })];
  assert.deepEqual(E.fineCaseStatus(c), { paid: 120, due: 200, balance: 80, status: "partial", outstanding: 80 });
  c.waivedAt = "2026-12-02";
  assert.equal(E.fineCaseStatus(c).outstanding, 0);
});

// ---- Missing-money narrowing & old-app import ----
const LI = await import("../js/legacy-import.js");
const SEED = (await import("../js/legacy-seed.js")).LEGACY_SEED;

const resetState = () => {
  state.entries = []; state.holdingPools = []; state.personalExpenses = []; state.crossPoolBorrows = []; state.fineCases = [];
  state.cashVerifications = { main: { physical: null, checkedAt: null, note: "" }, fine: { physical: null, checkedAt: null, note: "" }, temporary: {}, personal: {} };
};
const count = (board, physical, at) => {
  const expected = E.expectedPhysicalCash(board);
  const cv = state.cashVerifications[board];
  cv.physical = physical; cv.checkedAt = at; cv.expectedAtCount = expected;
  (cv.history ||= []).unshift({ at, physical, expected, diff: Math.round((physical - expected) * 100) / 100 });
};

test("missing money is narrowed to entries since the last matched count, and exact amounts are flagged", () => {
  resetState();
  state.entries = [
    entry({ board: "main", amount: 5000, createdAt: "2026-12-01T10:00:00Z" }),
    entry({ board: "main", amount: 1200, createdAt: "2026-12-01T11:00:00Z" })
  ];
  count("main", 6200, "2026-12-02T09:00:00Z");                       // matched
  state.entries.unshift(
    entry({ board: "main", type: "expense", amount: 800, createdAt: "2026-12-03T10:00:00Z" }),
    entry({ board: "main", type: "income", amount: 300, createdAt: "2026-12-03T11:00:00Z" })
  );
  count("main", 5000, "2026-12-04T09:00:00Z");                       // expected 5700 → 700 short
  const t = E.computeMissingMoneyTrace("main");
  assert.equal(t.status, "short"); assert.equal(t.missing, 700);
  assert.equal(t.window.hadMatch, true); assert.equal(t.window.suspects, 2); assert.equal(t.window.cleared, 2);
  assert.equal(t.exact.length, 0);
  state.entries.unshift(entry({ board: "main", type: "expense", amount: 700, createdAt: "2026-12-03T12:00:00Z" }));
  state.cashVerifications.main.history = []; state.cashVerifications.main.checkedAt = null; state.cashVerifications.main.physical = null;
  count("main", 4300, "2026-12-04T10:00:00Z");                       // expected 5000, counted 4300 → 700 short
  const t2 = E.computeMissingMoneyTrace("main");
  assert.equal(t2.missing, 700); assert.equal(t2.exact.length, 1); assert.equal(t2.exact[0].amount, 700);
});

test("entries recorded after a count are never treated as missing money", () => {
  resetState();
  state.entries = [entry({ board: "main", amount: 1000, createdAt: "2026-12-01T10:00:00Z" })];
  count("main", 900, "2026-12-02T09:00:00Z");
  state.entries.unshift(entry({ board: "main", type: "expense", amount: 100, createdAt: "2026-12-03T10:00:00Z" }));
  const t = E.computeMissingMoneyTrace("main");
  assert.equal(t.missing, 100); assert.equal(t.window.suspects, 1);
  assert.ok(t.hints.some(h => /after this count/.test(h.text)));
});

test("typing mistakes: twice-the-amount and swapped digits are pointed out", () => {
  resetState();
  state.entries = [entry({ board: "main", amount: 5400, createdAt: "2026-12-01T10:00:00Z" })];
  count("main", 4500, "2026-12-02T09:00:00Z");                       // 5400 recorded, 4500 really received → 900 short
  const t = E.computeMissingMoneyTrace("main");
  assert.equal(t.missing, 900); assert.equal(t.swapped.length, 1);
});

test("old app data imports once, keeps the old count, and never duplicates", () => {
  resetState();
  const r1 = LI.importLegacy(SEED);
  assert.equal(r1.added, 10 + 4 + 1 + 1);                             // collections + handovers + expense + advance
  const m = E.computeBoardMetrics("main");
  assert.equal(m.collection, 111200); assert.equal(m.handedOverTotal, 105100);
  assert.equal(m.expenses, 2490); assert.equal(m.stillToGetBack, 2000);
  assert.equal(E.expectedPhysicalCash("main"), 1610);                // same figure the old app showed
  assert.equal(E.cashVerifyStatus("main").physical, 2000);
  const r2 = LI.importLegacy(SEED);
  assert.equal(r2.added, 0); assert.ok(r2.duplicates >= 16);
  assert.equal(state.entries.filter(e => e.importedFromOld).length, 16);
});

test("expense division adds up and the equation ends at what is still with me", () => {
  resetState();
  state.entries = [
    entry({ board: "main", amount: 10000 }),
    entry({ board: "main", type: "expense", amount: 1500, category: "Printing" }),
    entry({ board: "main", type: "expense", amount: 500, category: "Tea" }),
    entry({ board: "main", type: "principal", amount: 6000 })
  ];
  const d = E.computeExpenseDivision("main");
  assert.equal(d.total, 2000); assert.deepEqual(d.rows.map(r => r.label), ["Printing", "Tea"]); assert.equal(d.rows[0].pct, 75);
  assert.equal(d.equation.left, 2000);
  assert.equal(E.computeExpenseDivision("fine").rows.length, 0);
});
