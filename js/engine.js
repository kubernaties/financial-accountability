/**
 * Core Financial Calculation & Reconciliation Engine
 * Computes board-isolated metrics, pending-return settlements, monthly/calendar summaries,
 * function dashboards, channel reconciliation, and custom formula evaluation.
 *
 * Purpose: these pure calculations are what prove "where is every penny" — they never change data, they only
 * count it. See js/store.js for the full purpose of the website.
 */
import { state, todayStr, activeFunctions, allFunctions } from "./store.js";

/** Formats a numeric amount into Bangladeshi Taka (৳) currency string. */
export const fmtMoney = n => {
  const val = Number(n) || 0;
  const sign = val < 0 ? "-" : "";
  return `${sign}৳${Math.abs(val).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** Formats a numeric value with two decimal places without a currency symbol. */
export const fmtNum = n => {
  const val = Number(n) || 0;
  return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/**
 * Evaluates settlement progress of a "change" (pending return / advance) or "held" entry.
 * Separates money that came back into the till from money spent on work.
 */
export function changeStatus(e) {
  const amt = Number(e.amount) || 0;
  let list = Array.isArray(e.returns) ? e.returns.filter(r => !r.deletedAt) : [];
  if (!list.length && e.settled) list = [{ amount: amt, channel: e.channel || "cash" }];

  const backRaw = list.filter(r => r.kind !== "spent").reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const spentRaw = list.filter(r => r.kind === "spent").reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const returned = Math.min(amt, backRaw);
  const spent = Math.min(amt - returned, spentRaw);

  return {
    amount: amt,
    returned,
    spent,
    settled: returned + spent,
    outstanding: Math.max(0, Math.round((amt - returned - spent) * 100) / 100),
    list
  };
}

/**
 * Computes all open-cycle balances, channel positions, and breakdowns for one board ("main" | "fine").
 * Main and Fine boards are strictly isolated and never combined.
 */
export function computeBoardMetrics(board) {
  const boardCfg = state.boards[board] || {};
  const carry = boardCfg.carry || { iOweSir: 0, sirOwesMe: 0, changeToPrincipal: 0, changeToStudent: 0 };
  const today = todayStr();
  const fns = activeFunctions(board);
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
  const headingTotals = {};
  const eventBreakdown = {};
  const evRow = name => (eventBreakdown[name || "General / No Event"] ||= { collection: 0, expenses: 0, givenOut: 0, stillToGetBack: 0 });
  let spentTotal = 0;
  // Where money CAME FROM other than normal collections (own pocket / received from someone), and money spent with no known source.
  let ownMoneyIn = 0, receivedOtherIn = 0, unfundedTotal = 0;

  // Portion of given-out advance money spent on work counts as a real board expense
  const applySpent = (e, st, ch) => {
    if (!(st.spent > 0)) return;
    spentTotal += st.spent;
    expenses += st.spent;
    totalVouchers += 1;
    if (e.date === today) todayVouchers += 1;
    if (ch === "cash") expenseCash += st.spent;
    else if (ch === "mobile") expenseMobile += st.spent;
    else if (ch === "bank") expenseBank += st.spent;
    evRow(e.event).expenses += st.spent;
  };

  for (const f of fns) functionTotals[f.id] = 0;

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

    if (fnId) functionTotals[fnId] = (functionTotals[fnId] || 0) + amt;
    if (e.headingId) headingTotals[e.headingId] = (headingTotals[e.headingId] || 0) + amt;
    if (fn && fn.enabled === false && !isProtected) continue;

    if (e.unfunded) unfundedTotal += amt;
    if (e.type === "income") {
      collection += amt;
      if (e.fundSource === "own") ownMoneyIn += amt;
      else if (e.fundSource === "received") receivedOtherIn += amt;
      if (ch === "cash") { collectionCash += amt; cashInHand += amt; }
      else if (ch === "mobile") { collectionMobile += amt; mobileBalance += amt; }
      else if (ch === "bank") { collectionBank += amt; bankBalance += amt; }

      const sess = e.session || "No Session";
      sessionBreakdown[sess] = (sessionBreakdown[sess] || 0) + amt;
      const cat = e.category || (board === "fine" ? "General Fine" : "General Collection");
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
        const ev = evRow(e.event);
        ev.givenOut += st.amount;
        ev.stillToGetBack += st.outstanding;
      }
    } else if (e.type === "held") {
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
      const ev = evRow(e.event);
      ev.givenOut += st.amount;
      ev.stillToGetBack += st.outstanding;
    } else if (e.type === "custom") {
      const affects = fn?.affectsBalance || "tracking";
      if (affects === "personal") applyChannel(ch, amt, 1);
    }

    // Apply custom function link rules (add / subtract / multiply / divide)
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
  const stillToGetBack = pendingHold + heldOutstanding;
  const holdingForOthers = pendingStudent + pendingPrincipal;
  const leftWithMe = availableBalance;

  const iOweSir = Number(carry.iOweSir) || 0;
  const sirOwesMe = Number(carry.sirOwesMe) || 0;
  const netPosition = (collection - expenses) + iOweSir - sirOwesMe - handedOverTotal;
  const stillToGivePrincipal = Math.max(0, netPosition);
  const currentSirOwesMe = netPosition < 0 ? Math.abs(netPosition) : 0;

  return {
    collection, collectionCash, collectionMobile, collectionBank,
    expenses, expenseCash, expenseMobile, expenseBank,
    handedOverTotal, handedOverCash, handedOverMobile, handedOverBank,
    pendingStudent, pendingPrincipal, pendingHold, pendingReturnsTotal,
    pendingGivenTotal, pendingReturnedTotal, pendingOutstanding: pendingReturnsTotal,
    heldGivenTotal, heldReleasedTotal, heldOutstanding, heldEntriesOutstanding, carryPendingHold, holders,
    availableBalance, leftWithMe, stillToGetBack, holdingForOthers,
    cashInHand, mobileBalance, bankBalance, totalLiquid,
    income: collection, incomeCash: collectionCash, incomeMobile: collectionMobile, incomeBank: collectionBank,
    givenPrincipalTotal: handedOverTotal, givenPrincipalCash: handedOverCash,
    givenPrincipalMobile: handedOverMobile, givenPrincipalBank: handedOverBank,
    stillToGivePrincipal, currentSirOwesMe, netPosition, iOweSir, sirOwesMe,
    changeToStudent: pendingStudent, changeToPrincipal: pendingPrincipal, peopleOweMe: pendingHold,
    remainingBalance: availableBalance,
    todayVouchers, totalVouchers, txCount: openEntries.length,
    sessionBreakdown, categoryBreakdown, functionTotals,
    headingTotals, eventBreakdown, spentTotal,
    ownMoneyIn, receivedOtherIn, unfundedTotal
  };
}

/** Returns the unclosed total recorded under a specific function ID on a board. */
export function functionOpenTotal(functionId, board) {
  return state.entries
    .filter(e => e.board === board && !e.closedId && !e.deletedAt && e.functionId === functionId)
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
}

/** Computes detailed metrics and transaction list for a single function's Details modal. */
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
    if (e.type === "change" || e.type === "held") {
      const st = changeStatus(e);
      settledOrPaid += st.returned + st.spent;
    } else if (e.settled) {
      settledOrPaid += amt;
    }
  }

  let labels = { total: "Original Total", settled: "Settled / Paid", remaining: "Remaining" };
  let remaining = originalTotal - settledOrPaid;

  if (fn.entryType === "income") {
    labels = { total: "Total Collection", settled: "Expenses + Pending + Held + Handed Over", remaining: "Available Balance" };
    remaining = metrics.availableBalance;
    settledOrPaid = metrics.expenses + metrics.pendingReturnsTotal + metrics.heldOutstanding + metrics.handedOverTotal;
  } else if (fn.entryType === "expense") {
    labels = { total: "Total Expenses", settled: "—", remaining: "Recorded total" };
    remaining = originalTotal;
    settledOrPaid = 0;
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
    functionId,
    name: fn.name,
    entryType: fn.entryType,
    affectsBalance: fn.affectsBalance,
    protected: fn.kind === "system",
    originalTotal,
    settledOrPaid,
    remaining,
    labels,
    transactionCount: entries.length,
    transactions: entries.sort((a, b) => (b.date || "").localeCompare(a.date || ""))
  };
}

/** Cross-checks physical liquid balances against ledger arithmetic to detect discrepancies. */
export function computeReconciliation(board) {
  const m = computeBoardMetrics(board);
  const expectedLiquid = m.availableBalance + m.pendingStudent + m.pendingPrincipal + m.carryPendingHold + (m.heldOutstanding - m.heldEntriesOutstanding);
  const gap = Math.round((m.totalLiquid - expectedLiquid) * 100) / 100;

  let status = "ok";
  let message = `${board === "fine" ? "Fine" : "Main"} Collection cash & channels match recorded entries.`;
  if (Math.abs(gap) > 0.02) {
    if (gap < 0) {
      status = "shortage";
      message = `Shortage of ${fmtMoney(Math.abs(gap))} in ${board === "fine" ? "Fine" : "Main"} Collection — verify physical cash or missing voucher.`;
    } else {
      status = "surplus";
      message = `Surplus of ${fmtMoney(gap)} in ${board === "fine" ? "Fine" : "Main"} Collection beyond recorded movements.`;
    }
  }
  return { status, message, gap, board };
}

/** Aggregates monthly totals across both open and closed entries for one board. */
export function computeMonthlyHistory(board, monthLimit = 12) {
  const entries = state.entries.filter(e => e.board === board && !e.deletedAt && e.date);
  const byMonth = new Map();

  const ensureMonth = ym => {
    if (!byMonth.has(ym)) {
      byMonth.set(ym, {
        ym,
        label: formatYearMonth(ym),
        collection: 0,
        expenses: 0,
        handedOver: 0,
        advancesGiven: 0,
        advancesReturned: 0,
        netPrincipal: 0,
        txCount: 0,
        voucherCount: 0
      });
    }
    return byMonth.get(ym);
  };

  for (const e of entries) {
    const ym = String(e.date).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const row = ensureMonth(ym);
    const amt = Number(e.amount) || 0;
    row.txCount += 1;

    if (e.type === "income") {
      row.collection += amt;
    } else if (e.type === "expense") {
      row.expenses += amt;
      row.voucherCount += 1;
    } else if (e.type === "principal") {
      row.handedOver += amt;
    } else if (e.type === "change" || e.type === "held") {
      const st = changeStatus(e);
      if (e.type === "held" || (e.changeTarget || "student") === "hold") {
        row.advancesGiven += st.amount;
        row.advancesReturned += st.returned;
        if (st.spent > 0) {
          row.expenses += st.spent;
          row.voucherCount += 1;
        }
      }
    }
  }

  // Always seed the last 6 calendar months so charts remain balanced
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    ensureMonth(ym);
  }

  const allSorted = [...byMonth.values()].sort((a, b) => b.ym.localeCompare(a.ym));
  for (const r of allSorted) {
    r.netPrincipal = r.collection - r.expenses - r.handedOver;
  }
  return allSorted.slice(0, monthLimit);
}


/** Aggregates daily totals for the last `days` calendar days (default 7 days) for one board. */
export function computeWeeklyHistory(board, days = 7) {
  const entries = state.entries.filter(e => e.board === board && !e.deletedAt && e.date);
  const byDay = new Map();
  const now = new Date();
  const p = n => String(n).padStart(2, "0");

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const label = d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
    byDay.set(iso, {
      iso,
      label,
      collection: 0,
      expenses: 0,
      handedOver: 0,
      txCount: 0
    });
  }

  for (const e of entries) {
    const row = byDay.get(String(e.date).slice(0, 10));
    if (!row) continue;
    const amt = Number(e.amount) || 0;
    row.txCount += 1;
    if (e.type === "income") row.collection += amt;
    else if (e.type === "expense") row.expenses += amt;
    else if (e.type === "principal") row.handedOver += amt;
    else if (e.type === "change" || e.type === "held") {
      const st = changeStatus(e);
      if (st.spent > 0) row.expenses += st.spent;
    }
  }

  return [...byDay.values()];
}

/** Day-by-day relation history for arrow graphs: inflows, outflows, borrows, net. */
export function computeDailyRelationHistory(board, days = 14) {
  const entries = state.entries.filter(e => e.board === board && !e.deletedAt && e.date);
  const borrows = (state.crossPoolBorrows || []).filter(b => !b.deletedAt);
  const byDay = new Map();
  const now = new Date();
  const p = n => String(n).padStart(2, "0");

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const weekday = d.toLocaleDateString("en-US", { weekday: "short" });
    const label = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    byDay.set(iso, {
      iso,
      weekday,
      label,
      collection: 0,
      expenses: 0,
      handedOver: 0,
      advances: 0,
      borrowIn: 0,
      borrowOut: 0,
      net: 0,
      txCount: 0,
      arrows: [] // { type, label, amount }
    });
  }

  for (const e of entries) {
    const row = byDay.get(String(e.date).slice(0, 10));
    if (!row) continue;
    const amt = Number(e.amount) || 0;
    row.txCount += 1;
    if (e.type === "income") {
      row.collection += amt;
      row.arrows.push({ type: "in", label: e.category || "Collection", amount: amt });
    } else if (e.type === "expense") {
      row.expenses += amt;
      row.arrows.push({ type: "out", label: e.category || e.note || "Expense", amount: amt });
    } else if (e.type === "principal") {
      row.handedOver += amt;
      row.arrows.push({ type: "principal", label: "To Principal", amount: amt });
    } else if (e.type === "change" || e.type === "held") {
      row.advances += amt;
      row.arrows.push({ type: "advance", label: e.holder || e.note || "Advance", amount: amt });
    }
  }

  for (const b of borrows) {
    const day = String(b.date || (b.createdAt || "").slice(0, 10)).slice(0, 10);
    const row = byDay.get(day);
    if (!row) continue;
    const amt = Number(b.amount) || 0;
    if (board === "main" && b.destination === "main") {
      row.borrowIn += amt;
      row.arrows.push({ type: "borrow-in", label: `Borrow from ${b.source}`, amount: amt });
    }
    if ((board === "fine" && b.source === "fine") || (b.source === "temporary" && board === "main")) {
      // source drain shown on fine board; temporary shown on main as context
      if (board === "fine" && b.source === "fine") {
        row.borrowOut += amt;
        row.arrows.push({ type: "borrow-out", label: `Lent to Main`, amount: amt });
      }
    }
  }

  for (const row of byDay.values()) {
    row.net = Math.round((row.collection + row.borrowIn - row.expenses - row.handedOver - row.borrowOut) * 100) / 100;
  }
  return [...byDay.values()];
}

/** Formats "YYYY-MM" into human-readable month label (e.g. "Dec 2026"). */
export function formatYearMonth(ym) {
  const [y, m] = String(ym).split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** Variables available inside custom KPI card math formulas. */
export const FORMULA_VARIABLES = [
  { key: "collection", label: "Total Collection" },
  { key: "expenses", label: "Total Expenses" },
  { key: "availableBalance", label: "Left With Me Now (Available)" },
  { key: "stillToGivePrincipal", label: "Must Return to Principal" },
  { key: "currentSirOwesMe", label: "Principal Owes Me (Reimburse)" },
  { key: "holdingForOthers", label: "Change I Must Return (Student/Principal)" },
  { key: "stillToGetBack", label: "Still to Get Back (Advances)" },
  { key: "pendingStudent", label: "Change to Return to Students" },
  { key: "pendingPrincipal", label: "Change to Return to Principal" },
  { key: "pendingGivenTotal", label: "Total Given Out (Advances)" },
  { key: "pendingReturnedTotal", label: "Total Returned from Advances" },
  { key: "handedOverTotal", label: "Total Handed Over to Principal" },
  { key: "cashInHand", label: "Hand Cash" },
  { key: "mobileBalance", label: "Mobile Banking Balance" },
  { key: "bankBalance", label: "Bank Balance" },
  { key: "totalLiquid", label: "Physical Drawer / Liquid" },
  { key: "todayVouchers", label: "Today's Voucher Count" },
  { key: "totalVouchers", label: "Total Voucher Count" },
  { key: "txCount", label: "Open Entries Count" }
];

/** Safely evaluates arithmetic formula expressions against board metrics. */
export function evaluateFormula(expr, metrics) {
  if (!expr || typeof expr !== "string") return 0;
  let replaced = expr.trim();
  replaced = replaced.replace(/functionTotal:([a-zA-Z0-9_-]+)/g, (_, id) => `(${Number(metrics.functionTotals?.[id]) || 0})`);
  replaced = replaced.replace(/headingTotal:([a-zA-Z0-9_-]+)/g, (_, id) => `(${Number(metrics.headingTotals?.[id]) || 0})`);

  const keys = Object.keys(metrics).filter(k => typeof metrics[k] === "number").sort((a, b) => b.length - a.length);
  for (const k of keys) {
    replaced = replaced.replace(new RegExp(`\\b${k}\\b`, "g"), `(${Number(metrics[k]) || 0})`);
  }

  if (!/^[0-9+\-*/%.()\s]+$/.test(replaced)) {
    throw new Error("Invalid formula syntax or unknown variable");
  }
  let pos = 0;
  const skip = () => { while (/\s/.test(replaced[pos] || "")) pos++; };
  const number = () => {
    skip();
    const match = replaced.slice(pos).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
    if (!match) return null;
    pos += match[0].length;
    return Number(match[0]);
  };
  const primary = () => {
    skip();
    if (replaced[pos] === "(") {
      pos++;
      const value = expression();
      skip();
      if (replaced[pos] !== ")") throw new Error("Could not calculate formula");
      pos++;
      return value;
    }
    const value = number();
    if (value == null) throw new Error("Could not calculate formula");
    return value;
  };
  const unary = () => {
    skip();
    if (replaced[pos] === "+" || replaced[pos] === "-") {
      const sign = replaced[pos++] === "-" ? -1 : 1;
      return sign * unary();
    }
    return primary();
  };
  const term = () => {
    let value = unary();
    while (true) {
      skip();
      const op = replaced[pos];
      if (op !== "*" && op !== "/" && op !== "%") break;
      pos++;
      const right = unary();
      if ((op === "/" || op === "%") && right === 0) throw new Error("Could not calculate formula");
      value = op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  };
  const expression = () => {
    let value = term();
    while (true) {
      skip();
      const op = replaced[pos];
      if (op !== "+" && op !== "-") break;
      pos++;
      const right = term();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  };
  try {
    const result = expression();
    skip();
    if (pos !== replaced.length || !Number.isFinite(result)) throw new Error("Could not calculate formula");
    return result;
  } catch (e) {
    throw e instanceof Error && e.message === "Could not calculate formula"
      ? e
      : new Error("Could not calculate formula");
  }
}

/** Replaces `{metricKey}` placeholders in KPI card subtitles with live formatted values. */
export function interpolateSubtitle(tpl, metrics) {
  if (!tpl) return "";
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
    const val = metrics[key];
    if (typeof val !== "number") return `{${key}}`;
    if (key.toLowerCase().includes("voucher") || key === "txCount") return String(val);
    return fmtNum(val);
  });
}

/** Expected physical Hand Cash for a named pool (main / fine / temporary / personal).
 *  Cross-pool unpaid borrows adjust Main (+borrowed) and source (−lent) cash. */
export function expectedPhysicalCash(pool) {
  const unpaidBorrows = (state.crossPoolBorrows || []).filter(b => !b.deletedAt && b.status === "UNPAID");
  if (pool === "main") {
    const m = computeBoardMetrics("main");
    const borrowedIn = unpaidBorrows
      .filter(b => b.destination === "main")
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
    return Math.round((m.cashInHand + borrowedIn) * 100) / 100;
  }
  if (pool === "fine") {
    const m = computeBoardMetrics("fine");
    const lentOut = unpaidBorrows
      .filter(b => b.source === "fine")
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
    return Math.round((m.cashInHand - lentOut) * 100) / 100;
  }
  // Per-team holding pool: pool key format "hold:<poolId>"
  if (typeof pool === "string" && pool.startsWith("hold:")) {
    const poolId = pool.slice(5);
    const hp = (state.holdingPools || []).find(p => p.id === poolId && !p.deletedAt);
    if (!hp) return 0;
    const items = (hp.items || []).filter(i => !i.deletedAt);
    const tin = items.filter(i => i.kind !== "out").reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const tout = items.filter(i => i.kind === "out").reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const lentOut = unpaidBorrows
      .filter(b => b.source === "temporary" && (b.sourcePoolId === poolId || !b.sourcePoolId))
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
    // Only subtract lent-out if this specific pool was the source
    const lentThis = unpaidBorrows
      .filter(b => b.source === "temporary" && b.sourcePoolId === poolId)
      .reduce((s, b) => s + (Number(b.amount) || 0), 0);
    return Math.round((tin - tout - lentThis) * 100) / 100;
  }
  if (pool === "temporary") {
    // Aggregate of all open holding pools
    const pools = (state.holdingPools || []).filter(p => !p.deletedAt && !p.closedAt);
    let total = 0;
    for (const p of pools) {
      total += expectedPhysicalCash("hold:" + p.id);
    }
    return Math.round(total * 100) / 100;
  }
  if (pool === "personal") {
    const items = (state.personalExpenses || []).filter(p => !p.deletedAt);
    let cash = 0;
    for (const p of items) {
      const amt = Number(p.amount) || 0;
      const ch = p.channel || "cash";
      if (ch !== "cash") continue;
      if (p.kind === "income") cash += amt;
      else cash -= amt;
    }
    return Math.round(cash * 100) / 100;
  }
  return 0;
}

/**
 * Live status of physical vs expected for a pool.
 *
 * WHY a snapshot: a count is a photograph of one moment. If you count 2,700, then record a ৳300 expense afterwards,
 * the expected cash drops by 300 too — it must NOT suddenly look like 300 is missing. So the difference is always
 * "counted − expected AT THE MOMENT OF COUNTING" (expectedAtCount). `stale` tells the UI that entries were recorded
 * after the count, so a fresh count is advisable. Old counts saved before this feature fall back to the live compare.
 */
export function cashVerifyStatus(pool) {
  const expected = expectedPhysicalCash(pool);
  const cv = state.cashVerifications?.[pool] || {};
  const physicalRaw = cv.physical == null ? null : Number(cv.physical);
  const physical = physicalRaw != null && Number.isFinite(physicalRaw) ? physicalRaw : null;
  if (physical == null || Number.isNaN(physical)) {
    return { expected, physical: null, diff: null, status: "unchecked", label: "Not verified yet", badge: "neutral", stale: false, movedSince: 0, expectedAtCount: null };
  }
  const savedExpected = cv.expectedAtCount == null ? null : Number(cv.expectedAtCount);
  const base = savedExpected != null && Number.isFinite(savedExpected) ? savedExpected : expected;
  const movedSince = Math.round((expected - base) * 100) / 100;
  const stale = Math.abs(movedSince) >= 0.005;
  const diff = Math.round((physical - base) * 100) / 100;
  const common = { expected, physical, diff, stale, movedSince, expectedAtCount: base };
  if (Math.abs(diff) < 0.005) return { ...common, diff: 0, status: "matched", label: "✓ MATCHED", badge: "ok" };
  if (diff < 0) {
    return { ...common, status: "short", label: `⚠️ WARNING: SHORT BY ${fmtMoney(Math.abs(diff))}`, badge: "danger" };
  }
  return { ...common, status: "surplus", label: `+${fmtMoney(diff)} SURPLUS`, badge: "info" };
}

/** Unpaid cross-pool borrowings summary. */
export function unpaidCrossPoolBorrows() {
  return (state.crossPoolBorrows || [])
    .filter(b => !b.deletedAt && b.status === "UNPAID")
    .map(b => ({
      ...b,
      amount: Number(b.amount) || 0
    }));
}

/** Daily money mapping for a given date (YYYY-MM-DD). Defaults to today. */
export function computeDailyMapping(dateStr = todayStr()) {
  const day = dateStr || todayStr();
  const mainEntries = state.entries.filter(e => e.board === "main" && !e.deletedAt && e.date === day);
  const fineEntries = state.entries.filter(e => e.board === "fine" && !e.deletedAt && e.date === day);

  const byCat = {};
  let mainIncome = 0, mainExpense = 0, mainPrincipal = 0;
  for (const e of mainEntries) {
    const amt = Number(e.amount) || 0;
    if (e.type === "income") {
      mainIncome += amt;
      const cat = e.category || "Other";
      byCat[cat] = (byCat[cat] || 0) + amt;
    } else if (e.type === "expense") mainExpense += amt;
    else if (e.type === "principal") mainPrincipal += amt;
  }

  const dayBorrows = (state.crossPoolBorrows || []).filter(
    b => !b.deletedAt && (b.date === day || (b.createdAt || "").startsWith(day))
  );
  const borrowedTotal = dayBorrows.reduce((s, b) => s + (Number(b.amount) || 0), 0);

  const mainM = computeBoardMetrics("main");
  const fineM = computeBoardMetrics("fine");
  const mainVerify = cashVerifyStatus("main");
  const fineVerify = cashVerifyStatus("fine");
  const tempVerify = cashVerifyStatus("temporary");
  const persVerify = cashVerifyStatus("personal");

  return {
    date: day,
    openingNote: "Carried from previous day ledger balances",
    mainIncome,
    categoryBreakdown: byCat,
    borrowedTotal,
    dayBorrows,
    mainExpense,
    mainPrincipal,
    fineIncome: fineEntries.filter(e => e.type === "income").reduce((s, e) => s + (Number(e.amount) || 0), 0),
    fineExpense: fineEntries.filter(e => e.type === "expense").reduce((s, e) => s + (Number(e.amount) || 0), 0),
    expectedMainCash: mainVerify.expected,
    physicalMainCash: mainVerify.physical,
    mainDiff: mainVerify.diff,
    mainStatus: mainVerify,
    fineStatus: fineVerify,
    tempStatus: tempVerify,
    personalStatus: persVerify,
    metricsMain: mainM,
    metricsFine: fineM
  };
}

/**
 * Fine CASE register maths. A "case" is one student's fine (who, why, how much). Payments are NOT stored on the case:
 * they are normal Fine-board income entries carrying `caseId`, so the ledger, cash count and map stay the single truth.
 * paid = sum of those entries; balance = due − paid; a waived case has balance 0 but keeps its reason on record.
 */
export function fineCaseStatus(c) {
  const paid = Math.round(state.entries
    .filter(e => !e.deletedAt && e.caseId === c.id && e.type === "income")
    .reduce((s, e) => s + (Number(e.amount) || 0), 0) * 100) / 100;
  const due = Number(c.due) || 0;
  const balance = Math.round(Math.max(0, due - paid) * 100) / 100;
  let status = "unpaid";
  if (c.waivedAt) status = "waived";
  else if (balance <= 0) status = "paid";
  else if (paid > 0) status = "partial";
  return { paid, due, balance, status, outstanding: c.waivedAt ? 0 : Math.max(0, balance) };
}

export function fineCaseSummary() {
  const cases = (state.fineCases || []).filter(c => !c.deletedAt);
  let due = 0, paid = 0, outstanding = 0, unpaidCount = 0;
  for (const c of cases) {
    const st = fineCaseStatus(c);
    if (st.status !== "waived") { due += st.due; paid += st.paid; }
    outstanding += st.outstanding;
    if (st.outstanding > 0) unpaidCount += 1;
  }
  return { count: cases.length, due, paid, outstanding, unpaidCount };
}
