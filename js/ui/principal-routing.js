window.FA = window.FA || {};

FA.closeCycleStartFresh = function (keepLeftover) {
  const label = prompt('Label for this Accountability Close (e.g., Dec 2026 Week 2):', 'Closed ' + new Date().toLocaleDateString());
  if (label === null) return;
  const totals = FA.engine.calculateTotals(FA.state);
  const snapshot = structuredClone(FA.state);
  // Prevent nested infinite snapshots
  snapshot.accountabilityHistory = [];

  FA.state.accountabilityHistory.unshift({
    id: Date.now(),
    closedAt: new Date().toLocaleString(),
    label: label || 'Accountability Close',
    mode: keepLeftover ? 'Carry Forward Leftover' : 'Reset to ৳0 (Fresh)',
    leftover: {
      main: totals.main.mExpected,
      fine: totals.fine.fExpected,
      temporary: totals.temporary.tHolding
    },
    snapshot
  });

  // Start fresh cycle
  FA.state.main = {
    openingBalance: keepLeftover ? totals.main.mExpected : 0,
    collections: [], handovers: [], expenses: [], advances: [], changeLogs: [],
    verify: { actual: keepLeftover ? totals.main.mExpected : 0, lastChecked: 'Fresh cycle started' },
    accountability: { done: false, doneAt: '', note: '' }
  };
  FA.state.fine = {
    openingBalance: keepLeftover ? totals.fine.fExpected : 0,
    collections: [], expenses: [], changeLogs: [],
    verify: { actual: keepLeftover ? totals.fine.fExpected : 0, lastChecked: 'Fresh cycle started' },
    accountability: { done: false, doneAt: '', note: '' }
  };
  FA.state.temporary = {
    openingBalance: keepLeftover ? totals.temporary.tHolding : 0,
    events: [],
    verify: { actual: keepLeftover ? totals.temporary.tHolding : 0, lastChecked: 'Fresh cycle started' },
    accountability: { done: false, doneAt: '', note: '' }
  };
  FA.state.personal = { entries: [], accountability: { done: false, doneAt: '', note: '' } };
  FA.state.principalDirect = [];
  FA.state.principalDirectAccountability = { done: false, doneAt: '', note: '' };
  FA.state.transfers = [];
  FA.save();
};

FA.undoClosedCycle = function (id) {
  const rec = FA.state.accountabilityHistory.find(x => x.id === id);
  if (!rec) return;
  if (!confirm(`Undo "${rec.label}" and restore all entries from before that close?`)) return;
  const remainingHistory = FA.state.accountabilityHistory.filter(x => x.id !== id);
  FA.state = { ...structuredClone(rec.snapshot), accountabilityHistory: remainingHistory };
  FA.save();
};

FA.renderPrincipalRouting = function (totals) {
  const m = totals.main, f = totals.fine, t = totals.temporary, v = totals.variances, fmt = FA.engine.fmt;
  const mDone = FA.state.main.accountability.done;
  const fDone = FA.state.fine.accountability.done;
  const tDone = FA.state.temporary.accountability.done;
  const pDone = FA.state.personal.accountability.done;
  const pdDone = FA.state.principalDirectAccountability.done;
  const doneCount = [mDone, fDone, tDone, pDone, pdDone].filter(Boolean).length;

  document.getElementById('kpis-principal').innerHTML = `
    <div class="card"><div class="kpi-label">All Streams Done</div><div class="kpi-val" style="color:${doneCount === 5 ? 'var(--green)' : 'var(--amber)'}">${doneCount} / 5</div><div class="kpi-sub">${doneCount === 5 ? 'All accountability cleared' : (5 - doneCount) + ' pending'}</div></div>
    <div class="card"><div class="kpi-label">Main Expected</div><div class="kpi-val" style="color:var(--cyan)">${fmt(m.mExpected)}</div></div>
    <div class="card"><div class="kpi-label">Fine Expected</div><div class="kpi-val" style="color:var(--purple)">${fmt(f.fExpected)}</div></div>
    <div class="card"><div class="kpi-label">Temp. Holding</div><div class="kpi-val" style="color:var(--pink)">${fmt(t.tHolding)}</div></div>`;

  document.getElementById('tbl-routing').innerHTML = `
    <thead><tr><th>Stream</th><th class="num">Expected / Total</th><th class="num">Physical</th><th class="num">Variance</th><th>Status</th><th></th></tr></thead>
    <tbody>
      <tr><td>Main Income</td><td class="num">${fmt(m.mExpected)}</td><td class="num">${fmt(FA.state.main.verify.actual)}</td><td class="num">${fmt(v.main)}</td><td><span class="badge ${mDone ? 'badge-ok' : 'badge-warn'}">${mDone ? '✓ Done' : 'Pending'}</span></td><td style="text-align:right"><button class="btn-done ${mDone ? 'is-done' : ''}" onclick="FA.toggleStreamAccountability('main')">${mDone ? 'Undo' : 'Mark Done'}</button></td></tr>
      <tr><td>Fine Cases</td><td class="num">${fmt(f.fExpected)}</td><td class="num">${fmt(FA.state.fine.verify.actual)}</td><td class="num">${fmt(v.fine)}</td><td><span class="badge ${fDone ? 'badge-ok' : 'badge-warn'}">${fDone ? '✓ Done' : 'Pending'}</span></td><td style="text-align:right"><button class="btn-done ${fDone ? 'is-done' : ''}" onclick="FA.toggleStreamAccountability('fine')">${fDone ? 'Undo' : 'Mark Done'}</button></td></tr>
      <tr><td>Temporary Events</td><td class="num">${fmt(t.tHolding)}</td><td class="num">${fmt(FA.state.temporary.verify.actual)}</td><td class="num">${fmt(v.temporary)}</td><td><span class="badge ${tDone ? 'badge-ok' : 'badge-warn'}">${tDone ? '✓ Done' : 'Pending'}</span></td><td style="text-align:right"><button class="btn-done ${tDone ? 'is-done' : ''}" onclick="FA.toggleStreamAccountability('temporary')">${tDone ? 'Undo' : 'Mark Done'}</button></td></tr>
      <tr><td>Personal Expense</td><td class="num">${fmt(totals.personal.pTotal)}</td><td class="num">—</td><td class="num">—</td><td><span class="badge ${pDone ? 'badge-ok' : 'badge-warn'}">${pDone ? '✓ Done' : 'Pending'}</span></td><td style="text-align:right"><button class="btn-done ${pDone ? 'is-done' : ''}" onclick="FA.toggleStreamAccountability('personal')">${pDone ? 'Undo' : 'Mark Done'}</button></td></tr>
      <tr><td>Principal Direct</td><td class="num">${fmt(totals.principalDirect.pDirect)}</td><td class="num">—</td><td class="num">—</td><td><span class="badge ${pdDone ? 'badge-ok' : 'badge-warn'}">${pdDone ? '✓ Done' : 'Pending'}</span></td><td style="text-align:right"><button class="btn-done ${pdDone ? 'is-done' : ''}" onclick="FA.toggleStreamAccountability('principalDirect')">${pdDone ? 'Undo' : 'Mark Done'}</button></td></tr>
    </tbody>`;

  const hist = FA.state.accountabilityHistory || [];
  document.getElementById('tbl-closed-history').innerHTML = `
    <thead><tr><th>Closed At</th><th>Label</th><th>Mode</th><th class="num">Main Leftover</th><th class="num">Fine Leftover</th><th class="num">Temp Leftover</th><th></th></tr></thead>
    <tbody>${hist.length ? hist.map(h => `
      <tr>
        <td>${h.closedAt}</td>
        <td><strong>${h.label}</strong></td>
        <td><span class="badge badge-info" style="margin-left:0">${h.mode}</span></td>
        <td class="num">${fmt(h.leftover.main)}</td>
        <td class="num">${fmt(h.leftover.fine)}</td>
        <td class="num">${fmt(h.leftover.temporary)}</td>
        <td style="text-align:right"><button class="btn-warn" onclick="FA.undoClosedCycle(${h.id})">↩ Undo Close</button></td>
      </tr>`).join('') : '<tr><td colspan="7" style="color:var(--muted)">No closed accountability cycles yet.</td></tr>'}</tbody>`;
};
