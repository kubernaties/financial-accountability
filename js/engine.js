import { state, todayStr, activeFunctions } from "./store.js";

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
 * Only OPEN (unclosed) and non-deleted entries belong to the active cycle.
 * Custom functions and headings are respected; tracking-only / separate balances
 * do not pollute personal available balance unless configured to do so.
 */
export function computeBoardMetrics(board) {
  const boardCfg = state.boards[board];
  const carry = boardCfg.carry || { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 };
  const today = todayStr();
  const fns = activeFunctions(board);
  const fnById = new Map(fns.map(f => [f.id, f]));

  const openEntries = state.entries.filter(e => e.board === board && !e.closedId && !e.deletedAt);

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
  const functionTotals = {}; // functionId -> total amount
  const headingTotals = {};  // headingId -> total

  // Pre-seed function totals
  for (const f of fns) functionTotals[f.id] = 0;

  const applyChannel = (ch, amt, sign = 1) => {
    if (ch === "cash") cashInHand += sign * amt;
    else if (ch === "mobile") mobileBalance += sign * amt;
    else if (ch === "bank") bankBalance += sign * amt;
  };

  for (const e of openEntries) {
    const amt = Number(e.amount) || 0;
    const ch = e.channel || "cash";
    const fnId = e.functionId || null;
    const fn = fnId ? fnById.get(fnId) : null;
    const affects = fn?.affectsBalance || (
      e.type === "principal" ? "separate" :
      (e.type === "change" && (e.changeTarget === "hold" || e.changeTarget === "student" || e.changeTarget === "principal")) ? "tracking" :
      "personal"
    );

    if (fnId) functionTotals[fnId] = (functionTotals[fnId] || 0) + amt;
    if (e.headingId) headingTotals[e.headingId] = (headingTotals[e.headingId] || 0) + amt;

    // Disabled functions: still track totals but skip balance impact
    if (fn && fn.enabled === false) continue;

    if (e.type === "income" || (fn && fn.entryType === "income")) {
      if (affects === "personal" || affects === "separate") {
        income += amt;
        if (ch === "cash") { incomeCash += amt; if (affects === "personal") cashInHand += amt; }
        else if (ch === "mobile") { incomeMobile += amt; if (affects === "personal") mobileBalance += amt; }
        else if (ch === "bank") { incomeBank += amt; if (affects === "personal") bankBalance += amt; }
      }
      const sess = e.session || "Unspecified";
      sessionBreakdown[sess] = (sessionBreakdown[sess] || 0) + amt;
      const cat = e.category || "General";
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
    } else if (e.type === "expense" || (fn && fn.entryType === "expense")) {
      if (affects === "personal" || affects === "separate") {
        expenses += amt;
        totalVouchers += 1;
        if (e.date === today) todayVouchers += 1;
        if (affects === "personal") {
          if (ch === "cash") { expenseCash += amt; cashInHand -= amt; }
          else if (ch === "mobile") { expenseMobile += amt; mobileBalance -= amt; }
          else if (ch === "bank") { expenseBank += amt; bankBalance -= amt; }
        }
      }
    } else if (e.type === "principal" || (fn && fn.entryType === "principal")) {
      // Principal money is "separate" by default — leaves personal liquid
      const src = e.sourceChannel || ch;
      if (affects !== "tracking") {
        applyChannel(src, amt, -1);
      }
      if (ch === "cash") givenPrincipalCash += amt;
      else if (ch === "mobile") givenPrincipalMobile += amt;
      else if (ch === "bank") givenPrincipalBank += amt;
    } else if (e.type === "transfer" || (fn && fn.entryType === "transfer")) {
      const fromCh = e.fromChannel || "cash";
      const toCh = e.toChannel || "mobile";
      if (affects === "personal") {
        applyChannel(fromCh, amt, -1);
        applyChannel(toCh, amt, 1);
      }
    } else if (e.type === "change" || (fn && fn.entryType === "change")) {
      const target = e.changeTarget || fn?.changeTarget || "student";
      const settled = !!e.settled;
      if (!settled) {
        if (target === "student") changeToStudent += amt;
        else if (target === "principal") changeToPrincipal += amt;
        else if (target === "hold") {
          peopleOweMe += amt;
          if (affects === "personal") applyChannel(ch, amt, -1);
        }
      } else if (target === "hold") {
        if (affects === "personal") applyChannel(ch, amt, 1);
      }
    } else if (e.type === "custom" || (fn && fn.entryType === "custom")) {
      // Pure tracking or user-defined impact
      if (affects === "personal") {
        // Treat positive as income-like, negative as expense-like by convention
        applyChannel(ch, amt, 1);
      }
      // separate / tracking: only accumulate in functionTotals / headingTotals
    }

    // Apply explicit links (addition, subtraction, etc.) defined on the function
    if (fn && Array.isArray(fn.links) && fn.links.length) {
      for (const link of fn.links) {
        const targetFn = fnById.get(link.targetId);
        if (!targetFn || targetFn.enabled === false) continue;
        let delta = amt;
        switch (link.op) {
          case "sub":
          case "subtract":
            delta = -amt;
            break;
          case "mul":
          case "multiply":
            delta = amt * (Number(link.factor) || 1);
            break;
          case "div":
          case "divide":
            delta = amt / (Number(link.factor) || 1);
            break;
          case "transfer":
            // already handled by entry type usually
            delta = amt;
            break;
          case "track":
          case "tracking":
            delta = 0; // totals only
            break;
          case "add":
          default:
            delta = amt;
        }
        if (delta !== 0) {
          functionTotals[link.targetId] = (functionTotals[link.targetId] || 0) + delta;
        }
      }
    }
  }

  const iOweSir = Number(carry.iOweSir) || 0;
  const sirOwesMe = Number(carry.sirOwesMe) || 0;
  const givenPrincipalTotal = givenPrincipalCash + givenPrincipalMobile + givenPrincipalBank;
  const totalLiquid = cashInHand + mobileBalance + bankBalance;

  // Net obligation toward Principal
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
    categoryBreakdown,
    functionTotals,
    headingTotals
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
  // Also allow functionTotal:ID syntax
  replaced = replaced.replace(/functionTotal:([a-zA-Z0-9_-]+)/g, (_, id) => {
    const v = metrics.functionTotals?.[id];
    return `(${Number(v) || 0})`;
  });
  replaced = replaced.replace(/headingTotal:([a-zA-Z0-9_-]+)/g, (_, id) => {
    const v = metrics.headingTotals?.[id];
    return `(${Number(v) || 0})`;
  });
  const keys = Object.keys(metrics).filter(k => typeof metrics[k] === "number").sort((a, b) => b.length - a.length);
  for (const k of keys) {
    const re = new RegExp(`\\b${k}\\b`, "g");
    replaced = replaced.replace(re, `(${Number(metrics[k]) || 0})`);
  }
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

/** Sum of open entries belonging to a specific function */
export function functionOpenTotal(functionId, board) {
  return state.entries
    .filter(e => e.board === board && !e.closedId && !e.deletedAt && e.functionId === functionId)
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
}
