import { state, todayStr, activeFunctions, allFunctions } from "./store.js";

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
 * Per-function dashboard: original total stays fixed; remaining changes with settlements.
 * Protected system entry types always keep their core meaning.
 */
export function computeFunctionDashboard(functionId, board) {
  const fn = (state.functions || []).find(f => f.id === functionId);
  if (!fn) return null;

  const entries = state.entries.filter(
    e => e.board === board && !e.deletedAt && !e.closedId &&
      (e.functionId === functionId || (!e.functionId && e.type === fn.entryType &&
        (fn.entryType !== "change" || e.changeTarget === (fn.changeTarget || e.changeTarget))))
  );

  let originalTotal = 0;
  let settledOrPaid = 0;
  let remaining = 0;
  const byChannel = { cash: 0, mobile: 0, bank: 0 };
  const transactions = [];

  for (const e of entries) {
    const amt = Number(e.amount) || 0;
    originalTotal += amt;
    const ch = e.channel || "cash";
    if (byChannel[ch] !== undefined) byChannel[ch] += amt;

    if (fn.entryType === "change" || e.type === "change") {
      if (e.settled) settledOrPaid += amt;
      else remaining += amt;
    } else if (fn.entryType === "principal" || e.type === "principal") {
      // Principal given: original = total given; remaining is still-to-give from board metrics
      remaining += amt; // cumulative given; board stillToGivePrincipal is the true remaining obligation
    } else {
      remaining += amt; // for income/expense/custom: "remaining" interpreted in board context
    }
    transactions.push(e);
  }

  // Specialized remaining logic
  const metrics = computeBoardMetrics(board);
  let displayRemaining = remaining;
  let displaySettled = settledOrPaid;
  let labels = { total: "Original Total", settled: "Settled / Paid", remaining: "Remaining" };

  if (fn.entryType === "income") {
    labels = { total: "Total Income", settled: "Deductions applied", remaining: "Remaining after deductions" };
    displaySettled = metrics.expenses; // illustrative board-level
    displayRemaining = Math.max(0, originalTotal - metrics.expenses);
  } else if (fn.entryType === "expense") {
    labels = { total: "Total Expenses", settled: "—", remaining: "Recorded total" };
    displayRemaining = originalTotal;
    displaySettled = 0;
  } else if (fn.entryType === "principal") {
    labels = { total: "Total Given to Principal", settled: "—", remaining: "Still to give (board)" };
    displayRemaining = metrics.stillToGivePrincipal;
  } else if (fn.entryType === "change") {
    const target = fn.changeTarget || "hold";
    if (target === "hold") {
      labels = { total: "Total Held / Lent", settled: "Returned / Released", remaining: "Still pending" };
    } else {
      labels = { total: "Total Change Recorded", settled: "Settled", remaining: "Outstanding" };
    }
  } else if (fn.entryType === "custom") {
    labels = { total: "Original Total", settled: "Settled", remaining: "Outstanding / Current" };
  }

  return {
    functionId,
    name: fn.name,
    entryType: fn.entryType,
    affectsBalance: fn.affectsBalance,
    protected: fn.kind === "system",
    originalTotal,
    settledOrPaid: displaySettled,
    remaining: displayRemaining,
    labels,
    byChannel,
    transactionCount: transactions.length,
    transactions: transactions.sort((a, b) => (b.date || "").localeCompare(a.date || ""))
  };
}

/**
 * Reconciliation: accounted money vs liquid balances.
 * Legitimate expenses, holds, principal, transfers are explained — not "missing".
 */
export function computeReconciliation(board) {
  const m = computeBoardMetrics(board);
  const openEntries = state.entries.filter(e => e.board === board && !e.closedId && !e.deletedAt);

  // Money that entered personal liquid
  const personalIn = m.incomeCash + m.incomeMobile + m.incomeBank;
  // Money that left personal liquid for explained reasons
  const personalOut =
    m.expenseCash + m.expenseMobile + m.expenseBank +
    m.givenPrincipalCash + m.givenPrincipalMobile + m.givenPrincipalBank +
    m.peopleOweMe; // still out on hold

  // Expected liquid ≈ personal in - personal out + net transfers already in cashInHand etc.
  // Actual liquid
  const actualLiquid = m.totalLiquid;
  // Theoretical: income (personal) - expenses (personal) - principal given - holds outstanding
  // Transfers cancel out in liquid total.
  const expectedLiquid =
    (m.income) - (m.expenses) - (m.givenPrincipalTotal) - (m.peopleOweMe) +
    // change-to-student/principal do not leave the till until returned to them; they are liabilities
    0;

  // Carry-over adjustments
  const carryAdj = (Number(state.boards[board]?.carry?.sirOwesMe) || 0) -
    (Number(state.boards[board]?.carry?.iOweSir) || 0);

  const expectedWithCarry = expectedLiquid + carryAdj;
  const discrepancy = actualLiquid - expectedWithCarry;

  // Round small float noise
  const gap = Math.round(discrepancy * 100) / 100;

  let status = "ok";
  let message = "All money is accounted for.";
  if (Math.abs(gap) > 0.02) {
    if (gap < 0) {
      status = "shortage";
      message = `Shortage of ${fmtMoney(Math.abs(gap))}. This discrepancy must be resolved and may result in a fine.`;
    } else {
      status = "surplus";
      message = `Surplus of ${fmtMoney(gap)}. Extra cash is present beyond recorded income and adjustments.`;
    }
  }

  // Explained buckets (never treated as missing)
  const explained = {
    expenses: m.expenses,
    givenPrincipal: m.givenPrincipalTotal,
    moneyOnHold: m.peopleOweMe,
    changeToStudent: m.changeToStudent,
    changeToPrincipal: m.changeToPrincipal,
    transfersInternal: true
  };

  return {
    status,
    message,
    gap,
    actualLiquid,
    expectedLiquid: expectedWithCarry,
    explained,
    income: m.income,
    expenses: m.expenses,
    availableCash: m.cashInHand,
    availableMobile: m.mobileBalance,
    availableBank: m.bankBalance,
    totalLiquid: m.totalLiquid
  };
}

/**
 * Compute all financial metrics for a given board ("main" or "fine").
 * Only OPEN (unclosed) and non-deleted entries belong to the active cycle.
 * Protected system types always keep their calculation identity.
 */
export function computeBoardMetrics(board) {
  const boardCfg = state.boards[board];
  const carry = boardCfg.carry || { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 };
  const today = todayStr();
  const fns = activeFunctions(board);
  const fnById = new Map(fns.map(f => [f.id, f]));
  // Also map system functions by entryType for entries without functionId
  const systemByType = new Map();
  for (const f of allFunctions(board)) {
    if (f.kind === "system" && !f.deletedAt) {
      const key = f.entryType === "change" ? `change:${f.changeTarget || "student"}` : f.entryType;
      systemByType.set(key, f);
    }
  }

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
  const functionTotals = {};
  const functionOriginal = {};
  const functionSettled = {};
  const headingTotals = {};

  for (const f of fns) {
    functionTotals[f.id] = 0;
    functionOriginal[f.id] = 0;
    functionSettled[f.id] = 0;
  }

  const applyChannel = (ch, amt, sign = 1) => {
    if (ch === "cash") cashInHand += sign * amt;
    else if (ch === "mobile") mobileBalance += sign * amt;
    else if (ch === "bank") bankBalance += sign * amt;
  };

  for (const e of openEntries) {
    const amt = Number(e.amount) || 0;
    const ch = e.channel || "cash";
    let fnId = e.functionId || null;
    let fn = fnId ? fnById.get(fnId) : null;

    // Fallback to system function by type when entry has no functionId
    if (!fn) {
      const key = e.type === "change" ? `change:${e.changeTarget || "student"}` : e.type;
      fn = systemByType.get(key) || null;
      if (fn) fnId = fn.id;
    }

    // Protected system functions cannot be disabled in a way that breaks core logic —
    // if somehow disabled, still apply core type rules for integrity.
    const isProtected = fn?.kind === "system";
    const affects = (isProtected
      ? (e.type === "principal" ? "separate" :
         (e.type === "change" ? "tracking" : "personal"))
      : (fn?.affectsBalance || (
          e.type === "principal" ? "separate" :
          (e.type === "change" ? "tracking" : "personal")
        )));

    if (fnId) {
      functionOriginal[fnId] = (functionOriginal[fnId] || 0) + amt;
      functionTotals[fnId] = (functionTotals[fnId] || 0) + amt;
      if (e.settled) functionSettled[fnId] = (functionSettled[fnId] || 0) + amt;
    }
    if (e.headingId) headingTotals[e.headingId] = (headingTotals[e.headingId] || 0) + amt;

    // Skip non-protected disabled functions for balance impact only
    if (fn && fn.enabled === false && !isProtected) continue;

    if (e.type === "income") {
      income += amt;
      if (ch === "cash") { incomeCash += amt; if (affects === "personal") cashInHand += amt; }
      else if (ch === "mobile") { incomeMobile += amt; if (affects === "personal") mobileBalance += amt; }
      else if (ch === "bank") { incomeBank += amt; if (affects === "personal") bankBalance += amt; }
      const sess = e.session || "Unspecified";
      sessionBreakdown[sess] = (sessionBreakdown[sess] || 0) + amt;
      const cat = e.category || "General";
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
    } else if (e.type === "expense") {
      expenses += amt;
      totalVouchers += 1;
      if (e.date === today) todayVouchers += 1;
      if (affects === "personal") {
        if (ch === "cash") { expenseCash += amt; cashInHand -= amt; }
        else if (ch === "mobile") { expenseMobile += amt; mobileBalance -= amt; }
        else if (ch === "bank") { expenseBank += amt; bankBalance -= amt; }
      }
    } else if (e.type === "principal") {
      const src = e.sourceChannel || ch;
      if (affects !== "tracking") applyChannel(src, amt, -1);
      if (ch === "cash") givenPrincipalCash += amt;
      else if (ch === "mobile") givenPrincipalMobile += amt;
      else if (ch === "bank") givenPrincipalBank += amt;
    } else if (e.type === "transfer") {
      const fromCh = e.fromChannel || "cash";
      const toCh = e.toChannel || "mobile";
      if (affects === "personal") {
        applyChannel(fromCh, amt, -1);
        applyChannel(toCh, amt, 1);
      }
    } else if (e.type === "change") {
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
    } else if (e.type === "custom") {
      if (affects === "personal") applyChannel(ch, amt, 1);
    }

    // Explicit links on custom (and non-breaking) functions
    if (fn && !isProtected && Array.isArray(fn.links) && fn.links.length) {
      for (const link of fn.links) {
        const targetFn = fnById.get(link.targetId);
        if (!targetFn || targetFn.enabled === false) continue;
        // Never let links mutate protected system totals
        if (targetFn.kind === "system") continue;
        let delta = amt;
        switch (link.op) {
          case "sub":
          case "subtract": delta = -amt; break;
          case "mul":
          case "multiply": delta = amt * (Number(link.factor) || 1); break;
          case "div":
          case "divide": delta = amt / (Number(link.factor) || 1); break;
          case "track":
          case "tracking": delta = 0; break;
          case "transfer":
          case "add":
          default: delta = amt;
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

  const netPosition = (income - expenses) + iOweSir - sirOwesMe - givenPrincipalTotal;
  const stillToGivePrincipal = Math.max(0, netPosition);
  const currentSirOwesMe = netPosition < 0 ? Math.abs(netPosition) : 0;

  // Remaining balance after deductions (Total Income stays as income)
  const remainingBalance = Math.max(0, income - expenses - givenPrincipalTotal);
  // Available cash excludes money temporarily unavailable (holds)
  const availableCash = cashInHand;
  const availableExcludingHolds = totalLiquid; // holds already reduced liquid when lent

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
    functionOriginal,
    functionSettled,
    headingTotals,
    remainingBalance,
    availableCash,
    availableExcludingHolds
  };
}

export const FORMULA_VARIABLES = [
  { key: "income", label: "Total Income (original)" },
  { key: "expenses", label: "Total Vouchers/Expenses" },
  { key: "remainingBalance", label: "Remaining Balance after deductions" },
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

export function evaluateFormula(expr, metrics) {
  if (!expr || typeof expr !== "string") return 0;
  let replaced = expr.trim();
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

export function functionOpenTotal(functionId, board) {
  return state.entries
    .filter(e => e.board === board && !e.closedId && !e.deletedAt && e.functionId === functionId)
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
}
