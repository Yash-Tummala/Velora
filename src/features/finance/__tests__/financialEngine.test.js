import { describe, expect, it } from "vitest";
import {
  addMoney,
  assertSameCurrency,
  fromMinorUnits,
  roundMoney,
  subtractMoney,
  toMinorUnits
} from "../money.js";
import {
  calculateSplitShares,
  checkCreditLimit,
  computeAllAccountBalances,
  computeBudgetProgress,
  computeDebtSummary,
  computeFlowSummary,
  computeMonthlySummary,
  computeNetWorth,
  sortTransactions,
  validateTransaction
} from "../financialEngine.js";
import { accountSchema, debtSchema, isLiabilityAccount, TRANSACTION_TYPES } from "../types.js";

describe("minor-unit money math", () => {
  it("avoids IEEE-754 floating-point drift", () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3);
    expect(subtractMoney(100.1, 100.0)).toBe(0.1);
    expect(roundMoney(1.005)).toBe(1.01);
    expect(toMinorUnits("123.45")).toBe(12345);
    expect(fromMinorUnits(0)).toBe(0);
    expect(Object.is(fromMinorUnits(-0), -0)).toBe(false);
  });

  it("refuses to silently aggregate mixed currencies", () => {
    expect(() =>
      assertSameCurrency([{ currency: "INR" }, { currency: "USD" }], "INR")
    ).toThrow(/Currency mismatch/);
    expect(assertSameCurrency([{ currency: "INR" }], "INR")).toBe("INR");
  });
});

describe("income, expenses, and internal transfers", () => {
  it("implements the exact internal transfer rule from the master spec", () => {
    const accounts = [
      { id: "sbi", name: "SBI Savings", type: "savings", openingBalance: 20000, status: "active", currency: "INR" },
      { id: "axis", name: "Axis Savings", type: "savings", openingBalance: 10000, status: "active", currency: "INR" }
    ];
    const transactions = [
      { id: "t1", type: TRANSACTION_TYPES.TRANSFER, amount: 5000, date: "2026-12-01", accountId: "sbi", toAccountId: "axis" }
    ];

    const nw = computeNetWorth(accounts, transactions);
    const flow = computeFlowSummary(transactions);

    expect(nw.balanceMap.get("sbi").currentBalance).toBe(15000);
    expect(nw.balanceMap.get("axis").currentBalance).toBe(15000);
    expect(nw.totalAssets).toBe(30000);
    expect(nw.netWorth).toBe(30000);
    expect(flow.income).toBe(0);
    expect(flow.expenses).toBe(0);
    expect(flow.transfers).toBe(5000);
  });

  it("tracks income and expenses accurately on asset accounts", () => {
    const accounts = [
      { id: "icici", name: "ICICI Salary", type: "salary", openingBalance: 5000, status: "active", currency: "INR" }
    ];
    const transactions = [
      { id: "t1", type: TRANSACTION_TYPES.INCOME, amount: 75000.5, date: "2026-12-01", accountId: "icici" },
      { id: "t2", type: TRANSACTION_TYPES.EXPENSE, amount: 12000.25, date: "2026-12-02", accountId: "icici" },
      { id: "t3", type: TRANSACTION_TYPES.EXPENSE, amount: 500.25, date: "2026-12-03", accountId: "icici" }
    ];

    const nw = computeNetWorth(accounts, transactions);
    const flow = computeFlowSummary(transactions);

    expect(nw.balanceMap.get("icici").currentBalance).toBe(67500);
    expect(flow.income).toBe(75000.5);
    expect(flow.expenses).toBe(12500.5);
    expect(flow.netSavings).toBe(62500);
  });
});

describe("credit card liabilities, repayments, and limits", () => {
  const accounts = [
    { id: "bank", name: "HDFC Bank", type: "savings", openingBalance: 50000, status: "active", currency: "INR" },
    { id: "card", name: "Axis Credit Card", type: "credit-card", openingBalance: 2000, creditLimit: 20000, status: "active", currency: "INR" }
  ];

  it("classifies credit cards as liabilities", () => {
    expect(isLiabilityAccount(accounts[0])).toBe(false);
    expect(isLiabilityAccount(accounts[1])).toBe(true);
  });

  it("increases liability on purchase and does NOT double-count repayments as expenses", () => {
    const transactions = [
      { id: "p1", type: TRANSACTION_TYPES.CREDIT_PURCHASE, amount: 8000, date: "2026-12-05", accountId: "card" },
      // An ordinary `expense` posted to a credit card must behave identically
      { id: "p2", type: TRANSACTION_TYPES.EXPENSE, amount: 1500, date: "2026-12-06", accountId: "card" },
      // Repaying ₹5,000 reduces bank balance and card liability without adding a second expense
      { id: "r1", type: TRANSACTION_TYPES.CREDIT_REPAYMENT, amount: 5000, date: "2026-12-15", accountId: "bank", toAccountId: "card" }
    ];

    const nw = computeNetWorth(accounts, transactions);
    const flow = computeFlowSummary(transactions);

    expect(nw.balanceMap.get("bank").currentBalance).toBe(45000);
    // Card owed: 2000 + 8000 + 1500 - 5000 = 6500
    expect(nw.balanceMap.get("card").amountOwed).toBe(6500);
    expect(nw.balanceMap.get("card").availableCredit).toBe(13500);
    expect(nw.balanceMap.get("card").creditUtilization).toBe(32.5);
    expect(nw.totalAssets).toBe(45000);
    expect(nw.totalLiabilities).toBe(6500);
    expect(nw.netWorth).toBe(38500);
    // Total expenses must be 9500 (NOT 14500!)
    expect(flow.expenses).toBe(9500);
    expect(flow.creditRepayments).toBe(5000);
  });

  it("checks configured credit limits accurately", () => {
    const card = accounts[1];
    expect(checkCreditLimit(card, 15000, 4000)).toMatchObject({
      hasLimit: true,
      withinLimit: true,
      availableCredit: 5000,
      projectedBalance: 19000,
      exceededBy: 0,
      utilizationPercent: 95
    });
    expect(checkCreditLimit(card, 15000, 7000)).toMatchObject({
      hasLimit: true,
      withinLimit: false,
      projectedBalance: 22000,
      exceededBy: 2000,
      utilizationPercent: 110
    });
  });
});

describe("refunds and reimbursements", () => {
  const accounts = [
    { id: "bank", name: "Bank", type: "savings", openingBalance: 10000, status: "active", currency: "INR" },
    { id: "card", name: "Card", type: "credit-card", openingBalance: 0, creditLimit: 50000, status: "active", currency: "INR" }
  ];

  it("reverses expense and restores asset or credit card balance", () => {
    const transactions = [
      { id: "e1", type: TRANSACTION_TYPES.EXPENSE, amount: 2000, date: "2026-12-01", accountId: "bank" },
      { id: "rf1", type: TRANSACTION_TYPES.REFUND, amount: 500, date: "2026-12-03", accountId: "bank", linkedTransactionId: "e1" },
      { id: "c1", type: TRANSACTION_TYPES.CREDIT_PURCHASE, amount: 3000, date: "2026-12-04", accountId: "card" },
      { id: "rf2", type: TRANSACTION_TYPES.REFUND, amount: 3000, date: "2026-12-07", accountId: "card", linkedTransactionId: "c1" }
    ];

    const nw = computeNetWorth(accounts, transactions);
    const flow = computeFlowSummary(transactions);

    expect(nw.balanceMap.get("bank").currentBalance).toBe(8500);
    expect(nw.balanceMap.get("card").amountOwed).toBe(0);
    expect(flow.grossExpenses).toBe(5000);
    expect(flow.refunds).toBe(3500);
    expect(flow.expenses).toBe(1500);
  });

  it("rejects refunds exceeding remaining refundable amount of linked expense", () => {
    const existing = [
      { id: "e1", type: TRANSACTION_TYPES.EXPENSE, amount: 1000, date: "2026-12-01", accountId: "bank" },
      { id: "rf1", type: TRANSACTION_TYPES.REFUND, amount: 700, date: "2026-12-02", accountId: "bank", linkedTransactionId: "e1" }
    ];

    expect(
      validateTransaction(
        { type: TRANSACTION_TYPES.REFUND, amount: 400, date: "2026-12-03", accountId: "bank", linkedTransactionId: "e1" },
        accounts,
        existing
      )
    ).toMatch(/remaining refundable amount/i);

    expect(
      validateTransaction(
        { type: TRANSACTION_TYPES.REFUND, amount: 300, date: "2026-12-03", accountId: "bank", linkedTransactionId: "e1" },
        accounts,
        existing
      )
    ).toBeNull();
  });
});

describe("lending and borrowing", () => {
  const accounts = [
    { id: "bank", name: "SBI", type: "savings", openingBalance: 30000, status: "active", currency: "INR" }
  ];

  it("keeps net worth neutral when lending or borrowing principal", () => {
    const transactions = [
      { id: "l1", type: TRANSACTION_TYPES.LENDING, amount: 10000, date: "2026-12-01", accountId: "bank" },
      { id: "lr1", type: TRANSACTION_TYPES.LENDING_REPAYMENT, amount: 4000, date: "2026-12-10", accountId: "bank" },
      { id: "b1", type: TRANSACTION_TYPES.BORROWING, amount: 8000, date: "2026-12-05", accountId: "bank" },
      { id: "br1", type: TRANSACTION_TYPES.BORROWING_REPAYMENT, amount: 3000, date: "2026-12-12", accountId: "bank" }
    ];

    const nw = computeNetWorth(accounts, transactions);
    const flow = computeFlowSummary(transactions);

    // Cash: 30000 - 10000 + 4000 + 8000 - 3000 = 29000
    expect(nw.liquidAssets).toBe(29000);
    // Receivable: 10000 - 4000 = 6000
    expect(nw.receivables).toBe(6000);
    // Payable: 8000 - 3000 = 5000
    expect(nw.loanLiabilities).toBe(5000);
    // Net worth unchanged: (29000 + 6000) - 5000 = 30000!
    expect(nw.netWorth).toBe(30000);
    // Neither lending nor borrowing shows up as ordinary income or expense
    expect(flow.income).toBe(0);
    expect(flow.expenses).toBe(0);
  });

  it("computes debt summaries with partial repayments, interest, and overdue status", () => {
    const debts = [
      { direction: "lending", personName: "Aarav", principalAmount: 5000, repaidAmount: 2000, expectedDate: "2026-12-01" },
      { direction: "borrowing", personName: "Priya", principalAmount: 10000, interestAmount: 500, repaidAmount: 4000, expectedDate: "2027-01-15" }
    ];

    const summary = computeDebtSummary(debts, "2026-12-28");
    expect(summary.receivablesOutstanding).toBe(3000);
    expect(summary.payablesOutstanding).toBe(6500);
    expect(summary.overdueLendingCount).toBe(1);
    expect(summary.overdueBorrowingCount).toBe(0);
  });

  it("uses explicit debts array instead of double-counting ledger lending entries", () => {
    const transactions = [
      { id: "l1", type: TRANSACTION_TYPES.LENDING, amount: 5000, date: "2026-12-01", accountId: "bank" }
    ];
    const debts = [
      { direction: "lending", personName: "Aarav", principalAmount: 5000, repaidAmount: 2000, expectedDate: "2027-01-01" }
    ];
    const nw = computeNetWorth(accounts, transactions, { debts });
    expect(nw.liquidAssets).toBe(25000);
    expect(nw.receivables).toBe(3000);
    expect(nw.totalAssets).toBe(28000);
  });
});

describe("expense splitting", () => {
  it("splits equal amounts cleanly down to the last paisa", () => {
    const result = calculateSplitShares(100, "equal", [
      { id: "me", name: "Me", isCurrentUser: true, isPayer: true },
      { id: "f1", name: "Friend 1" },
      { id: "f2", name: "Friend 2" }
    ]);

    const total = result.shares.reduce((s, p) => addMoney(s, p.shareAmount), 0);
    expect(total).toBe(100);
    expect(result.shares.map((s) => s.shareAmount)).toEqual([33.34, 33.33, 33.33]);
    expect(result.userShare).toBe(33.34);
    expect(result.othersTotal).toBe(66.66);
    expect(result.userNetPosition).toBe(66.66);
  });

  it("validates percentage and exact splits", () => {
    const pct = calculateSplitShares(1000, "percentage", [
      { id: "me", name: "Me", percentage: 60, isCurrentUser: true, isPayer: true },
      { id: "f1", name: "Friend", percentage: 40 }
    ]);
    expect(pct.userShare).toBe(600);
    expect(pct.othersTotal).toBe(400);

    expect(() =>
      calculateSplitShares(1000, "percentage", [
        { id: "me", percentage: 50 },
        { id: "f1", percentage: 40 }
      ])
    ).toThrow(/100%/);

    expect(() =>
      calculateSplitShares(500, "exact", [
        { id: "me", amount: 200 },
        { id: "f1", amount: 200 }
      ])
    ).toThrow(/must equal total/);
  });

  it("counts only userShare as expense and tracks settlement without double counting", () => {
    const accounts = [
      { id: "bank", name: "Bank", type: "savings", openingBalance: 10000, status: "active", currency: "INR" }
    ];
    const transactions = [
      // Paid ₹3,000 dinner, user's own share is ₹1,000; friends owe ₹2,000
      { id: "d1", type: TRANSACTION_TYPES.EXPENSE, amount: 3000, userShare: 1000, date: "2026-12-10", accountId: "bank" },
      // One friend pays back ₹1,000 as a settlement reimbursement
      { id: "s1", type: TRANSACTION_TYPES.REIMBURSEMENT, amount: 1000, isSettlement: true, date: "2026-12-11", accountId: "bank" }
    ];

    const nw = computeNetWorth(accounts, transactions);
    const flow = computeFlowSummary(transactions);

    expect(nw.liquidAssets).toBe(8000);
    expect(nw.receivables).toBe(1000);
    // Net worth dropped by only ₹1,000 (user's actual share!)
    expect(nw.netWorth).toBe(9000);
    expect(flow.expenses).toBe(1000);
  });
});

describe("budgets, historical corrections, and validation", () => {
  it("excludes transfers and credit card repayments from budget spending", () => {
    const budget = {
      month: "2026-12",
      categoryId: "food",
      limitAmount: 5000,
      carryForward: 500
    };
    const transactions = [
      { id: "e1", type: TRANSACTION_TYPES.EXPENSE, amount: 3000, date: "2026-12-03", categoryId: "food" },
      { id: "c1", type: TRANSACTION_TYPES.CREDIT_PURCHASE, amount: 2200, date: "2026-12-05", categoryId: "food" },
      { id: "rf", type: TRANSACTION_TYPES.REFUND, amount: 400, date: "2026-12-07", categoryId: "food" },
      { id: "tr", type: TRANSACTION_TYPES.TRANSFER, amount: 9000, date: "2026-12-08", categoryId: "food" },
      { id: "cr", type: TRANSACTION_TYPES.CREDIT_REPAYMENT, amount: 2200, date: "2026-12-10", categoryId: "food" },
      { id: "other", type: TRANSACTION_TYPES.EXPENSE, amount: 1000, date: "2026-12-12", categoryId: "rent" }
    ];

    const progress = computeBudgetProgress(budget, transactions);
    expect(progress.effectiveLimit).toBe(5500);
    expect(progress.spent).toBe(4800);
    expect(progress.remaining).toBe(700);
    expect(progress.isOverspent).toBe(false);
  });

  it("recalculates everything cleanly after historical edits or deletions", () => {
    const accounts = [
      { id: "a1", name: "Bank", type: "savings", openingBalance: 10000, status: "active", currency: "INR" }
    ];
    const original = [
      { id: "t1", type: TRANSACTION_TYPES.EXPENSE, amount: 2000, date: "2026-12-01", accountId: "a1" },
      { id: "t2", type: TRANSACTION_TYPES.INCOME, amount: 5000, date: "2026-12-02", accountId: "a1" }
    ];
    expect(computeAllAccountBalances(accounts, original).get("a1").currentBalance).toBe(13000);

    // Edit t1 from 2000 to 3500
    const edited = original.map((t) => (t.id === "t1" ? { ...t, amount: 3500 } : t));
    expect(computeAllAccountBalances(accounts, edited).get("a1").currentBalance).toBe(11500);

    // Delete t2
    const deleted = edited.filter((t) => t.id !== "t2");
    expect(computeAllAccountBalances(accounts, deleted).get("a1").currentBalance).toBe(6500);
    expect(computeMonthlySummary(deleted, "2026-12").netSavings).toBe(-3500);
  });

  it("validates accounts, debts, transactions, and sorting", () => {
    const accounts = [
      { id: "bank", name: "Bank", type: "savings", openingBalance: 1000, status: "active" },
      { id: "card", name: "Card", type: "credit-card", openingBalance: 0, status: "active" }
    ];

    expect(accountSchema.safeParse({ name: "", openingBalance: 0, openingDate: "2026-12-01" }).success).toBe(false);
    expect(debtSchema.safeParse({ direction: "lending", personName: "Riya", principalAmount: 500, date: "2026-12-01" }).success).toBe(true);

    // Credit card repayment destination must be a credit card
    expect(
      validateTransaction(
        { type: TRANSACTION_TYPES.CREDIT_REPAYMENT, amount: 500, date: "2026-12-01", accountId: "card", toAccountId: "bank" },
        accounts
      )
    ).toMatch(/credit card/i);

    expect(
      validateTransaction(
        { type: TRANSACTION_TYPES.CREDIT_REPAYMENT, amount: 500, date: "2026-12-01", accountId: "bank", toAccountId: "card" },
        accounts
      )
    ).toBeNull();

    const sorted = sortTransactions(
      [
        { id: "a", amount: 50, date: "2026-12-01" },
        { id: "b", amount: 200, date: "2026-12-02" }
      ],
      "amount-desc"
    );
    expect(sorted.map((t) => t.id)).toEqual(["b", "a"]);
  });
});
