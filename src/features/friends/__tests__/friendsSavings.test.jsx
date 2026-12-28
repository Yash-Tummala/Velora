import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  computeFlowSummary,
  computeFriendSavingsSummary,
  computeNetWorth
} from "../../finance/financialEngine";
import { TRANSACTION_TYPES } from "../../finance/types";
import FriendSavingModal from "../../../components/friends/FriendSavingModal";
import FriendSavingEntriesModal from "../../../components/friends/FriendSavingEntriesModal";

describe("Friends' custodial savings", () => {
  const accounts = [
    { id: "sbi", name: "SBI Savings", type: "savings", openingBalance: 50000, status: "active", currency: "INR" }
  ];

  it("deducts friends' savings already inside your account balance to show ONLY your money", () => {
    const friendSavings = [
      {
        id: "fs1",
        friendName: "Rohan",
        accountId: "sbi",
        entries: [{ id: "e1", type: "deposit", amount: 10000, date: "2026-12-01" }]
      }
    ];

    const nw = computeNetWorth(accounts, [], { friendSavings });
    expect(nw.liquidAssets).toBe(50000);
    expect(nw.heldForFriends).toBe(10000);
    expect(nw.myLiquidSavings).toBe(40000);
    expect(nw.totalAssets).toBe(40000);
    expect(nw.totalLiabilities).toBe(0);
    expect(nw.netWorth).toBe(40000);
    expect(nw.heldByAccount.get("sbi")).toBe(10000);
  });

  it("keeps your money & income/expenses untouched on new custodial deposits and returns", () => {
    const transactions = [
      // Friend deposits NEW ₹10,000 into SBI -> Bank becomes ₹60,000
      { id: "t1", type: TRANSACTION_TYPES.CUSTODIAL_DEPOSIT, amount: 10000, date: "2026-12-05", accountId: "sbi" },
      // You return ₹4,000 back to friend -> Bank becomes ₹56,000
      { id: "t2", type: TRANSACTION_TYPES.CUSTODIAL_WITHDRAWAL, amount: 4000, date: "2026-12-10", accountId: "sbi" }
    ];
    const friendSavings = [
      {
        id: "fs1",
        friendName: "Rohan",
        accountId: "sbi",
        entries: [
          { id: "e1", type: "deposit", amount: 10000, date: "2026-12-05" },
          { id: "e2", type: "withdrawal", amount: 4000, date: "2026-12-10" }
        ]
      }
    ];

    const summary = computeFriendSavingsSummary(friendSavings);
    expect(summary.totalHeld).toBe(6000);

    const nw = computeNetWorth(accounts, transactions, { friendSavings });
    const flow = computeFlowSummary(transactions);

    expect(nw.liquidAssets).toBe(56000);
    expect(nw.heldForFriends).toBe(6000);
    expect(nw.myLiquidSavings).toBe(50000);
    expect(nw.netWorth).toBe(50000);
    // Custodial money must NEVER show up as income or expense!
    expect(flow.income).toBe(0);
    expect(flow.expenses).toBe(0);
  });

  it("saves a friend saving record via FriendSavingModal (defaulting to alreadyInBalance)", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<FriendSavingModal accounts={accounts} onSave={onSave} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Friend's name/i), { target: { value: "Rohan" } });
    fireEvent.change(screen.getByLabelText(/Amount held for friend/i), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: /Save friend's saving/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          friendName: "Rohan",
          accountId: "sbi",
          amount: 10000,
          alreadyInBalance: true
        })
      );
    });
  });

  it("supports one-click Return full in FriendSavingEntriesModal", async () => {
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(
      <FriendSavingEntriesModal
        record={{
          id: "fs1",
          friendName: "Rohan",
          accountId: "sbi",
          entries: [{ id: "e1", type: "deposit", amount: 7500, date: "2026-12-01" }]
        }}
        accountName="SBI Savings"
        onAddEntry={onAdd}
        onDeleteEntry={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Return to friend/i }));
    fireEvent.click(screen.getByRole("button", { name: /Return full/i }));
    expect(screen.getByLabelText(/Amount/i)).toHaveValue(7500);

    fireEvent.click(screen.getByRole("button", { name: /Record return/i }));

    await waitFor(() => {
      expect(onAdd).toHaveBeenCalledWith(
        expect.objectContaining({ type: "withdrawal", amount: 7500, syncLedger: true })
      );
    });
  });
});
