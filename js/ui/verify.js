window.FA = window.FA || {};

FA.renderAccountabilityBox = function (label, acc, onclickExpr) {
  return `
    <div class="acc-box ${acc.done ? '' : 'pending'}">
      <div class="verify-label" style="margin-bottom:6px">
        ${label}
        <span class="badge ${acc.done ? 'badge-ok' : 'badge-warn'}">${acc.done ? 'Done' : 'Pending'}</span>
      </div>
      <button class="btn-done ${acc.done ? 'is-done' : ''}" onclick="${onclickExpr}">
        ${acc.done ? '↩ Undo Accountability' : 'Mark Accountability Done'}
      </button>
      <div class="verify-meta">${acc.done ? 'Cleared: ' + acc.doneAt : 'Not yet marked as done'}</div>
    </div>`;
};

FA.renderVerifyCard = function (containerId, key, expected, withAccountability = true) {
  const s = FA.state[key];
  const v = s.verify;
  const diff = Number(v.actual) - Number(expected);
  let badge = '<span class="badge badge-ok">Exact Match</span>';
  if (diff > 0) badge = `<span class="badge badge-warn">Extra / Surplus +${FA.engine.fmt(diff)}</span>`;
  if (diff < 0) badge = `<span class="badge badge-err">Missing / Shortage ${FA.engine.fmt(diff)}</span>`;

  const accHtml = (withAccountability && s.accountability)
    ? FA.renderAccountabilityBox('ACCOUNTABILITY STATUS', s.accountability, `FA.toggleStreamAccountability('${key}')`)
    : '';

  document.getElementById(containerId).innerHTML = `
    <div class="verify-top">
      <div>
        <div class="verify-label">SYSTEM EXPECTED (HAND CASH) ${badge}</div>
        <div class="verify-expected">${FA.engine.fmt(expected)}</div>
        <div class="verify-label">ACTUAL PHYSICAL CASH ON HAND (৳)</div>
        <div class="verify-row">
          <input class="verify-input" type="number" id="vin-${key}" value="${v.actual}" />
          <button class="btn-verify" onclick="FA.verifyCash('${key}')">Verify Cash</button>
        </div>
        <div class="verify-meta">Last checked: ${v.lastChecked}${s.openingBalance ? ' • Opening Carry-Forward: ' + FA.engine.fmt(s.openingBalance) : ''}</div>
      </div>
      ${accHtml}
    </div>`;
};

FA.verifyCash = function (key) {
  FA.state[key].verify.actual = Number(document.getElementById('vin-' + key).value || 0);
  FA.state[key].verify.lastChecked = new Date().toLocaleString();
  FA.save();
};

FA.toggleStreamAccountability = function (key) {
  const acc = key === 'principalDirect'
    ? FA.state.principalDirectAccountability
    : FA.state[key]?.accountability;
  if (!acc) return;
  acc.done = !acc.done;
  acc.doneAt = acc.done ? new Date().toLocaleString() : '';
  FA.save();
};

FA.renderSimpleTable = function (id, rows, delFn) {
  document.getElementById(id).innerHTML = `
    <thead><tr><th>Date</th><th>Note</th><th class="num">Amount</th><th></th></tr></thead>
    <tbody>${rows.length ? rows.map(r => `
      <tr>
        <td>${r.date}</td>
        <td>${r.note}</td>
        <td class="num">${FA.engine.fmt(r.amount)}</td>
        <td style="text-align:right"><button class="btn-del" onclick="${delFn}(${r.id})">Del</button></td>
      </tr>`).join('') : '<tr><td colspan="4" style="color:var(--muted)">No entries yet.</td></tr>'}</tbody>`;
};

FA.addChangeLog = function (e, stream) {
  e.preventDefault();
  const p = stream === 'main' ? 'mcch' : 'fcch';
  FA.state[stream].changeLogs.push({
    id: Date.now(),
    date: document.getElementById(`${p}-date`).value,
    direction: document.getElementById(`${p}-dir`).value,
    person: document.getElementById(`${p}-person`).value,
    note: document.getElementById(`${p}-note`).value,
    amount: Number(document.getElementById(`${p}-amt`).value),
    settled: false
  });
  e.target.reset();
  FA.save();
};

FA.toggleChangeSettled = function (stream, id) {
  const item = FA.state[stream].changeLogs.find(x => x.id === id);
  if (item) { item.settled = !item.settled; FA.save(); }
};

FA.delChangeLog = function (stream, id) {
  FA.state[stream].changeLogs = FA.state[stream].changeLogs.filter(x => x.id !== id);
  FA.save();
};

FA.renderChangeTable = function (tableId, stream) {
  const rows = FA.state[stream].changeLogs || [];
  document.getElementById(tableId).innerHTML = `
    <thead><tr><th>Date</th><th>Who Owes</th><th>Person &amp; Note</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows.length ? rows.map(r => `
      <tr>
        <td>${r.date}</td>
        <td><span class="badge ${r.direction === 'i_owe' ? 'badge-err' : 'badge-warn'}" style="margin-left:0">${r.direction === 'i_owe' ? 'I Have to Return' : 'They Return to Me'}</span></td>
        <td><strong>${r.person}</strong> — ${r.note}</td>
        <td class="num">${FA.engine.fmt(r.amount)}</td>
        <td><button class="btn-done ${r.settled ? 'is-done' : ''}" onclick="FA.toggleChangeSettled('${stream}', ${r.id})">${r.settled ? '✓ Returned' : 'Mark Returned'}</button></td>
        <td style="text-align:right"><button class="btn-del" onclick="FA.delChangeLog('${stream}', ${r.id})">Del</button></td>
      </tr>`).join('') : '<tr><td colspan="6" style="color:var(--muted)">No pending change entries.</td></tr>'}</tbody>`;
};
