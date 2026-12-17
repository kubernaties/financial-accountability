(function (root) {
  function sum(arr, key = 'amount') {
    return (arr || []).reduce((acc, item) => acc + Number(item[key] || 0), 0);
  }

  function calculateTotals(state) {
    const mIn = sum(state.main.collections);
    const mHand = sum(state.main.handovers);
    const mExpDirect = sum(state.main.expenses);
    const mAdvGiven = sum(state.main.advances, 'given');
    const mAdvRet = sum(state.main.advances, 'returned');
    const mAdvUnreturned = mAdvGiven - mAdvRet;
    const mTotalExp = mExpDirect + mAdvUnreturned;
    const mExpected = mIn - mHand - mTotalExp;

    const fIn = sum(state.fine.collections);
    const fExp = sum(state.fine.expenses);
    const fExpected = fIn - fExp;

    const oIn = sum(state.other.entries);
    const pDirect = sum(state.other.principalDirect);

    return {
      main: { mIn, mHand, mExpDirect, mAdvGiven, mAdvRet, mAdvUnreturned, mTotalExp, mExpected },
      fine: { fIn, fExp, fExpected },
      other: { oIn, pDirect },
      owedToPrincipal: mExpected,
      variances: {
        main: Number(state.main.verify.actual) - mExpected,
        fine: Number(state.fine.verify.actual) - fExpected,
        other: Number(state.other.verify.actual) - oIn
      }
    };
  }

  function fmt(n) {
    return '৳' + Number(n || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  const api = { sum, calculateTotals, fmt };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FA = root.FA || {};
    root.FA.engine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
