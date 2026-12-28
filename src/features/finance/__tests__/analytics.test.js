import { describe, expect, it } from "vitest";
import {
  buildMonthWindow,
  computeCategoryBreakdown,
  computeMonthlySeries,
  computeNetWorthSeries
} from "../analytics.js";
import { TRANSACTION_TYPES } from "../types.js";

const refDate = new Date(2026, 11, 28); // Dec 28, 2026

describe("analytics engine", () => {
  it("builds a chronological month window ending at reference date", () => {
    const w = buildMonthWindow(3, refDate);
    expect(w.map((m) => m.key)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(w[2].endDate).toBe("2026-12-31");
  });

  it("computes category spending net of refunds and excludes transfers/repayments", () => {
    const categories = [
      { id: "food", name: "Food", color: "#f5ad72" },
      { id: "rent", name: "Rent", color: "#9b82ff" }
    ];
    const transactions = [
      { id: "1", type: TRANSACTION_TYPES.EXPENSE, amount: 1500, date: "2026-12-02", categoryId: "food" },
      { id: "2", type: TRANSACTION_TYPES.REFUND, amount: 500, date: "2026-12-03", categoryId: "food" },
      { id: "3", type: TRANSACTION_TYPES.CREDIT_PURCHASE, amount: 3000, date: "2026-12-05", categoryId: "rent" },
      { id: "4", type: TRANSACTION_TYPES.TRANSFER, amount: 9000, date: "2026-12-06", categoryId: "food" },
      { id: "5", type: TRANSACTION_TYPES.CREDIT_REPAYMENT, amount: 3000, date: "2026-12-10", categoryId: "rent" },
      // Previous month excluded
      { id: "6", type: TRANSACTION_TYPES.EXPENSE, amount: 999, date: "2026-11-20", categoryId: "food" },
      // Split expense counts only userShare
      { id: "7", type: TRANSACTION_TYPES.EXPENSE, amount: 1200, userShare: 400, date: "2026-12-12" }
    ];

    const breakdown = computeCategoryBreakdown(transactions, categories, "2026-12");
    expect(breakdown.map((r) => ({ name: r.name, amount: r.amount }))).toEqual([
      { name: "Rent", amount: 3000 },
      { name: "Food", amount: 1000 },
      { name: "Uncategorized", amount: 400 }
    ]);
    expect(breakdown.reduce((sum, r) => sum + r.amount, 0)).toBe(4400);
  });

  it("computes monthly income, expenses, and cash flow excluding transfers", () => {
    const transactions = [
      { id: "i1", type: TRANSACTION_TYPES.INCOME, amount: 50000, date: "2026-11-01" },
      { id: "e1", type: TRANSACTION_TYPES.EXPENSE, amount: 20000, date: "2026-11-05" },
      { id: "t1", type: TRANSACTION_TYPES.TRANSFER, amount: 10000, date: "2026-11-10" },
      { id: "i2", type: TRANSACTION_TYPES.INCOME, amount: 60000, date: "2026-12-01" },
      { id: "e2", type: TRANSACTION_TYPES.EXPENSE, amount: 15000, date: "2026-12-05" }
    ];

    const series = computeMonthlySeries(transactions, 3, refDate);
    expect(series).toHaveLength(3);
    expect(series[0]).toMatchObject({ monthKey: "2026-10", income: 0, expenses: 0, savings: 0, hasActivity: false });
    expect(series[1]).toMatchObject({ monthKey: "2026-11", income: 50000, expenses: 20000, savings: 30000, transfers: 10000 });
    expect(series[2]).toMatchObject({ monthKey: "2026-12", income: 60000, expenses: 15000, savings: 45000 });
  });

  it("reconstructs month-end net worth honoring account opening dates and liabilities", () => {
    const accounts = [
      { id: "bank", name: "SBI", type: "savings", openingBalance: 10000, openingDate: "2026-11-01", status: "active", currency: "INR" },
      { id: "card", name: "Card", type: "credit-card", openingBalance: 0, openingDate: "2026-12-01", status: "active", currency: "INR" }
    ];
    const transactions = [
      { id: "i1", type: TRANSACTION_TYPES.INCOME, amount: 5000, date: "2026-11-10", accountId: "bank" },
      { id: "c1", type: TRANSACTION_TYPES.CREDIT_PURCHASE, amount: 2000, date: "2026-12-05", accountId: "card" },
      { id: "r1", type: TRANSACTION_TYPES.CREDIT_REPAYMENT, amount: 1000, date: "2026-12-10", accountId: "bank", toAccountId: "card" }
    ];

    const series = computeNetWorthSeries(accounts, transactions, 3, refDate);
    expect(series[0]).toMatchObject({ monthKey: "2026-10", hasData: false, netWorth: 0 });
    expect(series[1]).toMatchObject({ monthKey: "2026-11", assets: 15000, liabilities: 0, netWorth: 15000 });
    // Dec: bank = 15000 - 1000 = 14000, card = 2000 - 1000 = 1000, netWorth = 13000
    expect(series[2]).toMatchObject({ monthKey: "2026-12", assets: 14000, liabilities: 1000, netWorth: 13000 });
  });
});
