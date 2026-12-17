(function (root) {
  function sum(arr, key = 'amount') {
    return (arr || []).reduce((acc, item) => acc + Number(item[key] || 0), 0);
  }

  function transferNet(transfers, stream) {
    let net = 0;
    (transfers || []).forEach(tr => {
      if (tr.to === stream) net += Number(tr.amount || 0);
      if (tr.from === stream) net -= Number(tr.amount || 0);
    });
    return net;
  }

  function changePending(logs, direction) {
    return (logs || []).filter(c => !c.settled && c.direction === direction)
      .reduce((acc, c) => acc + Number(c.amount || 0), 0);
  }

  function calculateTotals(state) {
    const tr = state.transfers || [];

    const mOpen = Number(state.main.openingBalance || 0);
    const mIn = sum(state.main.collections);
    const mHand = sum(state.main.handovers);
    const mExpDirect = sum(state.main.expenses);
    const mAdvGiven = sum(state.main.advances, 'given');
    const mAdvRet = sum(state.main.advances, 'returned');
    const mAdvUnreturned = mAdvGiven - mAdvRet;
    const mTotalExp = mExpDirect + mAdvUnreturned;
    const mTrNet = transferNet(tr, 'main');
    const mExpected = mOpen + mIn - mHand - mTotalExp + mTrNet;
    const mIOwe = changePending(state.main.changeLogs, 'i_owe');
    const mTheyOwe = changePending(state.main.changeLogs, 'they_owe');

    const fOpen = Number(state.fine.openingBalance || 0);
    const fIn = sum(state.fine.collections);
    const fExp = sum(state.fine.expenses);
    const fTrNet = transferNet(tr, 'fine');
    const fExpected = fOpen + fIn - fExp + fTrNet;
    const fIOwe = changePending(state.fine.changeLogs, 'i_owe');
    const fTheyOwe = changePending(state.fine.changeLogs, 'they_owe');

    const tOpen = Number(state.temporary.openingBalance || 0);
    const tempEvents = (state.temporary && state.temporary.events) || [];
    const tReceived = sum(tempEvents, 'received');
    const tSpent = sum(tempEvents, 'returnedOrSpent');
    const tTrNet = transferNet(tr, 'temporary');
    const tHolding = tOpen + tReceived - tSpent + tTrNet;

    const pTotal = sum((state.personal && state.personal.entries) || []);
    const pDirect = sum(state.principalDirect || []);

    const vMain = Number(state.main.verify.actual) - mExpected;
    const vFine = Number(state.fine.verify.actual) - fExpected;
    const vTemp = Number(state.temporary.verify.actual) - tHolding;

    const totalExpectedAll = mExpected + fExpected + tHolding;
    const totalPhysicalAll = Number(state.main.verify.actual) + Number(state.fine.verify.actual) + Number(state.temporary.verify.actual);
    const totalMissingAll = totalPhysicalAll - totalExpectedAll;

    return {
      main: { mOpen, mIn, mHand, mExpDirect, mAdvGiven, mAdvRet, mAdvUnreturned, mTotalExp, mTrNet, mExpected, mIOwe, mTheyOwe },
      fine: { fOpen, fIn, fExp, fTrNet, fExpected, fIOwe, fTheyOwe },
      temporary: { tOpen, tReceived, tSpent, tTrNet, tHolding, pendingCount: tempEvents.filter(e => !e.done).length },
      personal: { pTotal },
      principalDirect: { pDirect },
      variances: { main: vMain, fine: vFine, temporary: vTemp },
      overall: { totalExpectedAll, totalPhysicalAll, totalMissingAll }
    };
  }

  function fmt(n) {
    return '৳' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  const api = { sum, calculateTotals, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.FA = root.FA || {}; root.FA.engine = api; }
})(typeof window !== 'undefined' ? window : globalThis);
