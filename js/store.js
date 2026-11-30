import * as Sync from "./services/github-sync.js";

const STORAGE_KEY = "fas-studio-v2";

export const uid = (prefix = "ID") =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

export const todayStr = () => new Date().toISOString().slice(0, 10);

export function defaultCards(board) {
  const isFine = board === "fine";
  const prefix = isFine ? "Fine" : "Main";
  return [
    {
      id: `${board}-card-income`,
      title: `${prefix} Income`,
      subtitle: "Cash ৳{incomeCash} · Mobile ৳{incomeMobile}",
      formula: "income",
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
      subtitle: "Today: {todayVouchers} vouchers · Total: {totalVouchers}",
      formula: "expenses",
      cols: 4,
      rows: 1,
      accent: "rose",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-liquid`,
      title: "Available Balance",
      subtitle: "Cash ৳{cashInHand} · Mobile ৳{mobileBalance}",
      formula: "totalLiquid",
      cols: 4,
      rows: 1,
      accent: "sky",
      format: "currency",
      hidden: false,
      autoHideZero: false
    },
    {
      id: `${board}-card-principal`,
      title: "Still to Give Principal",
      subtitle: "Given: ৳{givenPrincipalTotal} (Cash ৳{givenPrincipalCash} · Mobile ৳{givenPrincipalMobile})",
      formula: "stillToGivePrincipal",
      cols: 6,
      rows: 1,
      accent: "amber",
      format: "currency",
      hidden: false,
      autoHideZero: false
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
    {
      id: `${board}-card-change`,
      title: "Pending Change to Return",
      subtitle: "Student ৳{changeToStudent} · Principal ৳{changeToPrincipal}",
      formula: "changeToStudent + changeToPrincipal",
      cols: 3,
      rows: 1,
      accent: "amber",
      format: "currency",
      hidden: false,
      autoHideZero: true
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
        presetChannel: "cash",
        presetCategory: "Late Fee Fine",
        presetSession: "2025-2026"
      },
      {
        id: "qa-fine-mobile",
        label: "+ Collect Fine (Mobile)",
        color: "violet",
        presetType: "income",
        presetChannel: "mobile",
        presetCategory: "Late Fee Fine",
        presetSession: "2025-2026"
      },
      {
        id: "qa-fine-voucher",
        label: "+ Fine Voucher",
        color: "rose",
        presetType: "expense",
        presetChannel: "cash",
        presetCategory: "Student Welfare / Activity"
      },
      {
        id: "qa-fine-principal-mobile",
        label: "Send Principal via Mobile",
        color: "amber",
        presetType: "principal",
        presetChannel: "mobile",
        presetSourceChannel: "cash"
      }
    ];
  }
  return [
    {
      id: "qa-main-collect",
      label: "+ Collect Income",
      color: "emerald",
      presetType: "income",
      presetChannel: "cash",
      presetCategory: "Certificate Fee",
      presetSession: "2025-2026"
    },
    {
      id: "qa-main-marksheet",
      label: "+ Marksheet Fee",
      color: "sky",
      presetType: "income",
      presetChannel: "cash",
      presetCategory: "Marksheet Fee",
      presetSession: "2024-2025"
    },
    {
      id: "qa-main-voucher",
      label: "+ Add Voucher",
      color: "rose",
      presetType: "expense",
      presetChannel: "cash",
      presetCategory: "Office & Printing"
    },
    {
      id: "qa-main-principal-bkash",
      label: "Cash → Principal via Mobile",
      color: "amber",
      presetType: "principal",
      presetChannel: "mobile",
      presetSourceChannel: "cash"
    },
    {
      id: "qa-main-change",
      label: "+ Student / Sir Change",
      color: "orange",
      presetType: "change",
      presetChannel: "cash",
      presetChangeTarget: "student"
    }
  ];
}

export function defaultState() {
  return {
    version: 2,
    activeBoard: "main",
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
        carry: { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 },
        cards: defaultCards("main"),
        quickActions: defaultQuickActions("main")
      },
      fine: {
        carry: { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 },
        cards: defaultCards("fine"),
        quickActions: defaultQuickActions("fine")
      }
    },
    entries: [],
    closings: [],
    audit: [],
    cashCounter: { 1000: 0, 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, 5: 0, 2: 0, 1: 0 }
  };
}

function sanitize(raw) {
  const d = defaultState();
  if (!raw || typeof raw !== "object") return d;
  const s = { ...d, ...raw };
  s.sessions = Array.isArray(raw.sessions) && raw.sessions.length ? raw.sessions : d.sessions;
  s.feeCategories = {
    main: Array.isArray(raw.feeCategories?.main) && raw.feeCategories.main.length ? raw.feeCategories.main : d.feeCategories.main,
    fine: Array.isArray(raw.feeCategories?.fine) && raw.feeCategories.fine.length ? raw.feeCategories.fine : d.feeCategories.fine
  };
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
  s.entries = Array.isArray(raw.entries) ? raw.entries : [];
  s.closings = Array.isArray(raw.closings) ? raw.closings : [];
  s.audit = Array.isArray(raw.audit) ? raw.audit : [];
  s.cashCounter = { ...d.cashCounter, ...(raw.cashCounter || {}) };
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

export function logAudit(action, detail = "", board = state.activeBoard) {
  state.audit.unshift({
    id: uid("AUD"),
    at: new Date().toISOString(),
    board,
    action,
    detail
  });
  if (state.audit.length > 500) state.audit.length = 500;
}

export function commit(auditAction = "", auditDetail = "", board = state.activeBoard) {
  if (auditAction) logAudit(auditAction, auditDetail, board);
  saveLocal();
  Sync.changed();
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
    return [...map.values()].sort((a, b) => (b.date || b.createdAt || "").localeCompare(a.date || a.createdAt || ""));
  };

  state.entries = mergeById(state.entries, remote.entries);
  state.closings = mergeById(state.closings, remote.closings);
  state.audit = mergeById(state.audit, remote.audit).slice(0, 500);
  state.sessions = [...new Set([...remote.sessions, ...state.sessions])];
  state.feeCategories.main = [...new Set([...remote.feeCategories.main, ...state.feeCategories.main])];
  state.feeCategories.fine = [...new Set([...remote.feeCategories.fine, ...state.feeCategories.fine])];
  state.expenseCategories = [...new Set([...remote.expenseCategories, ...state.expenseCategories])];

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
