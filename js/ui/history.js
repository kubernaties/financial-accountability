window.FA = window.FA || {};
FA.buildHistoryRecords = function () {
  const s = FA.state, fmt = FA.engine.fmt, records = [];
  s.main.collections.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'income', type: 'Collection', note: x.note, amount: x.amount, badge: 'badge-ok' }));
  s.main.handovers.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'handover', type: 'Handover', note: x.note, amount: x.amount, badge: 'badge-info' }));
  s.main.expenses.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'expense', type: 'Direct Expense', note: x.note, amount: x.amount, badge: 'badge-err' }));
  s.main.advances.forEach(x => records.push({ date: x.date, stream: 'Main', category: 'expense', type: x.given - x.returned > 0 ? 'Advance Given' : 'Advance Settled', note: `${x.person} (Given ${fmt(x.given)}, Ret ${fmt(x.returned)})`, amount: x.given - x.returned, badge: 'badge-warn' }));
  (s.main.changeLogs || []).forEach(x => records.push({ date: x.date, stream: 'Main', category: 'expense', type: x.settled ? 'Change Returned' : 'Change Pending', note: `${x.person} — ${x.note}`, amount: x.amount, badge: 'badge-warn' }));
  s.fine.collections.forEach(x => records.push({ date: x.date, stream: 'Fine', category: 'income', type: 'Fine In', note: x.note, amount: x.amount, badge: 'badge-fine' }));
  s.fine.expenses.forEach(x => records.push({ date: x.date, stream: 'Fine', category: 'expense', type: 'Fine Exp', note: x.note, amount: x.amount, badge: 'badge-err' }));
  (s.fine.changeLogs || []).forEach(x => records.push({ date: x.date, stream: 'Fine', category: 'expense', type: x.settled ? 'Change Returned' : 'Change Pending', note: `${x.person} — ${x.note}`, amount: x.amount, badge: 'badge-warn' }));
  (s.temporary?.events || []).forEach(x => records.push({ date: x.date, stream: 'Temporary', category: 'income', type: x.done ? 'Event Done' : 'Event Holding', note: `${x.eventName} — ${x.note}`, amount: x.received - x.returnedOrSpent, badge: 'badge-temp' }));
  (s.transfers || []).forEach(x => records.push({ date: x.date, stream: 'Transfer', category: 'handover', type: `${x.from}→${x.to}`, note: x.note, amount: x.amount, badge: 'badge-info' }));
  (s.personal?.entries || []).forEach(x => records.push({ date: x.date, stream: 'Personal', category: 'expense', type: 'Personal Exp', note: x.note, amount: x.amount, badge: 'badge-warn' }));
  (s.principalDirect || []).forEach(x => records.push({ date: x.date, stream: 'Principal', category: 'expense', type: 'Principal Direct', note: x.note, amount: x.amount, badge: 'badge-info' }));
  return records.sort((a, b) => b.date.localeCompare(a.date));
};
FA.renderHistoryTable = function (id, rows) {
  const total = FA.engine.sum(rows, 'amount');
  document.getElementById(id).innerHTML = `<thead><tr><th>Date</th><th>Stream</th><th>Type</th><th>Note</th><th class="num">Amount</th></tr></thead>
    <tbody>${rows.length ? rows.map(r => `<tr><td>${r.date}</td><td><strong>${r.stream}</strong></td><td><span class="badge ${r.badge}" style="margin-left:0">${r.type}</span></td><td>${r.note}</td><td class="num">${FA.engine.fmt(r.amount)}</td></tr>`).join('') : '<tr><td colspan="5" style="color:var(--muted)">No matching records.</td></tr>'}</tbody>
    ${rows.length ? `<tfoot><tr><th colspan="4" style="text-align:right">Total Shown</th><th class="num">${FA.engine.fmt(total)}</th></tr></tfoot>` : ''}`;
};
FA.renderHistory = function () {
  const q = (document.getElementById('hist-search')?.value || '').trim().toLowerCase();
  const sf = document.getElementById('hist-stream')?.value || 'all';
  const all = FA.buildHistoryRecords().filter(r => (sf === 'all' || r.stream === sf) && (!q || `${r.date} ${r.stream} ${r.type} ${r.note}`.toLowerCase().includes(q)));
  FA.renderHistoryTable('tbl-hist-all', all);
  FA.renderHistoryTable('tbl-hist-income', all.filter(r => r.category === 'income'));
  FA.renderHistoryTable('tbl-hist-expense', all.filter(r => r.category === 'expense'));
};
