import { state, todayStr, activeFunctions, allFunctions } from "./store.js";

export const fmtMoney = n => {
  const val = Number(n) || 0;
  const sign = val < 0 ? "-" : "";
  return `${sign}৳${Math.abs(val).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/**
 * Returns/settlement status of a "change" (pending return) entry.
 * Partial returns are stored in entry.returns[]; legacy entries with settled=true count as fully returned.
 */
export function changeStatus(e) {
  const amt = Number(e.amount) || 0;
  let list = Array.isArray(e.returns) ? e.returns.filter(r => !r.deletedAt) : [];
  if (!list.length && e.settled) list = [{ amount: amt, channel: e.channel || "cash" }];
  // "spent" records = the person used that part for the work. It is settled, but the money does NOT come back.
  const backRaw = list.filter(r => r.kind !== "spent").reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const spentRaw = list.filter(r => r.kind === "spent").reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const returned = Math.min(amt, backRaw);
  const spent = Math.min(amt - returned, spentRaw);
  return {
    amount: amt, returned, spent,
    settled: returned + spent,
    outstanding: Math.max(0, Math.round((amt - returned - spent) * 100) / 100),
    list
  };
}

export const fmtNum = n => {
  const val = Number(n) || 0;
  return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/**
 * Workplace collection metrics for one board ("main" | "fine").
 *
 * Classifications (transaction.type):
 *   income     → Collection (money received into this collection)
 *   expense    → Expense from this collection
 *   change     → Pending Return (student/principal/hold); return settles without new collection
 *   principal  → Handover / Payment to Principal (or institution)
 *   transfer   → Channel move within the same collection
 *   custom     → Tracking or custom rules only
 *
 * Available Balance =
 *   Total Collection − Expenses − Outstanding Pending Returns − Money Held by Others − Amount Handed Over
 *
 * Returning pending money does NOT increase Total Collection.
 */
export function computeBoardMetrics(board) {
  const boardCfg = state.boards[board] || {};
  const carry = boardCfg.carry || { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 };
  const today = todayStr();
  const fns = activeFunctions(board);
  // Look up from ALL functions so disabled ones are recognised (and can be excluded below)
  const fnById = new Map(allFunctions(board).map(f => [f.id, f]));
  const systemByType = new Map();
  for (const f of allFunctions(board)) {
    if (f.kind === "system" && !f.deletedAt) {
      const key = f.entryType === "change" ? `change:${f.changeTarget || "student"}` : f.entryType;
      systemByType.set(key, f);
    }
  }

  const openEntries = state.entries.filter(e => e.board === board && !e.closedId && !e.deletedAt);

  let collection = 0, collectionCash = 0, collectionMobile = 0, collectionBank = 0;
  let expenses = 0, expenseCash = 0, expenseMobile = 0, expenseBank = 0;
  let handedOverCash = 0, handedOverMobile = 0, handedOverBank = 0;
  let cashInHand = 0, mobileBalance = 0, bankBalance = 0;
  let pendingStudent = Number(carry.changeToStudent) || 0;
  let pendingPrincipal = Number(carry.changeToPrincipal) || 0;
  let pendingHold = Number(carry.pendingHold) || 0;
  let pendingGivenTotal = 0, pendingReturnedTotal = 0;
  const carryPendingHold = Number(carry.pendingHold) || 0;
  const carryHeld = Number(carry.heldMoney) || 0;
  let heldGivenTotal = 0, heldReleasedTotal = 0, heldEntriesOutstanding = 0;
  const holders = {};
  let todayVouchers = 0, totalVouchers = 0;

  const sessionBreakdown = {};
  const categoryBreakdown = {};
  const functionTotals = {};
  const functionOriginal = {};
  const functionSettled = {};
  const headingTotals = {};
  const ownerTotals = {};
  const eventBreakdown = {};
  const evRow = name => (eventBreakdown[name || "No event"] ||= { collection: 0, expenses: 0, givenOut: 0, stillToGetBack: 0 });
  let spentTotal = 0; // part of given-out money that the person spent on the work (counted as expense)
  const applySpent = (e, st, ch) => {
    if (!(st.spent > 0)) return;
    spentTotal += st.spent;
    expenses += st.spent;
    if (ch === "cash") expenseCash += st.spent;
    else if (ch === "mobile") expenseMobile += st.spent;
    else if (ch === "bank") expenseBank += st.spent;
    evRow(e.event).expenses += st.spent;
  };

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
    if (!fn) {
      const key = e.type === "change" ? `change:${e.changeTarget || "student"}` : e.type;
      fn = systemByType.get(key) || null;
      if (fn) fnId = fn.id;
    }
    const isProtected = fn?.kind === "system";

    if (fnId) {
      functionOriginal[fnId] = (functionOriginal[fnId] || 0) + amt;
      functionTotals[fnId] = (functionTotals[fnId] || 0) + amt;
      if (e.type === "change" || e.type === "held") { const st0 = changeStatus(e); functionSettled[fnId] = (functionSettled[fnId] || 0) + st0.returned + st0.spent; }
      else if (e.settled) functionSettled[fnId] = (functionSettled[fnId] || 0) + amt;
    }
    if (e.headingId) headingTotals[e.headingId] = (headingTotals[e.headingId] || 0) + amt;
    if (e.owner) ownerTotals[e.owner] = (ownerTotals[e.owner] || 0) + amt;
    if (fn && fn.enabled === false && !isProtected) continue;

    if (e.type === "income") {
      collection += amt;
      if (ch === "cash") { collectionCash += amt; cashInHand += amt; }
      else if (ch === "mobile") { collectionMobile += amt; mobileBalance += amt; }
      else if (ch === "bank") { collectionBank += amt; bankBalance += amt; }
      const sess = e.session || "Unspecified";
      sessionBreakdown[sess] = (sessionBreakdown[sess] || 0) + amt;
      const cat = e.category || "General";
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
      evRow(e.event).collection += amt;
    } else if (e.type === "expense") {
      expenses += amt;
      evRow(e.event).expenses += amt;
      totalVouchers += 1;
      if (e.date === today) todayVouchers += 1;
      if (ch === "cash") { expenseCash += amt; cashInHand -= amt; }
      else if (ch === "mobile") { expenseMobile += amt; mobileBalance -= amt; }
      else if (ch === "bank") { expenseBank += amt; bankBalance -= amt; }
    } else if (e.type === "principal") {
      const src = e.sourceChannel || ch;
      applyChannel(src, amt, -1);
      if (ch === "cash") handedOverCash += amt;
      else if (ch === "mobile") handedOverMobile += amt;
      else if (ch === "bank") handedOverBank += amt;
    } else if (e.type === "transfer") {
      applyChannel(e.fromChannel || "cash", amt, -1);
      applyChannel(e.toChannel || "mobile", amt, 1);
    } else if (e.type === "change") {
      const target = e.changeTarget || fn?.changeTarget || "student";
      // Pending return: NOT income, NOT an expense. Total collection never changes.
      // Outstanding reduces Available; a return (full or partial) restores it to the SAME board.
      const st = changeStatus(e);
      pendingGivenTotal += st.amount;
      pendingReturnedTotal += st.returned;
      if (target === "student") pendingStudent += st.outstanding;
      else if (target === "principal") pendingPrincipal += st.outstanding;
      else if (target === "hold") {
        pendingHold += st.outstanding;
        if (st.outstanding > 0) {
          const who = (e.holder || e.note || "Unnamed").trim() || "Unnamed";
          holders[who] = (holders[who] || 0) + st.outstanding;
        }
        applyChannel(ch, st.amount, -1);
        for (const r of st.list) if (r.kind !== "spent") applyChannel(r.channel || ch, Number(r.amount) || 0, 1);
        applySpent(e, st, ch);
        const ev = evRow(e.event); ev.givenOut += st.amount; ev.stillToGetBack += st.outstanding;
      }
    } else if (e.type === "held") {
      // Someone is holding collection money. Still part of the collection (Available unchanged),
      // but it has left the till until they hand it back.
      const st = changeStatus(e);
      heldGivenTotal += st.amount;
      heldReleasedTotal += st.returned;
      heldEntriesOutstanding += st.outstanding;
      if (st.outstanding > 0) {
        const who = (e.holder || e.note || "Unnamed").trim() || "Unnamed";
        holders[who] = (holders[who] || 0) + st.outstanding;
      }
      applyChannel(ch, st.amount, -1);
      for (const r of st.list) if (r.kind !== "spent") applyChannel(r.channel || ch, Number(r.amount) || 0, 1);
      applySpent(e, st, ch);
      const ev = evRow(e.event); ev.givenOut += st.amount; ev.stillToGetBack += st.outstanding;
    } else if (e.type === "custom") {
      const affects = fn?.affectsBalance || "tracking";
      if (affects === "personal") applyChannel(ch, amt, 1);
    }

    if (fn && !isProtected && Array.isArray(fn.links) && fn.links.length) {
      for (const link of fn.links) {
        const targetFn = fnById.get(link.targetId);
        if (!targetFn || targetFn.enabled === false || targetFn.deletedAt) continue;
        let delta = amt;
        switch (link.op) {
          case "sub": case "subtract": delta = -amt; break;
          case "mul": case "multiply": delta = amt * (Number(link.factor) || 1); break;
          case "div": case "divide": delta = amt / (Number(link.factor) || 1); break;
          case "track": case "tracking": delta = 0; break;
          default: delta = amt;
        }
        if (delta !== 0) functionTotals[link.targetId] = (functionTotals[link.targetId] || 0) + delta;
      }
    }
  }

  const handedOverTotal = handedOverCash + handedOverMobile + handedOverBank;
  const pendingReturnsTotal = pendingStudent + pendingPrincipal + pendingHold;
  const totalLiquid = cashInHand + mobileBalance + bankBalance;
  const heldOutstanding = heldEntriesOutstanding + carryHeld;
  const availableBalance = collection - expenses - pendingReturnsTotal - heldOutstanding - handedOverTotal;
  // Money that left the till but belongs to this collection and must come BACK (held by / lent to others)
  const stillToGetBack = pendingHold + heldOutstanding;
  // Other people's money (student / principal change) that I am holding and must give back
  const holdingForOthers = pendingStudent + pendingPrincipal;
  const leftWithMe = availableBalance;

  const iOweSir = Number(carry.iOweSir) || 0;
  const sirOwesMe = Number(carry.sirOwesMe) || 0;
  const netPosition = (collection - expenses) + iOweSir - sirOwesMe - handedOverTotal;
  const stillToGivePrincipal = Math.max(0, netPosition);
  const currentSirOwesMe = netPosition < 0 ? Math.abs(netPosition) : 0;

  // Aliases for existing cards / formulas
  return {
    collection, collectionCash, collectionMobile, collectionBank,
    expenses, expenseCash, expenseMobile, expenseBank,
    handedOverTotal, handedOverCash, handedOverMobile, handedOverBank,
    pendingStudent, pendingPrincipal, pendingHold, pendingReturnsTotal,
    pendingGivenTotal, pendingReturnedTotal, pendingOutstanding: pendingReturnsTotal,
    heldGivenTotal, heldReleasedTotal, heldOutstanding, heldEntriesOutstanding, carryPendingHold, holders,
    availableBalance, leftWithMe, stillToGetBack, holdingForOthers, cashInHand, mobileBalance, bankBalance, totalLiquid,
    income: collection, incomeCash: collectionCash, incomeMobile: collectionMobile, incomeBank: collectionBank,
    givenPrincipalTotal: handedOverTotal, givenPrincipalCash: handedOverCash,
    givenPrincipalMobile: handedOverMobile, givenPrincipalBank: handedOverBank,
    stillToGivePrincipal, currentSirOwesMe, netPosition, iOweSir, sirOwesMe,
    changeToStudent: pendingStudent, changeToPrincipal: pendingPrincipal, peopleOweMe: pendingHold,
    remainingBalance: availableBalance,
    todayVouchers, totalVouchers, txCount: openEntries.length,
    sessionBreakdown, categoryBreakdown, functionTotals, functionOriginal, functionSettled,
    headingTotals, ownerTotals, eventBreakdown, spentTotal
  };
}

export function computeCombinedOverview() {
  const main = computeBoardMetrics("main");
  const fine = computeBoardMetrics("fine");
  return {
    main, fine,
    totalCollection: main.collection + fine.collection,
    totalExpenses: main.expenses + fine.expenses,
    totalPendingReturns: main.pendingReturnsTotal + fine.pendingReturnsTotal,
    totalHandedOver: main.handedOverTotal + fine.handedOverTotal,
    totalAvailable: main.availableBalance + fine.availableBalance,
    totalLiquid: main.totalLiquid + fine.totalLiquid
  };
}

export function computeFunctionDashboard(functionId, board) {
  const fn = (state.functions || []).find(f => f.id === functionId);
  if (!fn) return null;
  const metrics = computeBoardMetrics(board);
  const entries = state.entries.filter(
    e => e.board === board && !e.deletedAt && !e.closedId &&
      (e.functionId === functionId ||
        (!e.functionId && e.type === fn.entryType &&
          (fn.entryType !== "change" || e.changeTarget === (fn.changeTarget || e.changeTarget))))
  );
  let originalTotal = 0, settledOrPaid = 0;
  for (const e of entries) {
    const amt = Number(e.amount) || 0;
    originalTotal += amt;
    if (e.type === "change" || e.type === "held") { const st0 = changeStatus(e); settledOrPaid += st0.returned + st0.spent; }
    else if (e.settled) settledOrPaid += amt;
  }
  let labels = { total: "Original Total", settled: "Settled / Paid", remaining: "Remaining" };
  let remaining = originalTotal - settledOrPaid;
  if (fn.entryType === "income") {
    labels = { total: "Total Collection", settled: "Expenses + Pending + Held + Handed Over", remaining: "Available Balance" };
    remaining = metrics.availableBalance;
    settledOrPaid = metrics.expenses + metrics.pendingReturnsTotal + metrics.heldOutstanding + metrics.handedOverTotal;
  } else if (fn.entryType === "expense") {
    labels = { total: "Total Expenses", settled: "—", remaining: "Recorded total" };
    remaining = originalTotal; settledOrPaid = 0;
  } else if (fn.entryType === "principal") {
    labels = { total: "Total Handed Over", settled: "—", remaining: "Still to hand over (board)" };
    remaining = metrics.stillToGivePrincipal;
  } else if (fn.entryType === "held") {
    labels = { total: "Total Held by Others", settled: "Received back", remaining: "Still with others" };
  } else if (fn.entryType === "change") {
    const target = fn.changeTarget || "hold";
    labels = {
      total: target === "hold" ? "Total Held / Lent" : "Total Pending Return",
      settled: "Returned / Released",
      remaining: "Still outstanding"
    };
  }
  return {
    functionId, name: fn.name, entryType: fn.entryType, affectsBalance: fn.affectsBalance,
    protected: fn.kind === "system", originalTotal, settledOrPaid, remaining, labels,
    transactionCount: entries.length,
    transactions: entries.sort((a, b) => (b.date || "").localeCompare(a.date || ""))
  };
}

export function computeReconciliation(board) {
  const m = computeBoardMetrics(board);
  // Real cross-check: physical channel balances (built entry-by-entry) must equal
  // what the collection arithmetic says should be physically on hand.
  // Pending student/principal returns are still physically held, so they are added back.
  const expectedLiquid = m.availableBalance + m.pendingStudent + m.pendingPrincipal + m.carryPendingHold + (m.heldOutstanding - m.heldEntriesOutstanding);
  const gap = Math.round((m.totalLiquid - expectedLiquid) * 100) / 100;
  const physicalVsAvailable = Math.round((m.totalLiquid - m.availableBalance) * 100) / 100;
  let status = "ok";
  let message = `${board === "fine" ? "Fine" : "Main"} Collection is fully accounted for.`;
  if (Math.abs(gap) > 0.02) {
    if (gap < 0) {
      status = "shortage";
      message = `Shortage of ${fmtMoney(Math.abs(gap))} in ${board === "fine" ? "Fine" : "Main"} Collection. Resolve this discrepancy — it may result in a fine.`;
    } else {
      status = "surplus";
      message = `Surplus of ${fmtMoney(gap)} in ${board === "fine" ? "Fine" : "Main"} Collection beyond recorded movements.`;
    }
  }
  return {
    status, message, gap, board,
    collection: m.collection, expenses: m.expenses,
    pendingReturns: m.pendingReturnsTotal, handedOver: m.handedOverTotal,
    availableBalance: m.availableBalance, totalLiquid: m.totalLiquid, physicalVsAvailable,
    explained: {
      expenses: m.expenses, pendingStudent: m.pendingStudent,
      pendingPrincipal: m.pendingPrincipal, pendingHold: m.pendingHold,
      handedOver: m.handedOverTotal
    }
  };
}

export const FORMULA_VARIABLES = [
  { key: "collection", label: "Total Collection" },
  { key: "income", label: "Total Collection (alias)" },
  { key: "expenses", label: "Total Expenses" },
  { key: "availableBalance", label: "Available Balance" },
  { key: "remainingBalance", label: "Available Balance (alias)" },
  { key: "pendingReturnsTotal", label: "Pending Returns (all)" },
  { key: "pendingStudent", label: "Pending Return to Students" },
  { key: "pendingPrincipal", label: "Pending Return to Principal" },
  { key: "pendingHold", label: "Money on Hold / Lent" },
  { key: "pendingGivenTotal", label: "Total Given Out (pending returns, this cycle)" },
  { key: "pendingReturnedTotal", label: "Total Returned (this cycle)" },
  { key: "heldOutstanding", label: "Money Held by Others (still outstanding)" },
  { key: "heldGivenTotal", label: "Total Given to Holders (this cycle)" },
  { key: "heldReleasedTotal", label: "Received Back from Holders (this cycle)" },
  { key: "stillToGetBack", label: "Still to Get Back (held by / lent to others)" },
  { key: "holdingForOthers", label: "Others' Money I Am Holding (student / principal change)" },
  { key: "leftWithMe", label: "Left With Me (alias of Available)" },
  { key: "spentTotal", label: "Spent by People From Money Given Out (counted in expenses)" },
  { key: "handedOverTotal", label: "Amount Handed Over" },
  { key: "givenPrincipalTotal", label: "Amount Handed Over (alias)" },
  { key: "stillToGivePrincipal", label: "Still to Hand Over (net)" },
  { key: "cashInHand", label: "Cash in Hand" },
  { key: "mobileBalance", label: "Mobile Banking Balance" },
  { key: "bankBalance", label: "Bank Balance" },
  { key: "totalLiquid", label: "Physical Liquid (Cash+Mobile+Bank)" },
  { key: "changeToStudent", label: "Pending Student Change" },
  { key: "changeToPrincipal", label: "Pending Principal Change" },
  { key: "peopleOweMe", label: "Money on Hold" },
  { key: "todayVouchers", label: "Today's Voucher Count" },
  { key: "totalVouchers", label: "Total Voucher Count" },
  { key: "txCount", label: "Open Entries Count" }
];

export function evaluateFormula(expr, metrics) {
  if (!expr || typeof expr !== "string") return 0;
  let replaced = expr.trim();
  replaced = replaced.replace(/functionTotal:([a-zA-Z0-9_-]+)/g, (_, id) => `(${Number(metrics.functionTotals?.[id]) || 0})`);
  replaced = replaced.replace(/headingTotal:([a-zA-Z0-9_-]+)/g, (_, id) => `(${Number(metrics.headingTotals?.[id]) || 0})`);
  const keys = Object.keys(metrics).filter(k => typeof metrics[k] === "number").sort((a, b) => b.length - a.length);
  for (const k of keys) replaced = replaced.replace(new RegExp(`\\b${k}\\b`, "g"), `(${Number(metrics[k]) || 0})`);
  if (!/^[0-9+\-*/%.()\s]+$/.test(replaced)) throw new Error("Invalid formula syntax or unknown variable");
  try {
    const result = Function(`"use strict"; return (${replaced});`)();
    if (typeof result !== "number" || !Number.isFinite(result)) return 0;
    return result;
  } catch { throw new Error("Could not calculate formula"); }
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
