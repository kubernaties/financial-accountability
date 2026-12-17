window.FA = window.FA || {};

FA.addOtherItem = function (e) {
  e.preventDefault();
  FA.state.other.entries.push({
    id: Date.now(),
    date: document.getElementById('oi-date').value,
    note: document.getElementById('oi-note').value,
    amount: Number(document.getElementById('oi-amt').value)
  });
  e.target.reset();
  FA.save();
};

FA.delOtherItem = function (id) {
  FA.state.other.entries = FA.state.other.entries.filter(x => x.id !== id);
  FA.save();
};

FA.addPrincipalDirect = function (e) {
  e.preventDefault();
  FA.state.other.principalDirect.push({
    id: Date.now(),
    date: document.getElementById('pd-date').value,
    note: document.getElementById('pd-note').value,
    amount: Number(document.getElementById('pd-amt').value)
  });
  e.target.reset();
  FA.save();
};

FA.delPrincipalDirect = function (id) {
  FA.state.other.principalDirect = FA.state.other.principalDirect.filter(x => x.id !== id);
  FA.save();
};

FA.renderOtherPools = function (totals) {
  const o = totals.other;
  const fmt = FA.engine.fmt;
  FA.renderVerifyCard('verify-other', 'other', o.oIn);
  document.getElementById('kpis-other').innerHTML = `
    <div class="card"><div class="kpi-label">Other Pool Balance</div><div class="kpi-val">${fmt(o.oIn)}</div></div>
    <div class="card"><div class="kpi-label">Principal Direct Expense</div><div class="kpi-val" style="color:var(--amber)">${fmt(o.pDirect)}</div><div class="kpi-sub">Does NOT reduce your hand cash</div></div>
  `;
  FA.renderSimpleTable('tbl-other-in', FA.state.other.entries, 'FA.delOtherItem');
  FA.renderSimpleTable('tbl-principal-direct', FA.state.other.principalDirect, 'FA.delPrincipalDirect');
};
