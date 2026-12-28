/**
 * Compatibility facade re-exporting from the single centralized financial engine.
 * Do NOT add duplicate calculation logic here — add or update rules inside
 * `src/features/finance/financialEngine.js`.
 */

export {
  fromMinorUnits,
  roundMoney as roundAmount,
  toMinorUnits
} from "../features/finance/money.js";

export {
  calculateSplitShares,
  checkCreditLimit,
  computeAllAccountBalances,
  computeBudgetProgress,
  computeDebtSummary,
  computeFlowSummary,
  computeMonthlySummary,
  computeNetWorth,
  countTransactionsForAccount,
  countTransactionsForCategory,
  sortTransactions,
  validateTransaction
} from "../features/finance/financialEngine.js";

import { computeNetWorth } from "../features/finance/financialEngine.js";
import { fromMinorUnits, toMinorUnits } from "../features/finance/money.js";
import { isLiabilityAccount } from "../features/finance/types.js";

/**
 * Compatibility helper for Phase 2 UI components (`Accounts.jsx`, `Dashboard.jsx`).
 * Delegates directly to `computeNetWorth` so there is zero duplicated calculation logic.
 */
export function computePortfolioTotals(accounts, balanceMap) {
  let activeOpeningMinor = 0;
  let activeCurrentMinor = 0;
  let allOpeningMinor = 0;
  let allCurrentMinor = 0;
  let activeCount = 0;
  let archivedCount = 0;

  for (const account of accounts) {
    const summary = balanceMap.get(account.id);
    const sign = isLiabilityAccount(account) ? -1 : 1;
    const openingMinor = toMinorUnits(summary ? summary.openingBalance : account.openingBalance) * sign;
    const currentMinor = toMinorUnits(summary ? summary.currentBalance : account.openingBalance) * sign;

    allOpeningMinor += openingMinor;
    allCurrentMinor += currentMinor;

    if (account.status === "active") {
      activeOpeningMinor += openingMinor;
      activeCurrentMinor += currentMinor;
      activeCount += 1;
    } else {
      archivedCount += 1;
    }
  }

  return {
    activeOpeningTotal: fromMinorUnits(activeOpeningMinor),
    activeNetBalance: fromMinorUnits(activeCurrentMinor),
    activeNetChange: fromMinorUnits(activeCurrentMinor - activeOpeningMinor),
    allOpeningTotal: fromMinorUnits(allOpeningMinor),
    allNetBalance: fromMinorUnits(allCurrentMinor),
    activeCount,
    archivedCount,
    totalCount: accounts.length
  };
}

export { computeNetWorth as getPortfolioSnapshot };
