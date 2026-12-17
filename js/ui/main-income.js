window.FA = window.FA || {};
FA.addMainItem = function (e, list) {
  e.preventDefault();
  const map = { collections: ['mc-date','mc-note','mc-amt'], handovers: ['mh-date','mh-note','mh-amt'], expenses: ['me-date','me-note','me-amt'] }[list];
  FA.state.main[list].push({ id: Date.now(), date: document.getElementById(map[0]).value, note: document.getElementById(map[1]).value, amount: Number(document.getElementById(map[2]).value) });
  e.target.reset(); FA.save();
};
FA.delMainItem = function (list, id) { FA.state.main[list] = FA.state.main[list].filter(x => x.id !== id); FA.save(); };
FA.addAdvance = function (e) {
  e.preventDefault();
  FA.state.main.advances.push({ id: Date.now(), date: document.getElementById('ma-date').value, person: document.getElementById('ma-person').value, given: Number(document.getElementById('ma-amt').value), returned: 0 });
  e.target.reset(); FA.save();
};
FA.returnAdvance = function (id) {
  const adv = FA.state.main.advances.find(x => x.id === id); if (!adv) return;
  const maxRet = adv.given - adv.returned;
  const input = prompt(`How much did ${adv.person} return? (Max ${maxRet})`, String(maxRet));
  if (input === null) return;
  adv.returned += Math.max(0, Math.min(maxRet, Number(input) || 0)); FA.save();
};
FA.delAdvance = function (id) { FA.state.main.advances = FA.state.main.advances.filter(x => x.id !== id); FA.save(); };
FA.renderMainIncome = function (totals) {
  const m = totals.main, fmt = FA.engine.fmt;
  FA.renderVerifyCard('verify-main', 'main', m.mExpected, true);
  document.getElementById('kpis-main').innerHTML = `
    <div class="card"><div class="kpi-label">Total Collection</div><div class="kpi-val">${fmt(m.mIn)}</div>${m.mOpen ? `<div class="kpi-sub">Opening: ${fmt(m.mOpen)}</div>` : ''}</div>
    <div class="card"><div class="kpi-label">Handed Over to Sir</div><div class="kpi-val">${fmt(m.mHand)}</div></div>
    <div class="card"><div class="kpi-label">Direct Expense Only</div><div class="kpi-val" style="color:var(--red)">${fmt(m.mExpDirect)}</div><div class="kpi-sub">Without advances</div></div>
    <div class="card"><div class="kpi-label">Advances Given (Unreturned)</div><div class="kpi-val" style="color:var(--amber)">${fmt(m.mAdvUnreturned)}</div><div class="kpi-sub">Given ${fmt(m.mAdvGiven)} &bull; Ret ${fmt(m.mAdvRet)}</div></div>
    <div class="card"><div class="kpi-label">All Total Expense (Sum)</div><div class="kpi-val">${fmt(m.mTotalExp)}</div><div class="kpi-sub">Direct + Unreturned Adv.</div></div>
    <div class="card"><div class="kpi-label">Expected Hand Cash</div><div class="kpi-val" style="color:var(--cyan)">${fmt(m.mExpected)}</div>${m.mTrNet ? `<div class="kpi-sub">Transfers Net: ${fmt(m.mTrNet)}</div>` : ''}</div>`;
  FA.renderSimpleTable('tbl-main-collections', FA.state.main.collections, "id => FA.delMainItem('collections', id)");
  FA.renderSimpleTable('tbl-main-handovers', FA.state.main.handovers, "id => FA.delMainItem('handovers', id)");
  FA.renderSimpleTable('tbl-main-expenses', FA.state.main.expenses, "id => FA.delMainItem('expenses', id)");
  document.getElementById('tbl-main-advances').innerHTML = `
    <thead><tr><th>Person</th><th class="num">Given</th><th class="num">Returned</th><th class="num">Unreturned</th><th></th></tr></thead>
    <tbody>${FA.state.main.advances.map(a => `
      <tr><td>${a.person}<br><small style="color:var(--muted)">${a.date}</small></td>
      <td class="num">${fmt(a.given)}</td><td class="num">${fmt(a.returned)}</td><td class="num" style="color:var(--amber)">${fmt(a.given - a.returned)}</td>
      <td style="text-align:right">${a.given - a.returned > 0 ? `<button class="btn-sm" onclick="FA.returnAdvance(${a.id})">Return</button>` : '<span class="badge badge-ok">Settled</span>'} <button class="btn-del" onclick="FA.delAdvance(${a.id})">Del</button></td></tr>`).join('')}</tbody>`;
  FA.renderChangeTable('tbl-main-change', 'main');
};
