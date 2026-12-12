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
