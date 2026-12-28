import { parseISO, isBefore, isValid, format } from "date-fns";
import {
  assertSameCurrency,
  DEFAULT_CURRENCY,
  fromMinorUnits,
  roundMoney,
  toMinorUnits
} from "./money.js";
import {
  ACCOUNT_CLASS,
  getAccountClass,
  isLiabilityAccount,
  TRANSACTION_TYPES,
  transactionSchema
} from "./types.js";

/**
 * VELORA LOCAL — CENTRALIZED FINANCIAL ENGINE
 * ============================================
 * Single source of truth for EVERY financial calculation in the app.
 * UI components, reports, budgets, and dashboard cards must call these
 * functions instead of duplicating math locally.
 *
 * All calculations run in integer minor units (paise for INR) and convert
 * back to rupees only when returning results.
 */

function createEmptyAccountBucket(account) {
  return {
    accountId: account.id,
    accountClass: getAccountClass(account),
    openingMinor: toMinorUnits(account.openingBalance),
    deltaMinor: 0,
    incomeMinor: 0,
    expensesMinor: 0,
    refundsMinor: 0,
    transfersInMinor: 0,
    transfersOutMinor: 0,
    creditPurchasesMinor: 0,
    creditRepaymentsMinor: 0,
    lendingOutMinor: 0,
    lendingInMinor: 0,
    borrowingInMinor: 0,
    borrowingOutMinor: 0,
    transactionCount: 0
  };
}

/**
 * Calculates per-account balances from opening balances and ledger entries.
 *
 * Asset accounts (`savings`, `salary`, `current`, `cash`, `other`):
 *   currentBalance = openingBalance + delta (positive = money you own)
 *
 * Liability accounts (`credit-card`):
 *   currentBalance = openingBalance + delta (positive = amount you owe)
 */
export function computeAllAccountBalances(accounts = [], transactions = []) {
  const buckets = new Map();
  const accountById = new Map();

  for (const account of accounts) {
    accountById.set(account.id, account);
    buckets.set(account.id, createEmptyAccountBucket(account));
  }

  for (const tx of transactions) {
    const amountMinor = toMinorUnits(tx.amount);
    if (amountMinor <= 0) continue;

    const fromBucket = buckets.get(tx.accountId);
    const toBucket = tx.toAccountId ? buckets.get(tx.toAccountId) : undefined;
    const fromAccount = accountById.get(tx.accountId);
    const fromIsLiability = isLiabilityAccount(fromAccount);

    switch (tx.type) {
      case TRANSACTION_TYPES.INCOME: {
        if (fromBucket) {
          if (fromIsLiability) {
            fromBucket.deltaMinor -= amountMinor;
          } else {
            fromBucket.deltaMinor += amountMinor;
          }
          fromBucket.incomeMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.EXPENSE: {
        if (fromBucket) {
          if (fromIsLiability) {
            // Expense paid with credit card increases card liability
            fromBucket.deltaMinor += amountMinor;
            fromBucket.creditPurchasesMinor += amountMinor;
          } else {
            fromBucket.deltaMinor -= amountMinor;
          }
          fromBucket.expensesMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.CREDIT_PURCHASE: {
        if (fromBucket) {
          // Always increases liability on credit cards (or decreases asset if misused)
          if (fromIsLiability) {
            fromBucket.deltaMinor += amountMinor;
            fromBucket.creditPurchasesMinor += amountMinor;
          } else {
            fromBucket.deltaMinor -= amountMinor;
          }
          fromBucket.expensesMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.TRANSFER: {
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? amountMinor : -amountMinor;
          fromBucket.transfersOutMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        if (toBucket) {
          const toIsLiability = isLiabilityAccount(accountById.get(tx.toAccountId));
          toBucket.deltaMinor += toIsLiability ? -amountMinor : amountMinor;
          toBucket.transfersInMinor += amountMinor;
          toBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.CREDIT_REPAYMENT: {
        // Asset account pays down credit card liability — NOT a second expense!
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? amountMinor : -amountMinor;
          fromBucket.creditRepaymentsMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        if (toBucket) {
          const toIsLiability = isLiabilityAccount(accountById.get(tx.toAccountId));
          toBucket.deltaMinor += toIsLiability ? -amountMinor : amountMinor;
          toBucket.creditRepaymentsMinor += amountMinor;
          toBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.REFUND:
      case TRANSACTION_TYPES.REIMBURSEMENT: {
        if (fromBucket) {
          if (fromIsLiability) {
            // Refund onto credit card reduces amount owed
            fromBucket.deltaMinor -= amountMinor;
          } else {
            // Refund into bank/cash increases asset balance
            fromBucket.deltaMinor += amountMinor;
          }
          fromBucket.refundsMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.LENDING: {
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? amountMinor : -amountMinor;
          fromBucket.lendingOutMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.LENDING_REPAYMENT: {
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? -amountMinor : amountMinor;
          fromBucket.lendingInMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.BORROWING: {
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? -amountMinor : amountMinor;
          fromBucket.borrowingInMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.BORROWING_REPAYMENT: {
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? amountMinor : -amountMinor;
          fromBucket.borrowingOutMinor += amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.CUSTODIAL_DEPOSIT: {
        // Friend's money deposited into your account — NOT income!
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? -amountMinor : amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      case TRANSACTION_TYPES.CUSTODIAL_WITHDRAWAL: {
        // Friend's money returned from your account — NOT an expense!
        if (fromBucket) {
          fromBucket.deltaMinor += fromIsLiability ? amountMinor : -amountMinor;
          fromBucket.transactionCount += 1;
        }
        break;
      }

      default:
        break;
    }
  }

  const result = new Map();
  for (const [id, b] of buckets.entries()) {
    const account = accountById.get(id);
    const currentMinor = b.openingMinor + b.deltaMinor;
    const creditLimitMinor = isLiabilityAccount(account)
      ? toMinorUnits(account.creditLimit || 0)
      : 0;
    const hasLimit = creditLimitMinor > 0;
    const availableCredit = hasLimit
      ? fromMinorUnits(creditLimitMinor - currentMinor)
      : null;
    const creditUtilization = hasLimit
      ? roundMoney((Math.max(0, currentMinor) / creditLimitMinor) * 100)
      : null;

    result.set(id, {
      accountId: id,
      accountClass: b.accountClass,
      openingBalance: fromMinorUnits(b.openingMinor),
      currentBalance: fromMinorUnits(currentMinor),
      // For liability accounts, `amountOwed` is the explicit positive debt figure
      amountOwed: b.accountClass === ACCOUNT_CLASS.LIABILITY ? fromMinorUnits(currentMinor) : 0,
      availableCredit,
      creditUtilization,
      income: fromMinorUnits(b.incomeMinor),
      expenses: fromMinorUnits(b.expensesMinor),
      refunds: fromMinorUnits(b.refundsMinor),
      transfersIn: fromMinorUnits(b.transfersInMinor),
      transfersOut: fromMinorUnits(b.transfersOutMinor),
      creditPurchases: fromMinorUnits(b.creditPurchasesMinor),
      creditRepayments: fromMinorUnits(b.creditRepaymentsMinor),
      lendingOut: fromMinorUnits(b.lendingOutMinor),
      lendingIn: fromMinorUnits(b.lendingInMinor),
      borrowingIn: fromMinorUnits(b.borrowingInMinor),
      borrowingOut: fromMinorUnits(b.borrowingOutMinor),
      netChange: fromMinorUnits(b.deltaMinor),
      transactionCount: b.transactionCount
    });
  }

  return result;
}

/**
 * Checks whether a new credit card purchase fits within the card's credit limit.
 */
export function checkCreditLimit(account, currentBalanceOwed, purchaseAmount) {
  const limitMinor = toMinorUnits(account?.creditLimit || 0);
  const currentMinor = toMinorUnits(currentBalanceOwed);
  const addMinor = toMinorUnits(purchaseAmount);
  const projectedMinor = currentMinor + addMinor;

  if (limitMinor <= 0) {
    return {
      hasLimit: false,
      withinLimit: true,
      availableCredit: null,
      projectedBalance: fromMinorUnits(projectedMinor),
      exceededBy: 0,
      utilizationPercent: null
    };
  }

  const exceededMinor = Math.max(0, projectedMinor - limitMinor);
  return {
    hasLimit: true,
    withinLimit: exceededMinor === 0,
    availableCredit: fromMinorUnits(limitMinor - currentMinor),
    projectedBalance: fromMinorUnits(projectedMinor),
    exceededBy: fromMinorUnits(exceededMinor),
    utilizationPercent: roundMoney((Math.max(0, projectedMinor) / limitMinor) * 100)
  };
}

/**
 * Computes lending (receivables) and borrowing (payables) summaries from debt records.
 */
export function computeDebtSummary(debts = [], todayISO = format(new Date(), "yyyy-MM-dd")) {
  let totalLentMinor = 0;
  let totalLentRepaidMinor = 0;
  let totalBorrowedMinor = 0;
  let totalBorrowedRepaidMinor = 0;
  let totalInterestMinor = 0;
  let overdueLendingCount = 0;
  let overdueBorrowingCount = 0;

  const todayDate = parseISO(todayISO);

  for (const debt of debts) {
    const principalMinor = toMinorUnits(debt.principalAmount);
    const repaidMinor = toMinorUnits(debt.repaidAmount || 0);
    const interestMinor = toMinorUnits(debt.interestAmount || 0);
    const totalDueMinor = principalMinor + (debt.direction === "borrowing" ? interestMinor : 0);
    const outstandingMinor = Math.max(0, totalDueMinor - repaidMinor);

    const isOverdue = Boolean(
      outstandingMinor > 0 &&
        debt.expectedDate &&
        isValid(parseISO(debt.expectedDate)) &&
        isBefore(parseISO(debt.expectedDate), todayDate)
    );

    if (debt.direction === "lending") {
      totalLentMinor += principalMinor;
      totalLentRepaidMinor += Math.min(repaidMinor, principalMinor);
      if (isOverdue) overdueLendingCount += 1;
    } else if (debt.direction === "borrowing") {
      totalBorrowedMinor += principalMinor;
      totalInterestMinor += interestMinor;
      totalBorrowedRepaidMinor += Math.min(repaidMinor, totalDueMinor);
      if (isOverdue) overdueBorrowingCount += 1;
    }
  }

  const receivablesMinor = Math.max(0, totalLentMinor - totalLentRepaidMinor);
  const payablesMinor = Math.max(0, totalBorrowedMinor + totalInterestMinor - totalBorrowedRepaidMinor);

  return {
    totalLent: fromMinorUnits(totalLentMinor),
    totalLentRepaid: fromMinorUnits(totalLentRepaidMinor),
    receivablesOutstanding: fromMinorUnits(receivablesMinor),
    totalBorrowed: fromMinorUnits(totalBorrowedMinor),
    totalBorrowingInterest: fromMinorUnits(totalInterestMinor),
    totalBorrowedRepaid: fromMinorUnits(totalBorrowedRepaidMinor),
    payablesOutstanding: fromMinorUnits(payablesMinor),
    overdueLendingCount,
    overdueBorrowingCount
  };
}

/**
 * Computes net receivables/payables directly from ledger transactions
 * (used when no explicit `debts` table records are supplied, avoiding double counting).
 */
export function computeLedgerReceivablesAndPayables(transactions = []) {
  let lendingOutMinor = 0;
  let lendingInMinor = 0;
  let borrowingInMinor = 0;
  let borrowingOutMinor = 0;
  let splitReceivablesMinor = 0;
  let splitSettledMinor = 0;

  for (const tx of transactions) {
    const amountMinor = toMinorUnits(tx.amount);
    if (amountMinor <= 0) continue;

    if (tx.type === TRANSACTION_TYPES.LENDING) {
      lendingOutMinor += amountMinor;
    } else if (tx.type === TRANSACTION_TYPES.LENDING_REPAYMENT) {
      lendingInMinor += amountMinor;
    } else if (tx.type === TRANSACTION_TYPES.BORROWING) {
      borrowingInMinor += amountMinor;
    } else if (tx.type === TRANSACTION_TYPES.BORROWING_REPAYMENT) {
      borrowingOutMinor += amountMinor;
    } else if (
      (tx.type === TRANSACTION_TYPES.EXPENSE || tx.type === TRANSACTION_TYPES.CREDIT_PURCHASE) &&
      tx.userShare !== null &&
      tx.userShare !== undefined
    ) {
      const shareMinor = toMinorUnits(tx.userShare);
      if (shareMinor < amountMinor) {
        splitReceivablesMinor += amountMinor - shareMinor;
      }
    } else if (tx.type === TRANSACTION_TYPES.REIMBURSEMENT && tx.isSettlement) {
      splitSettledMinor += amountMinor;
    }
  }

  const receivablesMinor = Math.max(
    0,
    lendingOutMinor - lendingInMinor + splitReceivablesMinor - splitSettledMinor
  );
  const payablesMinor = Math.max(0, borrowingInMinor - borrowingOutMinor);

  return {
    receivablesOutstanding: fromMinorUnits(receivablesMinor),
    payablesOutstanding: fromMinorUnits(payablesMinor)
  };
}

/**
 * Computes exact friends' custodial savings held inside your accounts.
 * Uses integer minor units: held = max(0, sum(deposits) - sum(withdrawals)).
 */
export function computeFriendSavingsSummary(friendSavings = []) {
  let totalHeldMinor = 0;
  const byAccountMinor = new Map();

  for (const record of friendSavings) {
    const entries = Array.isArray(record.entries) ? record.entries : [];
    const netMinor = entries.length > 0
      ? entries.reduce((sum, entry) => {
          const amt = toMinorUnits(entry.amount);
          return entry.type === "withdrawal" ? sum - amt : sum + amt;
        }, 0)
      : toMinorUnits(record.currentHeld || 0);

    const heldMinor = Math.max(0, netMinor);
    if (heldMinor <= 0) continue;

    totalHeldMinor += heldMinor;
    if (record.accountId) {
      byAccountMinor.set(record.accountId, (byAccountMinor.get(record.accountId) || 0) + heldMinor);
    }
  }

  const heldByAccount = new Map();
  for (const [accId, minor] of byAccountMinor.entries()) {
    heldByAccount.set(accId, fromMinorUnits(minor));
  }

  return {
    totalHeld: fromMinorUnits(totalHeldMinor),
    heldByAccount
  };
}

/**
 * Computes complete portfolio & Net Worth figures:
 *   Total Assets      = Liquid Asset Accounts + Lending/Split Receivables
 *   Total Liabilities = Credit Card Liabilities + Borrowing Payables + Friends' Custodial Savings
 *   My Liquid Savings = Liquid Asset Accounts - Friends' Custodial Savings
 *   Net Worth         = Total Assets - Total Liabilities
 */
export function computeNetWorth(accounts = [], transactions = [], options = {}) {
  const {
    debts = null,
    friendSavings = [],
    currency = DEFAULT_CURRENCY,
    includeArchived = false
  } = options;

  assertSameCurrency(accounts, currency);

  const balanceMap = computeAllAccountBalances(accounts, transactions);

  let liquidAssetsMinor = 0;
  let creditCardLiabilitiesMinor = 0;
  let activeOpeningAssetsMinor = 0;
  let activeOpeningLiabilitiesMinor = 0;
  let activeCount = 0;
  let archivedCount = 0;

  for (const account of accounts) {
    if (account.status === "active") activeCount += 1;
    else archivedCount += 1;

    if (!includeArchived && account.status !== "active") continue;

    const summary = balanceMap.get(account.id);
    const currentMinor = toMinorUnits(summary?.currentBalance ?? account.openingBalance);
    const openingMinor = toMinorUnits(account.openingBalance);

    if (isLiabilityAccount(account)) {
      creditCardLiabilitiesMinor += currentMinor;
      activeOpeningLiabilitiesMinor += openingMinor;
    } else {
      liquidAssetsMinor += currentMinor;
      activeOpeningAssetsMinor += openingMinor;
    }
  }

  // Avoid double-counting: use explicit `debts` records when provided, else derive from ledger entries
  let receivablesMinor = 0;
  let loanLiabilitiesMinor = 0;
  if (Array.isArray(debts) && debts.length > 0) {
    const debtSummary = computeDebtSummary(debts);
    receivablesMinor = toMinorUnits(debtSummary.receivablesOutstanding);
    loanLiabilitiesMinor = toMinorUnits(debtSummary.payablesOutstanding);
  } else {
    const derived = computeLedgerReceivablesAndPayables(transactions);
    receivablesMinor = toMinorUnits(derived.receivablesOutstanding);
    loanLiabilitiesMinor = toMinorUnits(derived.payablesOutstanding);
  }

  const friendSummary = computeFriendSavingsSummary(friendSavings);
  const heldForFriendsMinor = toMinorUnits(friendSummary.totalHeld);
  const myLiquidSavingsMinor = liquidAssetsMinor - heldForFriendsMinor;

  // Ring-fence friends' savings: exclude from BOTH your assets and liabilities
  // so it never inflates liabilities while Net Worth still reflects only your money.
  const totalAssetsMinor = myLiquidSavingsMinor + receivablesMinor;
  const totalLiabilitiesMinor = creditCardLiabilitiesMinor + loanLiabilitiesMinor;
  const netWorthMinor = totalAssetsMinor - totalLiabilitiesMinor;
  const openingNetWorthMinor = activeOpeningAssetsMinor - activeOpeningLiabilitiesMinor;

  return {
    currency,
    liquidAssets: fromMinorUnits(liquidAssetsMinor),
    heldForFriends: fromMinorUnits(heldForFriendsMinor),
    heldByAccount: friendSummary.heldByAccount,
    myLiquidSavings: fromMinorUnits(myLiquidSavingsMinor),
    receivables: fromMinorUnits(receivablesMinor),
    totalAssets: fromMinorUnits(totalAssetsMinor),
    creditCardLiabilities: fromMinorUnits(creditCardLiabilitiesMinor),
    loanLiabilities: fromMinorUnits(loanLiabilitiesMinor),
    totalLiabilities: fromMinorUnits(totalLiabilitiesMinor),
    netWorth: fromMinorUnits(netWorthMinor),
    openingNetWorth: fromMinorUnits(openingNetWorthMinor),
    netWorthChange: fromMinorUnits(netWorthMinor - openingNetWorthMinor),
    activeCount,
    archivedCount,
    totalCount: accounts.length,
    balanceMap
  };
}

/**
 * Computes income, expenses (net of refunds & honoring split userShare),
 * transfers, credit repayments, lending/borrowing flows, and net savings.
 *
 * Crucial invariants:
 * - Internal transfers are EXCLUDED from income & expenses.
 * - Credit card repayments are EXCLUDED from expenses (no double counting).
 * - Lending/borrowing principals are EXCLUDED from income & expenses.
 * - Refunds & non-settlement reimbursements REDUCE net expenses.
 */
export function computeFlowSummary(transactions = []) {
  let incomeMinor = 0;
  let grossExpensesMinor = 0;
  let refundsMinor = 0;
  let transfersMinor = 0;
  let creditRepaymentsMinor = 0;
  let lendingOutMinor = 0;
  let lendingInMinor = 0;
  let borrowingInMinor = 0;
  let borrowingOutMinor = 0;

  let incomeCount = 0;
  let expenseCount = 0;
  let refundCount = 0;
  let transferCount = 0;
  let creditRepaymentCount = 0;

  for (const tx of transactions) {
    const amountMinor = toMinorUnits(tx.amount);
    if (amountMinor <= 0) continue;

    switch (tx.type) {
      case TRANSACTION_TYPES.INCOME:
        incomeMinor += amountMinor;
        incomeCount += 1;
        break;

      case TRANSACTION_TYPES.EXPENSE:
      case TRANSACTION_TYPES.CREDIT_PURCHASE: {
        // When an expense is split with others, only the user's share counts as their expense!
        const effectiveMinor =
          tx.userShare !== null && tx.userShare !== undefined
            ? Math.min(amountMinor, Math.max(0, toMinorUnits(tx.userShare)))
            : amountMinor;
        grossExpensesMinor += effectiveMinor;
        expenseCount += 1;
        break;
      }

      case TRANSACTION_TYPES.REFUND:
        refundsMinor += amountMinor;
        refundCount += 1;
        break;

      case TRANSACTION_TYPES.REIMBURSEMENT:
        // Settlement reimbursements clear a receivable instead of reducing an expense twice
        if (!tx.isSettlement) {
          refundsMinor += amountMinor;
          refundCount += 1;
        }
        break;

      case TRANSACTION_TYPES.TRANSFER:
        transfersMinor += amountMinor;
        transferCount += 1;
        break;

      case TRANSACTION_TYPES.CREDIT_REPAYMENT:
        creditRepaymentsMinor += amountMinor;
        creditRepaymentCount += 1;
        break;

      case TRANSACTION_TYPES.LENDING:
        lendingOutMinor += amountMinor;
        break;

      case TRANSACTION_TYPES.LENDING_REPAYMENT:
        lendingInMinor += amountMinor;
        break;

      case TRANSACTION_TYPES.BORROWING:
        borrowingInMinor += amountMinor;
        break;

      case TRANSACTION_TYPES.BORROWING_REPAYMENT:
        borrowingOutMinor += amountMinor;
        break;

      default:
        break;
    }
  }

  const netExpensesMinor = grossExpensesMinor - refundsMinor;
  const netSavingsMinor = incomeMinor - netExpensesMinor;

  return {
    income: fromMinorUnits(incomeMinor),
    grossExpenses: fromMinorUnits(grossExpensesMinor),
    refunds: fromMinorUnits(refundsMinor),
    expenses: fromMinorUnits(netExpensesMinor),
    netSavings: fromMinorUnits(netSavingsMinor),
    // Backwards-compatible alias for existing Phase 2 UI components
    netCashFlow: fromMinorUnits(netSavingsMinor),
    transfers: fromMinorUnits(transfersMinor),
    creditRepayments: fromMinorUnits(creditRepaymentsMinor),
    lendingOut: fromMinorUnits(lendingOutMinor),
    lendingIn: fromMinorUnits(lendingInMinor),
    borrowingIn: fromMinorUnits(borrowingInMinor),
    borrowingOut: fromMinorUnits(borrowingOutMinor),
    incomeCount,
    expenseCount,
    refundCount,
    transferCount,
    creditRepaymentCount,
    totalCount: transactions.length
  };
}

export function computeMonthlySummary(transactions = [], monthKey) {
  const matching = transactions.filter(
    (tx) => typeof tx.date === "string" && tx.date.startsWith(monthKey)
  );
  return computeFlowSummary(matching);
}

/**
 * Expense-splitting engine supporting equal, percentage, exact, and custom splits.
 * Guarantees that shares sum to `totalAmount` EXACTLY down to the last paisa.
 */
export function calculateSplitShares(totalAmount, mode = "equal", participants = []) {
  const totalMinor = toMinorUnits(totalAmount);
  if (totalMinor <= 0) throw new Error("Total split amount must be greater than zero.");
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new Error("Add at least one participant to split this expense.");
  }

  let allocated = [];

  if (mode === "equal") {
    const baseMinor = Math.floor(totalMinor / participants.length);
    let remainder = totalMinor - baseMinor * participants.length;
    allocated = participants.map((p) => {
      const shareMinor = baseMinor + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      return {
        ...p,
        shareAmount: fromMinorUnits(shareMinor),
        shareMinor
      };
    });
  } else if (mode === "percentage") {
    const pctSum = participants.reduce((sum, p) => sum + Number(p.percentage || 0), 0);
    if (Math.abs(pctSum - 100) > 0.01) {
      throw new Error(`Split percentages must add up to 100% (currently ${roundMoney(pctSum)}%).`);
    }
    let runningMinor = 0;
    allocated = participants.map((p, index) => {
      const isLast = index === participants.length - 1;
      const shareMinor = isLast
        ? totalMinor - runningMinor
        : Math.round((totalMinor * Number(p.percentage || 0)) / 100);
      runningMinor += shareMinor;
      return {
        ...p,
        shareAmount: fromMinorUnits(shareMinor),
        shareMinor
      };
    });
  } else if (mode === "exact" || mode === "custom") {
    let sumMinor = 0;
    allocated = participants.map((p) => {
      const shareMinor = toMinorUnits(p.amount ?? p.shareAmount ?? 0);
      if (shareMinor < 0) throw new Error("Individual split amounts cannot be negative.");
      sumMinor += shareMinor;
      return {
        ...p,
        shareAmount: fromMinorUnits(shareMinor),
        shareMinor
      };
    });
    if (sumMinor !== totalMinor) {
      throw new Error(
        `Split shares (${fromMinorUnits(sumMinor)}) must equal total amount (${fromMinorUnits(totalMinor)}).`
      );
    }
  } else {
    throw new Error(`Unsupported split mode: ${mode}`);
  }

  const userEntry = allocated.find((p) => p.isCurrentUser);
  const userShareMinor = userEntry ? userEntry.shareMinor : 0;
  const payer = allocated.find((p) => p.isPayer);

  return {
    totalAmount: fromMinorUnits(totalMinor),
    mode,
    shares: allocated.map(({ shareMinor, ...rest }) => rest),
    userShare: fromMinorUnits(userShareMinor),
    othersTotal: fromMinorUnits(totalMinor - userShareMinor),
    // Net receivable if current user paid; negative if current user owes payer
    userNetPosition: payer
      ? payer.isCurrentUser
        ? fromMinorUnits(totalMinor - userShareMinor)
        : fromMinorUnits(-userShareMinor)
      : 0
  };
}

/**
 * Budget progress helper. Uses ONLY valid expense entries (minus linked/general refunds).
 * Transfers and credit card repayments are automatically excluded by computeFlowSummary.
 */
export function computeBudgetProgress(budget, transactions = []) {
  const limitMinor = toMinorUnits(budget.limitAmount ?? budget.amount ?? 0);
  const carryForwardMinor = toMinorUnits(budget.carryForward || 0);
  const effectiveLimitMinor = Math.max(0, limitMinor + carryForwardMinor);

  const matching = transactions.filter((tx) => {
    if (budget.startDate && tx.date < budget.startDate) return false;
    if (budget.endDate && tx.date > budget.endDate) return false;
    if (budget.month && !tx.date?.startsWith(budget.month)) return false;
    if (budget.categoryId && tx.categoryId !== budget.categoryId) return false;
    return (
      tx.type === TRANSACTION_TYPES.EXPENSE ||
      tx.type === TRANSACTION_TYPES.CREDIT_PURCHASE ||
      tx.type === TRANSACTION_TYPES.REFUND ||
      (tx.type === TRANSACTION_TYPES.REIMBURSEMENT && !tx.isSettlement)
    );
  });

  const flow = computeFlowSummary(matching);
  const spentMinor = Math.max(0, toMinorUnits(flow.expenses));
  const remainingMinor = effectiveLimitMinor - spentMinor;
  const utilizationPercent =
    effectiveLimitMinor > 0
      ? roundMoney((spentMinor / effectiveLimitMinor) * 100)
      : spentMinor > 0
        ? 100
        : 0;

  return {
    limit: fromMinorUnits(limitMinor),
    carryForward: fromMinorUnits(carryForwardMinor),
    effectiveLimit: fromMinorUnits(effectiveLimitMinor),
    spent: fromMinorUnits(spentMinor),
    remaining: fromMinorUnits(remainingMinor),
    overspentBy: remainingMinor < 0 ? fromMinorUnits(Math.abs(remainingMinor)) : 0,
    isOverspent: remainingMinor < 0,
    utilizationPercent
  };
}

/**
 * Validates a transaction payload using Zod + account existence + optional refund bounds.
 */
export function validateTransaction(payload, accounts = [], existingTransactions = []) {
  const parsed = transactionSchema.safeParse(payload);
  if (!parsed.success) {
    return parsed.error.issues[0]?.message || "Invalid transaction details.";
  }

  const data = parsed.data;
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const fromAccount = accountMap.get(data.accountId);
  if (!fromAccount) {
    return data.type === TRANSACTION_TYPES.TRANSFER || data.type === TRANSACTION_TYPES.CREDIT_REPAYMENT
      ? "Select a source account."
      : "Select an account.";
  }

  if (data.type === TRANSACTION_TYPES.TRANSFER || data.type === TRANSACTION_TYPES.CREDIT_REPAYMENT) {
    const toAccount = accountMap.get(data.toAccountId);
    if (!toAccount) return "Select a destination account.";
    if (data.type === TRANSACTION_TYPES.CREDIT_REPAYMENT && !isLiabilityAccount(toAccount)) {
      return "Credit card repayment destination must be a credit card account.";
    }
  }

  if (data.type === TRANSACTION_TYPES.REFUND && data.linkedTransactionId) {
    const original = existingTransactions.find((t) => t.id === data.linkedTransactionId);
    if (original) {
      const priorRefundsMinor = existingTransactions
        .filter(
          (t) =>
            t.type === TRANSACTION_TYPES.REFUND &&
            t.linkedTransactionId === original.id &&
            t.id !== payload.id
        )
        .reduce((sum, t) => sum + toMinorUnits(t.amount), 0);
      const maxRefundMinor = toMinorUnits(original.amount) - priorRefundsMinor;
      if (toMinorUnits(data.amount) > maxRefundMinor) {
        return `Refund exceeds the remaining refundable amount (${fromMinorUnits(Math.max(0, maxRefundMinor))}).`;
      }
    }
  }

  return null;
}

export function countTransactionsForAccount(accountId, transactions = []) {
  let count = 0;
  for (const tx of transactions) {
    if (tx.accountId === accountId || tx.toAccountId === accountId) count += 1;
  }
  return count;
}

export function countTransactionsForCategory(categoryId, transactions = []) {
  let count = 0;
  for (const tx of transactions) {
    if (tx.categoryId === categoryId) count += 1;
  }
  return count;
}

export function sortTransactions(transactions = [], sortBy = "date-desc") {
  const copy = [...transactions];
  copy.sort((a, b) => {
    if (sortBy === "date-asc") {
      const cmp = (a.date || "").localeCompare(b.date || "");
      return cmp !== 0 ? cmp : (a.createdAt || "").localeCompare(b.createdAt || "");
    }
    if (sortBy === "amount-desc") {
      const diff = toMinorUnits(b.amount) - toMinorUnits(a.amount);
      return diff !== 0 ? diff : (b.date || "").localeCompare(a.date || "");
    }
    if (sortBy === "amount-asc") {
      const diff = toMinorUnits(a.amount) - toMinorUnits(b.amount);
      return diff !== 0 ? diff : (b.date || "").localeCompare(a.date || "");
    }
    const cmp = (b.date || "").localeCompare(a.date || "");
    return cmp !== 0 ? cmp : (b.createdAt || "").localeCompare(a.createdAt || "");
  });
  return copy;
}
