import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { computeAllAccountBalances } from "../../finance/financialEngine";
import { TRANSACTION_TYPES } from "../../finance/types";
import { getRecentTxDefaults, saveRecentTxDefaults } from "../../../services/storageService";

const mockSubscription = vi.hoisted(() => ({ isPro: false }));

vi.mock("../../../context/SubscriptionContext", () => ({
  useSubscription: () => ({ isPro: mockSubscription.isPro })
}));

import TransactionModal from "../../../components/transactions/TransactionModal";

const accounts = [
  { id: "sbi", name: "SBI Savings", type: "savings", openingBalance: 10000, openingDate: "2026-01-01", currency: "INR", status: "active" },
  { id: "axis", name: "Axis Savings", type: "savings", openingBalance: 20000, openingDate: "2026-01-01", currency: "INR", status: "active" }
];
const balances = computeAllAccountBalances(accounts, []);
const categories = [{ id: "food", name: "Food", type: "expense", color: "#34d399" }];

describe("Pro-only recent transaction defaults", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does NOT prefill or save recent defaults for Free users", async () => {
    mockSubscription.isPro = false;
    saveRecentTxDefaults({ accountId: "axis", paymentMethod: "upi", paymentDetail: "phonepe" });

    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <TransactionModal
        accounts={accounts}
        transactions={[]}
        categories={categories}
        accountBalances={balances}
        defaultType={TRANSACTION_TYPES.EXPENSE}
        onSave={onSave}
        onQuickAddCategory={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/Auto-remember your last bank account/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Account$/i)).toHaveValue("sbi");
    expect(screen.getByLabelText(/Payment method/i)).toHaveValue("");

    // Even when saving with new choices, Free users don't overwrite stored defaults
    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: "120" } });
    fireEvent.change(screen.getByLabelText(/^Account$/i), { target: { value: "axis" } });
    fireEvent.change(screen.getByLabelText(/Payment method/i), { target: { value: "cash" } });
    fireEvent.click(screen.getByRole("button", { name: /Record entry/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(getRecentTxDefaults()?.paymentMethod).toBe("upi");
  });

  it("saves and auto-prefills last account, payment method, and UPI app for Pro users", async () => {
    mockSubscription.isPro = true;
    const onSave = vi.fn().mockResolvedValue(undefined);

    const { unmount } = render(
      <TransactionModal
        accounts={accounts}
        transactions={[]}
        categories={categories}
        accountBalances={balances}
        defaultType={TRANSACTION_TYPES.EXPENSE}
        onSave={onSave}
        onQuickAddCategory={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.queryByText(/Auto-remember your last bank account/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: "250" } });
    fireEvent.change(screen.getByLabelText(/^Account$/i), { target: { value: "axis" } });
    fireEvent.change(screen.getByLabelText(/Payment method/i), { target: { value: "upi" } });
    fireEvent.change(screen.getByLabelText(/UPI app/i), { target: { value: "PhonePe" } });
    fireEvent.click(screen.getByRole("button", { name: /Record entry/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(getRecentTxDefaults()).toEqual({
      accountId: "axis",
      paymentMethod: "upi",
      paymentDetail: "PhonePe"
    });

    unmount();

    // Opening a brand-new transaction modal restores all 3 defaults automatically
    render(
      <TransactionModal
        accounts={accounts}
        transactions={[]}
        categories={categories}
        accountBalances={balances}
        defaultType={TRANSACTION_TYPES.EXPENSE}
        onSave={vi.fn()}
        onQuickAddCategory={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/^Account$/i)).toHaveValue("axis");
    expect(screen.getByLabelText(/Payment method/i)).toHaveValue("upi");
    expect(screen.getByLabelText(/UPI app/i)).toHaveValue("PhonePe");
  });
});
