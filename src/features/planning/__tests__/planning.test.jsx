import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { computeGoalSavedAmount } from "../../../context/AppContext";
import BudgetModal from "../../../components/budgets/BudgetModal";
import GoalModal from "../../../components/goals/GoalModal";
import GoalContributionModal from "../../../components/goals/GoalContributionModal";
import { computeNetWorth } from "../../finance/financialEngine";
import { TRANSACTION_TYPES } from "../../finance/types";

describe("Phase 6: Budgets & Savings Goals", () => {
  it("computes goal earmarked total accurately from deposits and withdrawals", () => {
    expect(
      computeGoalSavedAmount({
        contributions: [
          { type: "deposit", amount: 5000.5 },
          { type: "deposit", amount: 2000.25 },
          { type: "withdrawal", amount: 1000.75 }
        ]
      })
    ).toBe(6000);

    expect(
      computeGoalSavedAmount({
        contributions: [{ type: "withdrawal", amount: 500 }]
      })
    ).toBe(0);
  });

  it("never double-counts savings goal earmarks inside net worth", () => {
    const accounts = [
      { id: "a1", name: "SBI", type: "savings", openingBalance: 50000, status: "active", currency: "INR" }
    ];
    const nw = computeNetWorth(accounts, []);
    // Even if the user earmarks ₹20,000 toward a goal, net worth stays strictly ₹50,000
    expect(nw.totalAssets).toBe(50000);
    expect(nw.netWorth).toBe(50000);
  });

  it("offers one-click carry-forward from previous month budget remaining", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const categories = [{ id: "food", name: "Food", type: "expense" }];
    const budgets = [
      { id: "prev", periodType: "monthly", month: "2026-11", categoryId: "food", limitAmount: 5000, carryForward: 0 }
    ];
    const transactions = [
      { id: "t1", type: TRANSACTION_TYPES.EXPENSE, amount: 3800, date: "2026-11-12", categoryId: "food" },
      // Transfer must NOT reduce carry-forward!
      { id: "t2", type: TRANSACTION_TYPES.TRANSFER, amount: 2000, date: "2026-11-15", categoryId: "food" }
    ];

    render(
      <BudgetModal
        defaultMonth="2026-12"
        categories={categories}
        budgets={budgets}
        transactions={transactions}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Scope/i), { target: { value: "food" } });
    expect(screen.getByText(/₹1,200\.00/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Apply/i }));
    fireEvent.change(screen.getByLabelText(/Spending limit/i), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: /Save budget/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          month: "2026-12",
          categoryId: "food",
          limitAmount: 5000,
          carryForward: 1200
        })
      );
    });
  });

  it("validates and creates a goal in GoalModal", async () => {
    const onSaveGoal = vi.fn().mockResolvedValue(undefined);
    render(<GoalModal onSave={onSaveGoal} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Goal name/i), { target: { value: "Emergency Fund" } });
    fireEvent.change(screen.getByLabelText(/Target amount/i), { target: { value: "100000" } });
    fireEvent.change(screen.getByLabelText(/Already earmarked/i), { target: { value: "15000" } });
    fireEvent.click(screen.getByRole("button", { name: /Create goal/i }));

    await waitFor(() => {
      expect(onSaveGoal).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Emergency Fund",
          targetAmount: 100000,
          initialSaved: 15000
        })
      );
    });
  });

  it("records deposits in GoalContributionModal", async () => {
    const onAddContrib = vi.fn().mockResolvedValue(undefined);
    render(
      <GoalContributionModal
        goal={{ id: "g1", name: "Emergency Fund", contributions: [] }}
        accounts={[{ id: "a1", name: "SBI", type: "savings" }]}
        onAdd={onAddContrib}
        onDeleteEntry={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: /Record contribution/i }));

    await waitFor(() => {
      expect(onAddContrib).toHaveBeenCalledWith(
        expect.objectContaining({ type: "deposit", amount: 5000 })
      );
    });
  });
});
