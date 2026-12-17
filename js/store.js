window.FA = window.FA || {};
FA.STORAGE_KEY = 'fa_college_state_v5';

FA.defaultState = {
  main: {
    openingBalance: 0,
    collections: [
      { id: 1, date: '2026-12-03', note: 'Collection', amount: 700 },
      { id: 2, date: '2026-12-07', note: 'Collection', amount: 5500 },
      { id: 3, date: '2026-12-08', note: 'Collection', amount: 11800 },
      { id: 4, date: '2026-12-09', note: 'Collection (A)', amount: 3000 },
      { id: 5, date: '2026-12-09', note: 'Collection (B)', amount: 2500 },
      { id: 6, date: '2026-12-10', note: 'Collection', amount: 60500 },
      { id: 7, date: '2026-12-12', note: 'Collection', amount: 14600 },
      { id: 8, date: '2026-12-13', note: 'Collection', amount: 8700 },
      { id: 9, date: '2026-12-14', note: 'Collection', amount: 1900 },
      { id: 10, date: '2026-12-15', note: 'Collection', amount: 2000 }
    ],
    handovers: [
      { id: 11, date: '2026-12-08', note: 'Handover to Sir (03–08)', amount: 18000 },
      { id: 12, date: '2026-12-10', note: 'Handover to Sir (09–10)', amount: 64500 },
      { id: 13, date: '2026-12-12', note: 'Handover to Sir (12)', amount: 13000 },
      { id: 14, date: '2026-12-14', note: 'Handover to Sir (13–14)', amount: 9600 }
    ],
    expenses: [
      { id: 15, date: '2026-12-15', note: 'General Expense (from sheet)', amount: 2490 }
    ],
    advances: [
      { id: 16, date: '2026-12-15', person: 'Khala', given: 2000, returned: 0 }
    ],
    changeLogs: [
      // { id, date, direction: 'i_owe'|'they_owe', person, note, amount, settled }
    ],
    verify: { actual: 2000, lastChecked: '12/17/2026, 11:15:12 AM' },
    accountability: { done: false, doneAt: '', note: '' }
  },
  fine: {
    openingBalance: 0,
    collections: [],
    expenses: [],
    changeLogs: [],
    verify: { actual: 0, lastChecked: 'Not checked yet' },
    accountability: { done: false, doneAt: '', note: '' }
  },
  temporary: {
    openingBalance: 0,
    events: [
      { id: 201, date: '2026-12-17', eventName: 'Registration Fee (Sample)', note: 'Holding until submitted', received: 0, returnedOrSpent: 0, done: false }
    ],
    verify: { actual: 0, lastChecked: 'Not checked yet' },
    accountability: { done: false, doneAt: '', note: '' }
  },
  personal: {
    entries: [],
    accountability: { done: false, doneAt: '', note: '' }
  },
  principalDirect: [],
  principalDirectAccountability: { done: false, doneAt: '', note: '' },
  transfers: [
    // { id, date, from: 'main'|'fine'|'temporary', to: 'main'|'fine'|'temporary', amount, note }
  ],
  accountabilityHistory: [
    // { id, closedAt, label, snapshot, leftover, mode }
  ],
  lowBalanceThreshold: 1000
};

FA.loadState = function () {
  try {
    const raw = localStorage.getItem(FA.STORAGE_KEY);
    if (!raw) return structuredClone(FA.defaultState);
    const p = JSON.parse(raw);
    const d = structuredClone(FA.defaultState);
    return {
      ...d, ...p,
      main: { ...d.main, ...(p.main || {}), accountability: { ...d.main.accountability, ...(p.main?.accountability || {}) }, changeLogs: p.main?.changeLogs || [] },
      fine: { ...d.fine, ...(p.fine || {}), accountability: { ...d.fine.accountability, ...(p.fine?.accountability || {}) }, changeLogs: p.fine?.changeLogs || [] },
      temporary: { ...d.temporary, ...(p.temporary || {}), accountability: { ...d.temporary.accountability, ...(p.temporary?.accountability || {}) } },
      personal: { ...d.personal, ...(p.personal || {}), accountability: { ...d.personal.accountability, ...(p.personal?.accountability || {}) } },
      principalDirect: p.principalDirect || [],
      principalDirectAccountability: { ...d.principalDirectAccountability, ...(p.principalDirectAccountability || {}) },
      transfers: p.transfers || [],
      accountabilityHistory: p.accountabilityHistory || []
    };
  } catch {
    return structuredClone(FA.defaultState);
  }
};

FA.state = FA.loadState();

FA.save = function () {
  localStorage.setItem(FA.STORAGE_KEY, JSON.stringify(FA.state));
  if (typeof FA.renderAll === 'function') FA.renderAll();
};
