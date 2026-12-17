window.FA = window.FA || {};

FA.renderPrincipalRouting = function (totals) {
  const m = totals.main;
  const f = totals.fine;
  const o = totals.other;
  const v = totals.variances;
  const fmt = FA.engine.fmt;

  document.getElementById('kpis-principal').innerHTML = `
    <div class="card"><div class="kpi-label">Owed to Principal (Main Gap)</div><div class="kpi-val" style="color:var(--cyan)">${fmt(totals.owedToPrincipal)}</div><div class="kpi-sub">Collection − Handover − Expenses (incl. unreturned adv.)</div></div>
    <div class="card"><div class="kpi-label">Principal Direct Paid</div><div class="kpi-val" style="color:var(--amber)">${fmt(o.pDirect)}</div><div class="kpi-sub">Paid directly by Principal (separate)</div></div>
    <div class="card"><div class="kpi-label">Main Physical Variance</div><div class="kpi-val" style="color:${v.main < 0 ? 'var(--red)' : 'var(--green)'}">${fmt(v.main)}</div></div>
    <div class="card"><div class="kpi-label">Fine Physical Variance</div><div class="kpi-val" style="color:${v.fine < 0 ? 'var(--red)' : 'var(--green)'}">${fmt(v.fine)}</div></div>
  `;

  document.getElementById('routing-explanation').innerHTML =
    `<strong>How Owed to Principal works:</strong> Total Main Collection (<strong>${fmt(m.mIn)}</strong>) − Already Handed Over (<strong>${fmt(m.mHand)}</strong>) − Total Expenses incl. unreturned advances (<strong>${fmt(m.mTotalExp)}</strong>) = <strong>${fmt(totals.owedToPrincipal)}</strong> currently owed from your Main hand cash. Any shortage in <strong>Fine</strong> goes strictly to <strong>Fine Cases</strong>; any shortage in <strong>Main</strong> goes strictly to <strong>Main Income</strong>.`;

  document.getElementById('tbl-routing').innerHTML = `
    <thead><tr><th>Stream</th><th class="num">System Expected</th><th class="num">Physical Counted</th><th class="num">Variance</th><th>Routed Destination</th></tr></thead>
    <tbody>
      <tr><td>Main Income</td><td class="num">${fmt(m.mExpected)}</td><td class="num">${fmt(FA.state.main.verify.actual)}</td><td class="num">${fmt(v.main)}</td><td>${v.main < 0 ? 'Shortage → Main Income' : v.main > 0 ? 'Surplus → Check unrecorded collection / personal' : 'Balanced'}</td></tr>
      <tr><td>Fine Cases</td><td class="num">${fmt(f.fExpected)}</td><td class="num">${fmt(FA.state.fine.verify.actual)}</td><td class="num">${fmt(v.fine)}</td><td>${v.fine < 0 ? 'Shortage → Fine Cases' : v.fine > 0 ? 'Surplus → Fine Cases' : 'Balanced'}</td></tr>
      <tr><td>Other / Pools</td><td class="num">${fmt(o.oIn)}</td><td class="num">${fmt(FA.state.other.verify.actual)}</td><td class="num">${fmt(v.other)}</td><td>${v.other < 0 ? 'Shortage → Other / Pools' : v.other > 0 ? 'Surplus → Other / Pools' : 'Balanced'}</td></tr>
    </tbody>`;
};
