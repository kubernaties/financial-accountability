window.FA = window.FA || {};
FA.renderAll = function () {
  const totals = FA.engine.calculateTotals(FA.state);
  FA.renderOverview(totals);
  FA.renderMainIncome(totals);
  FA.renderFineCases(totals);
  FA.renderTemporaryEvents(totals);
  FA.renderPersonalExpense(totals);
  FA.renderPrincipalRouting(totals);
  FA.renderHistory();
  FA.renderCalendar();
};
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active'); document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
  }));
  document.querySelectorAll('.subtab-btn').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.subtab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.hist-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active'); document.getElementById('hist-' + btn.dataset.hist).classList.add('active');
  }));
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }
  FA.renderAll();
});
