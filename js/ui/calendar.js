window.FA = window.FA || {};

FA.getDayItems = function (ds) {
  const s = FA.state;
  const out = [];
  s.main.collections.filter(x => x.date === ds).forEach(x => out.push({ stream: 'Main', label: `+${x.amount}`, note: x.note, amt: x.amount, cls: 'p-in' }));
  s.main.handovers.filter(x => x.date === ds).forEach(x => out.push({ stream: 'Handover', label: `→${x.amount}`, note: x.note, amt: x.amount, cls: 'p-out' }));
  s.main.expenses.filter(x => x.date === ds).forEach(x => out.push({ stream: 'Main Exp', label: `-${x.amount}`, note: x.note, amt: x.amount, cls: 'p-exp' }));
  s.main.advances.filter(x => x.date === ds).forEach(x => out.push({ stream: 'Advance', label: `Adv ${x.given - x.returned}`, note: `${x.person} (ret ${x.returned})`, amt: x.given - x.returned, cls: 'p-exp' }));
  s.fine.collections.filter(x => x.date === ds).forEach(x => out.push({ stream: 'Fine In', label: `F+${x.amount}`, note: x.note, amt: x.amount, cls: 'p-fine' }));
  s.fine.expenses.filter(x => x.date === ds).forEach(x => out.push({ stream: 'Fine Exp', label: `F-${x.amount}`, note: x.note, amt: x.amount, cls: 'p-fine' }));
  return out;
};

FA.showDay = function (ds) {
  const items = FA.getDayItems(ds);
  document.getElementById('cal-detail').innerHTML = `
    <h2>Details for ${ds}</h2>
    ${items.length ? `<table><thead><tr><th>Stream</th><th>Note</th><th class="num">Amount</th></tr></thead><tbody>
      ${items.map(i => `<tr><td>${i.stream}</td><td>${i.note}</td><td class="num">${FA.engine.fmt(i.amt)}</td></tr>`).join('')}
    </tbody></table>` : '<p style="color:var(--muted);font-size:0.85rem">No entries on this date.</p>'}
  `;
};

FA.renderCalendar = function () {
  const grid = document.getElementById('cal-grid');
  const heads = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(h => `<div class="cal-head">${h}</div>`).join('');
  let cells = '';
  for (let i = 0; i < 2; i++) cells += '<div class="cal-day empty"></div>';
  for (let d = 1; d <= 31; d++) {
    const ds = `2026-12-${String(d).padStart(2, '0')}`;
    const items = FA.getDayItems(ds);
    const pills = items.slice(0, 3).map(it => `<span class="cal-pill ${it.cls}">${it.label}</span>`).join('');
    cells += `<div class="cal-day" onclick="FA.showDay('${ds}')"><div class="cal-num">${d}</div>${pills}</div>`;
  }
  grid.innerHTML = heads + cells;
};
