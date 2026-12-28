import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { computeSplitBalances } from "../splitEngine";
import SplitExpenseModal from "../../../components/splits/SplitExpenseModal";
import SettlementModal from "../../../components/splits/SettlementModal";

describe("Phase 8: Expense Splitting & Settlements", () => {
  it("computes person-wise who-owes-whom balances and settlements accurately", () => {
    const splits = [
      {
        id: "s1",
        totalAmount: 3000,
        groupName: "Goa Trip",
        shares: [
          { id: "me", name: "You", isCurrentUser: true, isPayer: true, shareAmount: 1000 },
          { id: "r", name: "Rohan", isCurrentUser: false, isPayer: false, shareAmount: 1000 },
          { id: "p", name: "Priya", isCurrentUser: false, isPayer: false, shareAmount: 1000 }
        ]
      },
      {
        id: "s2",
        totalAmount: 600,
        groupName: "Goa Trip",
        shares: [
          { id: "me", name: "You", isCurrentUser: true, isPayer: false, shareAmount: 300 },
          { id: "r", name: "Rohan", isCurrentUser: false, isPayer: true, shareAmount: 300 }
        ]
      }
    ];
    const settlements = [
      { id: "st1", personName: "Priya", direction: "received", amount: 1000 }
    ];

    const summary = computeSplitBalances(splits, settlements);
    // Rohan owed 1000, paid 300 for us -> owes us 700
    // Priya owed 1000, settled 1000 -> settled (0)
    expect(summary.totalOwedToYou).toBe(700);
    expect(summary.totalYouOwe).toBe(0);
    expect(summary.netPosition).toBe(700);
    expect(summary.totalSharedSpend).toBe(3600);
    expect(summary.totalUserShare).toBe(1300);
    expect(summary.groups).toEqual(["Goa Trip"]);
    expect(summary.people.find((p) => p.name === "Rohan").netBalance).toBe(700);
    expect(summary.people.find((p) => p.name === "Priya").status).toBe("settled");
  });

  it("previews live split shares and submits userShare separately from totalAmount", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SplitExpenseModal
        accounts={[{ id: "sbi", name: "SBI", type: "savings", status: "active" }]}
        categories={[]}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Description/i), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText(/Total bill/i), { target: { value: "100" } });
    fireEvent.change(screen.getByPlaceholderText(/Friend's name/i), { target: { value: "Rohan" } });
    fireEvent.click(screen.getByRole("button", { name: /Add person/i }));

    const friendInputs = screen.getAllByPlaceholderText(/Friend's name/i);
    fireEvent.change(friendInputs[1], { target: { value: "Priya" } });

    // ₹100 / 3 -> Your share 33.34, Others total 66.66
    expect(screen.getAllByText(/₹33\.34/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₹66\.66/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Save split expense/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Dinner",
          totalAmount: 100,
          mode: "equal",
          userShare: 33.34,
          accountId: "sbi"
        })
      );
    });
  });

  it("records a settlement cleanly via SettlementModal", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SettlementModal
        defaultPerson="Rohan"
        defaultDirection="received"
        defaultAmount={700}
        accounts={[{ id: "sbi", name: "SBI", type: "savings", status: "active" }]}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Record settlement/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          personName: "Rohan",
          direction: "received",
          amount: 700,
          accountId: "sbi"
        })
      );
    });
  });
});
