import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AccountModal from "../../../components/accounts/AccountModal";
import TransactionModal from "../../../components/transactions/TransactionModal";
import TransactionDetailModal from "../../../components/transactions/TransactionDetailModal";
import { computeAllAccountBalances } from "../../finance/financialEngine";
import { TRANSACTION_TYPES } from "../../finance/types";

const sampleAccounts = [
  {
    id: "bank",
    name: "SBI Savings",
    institution: "State Bank of India",
    type: "savings",
    openingBalance: 25000,
    openingDate: "2026-01-01",
    currency: "INR",
    status: "active"
  },
  {
    id: "card",
    name: "Axis Credit Card",
    institution: "Axis Bank",
    type: "credit-card",
    openingBalance: 15000,
    openingDate: "2026-01-01",
    creditLimit: 20000,
    currency: "INR",
    status: "active"
  }
];

const sampleCategories = [
  { id: "food", name: "Food & Dining", type: "expense", color: "#f5ad72" },
  { id: "salary", name: "Salary", type: "income", color: "#4bd6a0" }
];

describe("AccountModal Phase 4 features", () => {
  it("prefills suggested accounts on click without auto-creating them", () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<AccountModal onSave={onSave} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "SBI Savings" }));
    expect(screen.getByPlaceholderText(/SBI Savings/i)).toHaveValue("SBI Savings");
    expect(screen.getByPlaceholderText(/State Bank of India/i)).toHaveValue("State Bank of India");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows credit limit field when account type is credit card and saves it", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<AccountModal onSave={onSave} onClose={onClose} />);

    expect(screen.queryByLabelText(/Credit limit/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Account type/i), { target: { value: "credit-card" } });
    fireEvent.change(screen.getByLabelText(/Account name/i), { target: { value: "HDFC Millennia" } });
    fireEvent.change(screen.getByLabelText(/Opening amount owed/i), { target: { value: "1000" } });
    fireEvent.change(screen.getByLabelText(/Credit limit/i), { target: { value: "50000" } });

    fireEvent.click(screen.getByRole("button", { name: /Save account/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "HDFC Millennia",
          type: "credit-card",
          openingBalance: 1000,
          creditLimit: 50000
        })
      );
      expect(onClose).toHaveBeenCalled();
    });
  });
});

describe("TransactionModal Phase 4 features", () => {
  const balances = computeAllAccountBalances(sampleAccounts, []);

  it("shows a live credit limit warning when a card purchase exceeds the limit", () => {
    render(
      <TransactionModal
        accounts={sampleAccounts}
        transactions={[]}
        categories={sampleCategories}
        accountBalances={balances}
        defaultType={TRANSACTION_TYPES.CREDIT_PURCHASE}
        onSave={vi.fn()}
        onQuickAddCategory={vi.fn()}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: "8000" } });
    expect(screen.getByText(/Exceeds credit limit/i)).toBeInTheDocument();
  });

  it("submits subcategory, payment method, and parsed tags cleanly", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <TransactionModal
        accounts={sampleAccounts}
        transactions={[]}
        categories={sampleCategories}
        accountBalances={balances}
        defaultType={TRANSACTION_TYPES.EXPENSE}
        onSave={onSave}
        onQuickAddCategory={vi.fn()}
        onClose={onClose}
      />
    );

    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: "450" } });
    fireEvent.change(screen.getByLabelText(/^Category$/i), { target: { value: "food" } });
    fireEvent.change(screen.getByLabelText(/Subcategory/i), { target: { value: "Coffee" } });
    fireEvent.change(screen.getByLabelText(/Payment method/i), { target: { value: "upi" } });
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: "cafe, weekend" } });
    fireEvent.change(screen.getByLabelText(/Description/i), { target: { value: "Third Wave Coffee" } });

    fireEvent.click(screen.getByRole("button", { name: /Record entry/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "expense",
          amount: 450,
          categoryId: "food",
          subcategory: "Coffee",
          paymentMethod: "upi",
          tags: ["cafe", "weekend"],
          title: "Third Wave Coffee"
        })
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("exposes lending, borrowing, refund, and credit repayment types in the selector", () => {
    render(
      <TransactionModal
        accounts={sampleAccounts}
        transactions={[]}
        categories={sampleCategories}
        accountBalances={balances}
        onSave={vi.fn()}
        onQuickAddCategory={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const select = screen.getByLabelText(/Transaction type/i);
    const values = Array.from(select.querySelectorAll("option")).map((o) => o.value);
    expect(values).toContain("credit-purchase");
    expect(values).toContain("credit-repayment");
    expect(values).toContain("refund");
    expect(values).toContain("reimbursement");
    expect(values).toContain("lending");
    expect(values).toContain("lending-repayment");
    expect(values).toContain("borrowing");
    expect(values).toContain("borrowing-repayment");
  });
});

describe("TransactionDetailModal", () => {
  it("shows linked refund balance and triggers duplicate/refund actions", () => {
    const expense = {
      id: "e1",
      type: TRANSACTION_TYPES.EXPENSE,
      amount: 2000,
      date: "2026-12-10",
      accountId: "bank",
      categoryId: "food",
      subcategory: "Takeout",
      paymentMethod: "upi",
      tags: ["team"],
      title: "Team Lunch",
      notes: "Shared bill",
      createdAt: "2026-12-10T10:00:00Z",
      updatedAt: "2026-12-10T10:00:00Z"
    };
    const refund = {
      id: "r1",
      type: TRANSACTION_TYPES.REFUND,
      amount: 500,
      date: "2026-12-12",
      accountId: "bank",
      linkedTransactionId: "e1"
    };

    const onDuplicate = vi.fn();
    const onRefund = vi.fn();

    render(
      <TransactionDetailModal
        transaction={expense}
        accounts={sampleAccounts}
        categories={sampleCategories}
        allTransactions={[expense, refund]}
        onEdit={vi.fn()}
        onDuplicate={onDuplicate}
        onRefund={onRefund}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText("Team Lunch")).toBeInTheDocument();
    expect(screen.getByText(/₹500\.00 refunded/i)).toBeInTheDocument();
    expect(screen.getByText(/₹1,500\.00 remaining/i)).toBeInTheDocument();
    expect(screen.getByText("#team")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Duplicate/i }));
    fireEvent.click(screen.getByRole("button", { name: /Issue refund/i }));
    expect(onDuplicate).toHaveBeenCalledTimes(1);
    expect(onRefund).toHaveBeenCalledTimes(1);
  });
});
