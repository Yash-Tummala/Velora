import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { computeDebtMetrics } from "../../../context/AppContext";
import DebtModal from "../../../components/debts/DebtModal";
import DebtRepaymentModal from "../../../components/debts/DebtRepaymentModal";
import { computeNetWorth } from "../../finance/financialEngine";
import { TRANSACTION_TYPES } from "../../finance/types";

describe("Phase 7: Lending & Borrowing", () => {
  it("computes totalDue, repaid, outstanding, and status with borrowing interest", () => {
    const pending = computeDebtMetrics({
      direction: "borrowing",
      principalAmount: 10000,
      interestAmount: 500,
      repayments: []
    });
    expect(pending).toMatchObject({
      principal: 10000,
      interest: 500,
      totalDue: 10500,
      repaid: 0,
      outstanding: 10500,
      status: "pending"
    });

    const partial = computeDebtMetrics({
      direction: "borrowing",
      principalAmount: 10000,
      interestAmount: 500,
      repayments: [{ amount: 4000.25 }, { amount: 499.75 }]
    });
    expect(partial).toMatchObject({ repaid: 4500, outstanding: 6000, status: "partial" });

    const settled = computeDebtMetrics({
      direction: "borrowing",
      principalAmount: 10000,
      interestAmount: 500,
      repayments: [{ amount: 10500 }]
    });
    expect(settled).toMatchObject({ repaid: 10500, outstanding: 0, status: "settled" });
  });

  it("keeps Net Worth neutral and avoids double-counting linked debt transactions", () => {
    const accounts = [
      { id: "sbi", name: "SBI", type: "savings", openingBalance: 20000, status: "active", currency: "INR" }
    ];
    const transactions = [
      { id: "t1", type: TRANSACTION_TYPES.LENDING, amount: 5000, date: "2026-12-01", accountId: "sbi", debtId: "d1" },
      { id: "t2", type: TRANSACTION_TYPES.LENDING_REPAYMENT, amount: 2000, date: "2026-12-10", accountId: "sbi", debtId: "d1" }
    ];
    const debts = [
      {
        id: "d1",
        direction: "lending",
        personName: "Aarav",
        principalAmount: 5000,
        repaidAmount: 2000,
        repayments: [{ id: "r1", amount: 2000, transactionId: "t2" }]
      }
    ];

    const nw = computeNetWorth(accounts, transactions, { debts });
    expect(nw.liquidAssets).toBe(17000);
    expect(nw.receivables).toBe(3000);
    expect(nw.totalAssets).toBe(20000);
    expect(nw.netWorth).toBe(20000);
  });

  it("saves borrowing record with optional interest via DebtModal", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <DebtModal
        direction="borrowing"
        accounts={[{ id: "sbi", name: "SBI", type: "savings", status: "active" }]}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Lender name/i), { target: { value: "Priya" } });
    fireEvent.change(screen.getByLabelText(/Principal borrowed/i), { target: { value: "10000" } });
    fireEvent.change(screen.getByLabelText(/Interest/i), { target: { value: "600" } });
    fireEvent.click(screen.getByRole("button", { name: /Save borrowing/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          direction: "borrowing",
          personName: "Priya",
          principalAmount: 10000,
          interestAmount: 600,
          accountId: "sbi"
        })
      );
    });
  });

  it("supports one-click Settle full in DebtRepaymentModal", async () => {
    const onRecord = vi.fn().mockResolvedValue(undefined);
    render(
      <DebtRepaymentModal
        debt={{
          id: "d1",
          direction: "lending",
          personName: "Aarav",
          principalAmount: 5000,
          accountId: "sbi",
          repayments: [{ id: "r1", amount: 1500, date: "2026-12-10" }]
        }}
        accounts={[{ id: "sbi", name: "SBI", type: "savings", status: "active" }]}
        onRecordRepayment={onRecord}
        onDeleteRepayment={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Settle full/i }));
    expect(screen.getByLabelText(/Repayment amount/i)).toHaveValue(3500);

    fireEvent.click(screen.getByRole("button", { name: /Record received/i }));

    await waitFor(() => {
      expect(onRecord).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 3500, accountId: "sbi" })
      );
    });
  });
});
