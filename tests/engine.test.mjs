import assert from 'node:assert/strict';
import engine from '../js/engine.js';

const mockState = {
  main: {
    collections: [{ amount: 111200 }],
    handovers: [{ amount: 105100 }],
    expenses: [{ amount: 2490 }],
    advances: [{ given: 2000, returned: 0 }],
    verify: { actual: 2000 }
  },
  fine: {
    collections: [{ amount: 500 }],
    expenses: [{ amount: 100 }],
    verify: { actual: 400 }
  },
  other: {
    entries: [{ amount: 300 }],
    principalDirect: [{ amount: 1200 }],
    verify: { actual: 300 }
  }
};

const totals = engine.calculateTotals(mockState);
assert.equal(totals.main.mExpected, 1610);
assert.equal(totals.owedToPrincipal, 1610);
assert.equal(totals.variances.main, 390);
assert.equal(totals.fine.fExpected, 400);
assert.equal(totals.other.pDirect, 1200);
console.log('All engine tests passed!');
