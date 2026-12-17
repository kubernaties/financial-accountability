window.FA = window.FA || {};

FA.addTransfer = function (e) {
  e.preventDefault();
  const from = document.getElementById('tr-from').value;
  const to = document.getElementById('tr-to').value;
  const amount = Number(document.getElementById('tr-amt').value || 0);
  const note = document.getElementById('tr-note').value || `Transfer ${from} → ${to}`;
  if (from === to) { alert('Choose two different accounts.'); return; }
  if (amount <= 0) return;
  FA.state.transfers.push({ id: Date.now(), date: new Date().toISOString().slice(0, 10), from, to, amount, note });
  e.target.reset();
  FA.save();
};

FA.delTransfer = function (id) {
  FA.state.transfers = FA.state.transfers.filter(x => x.id !== id);
  FA.save();
};

FA.updateThreshold = function () {
  FA.state.lowBalanceThreshold = Number(document.getElementById('low-thresh-input').value || 0);
  FA.save();
};

FA.renderOverview = function (totals) {
  const fmt = FA.engine.fmt;
  const thresh = Number(FA.state.lowBalanceThreshold || 1000);
  const m = totals.main, f = totals.fine, t = totals.temporary, v = totals.variances, o = totals.overall;

  const warnings = [];
  if (v.main < 0) warnings.push(`Main Income is <strong>MISSING ${fmt(Math.abs(v.main))}</strong> (Physical cash is lower than expected).`);
  if (v.fine < 0) warnings.push(`Fine Cases is <strong>MISSING ${fmt(Math.abs(v.fine))}</strong>.`);
  if (v.temporary < 0) warnings.push(`Temporary Events is <strong>MISSING ${fmt(Math.abs(v.temporary))}</strong>.`);
  if (m.mExpected > 0 && m.mExpected < thresh) warnings.push(`Main Income balance (${fmt(m.mExpected)}) is below your low-balance warning (${fmt(thresh)}).`);
  if (f.fExpected > 0 && f.fExpected < thresh) warnings.push(`Fine Cases balance (${fmt(f.fExpected)}) is below your low-balance warning (${fmt(thresh)}).`);
  if (m.mIOwe > 0) warnings.push(`Main Change Pending: You owe <strong>${fmt(m.mIOwe)}</strong> return change to someone.`);
  if (f.fIOwe > 0) warnings.push(`Fine Change Pending: You owe <strong>${fmt(f.fIOwe)}</strong> return change to someone.`);

  document.getElementById('overview-alerts').innerHTML = warnings.length
    ? `<div class="alert-bar alert-err"><strong>⚠ Alerts &amp; Low / Missing Warnings:</strong><ul style="margin:6px 0 0 18px">${warnings.map(w => `<li>${w}</li>`).join('')}</ul></div>`
    : `<div class="alert-bar alert-ok">✓ All accounts look balanced with no shortages or low-balance warnings.</div>`;

  document.getElementById('overview-cards').innerHTML = `
    <div class="card">
      <div class="kpi-label">Main Income Money</div>
      <div class="kpi-val" style="color:var(--cyan)">${fmt(m.mExpected)}</div>
      <div class="kpi-sub">Physical: ${fmt(FA.state.main.verify.actual)} &bull; Diff: <strong style="color:${v.main < 0 ? 'var(--red)' : v.main > 0 ? 'var(--amber)' : 'var(--green)'}">${fmt(v.main)}</strong></div>
      <div class="kpi-sub">Change I Owe: ${fmt(m.mIOwe)} &bull; Owed to Me: ${fmt(m.mTheyOwe)}</div>
    </div>
    <div class="card">
      <div class="kpi-label">Fine Cases Money</div>
      <div class="kpi-val" style="color:var(--purple)">${fmt(f.fExpected)}</div>
      <div class="kpi-sub">Physical: ${fmt(FA.state.fine.verify.actual)} &bull; Diff: <strong style="color:${v.fine < 0 ? 'var(--red)' : v.fine > 0 ? 'var(--amber)' : 'var(--green)'}">${fmt(v.fine)}</strong></div>
      <div class="kpi-sub">Change I Owe: ${fmt(f.fIOwe)} &bull; Owed to Me: ${fmt(f.fTheyOwe)}</div>
    </div>
    <div class="card">
      <div class="kpi-label">Temporary Events (Holding)</div>
      <div class="kpi-val" style="color:var(--pink)">${fmt(t.tHolding)}</div>
      <div class="kpi-sub">Physical: ${fmt(FA.state.temporary.verify.actual)} &bull; Diff: <strong style="color:${v.temporary < 0 ? 'var(--red)' : v.temporary > 0 ? 'var(--amber)' : 'var(--green)'}">${fmt(v.temporary)}</strong></div>
      <div class="kpi-sub">Pending Events: ${t.pendingCount}</div>
    </div>
    <div class="card">
      <div class="kpi-label">Combined College Cash</div>
      <div class="kpi-val">${fmt(o.totalExpectedAll)}</div>
      <div class="kpi-sub">Physical Total: ${fmt(o.totalPhysicalAll)} &bull; Net Missing/Extra: <strong style="color:${o.totalMissingAll < 0 ? 'var(--red)' : o.totalMissingAll > 0 ? 'var(--amber)' : 'var(--green)'}">${fmt(o.totalMissingAll)}</strong></div>
    </div>`;

  document.getElementById('low-thresh-input').value = thresh;

  document.getElementById('tbl-transfers').innerHTML = `
    <thead><tr><th>Date</th><th>From</th><th>To</th><th>Note</th><th class="num">Amount</th><th></th></tr></thead>
    <tbody>${FA.state.transfers.length ? FA.state.transfers.map(tr => `
      <tr>
        <td>${tr.date}</td>
        <td><strong style="text-transform:capitalize">${tr.from}</strong></td>
        <td><strong style="text-transform:capitalize">${tr.to}</strong></td>
        <td>${tr.note}</td>
        <td class="num">${fmt(tr.amount)}</td>
        <td style="text-align:right"><button class="btn-del" onclick="FA.delTransfer(${tr.id})">Del</button></td>
      </tr>`).join('') : '<tr><td colspan="6" style="color:var(--muted)">No cross-account transfers yet. Use the form above to link extra money from Main → Fine or any other account.</td></tr>'}</tbody>`;
};
