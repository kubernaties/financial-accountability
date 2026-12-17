window.FA = window.FA || {};

FA.buildHistoryRecords = function () {
  const s = FA.state;
  const fmt = FA.engine.fmt;
  const records = [];

  s.main.collections.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'income', type: 'Collection', note: x.note, amount: x.amount, badge: 'badge-ok' }));
  s.main.handovers.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'handover', type: 'Handover to Sir', note: x.note, amount: x.amount, badge: 'badge-info' }));
  s.main.expenses.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'expense', type: 'Direct Expense', note: x.note, amount: x.amount, badge: 'badge-err' }));
  s.main.advances.forEach(x => {
    const unret = x.given - x.returned;
    records.push({
      date: x.date,
      stream: 'Main',
      category: 'expense',
      type: unret > 0 ? 'Holding / Advance (Exp.)' : 'Holding / Advance (Settled)',
      note: `${x.person} — Given ${fmt(x.given)}, Returned ${fmt(x.returned)}`,
      amount: unret,
      badge: unret > 0 ? 'badge-warn' : 'badge-ok'
    });
  });
  s.fine.collections.forEach(x => records.push({ date: x.date, stream: 'Fine', category: 'income', type: 'Fine Collection', note: x.note, amount: x.amount, badge: 'badge-fine' }));
  s.fine.expenses.forEach(x => records.push({ date: x.date, stream: 'Fine', category: 'expense', type: 'Fine Expense', note: x.note, amount: x.amount, badge: 'badge-err' }));
  s.other.entries.forEach(x => records.push({ date: x.date, stream: 'Other', category: 'income', type: 'Pool Entry', note: x.note, amount: x.amount, badge: 'badge-info' }));
  s.other.principalDirect.forEach(x => records.push({ date: x.date, stream: 'Principal', category: 'expense', type: 'Principal Direct Exp.', note: x.note, amount: x.amount, badge: 'badge-warn' }));

  return records.sort((a, b) => b.date.localeCompare(a.date));
};

FA.renderHistoryTable = function (id, rows) {
  const total = FA.engine.sum(rows, 'amount');
  document.getElementById(id).innerHTML = `
    <thead><tr><th>Date</th><th>Stream</th><th>Type</th><th>Details / Note</th><th class="num">Amount</th></tr></thead>
    <tbody>
      ${rows.length ? rows.map(r => `
        <tr>
          <td>${r.date}</td>
          <td><strong>${r.stream}</strong></td>
          <td><span class="badge ${r.badge}" style="margin-left:0">${r.type}</span></td>
          <td>${r.note}</td>
          <td class="num">${FA.engine.fmt(r.amount)}</td>
        </tr>`).join('') : '<tr><td colspan="5" style="color:var(--muted)">No matching records found.</td></tr>'}
    </tbody>
    ${rows.length ? `<tfoot><tr><th colspan="4" style="text-align:right">Total Shown</th><th class="num" style="color:#fff">${FA.engine.fmt(total)}</th></tr></tfoot>` : ''}
  `;
};

FA.renderHistory = function () {
  const q = (document.getElementById('hist-search')?.value || '').trim().toLowerCase();
  const streamFilter = document.getElementById('hist-stream')?.value || 'all';
  const all = FA.buildHistoryRecords().filter(r => {
    const matchStream = streamFilter === 'all' || r.stream === streamFilter;
    const matchQ = !q || `${r.date} ${r.stream} ${r.type} ${r.note}`.toLowerCase().includes(q);
    return matchStream && matchQ;
  });
  FA.renderHistoryTable('tbl-hist-all', all);
  FA.renderHistoryTable('tbl-hist-income', all.filter(r => r.category === 'income'));
  FA.renderHistoryTable('tbl-hist-expense', all.filter(r => r.category === 'expense'));
};
