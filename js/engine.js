import { state, todayStr } from "./store.js";

export const fmtMoney = n => {
  const val = Number(n) || 0;
  const sign = val < 0 ? "-" : "";
  return `${sign}৳${Math.abs(val).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const fmtNum = n => {
  const val = Number(n) || 0;
  return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/**
 * Compute all financial metrics for a given board ("main" or "fine").
 * Only OPEN (unclosed) entries belong to the active cycle; closed entries stay in history.
 */
export function computeBoardMetrics(board) {
  const boardCfg = state.boards[board];
  const carry = boardCfg.carry || { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 };
  const today = todayStr();

  const openEntries = state.entries.filter(e => e.board === board && !e.closedId);

  let income = 0;
  let incomeCash = 0;
  let incomeMobile = 0;
  let incomeBank = 0;

  let expenses = 0;
  let expenseCash = 0;
  let expenseMobile = 0;
  let expenseBank = 0;

  let givenPrincipalCash = 0;
  let givenPrincipalMobile = 0;
  let givenPrincipalBank = 0;

  let cashInHand = 0;
  let mobileBalance = 0;
  let bankBalance = 0;

  let changeToStudent = Number(carry.changeToStudent) || 0;
  let changeToPrincipal = Number(carry.changeToPrincipal) || 0;
  let peopleOweMe = 0;

  let todayVouchers = 0;
  let totalVouchers = 0;

  const sessionBreakdown = {};
  const categoryBreakdown = {};

  for (const e of openEntries) {
    const amt = Number(e.amount) || 0;
    const ch = e.channel || "cash";

    if (e.type === "income") {
      income += amt;
      if (ch === "cash") { incomeCash += amt; cashInHand += amt; }
      else if (ch === "mobile") { incomeMobile += amt; mobileBalance += amt; }
      else if (ch === "bank") { incomeBank += amt; bankBalance += amt; }

      const sess = e.session || "Unspecified";
      sessionBreakdown[sess] = (sessionBreakdown[sess] || 0) + amt;

      const cat = e.category || "General";
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
    } else if (e.type === "expense") {
      expenses += amt;
      totalVouchers += 1;
      if (e.date === today) todayVouchers += 1;

      if (ch === "cash") { expenseCash += amt; cashInHand -= amt; }
      else if (ch === "mobile") { expenseMobile += amt; mobileBalance -= amt; }
      else if (ch === "bank") { expenseBank += amt; bankBalance -= amt; }
    } else if (e.type === "principal") {
      // sourceChannel = where money actually came from (e.g., collected in cash, sent via mobile banking)
      const src = e.sourceChannel || ch;
      if (src === "cash") cashInHand -= amt;
      else if (src === "mobile") mobileBalance -= amt;
      else if (src === "bank") bankBalance -= amt;

      if (ch === "cash") givenPrincipalCash += amt;
      else if (ch === "mobile") givenPrincipalMobile += amt;
      else if (ch === "bank") givenPrincipalBank += amt;
    } else if (e.type === "transfer") {
      const fromCh = e.fromChannel || "cash";
      const toCh = e.toChannel || "mobile";
      if (fromCh === "cash") cashInHand -= amt;
      else if (fromCh === "mobile") mobileBalance -= amt;
      else if (fromCh === "bank") bankBalance -= amt;

      if (toCh === "cash") cashInHand += amt;
      else if (toCh === "mobile") mobileBalance += amt;
      else if (toCh === "bank") bankBalance += amt;
    } else if (e.type === "change") {
      // Pending change or hold
      const target = e.changeTarget || "student"; // "student" | "principal" | "hold"
      const settled = !!e.settled;
      if (!settled) {
        if (target === "student") changeToStudent += amt;
        else if (target === "principal") changeToPrincipal += amt;
        else if (target === "hold") {
          peopleOweMe += amt;
          // Money lent out leaves physical/digital balance until returned
          if (ch === "cash") cashInHand -= amt;
          else if (ch === "mobile") mobileBalance -= amt;
          else if (ch === "bank") bankBalance -= amt;
        }
      } else if (target === "hold") {
        // Returned hold adds back to cash/mobile
        if (ch === "cash") cashInHand += amt;
        else if (ch === "mobile") mobileBalance += amt;
        else if (ch === "bank") bankBalance += amt;
      }
    }
  }

  const iOweSir = Number(carry.iOweSir) || 0;
  const sirOwesMe = Number(carry.sirOwesMe) || 0;
  const givenPrincipalTotal = givenPrincipalCash + givenPrincipalMobile + givenPrincipalBank;
  const totalLiquid = cashInHand + mobileBalance + bankBalance;

  // Net obligation toward Principal = (Income - Expenses) + previous iOweSir - previous sirOwesMe - givenPrincipalTotal
  const netPosition = (income - expenses) + iOweSir - sirOwesMe - givenPrincipalTotal;
  const stillToGivePrincipal = Math.max(0, netPosition);
  const currentSirOwesMe = netPosition < 0 ? Math.abs(netPosition) : 0;

  return {
    income,
    incomeCash,
    incomeMobile,
    incomeBank,
    expenses,
    expenseCash,
    expenseMobile,
    expenseBank,
    cashInHand,
    mobileBalance,
    bankBalance,
    totalLiquid,
    givenPrincipalCash,
    givenPrincipalMobile,
    givenPrincipalBank,
    givenPrincipalTotal,
    iOweSir,
    sirOwesMe,
    stillToGivePrincipal,
    currentSirOwesMe,
    netPosition,
    changeToStudent,
    changeToPrincipal,
    peopleOweMe,
    todayVouchers,
    totalVouchers,
    txCount: openEntries.length,
    sessionBreakdown,
    categoryBreakdown
  };
}

export const FORMULA_VARIABLES = [
  { key: "income", label: "Total Income" },
  { key: "expenses", label: "Total Vouchers/Expenses" },
  { key: "cashInHand", label: "Cash in Hand" },
  { key: "mobileBalance", label: "Mobile Banking Balance" },
  { key: "bankBalance", label: "Bank Balance" },
  { key: "totalLiquid", label: "Total Cash + Mobile + Bank" },
  { key: "givenPrincipalTotal", label: "Given to Principal (Total)" },
  { key: "givenPrincipalCash", label: "Given to Principal (Cash)" },
  { key: "givenPrincipalMobile", label: "Given to Principal (Mobile)" },
  { key: "stillToGivePrincipal", label: "Still to Give Principal" },
  { key: "iOweSir", label: "Carry-Over: I Owe Sir" },
  { key: "sirOwesMe", label: "Carry-Over: Sir Owes Me" },
  { key: "currentSirOwesMe", label: "Net Sir Owes Me" },
  { key: "changeToStudent", label: "Change to Return (Student)" },
  { key: "changeToPrincipal", label: "Change to Return (Principal)" },
  { key: "peopleOweMe", label: "People Owe Me (Holds)" },
  { key: "todayVouchers", label: "Today's Voucher Count" },
  { key: "totalVouchers", label: "Total Voucher Count" },
  { key: "txCount", label: "Open Entries Count" }
];

/**
 * Safely evaluate a custom arithmetic formula using board metrics.
 * Supports +, -, *, /, %, parentheses, numbers, and metric variable names.
 */
export function evaluateFormula(expr, metrics) {
  if (!expr || typeof expr !== "string") return 0;
  let replaced = expr.trim();
  // Sort keys longest-first to avoid partial substring replacement
  const keys = Object.keys(metrics).filter(k => typeof metrics[k] === "number").sort((a, b) => b.length - a.length);
  for (const k of keys) {
    const re = new RegExp(`\\b${k}\\b`, "g");
    replaced = replaced.replace(re, `(${Number(metrics[k]) || 0})`);
  }
  // Only allow safe arithmetic tokens
  if (!/^[0-9+\-*/%.()\s]+$/.test(replaced)) {
    throw new Error("Invalid formula syntax or unknown variable");
  }
  try {
    // eslint-disable-next-line no-new-func
    const result = Function(`"use strict"; return (${replaced});`)();
    if (typeof result !== "number" || !Number.isFinite(result)) return 0;
    return result;
  } catch {
    throw new Error("Could not calculate formula");
  }
}

export function interpolateSubtitle(tpl, metrics) {
  if (!tpl) return "";
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
    const val = metrics[key];
    if (typeof val !== "number") return `{${key}}`;
    if (key.toLowerCase().includes("voucher") || key === "txCount") return String(val);
    return fmtNum(val);
  });
}
