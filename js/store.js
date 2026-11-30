import * as Sync from "./services/github-sync.js";

const STORAGE_KEY = "fas-studio-v2";
const HISTORY_LIMIT = 5000; // generous permanent history

export const uid = (prefix = "ID") =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

// Local-date string (toISOString() gives the UTC date, which is "yesterday" in Bangladesh before 6am)
export const todayStr = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const escapeHtml = s =>
  (s === null || s === undefined ? "" : String(s))
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Built-in system functions that map to classic entry types / balances */
export function defaultFunctions(board) {
  const isFine = board === "fine";
  const prefix = isFine ? "Fine" : "Main";
  return [
    {
      id: `${board}-fn-income`,
      name: `${prefix} Collection`,
      board,
      kind: "system",
      entryType: "income",
      enabled: true,
      affectsBalance: "personal", // personal | separate | tracking
      description: "Money collected into this institutional collection account",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-expenses`,
      name: "Vouchers & Expenses",
      board,
      kind: "system",
      entryType: "expense",
      enabled: true,
      affectsBalance: "personal",
      description: "Money spent on vouchers / expenses",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-principal`,
      name: "Amount Handed Over",
      board,
      kind: "system",
      entryType: "principal",
      enabled: true,
      affectsBalance: "separate",
      description: "Money handed over to the Principal / institution from this collection",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-hold`,
      name: "Given Out / Lent (to get back)",
      board,
      kind: "system",
      entryType: "change",
      changeTarget: "hold",
      enabled: true,
      affectsBalance: "tracking",
      description: "Money lent or held that is tracked separately",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-change-student`,
      name: "Pending Return to Students",
      board,
      kind: "system",
      entryType: "change",
      changeTarget: "student",
      enabled: true,
      affectsBalance: "tracking",
      description: "Pending change to return to students",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-change-principal`,
      name: "Pending Return to Principal",
      board,
      kind: "system",
      entryType: "change",
      changeTarget: "principal",
      enabled: true,
      affectsBalance: "tracking",
      description: "Pending change related to Principal",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-transfer`,
      name: "Channel Transfer",
      board,
      kind: "system",
      entryType: "transfer",
      enabled: true,
      affectsBalance: "personal",
      description: "Move money between cash / mobile / bank",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    },
    {
      id: `${board}-fn-other`,
      name: "Other / Custom Tracking",
      board,
      kind: "system",
      entryType: "custom",
      enabled: true,
      affectsBalance: "tracking",
      description: "Generic tracking-only records that do not affect personal balance by default",
      links: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      versions: []
    }
  ];
}

export function heldCard(board) {
  return {
    id: `${board}-card-held`,
    title: "Money Held by Others",
    subtitle: "Held ৳{heldGivenTotal} · Received back ৳{heldReleasedTotal} · Still with others",
    formula: "heldOutstanding",
    cols: 6,
    rows: 1,
    accent: "sky",
    format: "currency",
    hidden: false,
    autoHideZero: false,
    functionId: `${board}-fn-held`
  };
}

export function holdMoneyAction(board) {
  return {
    id: `qa-${board}-hold`,
    label: "Someone Holding Money",
    color: "sky",
    presetType: "held",
    presetChannel: "cash",
    functionId: `${board}-fn-held`
  };
}

export function pendingReturnCard(board) {
  return {
    id: `${board}-card-pending`,
    title: "Given Out / Pending (to get back)",
    subtitle: "Given ৳{pendingGivenTotal} · Returned ৳{pendingReturnedTotal} · Outstanding ৳{pendingReturnsTotal}",
    formula: "pendingReturnsTotal",
    cols: 6,
    rows: 1,
    accent: "amber",
    format: "currency",
    hidden: false,
    autoHideZero: false
  };
}

export function giveMoneyAction(board) {
  return {
    id: `qa-${board}-give`,
    label: "Give Money Out (to get back)",
    color: "amber",
    presetType: "change",
    presetChannel: "cash",
    presetChangeTarget: "hold",
    functionId: `${board}-fn-hold`
  };
}

// Non-destructive migration: make sure each board has the dedicated card + quick action
function ensurePendingFeatures(b, board) {
  b.cards = (b.cards || []).filter(c => !(c.id === `${board}-card-change` && c.formula === "pendingReturnsTotal"));
  if (!b.cards.some(c => c.id === `${board}-card-pending`)) {
    const i = b.cards.findIndex(c => c.id === `${board}-card-remaining`);
    b.cards.splice(i >= 0 ? i + 1 : b.cards.length, 0, pendingReturnCard(board));
  }
  b.quickActions = b.quickActions || [];
  if (!b.quickActions.some(q => q.id === `qa-${board}-give`)) b.quickActions.push(giveMoneyAction(board));
  // Hold-by-others was removed: drop its card / button if an earlier version added them
  b.cards = b.cards.filter(c => c.id !== `${board}-card-held`);
  b.quickActions = b.quickActions.filter(q => q.id !== `qa-${board}-hold`);
  return b;
}

export function defaultCards(board) {
  const isFine = board === "fine";
  const prefix = isFine ? "Fine" : "Main";
  return [
    {
      id: `${board}-card-income`,
      title: `${prefix} Collection (Total)`,
      subtitle: "Original total stays fixed · Cash ৳{collectionCash} · Mobile ৳{collectionMobile}",
      formula: "collection",
      cols: 4,
      rows: 1,
      accent: "emerald",
      format: "currency",
      hidden: false,
      autoHideZero: false,
      functionId: `${board}-fn-income`
    },
    {
      id: `${board}-card-expenses`,
      title: "Vouchers & Expenses",
      subtitle: "Today: {todayVouchers} vouchers · Total: {totalVouchers}",
      formula: "expenses",
      cols: 3,
      rows: 1,
      accent: "rose",
      format: "currency",
      hidden: false,
      autoHideZero: false,
      functionId: `${board}-fn-expenses`
    },
    {
      id: `${board}-card-remaining`,
      title: "Available Balance",
      subtitle: "Collection − Expenses − Pending − Held − Handed Over",
      formula: "availableBalance",
      cols: 3,
      rows: 1,
      accent: "violet",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-liquid`,
      title: "Physical Liquid (Till)",
      subtitle: "Cash ৳{cashInHand} · Mobile ৳{mobileBalance}",
      formula: "totalLiquid",
      cols: 3,
      rows: 1,
      accent: "sky",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-principal`,
      title: "Still to Hand Over",
      subtitle: "Given: ৳{givenPrincipalTotal} (Cash ৳{givenPrincipalCash} · Mobile ৳{givenPrincipalMobile})",
      formula: "stillToGivePrincipal",
      cols: 6,
      rows: 1,
      accent: "amber",
      format: "currency",
      hidden: false,
      autoHideZero: false,
      functionId: `${board}-fn-principal`
    },
    {
      id: `${board}-card-sir-owes`,
      title: "Principal / Sir Owes Me",
      subtitle: "Overpaid / advance balance",
      formula: "currentSirOwesMe",
      cols: 3,
      rows: 1,
      accent: "violet",
      format: "currency",
      hidden: false,
      autoHideZero: true
    },
    pendingReturnCard(board)
  ];
}

export function defaultQuickActions(board) {
  if (board === "fine") {
    return [
      giveMoneyAction("fine"),
      {
        id: "qa-fine-cash",
        label: "+ Collect Fine (Cash)",
        color: "emerald",
        presetType: "income",
        presetChannel: "cash",
        presetCategory: "Late Fee Fine",
        presetSession: "2025-2026",
        functionId: "fine-fn-income"
      },
      {
        id: "qa-fine-mobile",
        label: "+ Collect Fine (Mobile)",
        color: "violet",
        presetType: "income",
        presetChannel: "mobile",
        presetCategory: "Late Fee Fine",
        presetSession: "2025-2026",
        functionId: "fine-fn-income"
      },
      {
        id: "qa-fine-voucher",
        label: "+ Fine Voucher",
        color: "rose",
        presetType: "expense",
        presetChannel: "cash",
        presetCategory: "Student Welfare / Activity",
        functionId: "fine-fn-expenses"
      },
      {
        id: "qa-fine-principal-mobile",
        label: "Send Principal via Mobile",
        color: "amber",
        presetType: "principal",
        presetChannel: "mobile",
        presetSourceChannel: "cash",
        functionId: "fine-fn-principal"
      }
    ];
  }
  return [
    giveMoneyAction("main"),
    {
      id: "qa-main-collect",
      label: "+ Collect Income",
      color: "emerald",
      presetType: "income",
      presetChannel: "cash",
      presetCategory: "Certificate Fee",
      presetSession: "2025-2026",
      functionId: "main-fn-income"
    },
    {
      id: "qa-main-marksheet",
      label: "+ Marksheet Fee",
      color: "sky",
      presetType: "income",
      presetChannel: "cash",
      presetCategory: "Marksheet Fee",
      presetSession: "2024-2025",
      functionId: "main-fn-income"
    },
    {
      id: "qa-main-voucher",
      label: "+ Add Voucher",
      color: "rose",
      presetType: "expense",
      presetChannel: "cash",
      presetCategory: "Office & Printing",
      functionId: "main-fn-expenses"
    },
    {
      id: "qa-main-principal-bkash",
      label: "Cash → Principal via Mobile",
      color: "amber",
      presetType: "principal",
      presetChannel: "mobile",
      presetSourceChannel: "cash",
      functionId: "main-fn-principal"
    },
    {
      id: "qa-main-change",
      label: "+ Student / Sir Change",
      color: "orange",
      presetType: "change",
      presetChannel: "cash",
      presetChangeTarget: "student",
      functionId: "main-fn-change-student"
    }
  ];
}

/** Ready-made college events (extendable from the entry form; new ones are remembered) */
export const DEFAULT_EVENTS = [
  "Admission", "Orientation / Freshers' Welcome", "Class Test / Terminal Exam", "Mid-term Exam", "Final / Board Exam",
  "Form Fill-up", "Result Publication", "Certificate / Testimonial Distribution", "Annual Sports", "Cultural Program",
  "Annual Picnic / Study Tour", "National Day (21 Feb / 26 Mar / 16 Dec)", "Farewell / Reception", "Seminar / Workshop",
  "Parent / Teacher Meeting", "Governing Body / Staff Meeting", "Inspection / Visit (DG / Board / Ministry)",
  "Repair & Maintenance", "Office / Daily Running", "Library", "Lab / Practical", "Other Event"
];

/** Ready-made reasons for giving money out (advance) — also extendable */
export const DEFAULT_REASONS = [
  "Advance for work", "Advance for purchase / shopping", "Advance for event arrangement", "Principal's order",
  "Teacher / Staff advance", "Student change to return", "Printing / Photocopy work", "Stationery / Materials",
  "Food / Tea / Hospitality", "Transport / Conveyance", "Repair / Maintenance work", "Electrician / Plumber / Labour",
  "Decoration / Stage / Sound", "Exam duty / Invigilation", "Mobile banking charge / Cash-out fee",
  "Refund to student", "Temporary loan", "Other reason"
];

export function defaultState() {
  return {
    version: 3,
    activeBoard: "main",
    events: [...DEFAULT_EVENTS],
    reasons: [...DEFAULT_REASONS],
    sessions: ["2023-2024", "2024-2025", "2025-2026", "2026-2027"],
    feeCategories: {
      main: [
        "Certificate Fee",
        "Marksheet Fee",
        "Monthly Tuition Fee",
        "Examination Fee",
        "Admission Fee",
        "Registration Fee",
        "IC Card Fee",
        "Testimonial Fee",
        "Other Main Income"
      ],
      fine: [
        "Late Fee Fine",
        "Absence Fine",
        "Library Fine",
        "Discipline / Damage Fine",
        "Other Fine"
      ]
    },
    expenseCategories: [
      "Office & Printing",
      "Photocopy & Stationery",
      "Electricity & Utility",
      "Wi-Fi & Internet",
      "Hospitality & Tea",
      "Transport & Conveyance",
      "Teacher / Staff Allowance",
      "Maintenance & Repair",
      "Miscellaneous Voucher"
    ],
    boards: {
      main: {
        carry: { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0, pendingHold: 0, heldMoney: 0 },
        cards: defaultCards("main"),
        quickActions: defaultQuickActions("main")
      },
      fine: {
        carry: { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0, pendingHold: 0, heldMoney: 0 },
        cards: defaultCards("fine"),
        quickActions: defaultQuickActions("fine")
      }
    },
    functions: [...defaultFunctions("main"), ...defaultFunctions("fine")],
    headings: [],
    entries: [],
    closings: [],
    audit: [],
    accounts: [
      { id: "acct-main", name: "Main Collection", kind: "collection", board: "main", protected: true },
      { id: "acct-fine", name: "Fine Collection", kind: "collection", board: "fine", protected: true },
      { id: "acct-students", name: "Students", kind: "party", board: null, protected: true },
      { id: "acct-principal", name: "Principal", kind: "party", board: null, protected: true },
      { id: "acct-institution", name: "Institution", kind: "party", board: null, protected: true }
    ],
    cashCounters: {
      main: { 1000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, 5: 0, 2: 0, 1: 0 },
      fine: { 1000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, 5: 0, 2: 0, 1: 0 }
    }
  };
}

function ensureFunctionDefaults(list, board) {
  const defaults = defaultFunctions(board);
  const byId = new Map((list || []).map(f => [f.id, f]));
  for (const d of defaults) {
    if (!byId.has(d.id)) {
      byId.set(d.id, { ...d });
    } else {
      // preserve user renames / settings; fill missing fields only
      const existing = byId.get(d.id);
      byId.set(d.id, {
        ...d,
        ...existing,
        kind: existing.kind || d.kind,
        entryType: existing.entryType || d.entryType,
        versions: Array.isArray(existing.versions) ? existing.versions : []
      });
    }
  }
  return [...byId.values()];
}

function sanitize(raw) {
  const d = defaultState();
  if (!raw || typeof raw !== "object") return d;
  const s = { ...d, ...raw };
  s.version = Math.max(Number(raw.version) || 2, 3);
  s.sessions = Array.isArray(raw.sessions) && raw.sessions.length ? raw.sessions : d.sessions;
  s.feeCategories = {
    main: Array.isArray(raw.feeCategories?.main) && raw.feeCategories.main.length ? raw.feeCategories.main : d.feeCategories.main,
    fine: Array.isArray(raw.feeCategories?.fine) && raw.feeCategories.fine.length ? raw.feeCategories.fine : d.feeCategories.fine
  };
  s.events = Array.isArray(raw.events) && raw.events.length ? raw.events : d.events;
  s.reasons = Array.isArray(raw.reasons) && raw.reasons.length ? raw.reasons : d.reasons;
  s.expenseCategories = Array.isArray(raw.expenseCategories) && raw.expenseCategories.length ? raw.expenseCategories : d.expenseCategories;
  s.boards = {
    main: {
      carry: { ...d.boards.main.carry, ...(raw.boards?.main?.carry || {}) },
      cards: Array.isArray(raw.boards?.main?.cards) && raw.boards.main.cards.length ? raw.boards.main.cards : d.boards.main.cards,
      quickActions: Array.isArray(raw.boards?.main?.quickActions) ? raw.boards.main.quickActions : d.boards.main.quickActions
    },
    fine: {
      carry: { ...d.boards.fine.carry, ...(raw.boards?.fine?.carry || {}) },
      cards: Array.isArray(raw.boards?.fine?.cards) && raw.boards.fine.cards.length ? raw.boards.fine.cards : d.boards.fine.cards,
      quickActions: Array.isArray(raw.boards?.fine?.quickActions) ? raw.boards.fine.quickActions : d.boards.fine.quickActions
    }
  };
  ensurePendingFeatures(s.boards.main, "main");
  ensurePendingFeatures(s.boards.fine, "fine");
  // Non-destructive migration of functions
  const rawFns = (Array.isArray(raw.functions) ? raw.functions : []).filter(f => !/-fn-held$/.test(f.id || ""));
  s.functions = [
    ...ensureFunctionDefaults(rawFns.filter(f => f.board === "main" || !f.board), "main"),
    ...ensureFunctionDefaults(rawFns.filter(f => f.board === "fine"), "fine")
  ];
  // Keep any extra custom functions the user already created
  for (const f of rawFns) {
    if (!s.functions.find(x => x.id === f.id)) {
      s.functions.push({
        versions: [],
        deletedAt: null,
        enabled: true,
        affectsBalance: "tracking",
        links: [],
        kind: "custom",
        ...f
      });
    }
  }
  s.headings = Array.isArray(raw.headings) ? raw.headings.map(h => ({
    versions: [],
    deletedAt: null,
    ...h
  })) : [];
  s.entries = Array.isArray(raw.entries) ? raw.entries.map(e => ({
    deletedAt: null,
    versions: Array.isArray(e.versions) ? e.versions : [],
    ...e
  })) : [];
  s.closings = Array.isArray(raw.closings) ? raw.closings : [];
  s.audit = Array.isArray(raw.audit) ? raw.audit : [];
  // Cash counter is per board (old single counter becomes Main's)
  s.cashCounters = {
    main: { ...d.cashCounters.main, ...(raw.cashCounters?.main || raw.cashCounter || {}) },
    fine: { ...d.cashCounters.fine, ...(raw.cashCounters?.fine || {}) }
  };
  delete s.cashCounter;
  s.accounts = Array.isArray(raw.accounts) && raw.accounts.length ? raw.accounts : d.accounts;
  return s;
}

export function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return sanitize(raw);
  } catch {
    return defaultState();
  }
}

export const state = loadState();

export function saveLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error("Failed to save locally", e);
  }
}

/**
 * Permanent history logger.
 * Never permanently erases history. Soft-caps only the very oldest pure audit noise.
 */
export function logAudit(action, detail = "", board = state.activeBoard, meta = {}) {
  const entry = {
    id: uid("AUD"),
    at: new Date().toISOString(),
    board,
    action,
    detail,
    entityType: meta.entityType || null,
    entityId: meta.entityId || null,
    before: meta.before != null ? structuredCloneSafe(meta.before) : null,
    after: meta.after != null ? structuredCloneSafe(meta.after) : null,
    restoredFrom: meta.restoredFrom || null
  };
  state.audit.unshift(entry);
  // Soft cap only if extremely large; keep all important restore/config events
  if (state.audit.length > HISTORY_LIMIT) {
    // Prefer dropping oldest plain "Moved card" style noise first
    const keep = [];
    const dropCandidates = [];
    for (const a of state.audit) {
      const important = a.before || a.after || a.restoredFrom ||
        /restore|backup|delete|rename|function|heading|config|version/i.test(a.action || "");
      if (important) keep.push(a);
      else dropCandidates.push(a);
    }
    const room = HISTORY_LIMIT - keep.length;
    state.audit = [...keep, ...dropCandidates.slice(0, Math.max(0, room))];
  }
}

function structuredCloneSafe(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return obj;
  }
}

export function commit(auditAction = "", auditDetail = "", board = state.activeBoard, meta = {}) {
  if (auditAction) logAudit(auditAction, auditDetail, board, meta);
  saveLocal();
  Sync.changed();
}

/** Snapshot current value into versions[] then apply patch */
export function pushVersion(entity, reason = "edit") {
  if (!entity) return;
  if (!Array.isArray(entity.versions)) entity.versions = [];
  const snap = structuredCloneSafe(entity);
  delete snap.versions; // avoid nesting
  entity.versions.unshift({
    at: new Date().toISOString(),
    reason,
    snapshot: snap
  });
  // Keep last 50 versions per entity
  if (entity.versions.length > 50) entity.versions.length = 50;
  entity.updatedAt = new Date().toISOString();
}

export function restoreVersion(entity, versionIndex, entityType, board) {
  if (!entity || !entity.versions || !entity.versions[versionIndex]) return false;
  const ver = entity.versions[versionIndex];
  const before = structuredCloneSafe(entity);
  pushVersion(entity, `pre-restore from ${ver.at}`);
  const snap = ver.snapshot;
  // Apply snapshot fields except id / versions
  Object.keys(snap).forEach(k => {
    if (k === "id" || k === "versions") return;
    entity[k] = structuredCloneSafe(snap[k]);
  });
  entity.updatedAt = new Date().toISOString();
  entity.deletedAt = snap.deletedAt || null;
  commit(
    `Restored ${entityType} version`,
    `${entity.name || entity.title || entity.id} ← ${ver.at}`,
    board || state.activeBoard,
    {
      entityType,
      entityId: entity.id,
      before,
      after: structuredCloneSafe(entity),
      restoredFrom: ver.at
    }
  );
  return true;
}

export function softDeleteEntity(collection, id, entityType, board) {
  const item = collection.find(x => x.id === id);
  if (!item) return false;
  const before = structuredCloneSafe(item);
  pushVersion(item, "soft-delete");
  item.deletedAt = new Date().toISOString();
  item.updatedAt = item.deletedAt;
  commit(`Soft-deleted ${entityType}`, item.name || item.title || id, board, {
    entityType,
    entityId: id,
    before,
    after: structuredCloneSafe(item)
  });
  return true;
}

export function mergeRemoteState(remoteRaw) {
  const remote = sanitize(remoteRaw);
  let localHadNewer = false;

  const mergeById = (localArr, remoteArr) => {
    const map = new Map();
    for (const item of remoteArr) map.set(item.id, item);
    for (const item of localArr) {
      if (!map.has(item.id)) {
        map.set(item.id, item);
        localHadNewer = true;
      } else {
        const rItem = map.get(item.id);
        if ((item.updatedAt || item.createdAt || "") > (rItem.updatedAt || rItem.createdAt || "")) {
          map.set(item.id, item);
          localHadNewer = true;
        }
      }
    }
    return [...map.values()].sort((a, b) => (b.date || b.createdAt || b.at || "").localeCompare(a.date || a.createdAt || a.at || ""));
  };

  state.entries = mergeById(state.entries, remote.entries);
  state.closings = mergeById(state.closings, remote.closings);
  state.audit = mergeById(state.audit, remote.audit).slice(0, HISTORY_LIMIT);
  state.functions = mergeById(state.functions, remote.functions);
  state.headings = mergeById(state.headings, remote.headings);
  state.sessions = [...new Set([...remote.sessions, ...state.sessions])];
  if (!state.accounts?.length) state.accounts = remote.accounts;
  state.feeCategories.main = [...new Set([...remote.feeCategories.main, ...state.feeCategories.main])];
  state.feeCategories.fine = [...new Set([...remote.feeCategories.fine, ...state.feeCategories.fine])];
  state.expenseCategories = [...new Set([...remote.expenseCategories, ...state.expenseCategories])];
  state.events = [...new Set([...(remote.events || []), ...(state.events || [])])];
  state.reasons = [...new Set([...(remote.reasons || []), ...(state.reasons || [])])];

  if (state.entries.length === remote.entries.length && !localHadNewer) {
    state.boards = remote.boards;
  }

  saveLocal();
  return localHadNewer;
}

export function replaceAllState(nextRaw) {
  const clean = sanitize(nextRaw);
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, clean);
  saveLocal();
  Sync.changed();
}

/** Active (non-deleted) functions for a board */
export function activeFunctions(board = state.activeBoard) {
  return (state.functions || []).filter(f => f.board === board && !f.deletedAt && f.enabled !== false);
}

export function allFunctions(board = state.activeBoard) {
  return (state.functions || []).filter(f => f.board === board);
}

export function activeHeadings(board = state.activeBoard) {
  return (state.headings || []).filter(h => h.board === board && !h.deletedAt);
}
