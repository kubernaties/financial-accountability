window.FA = window.FA || {};

FA.addFineItem = function (e, list) {
  e.preventDefault();
  const map = list === 'collections' ? ['fc-date', 'fc-note', 'fc-amt'] : ['fe-date', 'fe-note', 'fe-amt'];
  FA.state.fine[list].push({
    id: Date.now(),
    date: document.getElementById(map[0]).value,
    note: document.getElementById(map[1]).value,
    amount: Number(document.getElementById(map[2]).value)
  });
  e.target.reset();
  FA.save();
};

FA.delFineItem = function (list, id) {
  FA.state.fine[list] = FA.state.fine[list].filter(x => x.id !== id);
  FA.save();
};

FA.renderFineCases = function (totals) {
  const f = totals.fine;
  const fmt = FA.engine.fmt;
  FA.renderVerifyCard('verify-fine', 'fine', f.fExpected);
  document.getElementById('kpis-fine').innerHTML = `
    <div class="card"><div class="kpi-label">Fine Collected</div><div class="kpi-val">${fmt(f.fIn)}</div></div>
    <div class="card"><div class="kpi-label">Fine Expenses</div><div class="kpi-val">${fmt(f.fExp)}</div></div>
    <div class="card"><div class="kpi-label">Fine Expected Cash</div><div class="kpi-val" style="color:var(--purple)">${fmt(f.fExpected)}</div></div>
  `;
  FA.renderSimpleTable('tbl-fine-collections', FA.state.fine.collections, "id => FA.delFineItem('collections', id)");
  FA.renderSimpleTable('tbl-fine-expenses', FA.state.fine.expenses, "id => FA.delFineItem('expenses', id)");
};
