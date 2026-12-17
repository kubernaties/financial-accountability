window.FA = window.FA || {};
FA.addPersonalEntry = function (e) {
  e.preventDefault();
  FA.state.personal.entries.push({ id: Date.now(), date: document.getElementById('pe-date').value, note: document.getElementById('pe-note').value, amount: Number(document.getElementById('pe-amt').value) });
  e.target.reset(); FA.save();
};
FA.delPersonalEntry = function (id) { FA.state.personal.entries = FA.state.personal.entries.filter(x => x.id !== id); FA.save(); };
FA.addPrincipalDirect = function (e) {
  e.preventDefault();
  FA.state.principalDirect.push({ id: Date.now(), date: document.getElementById('pd-date').value, note: document.getElementById('pd-note').value, amount: Number(document.getElementById('pd-amt').value) });
  e.target.reset(); FA.save();
};
FA.delPrincipalDirect = function (id) { FA.state.principalDirect = FA.state.principalDirect.filter(x => x.id !== id); FA.save(); };
FA.renderPersonalExpense = function (totals) {
  document.getElementById('acc-personal-principal').innerHTML =
    FA.renderAccountabilityBox('PERSONAL EXPENSE ACCOUNTABILITY', FA.state.personal.accountability, "FA.toggleStreamAccountability('personal')") +
    FA.renderAccountabilityBox('PRINCIPAL DIRECT ACCOUNTABILITY', FA.state.principalDirectAccountability, "FA.toggleStreamAccountability('principalDirect')");
  document.getElementById('kpis-personal').innerHTML = `
    <div class="card"><div class="kpi-label">Total Personal Expense</div><div class="kpi-val" style="color:var(--amber)">${FA.engine.fmt(totals.personal.pTotal)}</div><div class="kpi-sub">Kept separate from College Main &amp; Fine</div></div>
    <div class="card"><div class="kpi-label">Principal Direct Expense</div><div class="kpi-val">${FA.engine.fmt(totals.principalDirect.pDirect)}</div><div class="kpi-sub">Paid by Principal, not you</div></div>`;
  FA.renderSimpleTable('tbl-personal-entries', FA.state.personal.entries, 'FA.delPersonalEntry');
  FA.renderSimpleTable('tbl-principal-direct', FA.state.principalDirect, 'FA.delPrincipalDirect');
};
