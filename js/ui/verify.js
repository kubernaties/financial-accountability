window.FA = window.FA || {};

FA.renderVerifyCard = function (containerId, key, expected) {
  const v = FA.state[key].verify;
  const diff = Number(v.actual) - Number(expected);
  let badge = '<span class="badge badge-ok">Exact Match</span>';
  if (diff > 0) badge = `<span class="badge badge-warn">Surplus +${FA.engine.fmt(diff)}</span>`;
  if (diff < 0) badge = `<span class="badge badge-err">Shortage ${FA.engine.fmt(diff)}</span>`;

  document.getElementById(containerId).innerHTML = `
    <div class="verify-label">SYSTEM EXPECTED (HAND CASH) ${badge}</div>
    <div class="verify-expected">${FA.engine.fmt(expected)}</div>
    <div class="verify-label">ACTUAL PHYSICAL CASH ON HAND (৳)</div>
    <div class="verify-row">
      <input class="verify-input" type="number" id="vin-${key}" value="${v.actual}" />
      <button class="btn-verify" onclick="FA.verifyCash('${key}')">Verify Cash</button>
    </div>
    <div class="verify-meta">Last checked: ${v.lastChecked}</div>
  `;
};

FA.verifyCash = function (key) {
  const val = Number(document.getElementById('vin-' + key).value || 0);
  FA.state[key].verify.actual = val;
  FA.state[key].verify.lastChecked = new Date().toLocaleString();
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
      </tr>`).join('') : '<tr><td colspan="4" style="color:var(--muted)">No entries yet.</td></tr>'}
    </tbody>`;
};
