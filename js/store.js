/**
 * Application state & persistence — the single source of truth for every entry, board, audit record and setting. *
 * WHY THIS WEBSITE EXISTS (read this first)
 * A college staff member collects money (fees, fines, event money) for the institution and hands it to the
 * principal. This app is that person's PERSONAL PROOF RECORD in Bangladeshi Taka (৳): every taka collected, spent,
 * held, lent or handed over is written down with date, channel (cash / bKash / bank) and a note, so the person can
 * always show where every penny is — and exactly where money is missing, if any.
 * Main money and Fine money are separate boards. Nothing is permanently deleted; every change is kept in history.
 * Backups live only in the private GitHub repo (no local backup files).
 */
import * as Sync from "./services/github-sync.js";

const STORAGE_KEY = "fas-studio-v2";
const HISTORY_LIMIT = 50000; // Keep full activity history — never wipe user trail

export const uid = (prefix = "ID") =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export const todayStr = () => {
  const d = new Date();
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const escapeHtml = s =>
  (s === null || s === undefined ? "" : String(s))
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function defaultFunctions(board) {
  const isFine = board === "fine";
  const prefix = isFine ? "Fine" : "Main";
  return [
    { id: `${board}-fn-income`, name: `${prefix} Collection`, board, kind: "system", entryType: "income", enabled: true, affectsBalance: "personal", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-expenses`, name: "Vouchers & Expenses", board, kind: "system", entryType: "expense", enabled: true, affectsBalance: "personal", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-principal`, name: "Amount Handed Over", board, kind: "system", entryType: "principal", enabled: true, affectsBalance: "separate", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-hold`, name: "Given Out / Advance (to get back)", board, kind: "system", entryType: "change", changeTarget: "hold", enabled: true, affectsBalance: "tracking", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-change-student`, name: "Pending Return to Students", board, kind: "system", entryType: "change", changeTarget: "student", enabled: true, affectsBalance: "tracking", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-change-principal`, name: "Pending Return to Principal", board, kind: "system", entryType: "change", changeTarget: "principal", enabled: true, affectsBalance: "tracking", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-transfer`, name: "Channel Transfer", board, kind: "system", entryType: "transfer", enabled: true, affectsBalance: "personal", links: [], deletedAt: null, versions: [] },
    { id: `${board}-fn-other`, name: "Other / Custom Tracking", board, kind: "system", entryType: "custom", enabled: true, affectsBalance: "tracking", links: [], deletedAt: null, versions: [] }
  ];
}

export function pendingReturnCard(board) {
  return {
    id: `${board}-card-pending`,
    title: "Given Out / Pending (to get back)",
    subtitle: "Given ৳{pendingGivenTotal} · Returned ৳{pendingReturnedTotal} · Still to get back ৳{stillToGetBack}",
    formula: "stillToGetBack",
    cols: 4,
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
    label: "+ Give Advance / Money Out",
    color: "amber",
    presetType: "change",
    presetChannel: "cash",
    presetChangeTarget: "hold"
  };
}

function ensurePendingFeatures(b, board) {
  b.cards = (b.cards || []).filter(c => !(c.id === `${board}-card-change` && c.formula === "pendingReturnsTotal") && c.id !== `${board}-card-held`);
  if (!b.cards.some(c => c.id === `${board}-card-pending`)) {
    const i = b.cards.findIndex(c => c.id === `${board}-card-remaining`);
    b.cards.splice(i >= 0 ? i + 1 : b.cards.length, 0, pendingReturnCard(board));
  }
  b.quickActions = (b.quickActions || []).filter(q => q.id !== `qa-${board}-hold`);
  if (!b.quickActions.some(q => q.id === `qa-${board}-give`)) b.quickActions.push(giveMoneyAction(board));
  return b;
}

export function defaultCards(board) {
  const isFine = board === "fine";
  const prefix = isFine ? "Fine" : "Main";
  return [
    {
      id: `${board}-card-income`,
      title: `${prefix} Collection (Total)`,
      subtitle: "Cash ৳{collectionCash} · Mobile ৳{collectionMobile} · Bank ৳{collectionBank}",
      formula: "collection",
      cols: 4,
      rows: 1,
      accent: "emerald",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-expenses`,
      title: "Vouchers & Expenses",
      subtitle: "Today: {todayVouchers} vouchers · Total: {totalVouchers} (incl. advance spent)",
      formula: "expenses",
      cols: 4,
      rows: 1,
      accent: "rose",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-remaining`,
      title: "Left With Me Now (Available)",
      subtitle: "Collection − Expenses − Pending − Handed Over",
      formula: "availableBalance",
      cols: 4,
      rows: 1,
      accent: "violet",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-principal`,
      title: "Must Return to Principal",
      subtitle: "Handed Over: ৳{givenPrincipalTotal} (Cash ৳{givenPrincipalCash} · Mobile ৳{givenPrincipalMobile})",
      formula: "stillToGivePrincipal",
      cols: 4,
      rows: 1,
      accent: "amber",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-sir-owes`,
      title: "Principal Owes Me (Reimburse)",
      subtitle: "Spent more than collected / overpaid",
      formula: "currentSirOwesMe",
      cols: 4,
      rows: 1,
      accent: "violet",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-change-back`,
      title: "Change I Must Return",
      subtitle: "To Students: ৳{pendingStudent} · To Principal: ৳{pendingPrincipal}",
      formula: "holdingForOthers",
      cols: 4,
      rows: 1,
      accent: "rose",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    pendingReturnCard(board),
    {
      id: `${board}-card-liquid`,
      title: "Physical Drawer / Liquid",
      subtitle: "Cash ৳{cashInHand} · Mobile ৳{mobileBalance} · Bank ৳{bankBalance}",
      formula: "totalLiquid",
      cols: 4,
      rows: 1,
      accent: "sky",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-after-return`,
      title: "Balance After All Returns",
      subtitle: "Left With Me + Still to Get Back from Advances",
      formula: "availableBalance + stillToGetBack",
      cols: 4,
      rows: 1,
      accent: "emerald",
      format: "currency",
      hidden: false,
      autoHideZero: false
    }
  ];
}

export function defaultQuickActions(board) {
  if (board === "fine") {
    return [
      {
        id: "qa-fine-cash",
        label: "+ Collect Fine (Cash)",
        color: "emerald",
        presetType: "income",
        presetChannel: "cash"
      },
      {
        id: "qa-fine-mobile",
        label: "+ Collect Fine (Mobile)",
        color: "violet",
        presetType: "income",
        presetChannel: "mobile"
      },
      {
        id: "qa-fine-voucher",
        label: "+ Fine Voucher / Expense",
        color: "rose",
        presetType: "expense",
        presetChannel: "cash"
      },
      giveMoneyAction("fine"),
      {
        id: "qa-fine-principal-mobile",
        label: "Hand Over to Principal",
        color: "sky",
        presetType: "principal",
        presetChannel: "cash",
        presetSourceChannel: "cash"
      },
      {
        id: "qa-fine-change",
        label: "+ Change to Return",
        color: "orange",
        presetType: "change",
        presetChannel: "cash",
        presetChangeTarget: "student"
      }
    ];
  }
  return [
    {
      id: "qa-main-collect",
      label: "+ Collect Fee (Cash)",
      color: "emerald",
      presetType: "income",
      presetChannel: "cash"
    },
    {
      id: "qa-main-mobile",
      label: "+ Collect Fee (Mobile)",
      color: "sky",
      presetType: "income",
      presetChannel: "mobile"
    },
    {
      id: "qa-main-voucher",
      label: "+ Expense Voucher",
      color: "rose",
      presetType: "expense",
      presetChannel: "cash"
    },
    giveMoneyAction("main"),
    {
      id: "qa-main-principal-bkash",
      label: "Hand Over to Principal",
      color: "violet",
      presetType: "principal",
      presetChannel: "cash",
      presetSourceChannel: "cash"
    },
    {
      id: "qa-main-change",
      label: "+ Change to Return",
      color: "orange",
      presetType: "change",
      presetChannel: "cash",
      presetChangeTarget: "student"
    }
  ];
}

export const DEFAULT_EVENTS = [
  "Admission",
  "Orientation / Freshers' Welcome",
  "Class Test / Terminal Exam",
  "Mid-term Exam",
  "Final / Board Exam",
  "Form Fill-up",
  "Result Publication",
  "Certificate / Testimonial Distribution",
  "Marksheet / Transcript Issue",
  "Monthly Fee Collection Day",
  "Late Fine Drive",
  "Annual Sports",
  "Cultural Program",
  "Annual Picnic / Study Tour",
  "Excursion / Educational Tour",
  "National Day (21 Feb / 26 Mar / 16 Dec)",
  "Victory Day / Independence Day Program",
  "Milad / Religious Observance",
  "Farewell / Reception",
  "Teacher / Staff Farewell Contribution",
  "Seminar / Workshop",
  "Parent / Teacher Meeting",
  "Governing Body / Staff Meeting",
  "Inspection / Visit (DG / Board / Ministry)",
  "Generator / Fuel Emergency",
  "Exam Printing / Question Paper",
  "Repair & Maintenance",
  "Electricity / Utility Bill",
  "Wi-Fi / Internet Bill",
  "Office / Daily Running",
  "Library",
  "Lab / Practical",
  "Student Refund / Adjustment",
  "Team / Class Fund (Temp Holding)",
  "Other Event"
];

export const DEFAULT_REASONS = [
  "Advance for purchase / shopping",
  "Advance for work",
  "Advance for event arrangement",
  "Principal's order",
  "Teacher / Staff advance",
  "Student change to return",
  "Printing / Photocopy work",
  "Stationery / Materials",
  "Food / Tea / Hospitality",
  "Transport / Conveyance",
  "Repair / Maintenance work",
  "Electrician / Plumber / Labour",
  "Decoration / Stage / Sound",
  "Exam duty / Invigilation",
  "Mobile banking charge / Cash-out fee",
  "Refund to student",
  "Other reason"
];

export function defaultState() {
  return {
    version: 4,
    activeBoard: "main",
    events: [...DEFAULT_EVENTS],
    reasons: [...DEFAULT_REASONS],
    sessions: [
      "2026-2027 (Current)",
      "2025-2026 (Current)",
      "Former / Ex-Student (Bokeya & Documents)"
    ],
    feeCategories: {
      main: [
        "Monthly Fee",
        "Certificate Fee",
        "Testimonial Fee",
        "Marksheet Fee",
        "Old Bokeya / Due Payment",
        "Examination Fee",
        "Admission Fee",
        "Registration Fee",
        "IC Card Fee",
        "Other Main Fee"
      ],
      fine: [
        "Late Fee Fine",
        "Absence Fine",
        "Library Fine",
        "Lab / Practical Fine",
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
      "Event Arrangement",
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
    },
    personalExpenses: [],
    holdingPools: [],
    // Physical cash verification checks (timestamped per pool)
    cashVerifications: {
      main: { physical: null, checkedAt: null, note: "" },
      fine: { physical: null, checkedAt: null, note: "" },
      temporary: { physical: null, checkedAt: null, note: "" },
      personal: { physical: null, checkedAt: null, note: "" }
    },
    // Cross-pool borrowings (Fine/Temp → Main) with unpaid tracking
    crossPoolBorrows: [],
    // Fine CASE register: one record per student fine (payments are Fine-board income entries with caseId)
    fineCases: []
  };
}

function ensureFunctionDefaults(list, board) {
  const defaults = defaultFunctions(board);
  const byId = new Map((list || []).map(f => [f.id, f]));
  for (const d of defaults) {
    if (!byId.has(d.id)) byId.set(d.id, { ...d });
    else {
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
  s.version = Math.max(Number(raw.version) || 2, 4);
  const rawSess = Array.isArray(raw.sessions) && raw.sessions.length ? raw.sessions : [];
  const mergedSess = [...new Set([...d.sessions, ...rawSess.filter(x => !["2026-2027", "2025-2026"].includes(x))])];
  s.sessions = mergedSess;
  // Ensure "Monthly Fee" is always the first main category (migration-safe)
  let mainCats = Array.isArray(raw.feeCategories?.main) && raw.feeCategories.main.length
    ? [...raw.feeCategories.main]
    : [...d.feeCategories.main];
  // Migrate legacy name "Monthly Tuition Fee" -> "Monthly Fee"
  for (let i = 0; i < mainCats.length; i++) {
    if (mainCats[i] === "Monthly Tuition Fee") mainCats[i] = "Monthly Fee";
  }
  mainCats = [...new Set(mainCats)];
  const mtfIdx = mainCats.indexOf("Monthly Fee");
  if (mtfIdx > 0) {
    mainCats.splice(mtfIdx, 1);
    mainCats.unshift("Monthly Fee");
  } else if (mtfIdx < 0) {
    mainCats.unshift("Monthly Fee");
  }
  s.feeCategories = {
    main: mainCats,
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

  const rawFns = (Array.isArray(raw.functions) ? raw.functions : []).filter(f => !/-fn-held$/.test(f.id || ""));
  s.functions = [
    ...ensureFunctionDefaults(rawFns.filter(f => f.board === "main" || !f.board), "main"),
    ...ensureFunctionDefaults(rawFns.filter(f => f.board === "fine"), "fine")
  ];
  for (const f of rawFns) {
    if (!s.functions.find(x => x.id === f.id)) {
      s.functions.push({ versions: [], deletedAt: null, enabled: true, affectsBalance: "tracking", links: [], kind: "custom", ...f });
    }
  }
  s.headings = Array.isArray(raw.headings) ? raw.headings.map(h => ({ versions: [], deletedAt: null, ...h })) : [];
  s.entries = Array.isArray(raw.entries) ? raw.entries.map(e => ({
    deletedAt: null,
    versions: Array.isArray(e.versions) ? e.versions : [],
    ...e,
    amount: Number.isFinite(Number(e.amount)) ? Math.round(Math.max(0, Number(e.amount)) * 100) / 100 : 0
  })) : [];
  s.closings = Array.isArray(raw.closings) ? raw.closings : [];
  s.audit = Array.isArray(raw.audit) ? raw.audit : [];
  s.cashCounters = {
    main: { ...d.cashCounters.main, ...(raw.cashCounters?.main || raw.cashCounter || {}) },
    fine: { ...d.cashCounters.fine, ...(raw.cashCounters?.fine || {}) }
  };
  delete s.cashCounter;
  s.accounts = Array.isArray(raw.accounts) && raw.accounts.length ? raw.accounts : d.accounts;
  s.personalExpenses = Array.isArray(raw.personalExpenses) ? raw.personalExpenses.map(p => ({
    deletedAt: null,
    kind: p.kind || "expense",
    channel: p.channel || "cash",
    ...p
  })) : [];
  s.holdingPools = Array.isArray(raw.holdingPools) ? raw.holdingPools.map(pool => ({
    deletedAt: null,
    items: Array.isArray(pool.items) ? pool.items : [],
    ...pool
  })) : [];
  // Physical cash verification state (non-destructive migration; keeps per-team hold:* keys)
  const cv = raw.cashVerifications || {};
  s.cashVerifications = {
    main: { physical: null, checkedAt: null, note: "", ...(cv.main || {}) },
    fine: { physical: null, checkedAt: null, note: "", ...(cv.fine || {}) },
    temporary: { physical: null, checkedAt: null, note: "", ...(cv.temporary || {}) },
    personal: { physical: null, checkedAt: null, note: "", ...(cv.personal || {}) }
  };
  for (const [k, v] of Object.entries(cv)) {
    if (k.startsWith("hold:") && v && typeof v === "object") {
      s.cashVerifications[k] = { physical: null, checkedAt: null, note: "", ...v };
    }
  }
  // Cross-pool borrowings
  s.crossPoolBorrows = Array.isArray(raw.crossPoolBorrows)
    ? raw.crossPoolBorrows.map(b => ({
        deletedAt: null,
        status: b.status || "UNPAID",
        ...b
      }))
    : [];
  s.fineCases = Array.isArray(raw.fineCases)
    ? raw.fineCases.map(c => ({ deletedAt: null, waivedAt: null, ...c }))
    : [];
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
    return true;
  } catch (e) {
    console.error("Failed to save locally", e);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("fas-storage-error", { detail: e }));
    }
    return false;
  }
}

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
  // Never discard activity that has snapshots or entity links.
  // Only when far over limit, drop the oldest pure "noise" toasts (no before/after).
  if (state.audit.length > HISTORY_LIMIT) {
    const keep = [];
    const dropCandidates = [];
    for (const a of state.audit) {
      const important = a.before != null || a.after != null || a.restoredFrom || a.entityId ||
        /restore|backup|delete|soft-delete|rename|config|version|closing|borrow|verify|return|settle/i.test(a.action || "");
      if (important) keep.push(a);
      else dropCandidates.push(a);
    }
    // Prefer keeping ALL important entries even if slightly over limit
    if (keep.length <= HISTORY_LIMIT) {
      const room = HISTORY_LIMIT - keep.length;
      state.audit = [...keep, ...dropCandidates.slice(0, Math.max(0, room))];
    } else {
      state.audit = keep; // keep every snapshot-bearing record
    }
  }
}

export function structuredCloneSafe(obj) {
  try { return JSON.parse(JSON.stringify(obj)); } catch { return obj; }
}

export function commit(auditAction = "", auditDetail = "", board = state.activeBoard, meta = {}) {
  if (auditAction) logAudit(auditAction, auditDetail, board, meta);
  saveLocal();
  Sync.changed();
}

export function pushVersion(entity, reason = "edit") {
  if (!entity) return;
  if (!Array.isArray(entity.versions)) entity.versions = [];
  const snap = structuredCloneSafe(entity);
  delete snap.versions;
  entity.versions.unshift({ at: new Date().toISOString(), reason, snapshot: snap });
  if (entity.versions.length > 50) entity.versions.length = 50;
  entity.updatedAt = new Date().toISOString();
}

export function restoreVersion(entity, versionIndex, entityType, board) {
  if (!entity || !entity.versions || !entity.versions[versionIndex]) return false;
  const ver = entity.versions[versionIndex];
  const before = structuredCloneSafe(entity);
  pushVersion(entity, `pre-restore from ${ver.at}`);
  const snap = ver.snapshot;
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
    { entityType, entityId: entity.id, before, after: structuredCloneSafe(entity), restoredFrom: ver.at }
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

/** Undoes a soft-delete: clears deletedAt, logs audit, keeps full history. */
export function softRestoreEntity(collection, id, entityType, board) {
  const item = collection.find(x => x.id === id);
  if (!item || !item.deletedAt) return false;
  const before = structuredCloneSafe(item);
  pushVersion(item, "restore");
  item.deletedAt = null;
  item.updatedAt = new Date().toISOString();
  commit(`Restored ${entityType}`, item.name || item.title || item.note || id, board, {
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
  state.personalExpenses = mergeById(state.personalExpenses || [], remote.personalExpenses || []);
  state.holdingPools = mergeById(state.holdingPools || [], remote.holdingPools || []);
  state.crossPoolBorrows = mergeById(state.crossPoolBorrows || [], remote.crossPoolBorrows || []);
  state.fineCases = mergeById(state.fineCases || [], remote.fineCases || []);
  state.accounts = mergeById(state.accounts || [], remote.accounts || []);
  for (const boardName of ["main", "fine"]) {
    const localBoard = state.boards[boardName] || { carry: {}, cards: [], quickActions: [] };
    const remoteBoard = remote.boards?.[boardName] || { carry: {}, cards: [], quickActions: [] };
    const mergeIdList = (localList, remoteList) => {
      const map = new Map();
      for (const item of remoteList || []) if (item?.id) map.set(item.id, item);
      for (const item of localList || []) if (item?.id) map.set(item.id, item);
      return [...map.values()];
    };
    state.boards[boardName] = {
      carry: { ...(remoteBoard.carry || {}), ...(localBoard.carry || {}) },
      cards: mergeIdList(localBoard.cards, remoteBoard.cards),
      quickActions: mergeIdList(localBoard.quickActions, remoteBoard.quickActions)
    };
  }
  // Prefer newer cash verification timestamps
  for (const pool of new Set([
    "main", "fine", "temporary", "personal",
    ...Object.keys(state.cashVerifications || {}),
    ...Object.keys(remote.cashVerifications || {})
  ])) {
    const loc = state.cashVerifications?.[pool] || {};
    const rem = remote.cashVerifications?.[pool] || {};
    // Count history is evidence: never lose a count — union both sides by timestamp, newest first.
    const hist = new Map();
    for (const h of [...(loc.history || []), ...(rem.history || [])]) hist.set(h.at, h);
    const merged = [...hist.values()].sort((a, b) => b.at.localeCompare(a.at));
    if ((rem.checkedAt || "") > (loc.checkedAt || "")) {
      state.cashVerifications[pool] = { ...loc, ...rem, history: merged };
    } else if (merged.length) {
      state.cashVerifications[pool] = { ...loc, history: merged };
    }
  }
  state.sessions = [...new Set([...remote.sessions, ...state.sessions])];
  if (!state.accounts?.length) state.accounts = remote.accounts;
  // Keep Monthly Fee first after merge
  const mergedMain = [...new Set([...remote.feeCategories.main, ...state.feeCategories.main])];
  const mIdx = mergedMain.indexOf("Monthly Fee");
  if (mIdx > 0) { mergedMain.splice(mIdx, 1); mergedMain.unshift("Monthly Fee"); }
  else if (mIdx < 0) mergedMain.unshift("Monthly Fee");
  state.feeCategories.main = mergedMain;
  state.feeCategories.fine = [...new Set([...remote.feeCategories.fine, ...state.feeCategories.fine])];
  state.expenseCategories = [...new Set([...remote.expenseCategories, ...state.expenseCategories])];
  state.events = [...new Set([...(remote.events || []), ...(state.events || [])])];
  state.reasons = [...new Set([...(remote.reasons || []), ...(state.reasons || [])])];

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

export function activeFunctions(board = state.activeBoard) {
  return (state.functions || []).filter(f => f.board === board && !f.deletedAt && f.enabled !== false);
}

export function allFunctions(board = state.activeBoard) {
  return (state.functions || []).filter(f => f.board === board);
}

export function activeHeadings(board = state.activeBoard) {
  return (state.headings || []).filter(h => h.board === board && !h.deletedAt);
}

/** Returns all headings (including soft-deleted/archived) for a board. */
export function allHeadings(board = state.activeBoard) {
  return (state.headings || []).filter(h => h.board === board);
}
