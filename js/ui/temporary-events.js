window.FA = window.FA || {};
FA.addTempEvent = function (e) {
  e.preventDefault();
  FA.state.temporary.events.push({
    id: Date.now(), date: document.getElementById('te-date').value,
    eventName: document.getElementById('te-event').value, note: document.getElementById('te-note').value,
    received: Number(document.getElementById('te-amt').value), returnedOrSpent: 0, done: false
  });
  e.target.reset(); FA.save();
};
FA.settleTempAmount = function (id) {
  const ev = FA.state.temporary.events.find(x => x.id === id); if (!ev) return;
  const maxRem = ev.received - ev.returnedOrSpent;
  const input = prompt(`How much from "${ev.eventName}" did you submit/spend? (Max ${maxRem})`, String(maxRem));
  if (input === null) return;
  ev.returnedOrSpent += Math.max(0, Math.min(maxRem, Number(input) || 0));
  if (ev.received - ev.returnedOrSpent === 0 && ev.received > 0) ev.done = true;
  FA.save();
};
FA.toggleTempDone = function (id) { const ev = FA.state.temporary.events.find(x => x.id === id); if (ev) { ev.done = !ev.done; FA.save(); } };
FA.delTempEvent = function (id) { FA.state.temporary.events = FA.state.temporary.events.filter(x => x.id !== id); FA.save(); };
FA.renderTemporaryEvents = function (totals) {
  const t = totals.temporary, fmt = FA.engine.fmt;
  FA.renderVerifyCard('verify-temp', 'temporary', t.tHolding, true);
  document.getElementById('kpis-temp').innerHTML = `
    <div class="card"><div class="kpi-label">Total Event Money Received</div><div class="kpi-val">${fmt(t.tReceived)}</div></div>
    <div class="card"><div class="kpi-label">Submitted / Spent</div><div class="kpi-val" style="color:var(--green)">${fmt(t.tSpent)}</div></div>
    <div class="card"><div class="kpi-label">Still Holding (Temporary)</div><div class="kpi-val" style="color:var(--pink)">${fmt(t.tHolding)}</div></div>
    <div class="card"><div class="kpi-label">Pending Events</div><div class="kpi-val" style="color:var(--amber)">${t.pendingCount}</div></div>`;
  document.getElementById('tbl-temp-events').innerHTML = `
    <thead><tr><th>Date</th><th>Event</th><th>Note</th><th class="num">Received</th><th class="num">Submitted</th><th class="num">Holding</th><th>Status</th><th></th></tr></thead>
    <tbody>${FA.state.temporary.events.length ? FA.state.temporary.events.map(ev => `
      <tr><td>${ev.date}</td><td><strong>${ev.eventName}</strong></td><td>${ev.note}</td>
      <td class="num">${fmt(ev.received)}</td><td class="num">${fmt(ev.returnedOrSpent)}</td>
      <td class="num" style="color:${ev.received - ev.returnedOrSpent > 0 ? 'var(--pink)' : 'var(--green)'}">${fmt(ev.received - ev.returnedOrSpent)}</td>
      <td><button class="btn-done ${ev.done ? 'is-done' : ''}" onclick="FA.toggleTempDone(${ev.id})">${ev.done ? '✓ Done' : 'Mark Done'}</button></td>
      <td style="text-align:right">${ev.received - ev.returnedOrSpent > 0 ? `<button class="btn-sm" onclick="FA.settleTempAmount(${ev.id})">Submit</button>` : ''} <button class="btn-del" onclick="FA.delTempEvent(${ev.id})">Del</button></td></tr>`).join('') : '<tr><td colspan="8" style="color:var(--muted)">No temporary event entries yet.</td></tr>'}</tbody>`;
};
