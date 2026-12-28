import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { fromMinorUnits, roundMoney, toMinorUnits } from "./money.js";
import { computeFlowSummary, computeNetWorth } from "./financialEngine.js";
import { TRANSACTION_TYPES } from "./types.js";

/**
 * VELORA LOCAL — CENTRALIZED ANALYTICS ENGINE
 * ============================================
 * Pure aggregation functions feeding Dashboard & Reports charts.
 * Every number strictly derives from actual stored records in IndexedDB —
 * never fabricates demo data or duplicates accounting logic.
 */

const FALLBACK_COLORS = [
  "#9b82ff",
  "#54d5e8",
  "#4bd6a0",
  "#f5ad72",
  "#ff7e95",
  "#6ea8ff",
  "#ffd166",
  "#b48ead"
];

/**
 * Generates an ordered list of month descriptors ending at `referenceDate`.
 * Example (months = 6): [{ key: "2026-07", label: "Jul", fullLabel: "July 2026", endDate: "2026-07-31" }, ...]
 */
export function buildMonthWindow(months = 6, referenceDate = new Date()) {
  const result = [];
  const base = startOfMonth(referenceDate);
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = subMonths(base, i);
    result.push({
      key: format(d, "yyyy-MM"),
      label: format(d, "MMM"),
      fullLabel: format(d, "MMMM yyyy"),
      endDate: format(endOfMonth(d), "yyyy-MM-dd")
    });
  }
  return result;
}

/**
 * Computes net spending grouped by category for a given month key (or all time if `monthKey` is null).
 * Transfers, credit card repayments, and lending/borrowing principals are excluded.
 * Refunds & non-settlement reimbursements reduce the category's net spending.
 */
export function computeCategoryBreakdown(
  transactions = [],
  categories = [],
  monthKey = null
) {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const buckets = new Map();

  for (const tx of transactions) {
    if (monthKey && !tx.date?.startsWith(monthKey)) continue;

    const amountMinor = toMinorUnits(tx.amount);
    if (amountMinor <= 0) continue;

    const catKey = tx.categoryId || "__uncategorized__";

    if (
      tx.type === TRANSACTION_TYPES.EXPENSE ||
      tx.type === TRANSACTION_TYPES.CREDIT_PURCHASE
    ) {
      const effectiveMinor =
        tx.userShare !== null && tx.userShare !== undefined
          ? Math.min(amountMinor, Math.max(0, toMinorUnits(tx.userShare)))
          : amountMinor;
      buckets.set(catKey, (buckets.get(catKey) || 0) + effectiveMinor);
    } else if (
      tx.type === TRANSACTION_TYPES.REFUND ||
      (tx.type === TRANSACTION_TYPES.REIMBURSEMENT && !tx.isSettlement)
    ) {
      buckets.set(catKey, (buckets.get(catKey) || 0) - amountMinor);
    }
  }

  const rows = [];
  let totalMinor = 0;
  let colorIndex = 0;

  for (const [catKey, netMinor] of buckets.entries()) {
    // Skip categories completely refunded down to zero or below
    if (netMinor <= 0) continue;
    const cat = categoryMap.get(catKey);
    const name = cat?.name || "Uncategorized";
    const color = cat?.color || FALLBACK_COLORS[colorIndex % FALLBACK_COLORS.length];
    colorIndex += 1;
    totalMinor += netMinor;
    rows.push({
      id: catKey,
      name,
      color,
      minor: netMinor,
      amount: fromMinorUnits(netMinor)
    });
  }

  rows.sort((a, b) => b.minor - a.minor);

  return rows.map(({ minor, ...row }) => ({
    ...row,
    share: totalMinor > 0 ? roundMoney((minor / totalMinor) * 100) : 0
  }));
}

/**
 * Computes monthly income, expenses (net of refunds), net savings/cash flow,
 * and transfers across the trailing `months` window.
 */
export function computeMonthlySeries(
  transactions = [],
  months = 6,
  referenceDate = new Date()
) {
  const windowMonths = buildMonthWindow(months, referenceDate);

  return windowMonths.map((m) => {
    const monthTxs = transactions.filter((t) => t.date?.startsWith(m.key));
    const flow = computeFlowSummary(monthTxs);
    return {
      monthKey: m.key,
      month: m.label,
      fullLabel: m.fullLabel,
      income: flow.income,
      expenses: flow.expenses,
      savings: flow.netSavings,
      transfers: flow.transfers,
      creditRepayments: flow.creditRepayments,
      hasActivity: monthTxs.length > 0
    };
  });
}

/**
 * Reconstructs month-end Net Worth across the trailing `months` window
 * using opening balances and all transactions dated on or before each month-end.
 *
 * Respects account `openingDate`: an account enters the net worth series starting
 * from the month of its opening date (or earlier if transactions exist for it).
 */
export function computeNetWorthSeries(
  accounts = [],
  transactions = [],
  months = 6,
  referenceDate = new Date()
) {
  const windowMonths = buildMonthWindow(months, referenceDate);
  const activeAccounts = accounts.filter((a) => a.status === "active");

  return windowMonths.map((m) => {
    const txUpToEnd = transactions.filter((t) => t.date && t.date <= m.endDate);
    const eligibleAccounts = activeAccounts.filter((a) => {
      if (!a.openingDate || a.openingDate <= m.endDate) return true;
      return txUpToEnd.some((t) => t.accountId === a.id || t.toAccountId === a.id);
    });

    if (eligibleAccounts.length === 0) {
      return {
        monthKey: m.key,
        month: m.label,
        fullLabel: m.fullLabel,
        assets: 0,
        liabilities: 0,
        netWorth: 0,
        hasData: false
      };
    }

    const snap = computeNetWorth(eligibleAccounts, txUpToEnd);
    return {
      monthKey: m.key,
      month: m.label,
      fullLabel: m.fullLabel,
      assets: snap.totalAssets,
      liabilities: snap.totalLiabilities,
      netWorth: snap.netWorth,
      hasData: true
    };
  });
}
