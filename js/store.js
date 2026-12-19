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
    title: "Advances still out (Main)",
    subtitle: "Given ৳{pendingGivenTotal} · Back ৳{pendingReturnedTotal} · Still out ৳{stillToGetBack} — not expense until settled",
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
  // Fine never shows Given Out / Advance cards
  if (board === "fine") {
    b.cards = (b.cards || []).filter(c => c.id !== "fine-card-pending" && c.formula !== "stillToGetBack");
    b.quickActions = (b.quickActions || []).filter(q => q.id !== "qa-fine-give" && q.id !== "qa-fine-hold");
  } else {
    const pendingDef = pendingReturnCard(board);
    const existingPending = (b.cards || []).find(c => c.id === `${board}-card-pending`);
    if (!existingPending) {
      const i = b.cards.findIndex(c => c.id === `${board}-card-remaining`);
      b.cards.splice(i >= 0 ? i + 1 : b.cards.length, 0, pendingDef);
    } else {
      existingPending.title = pendingDef.title;
      existingPending.subtitle = pendingDef.subtitle;
      existingPending.formula = pendingDef.formula;
    }
    // Main: card for amount owed to Fine (Main took / missing Fine money)
    const fineOwesDef = {
      id: "main-card-owes-fine",
      title: "Main owes Fine",
      subtitle: "Fine cash Main took — return this to Fine when you have it",
      formula: "loansFromFine",
      cols: 4,
      rows: 1,
      accent: "amber",
      format: "currency",
      hidden: false,
      autoHideZero: true
    };
    const existingOwes = (b.cards || []).find(c => c.id === "main-card-owes-fine");
    if (!existingOwes) {
      const i = b.cards.findIndex(c => c.id === "main-card-expenses");
      b.cards.splice(i >= 0 ? i + 1 : b.cards.length, 0, fineOwesDef);
    } else {
      Object.assign(existingOwes, { title: fineOwesDef.title, subtitle: fineOwesDef.subtitle, formula: fineOwesDef.formula, autoHideZero: true });
    }
    b.cards = (b.cards || []).filter(c => c.id !== "main-card-loans");
    b.quickActions = (b.quickActions || []).filter(q => q.id !== `qa-${board}-hold`);
    if (!b.quickActions.some(q => q.id === `qa-${board}-give`)) b.quickActions.push(giveMoneyAction(board));
  }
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
      subtitle: "Vouchers ৳{voucherExpenses} + Advance spent ৳{advanceSpentExpenses} · Today {todayVouchers} · Total {totalVouchers}",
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
      subtitle: "Safe to feel this is yours: collection − expenses − given out still open − handed over",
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
    ...(board === "main" ? [pendingReturnCard(board)] : []),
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
  "Online Admission",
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
  "Eid Observance",
  "Farewell / Reception",
  "Teacher / Staff Farewell Contribution",
  "Seminar / Workshop",
  "Parent / Guardian Meeting",
  "Governing Body / Staff Meeting",
  "Inspection / Visit (DG / Board / Ministry)",
  "Centre Visit / Board Centre",
  "Home Visit (Admission)",
  "Generator / Fuel Emergency",
  "Exam Printing / Question Paper",
  "OMR / Admit Card Printing",
  "Repair & Maintenance",
  "Electricity / Utility Bill",
  "Wi-Fi / Internet Bill",
  "Office / Daily Running",
  "Library",
  "Lab / Practical / ICT Practical",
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
  "Board travel / Centre travel",
  "Home visit (admission)",
  "Repair / Maintenance work",
  "Electrician / Plumber / Labour",
  "Decoration / Stage / Sound",
  "Banner / Leaflet / Crest",
  "Exam duty / Invigilation",
  "Mobile banking charge / Cash-out fee",
  "Bank charge",
  "Eid bonus / Festival allowance",
  "Refund to student",
  "Other reason"
];

/** Apply theme to <html> and theme-color meta. Safe to call any time. */
export function applyTheme(theme) {
  const t = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
  document.body.classList.toggle("dark-theme", t === "dark");
  document.body.classList.toggle("light-theme", t === "light");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "light" ? "#f4f6fa" : "#0d1015");
}

/** Toggle dark ↔ light, persist, re-apply. Returns the new theme. */
export function toggleTheme() {
  const next = (state.theme === "light") ? "dark" : "light";
  state.theme = next;
  applyTheme(next);
  commit("Theme changed", next === "light" ? "Light mode" : "Dark mode", state.activeBoard);
  return next;
}

export function defaultState() {
  return {
    version: 5,
    activeBoard: "main",
    theme: "dark", // "dark" | "light" — UI preference only; does not affect ledger data
    events: [...DEFAULT_EVENTS],
    reasons: [...DEFAULT_REASONS],
    sessions: [
      "2026-2027 (Current)",
      "2025-2026 (Current)",
      "Former / Ex-Student (Bokeya & Documents)"
    ],
    feeCategories: {
      // Order matches real college monthly registers (English labels only)
      main: [
        "Monthly Fee",
        "Admission Fee",
        "Online Admission",
        "Examination Fee",
        "Session Fee",
        "Admit & Registration Fee",
        "Form Fill-up Fee",
        "ID Card Fee",
        "Certificate Fee",
        "Testimonial Fee",
        "Marksheet Fee",
        "Prospectus Fee",
        "Syllabus Fee",
        "ICT / Practical Fee",
        "Software / App Fee",
        "Board Fee Collection",
        "Retake Fee",
        "FDR & Interest",
        "Event / Picnic / Farewell Income",
        "Old Bokeya / Due Payment",
        "Miscellaneous Income"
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
      // First item is the default in expense dropdown — do not put Teacher Salary first
      "Photocopy",
      "Stationery",
      "Office Equipment",
      "Mobile Recharge",
      "Tea / Hospitality",
      "Transport & Conveyance",
      "Board Travel",
      "Home Visit",
      "Guardian Meeting",
      "Room Rent",
      "Wi-Fi / Internet",
      "Electricity & Gas",
      "Repair & Renovation",
      "Sanitary Service",
      "ID Card Printing",
      "Banner / Leaflet / Crest",
      "Meeting Entertainment",
      "Eid Bonus",
      "Centre Visit / Fee",
      "Event / Farewell Program",
      "Bank Charge",
      "Online Ads",
      "Teacher / Staff Allowance",
      "Teacher Salary",
      "Miscellaneous Expense"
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
    // Extra Fine accounts (same rules as Fine: collect-only, can lend to Main). Separate totals by reason/name.
    // Prefer holdingPools with kind:"secondaryFine"; this array is legacy-compatible alias if needed.
    secondaryFines: [],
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
    fineCases: [],
    // Personal dashboard notes / reminders (not money — only memory aids)
    reminders: []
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
  s.version = Math.max(Number(raw.version) || 2, 5);
  s.theme = "dark"; // Dark only — light theme not used
  const rawSess = Array.isArray(raw.sessions) && raw.sessions.length ? raw.sessions : [];
  const mergedSess = [...new Set([...d.sessions, ...rawSess.filter(x => !["2026-2027", "2025-2026"].includes(x))])];
  s.sessions = mergedSess;
  // Merge fee categories: keep user/custom names, add any new defaults, Monthly Fee always first
  let mainCats = Array.isArray(raw.feeCategories?.main) && raw.feeCategories.main.length
    ? [...raw.feeCategories.main]
    : [];
  // Legacy renames (never lose old labels — map to clearer English)
  const mainRenames = {
    "Monthly Tuition Fee": "Monthly Fee",
    "IC Card Fee": "ID Card Fee",
    "Other Main Fee": "Miscellaneous Income",
    "Registration Fee": "Admit & Registration Fee"
  };
  for (let i = 0; i < mainCats.length; i++) {
    if (mainRenames[mainCats[i]]) mainCats[i] = mainRenames[mainCats[i]];
  }
  // Union with current defaults so upgrades pick up new college categories
  mainCats = [...new Set([...d.feeCategories.main, ...mainCats])];
  const mtfIdx = mainCats.indexOf("Monthly Fee");
  if (mtfIdx > 0) {
    mainCats.splice(mtfIdx, 1);
    mainCats.unshift("Monthly Fee");
  } else if (mtfIdx < 0) {
    mainCats.unshift("Monthly Fee");
  }
  let fineCats = Array.isArray(raw.feeCategories?.fine) && raw.feeCategories.fine.length
    ? [...raw.feeCategories.fine]
    : [];
  fineCats = [...new Set([...d.feeCategories.fine, ...fineCats])];
  s.feeCategories = { main: mainCats, fine: fineCats };

  // Merge events & reasons the same way (additive, never drop user values)
  s.events = Array.isArray(raw.events) && raw.events.length
    ? [...new Set([...d.events, ...raw.events])]
    : [...d.events];
  s.reasons = Array.isArray(raw.reasons) && raw.reasons.length
    ? [...new Set([...d.reasons, ...raw.reasons])]
    : [...d.reasons];

  // Expense categories: merge defaults + user, with a few legacy renames
  let expCats = Array.isArray(raw.expenseCategories) && raw.expenseCategories.length
    ? [...raw.expenseCategories]
    : [];
  const expRenames = {
    "Office & Printing": "Office Equipment",
    "Photocopy & Stationery": "Photocopy",
    "Electricity & Utility": "Electricity & Gas",
    "Hospitality & Tea": "Tea / Hospitality",
    "Maintenance & Repair": "Repair & Renovation",
    "Event Arrangement": "Event / Farewell Program",
    "Miscellaneous Voucher": "Miscellaneous Expense"
  };
  for (let i = 0; i < expCats.length; i++) {
    if (expRenames[expCats[i]]) expCats[i] = expRenames[expCats[i]];
  }
  s.expenseCategories = [...new Set([...d.expenseCategories, ...expCats])];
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
    ...e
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
    kind: pool.kind || "temp",
    items: Array.isArray(pool.items) ? pool.items : [],
    ...pool
  })) : [];
  // Migrate any standalone secondaryFines into holdingPools (kind secondaryFine)
  const rawSec = Array.isArray(raw.secondaryFines) ? raw.secondaryFines : [];
  for (const sf of rawSec) {
    if (!sf || sf.deletedAt) continue;
    if (s.holdingPools.some(p => p.id === sf.id)) continue;
    s.holdingPools.push({
      id: sf.id || `sf-${Date.now()}`,
      title: sf.name || sf.title || "Second Fine",
      name: sf.name || sf.title || "Second Fine",
      kind: "secondaryFine",
      reason: sf.reason || sf.note || "",
      items: Array.isArray(sf.items) ? sf.items : [],
      deletedAt: null,
      closedAt: sf.closedAt || null,
      createdAt: sf.createdAt || new Date().toISOString()
    });
  }
  s.secondaryFines = [];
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
  s.reminders = Array.isArray(raw.reminders)
    ? raw.reminders.map(r => ({
        done: false,
        pinned: false,
        deletedAt: null,
        createdAt: null,
        updatedAt: null,
        ...r
      }))
    : [];
  return s;
}

/** Active (not soft-deleted) reminders, pinned first, then newest. */
export function activeReminders() {
  return (state.reminders || [])
    .filter(r => !r.deletedAt)
    .sort((a, b) => {
      if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
      if (!!a.done !== !!b.done) return a.done ? 1 : -1;
      return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
    });
}

export function addReminder(text, { pinned = false } = {}) {
  const body = String(text || "").trim();
  if (!body) return null;
  const now = new Date().toISOString();
  const row = {
    id: uid("NOTE"),
    text: body,
    pinned: !!pinned,
    done: false,
    deletedAt: null,
    createdAt: now,
    updatedAt: now
  };
  if (!Array.isArray(state.reminders)) state.reminders = [];
  state.reminders.unshift(row);
  commit("Added reminder note", body.slice(0, 80), state.activeBoard, {
    entityType: "reminders",
    entityId: row.id,
    after: structuredCloneSafe(row)
  });
  return row;
}

export function updateReminder(id, patch) {
  const row = (state.reminders || []).find(r => r.id === id);
  if (!row || row.deletedAt) return false;
  const before = structuredCloneSafe(row);
  if (patch.text != null) row.text = String(patch.text).trim();
  if (patch.done != null) row.done = !!patch.done;
  if (patch.pinned != null) row.pinned = !!patch.pinned;
  row.updatedAt = new Date().toISOString();
  commit("Updated reminder note", (row.text || "").slice(0, 80), state.activeBoard, {
    entityType: "reminders",
    entityId: id,
    before,
    after: structuredCloneSafe(row)
  });
  return true;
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
  state.reminders = mergeById(state.reminders || [], remote.reminders || []);
  // Prefer newer cash verification timestamps
  for (const pool of ["main", "fine", "temporary", "personal"]) {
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
