import { TRANSACTION_TYPES } from "../features/finance/types.js";

export const TRANSACTION_TYPE_META = {
  [TRANSACTION_TYPES.EXPENSE]: {
    label: "Expense",
    shortLabel: "Expense",
    group: "Core",
    tone: "expense",
    description: "Money spent from a bank account, cash wallet, or card."
  },
  [TRANSACTION_TYPES.INCOME]: {
    label: "Income",
    shortLabel: "Income",
    group: "Core",
    tone: "income",
    description: "Salary, freelance pay, interest, or other money earned."
  },
  [TRANSACTION_TYPES.TRANSFER]: {
    label: "Internal transfer",
    shortLabel: "Transfer",
    group: "Core",
    tone: "transfer",
    description: "Move money between your own accounts. Not counted as income or expense."
  },
  [TRANSACTION_TYPES.CREDIT_PURCHASE]: {
    label: "Credit card purchase",
    shortLabel: "Card purchase",
    group: "Credit cards",
    tone: "expense",
    description: "Increases credit card liability and counts as an expense now."
  },
  [TRANSACTION_TYPES.CREDIT_REPAYMENT]: {
    label: "Credit card repayment",
    shortLabel: "Card payment",
    group: "Credit cards",
    tone: "transfer",
    description: "Pays down card balance from an asset account. Never counted as a second expense."
  },
  [TRANSACTION_TYPES.REFUND]: {
    label: "Refund",
    shortLabel: "Refund",
    group: "Reversals",
    tone: "income",
    description: "Reverses an expense and restores your bank balance or lowers card debt."
  },
  [TRANSACTION_TYPES.REIMBURSEMENT]: {
    label: "Reimbursement",
    shortLabel: "Reimburse",
    group: "Reversals",
    tone: "income",
    description: "Offsets a work/shared expense or settles an owed receivable."
  },
  [TRANSACTION_TYPES.LENDING]: {
    label: "Lending (money lent)",
    shortLabel: "Lent",
    group: "Lending & borrowing",
    tone: "debt",
    description: "Creates a receivable owed to you. Not counted as an ordinary expense."
  },
  [TRANSACTION_TYPES.LENDING_REPAYMENT]: {
    label: "Lending repayment received",
    shortLabel: "Lent repaid",
    group: "Lending & borrowing",
    tone: "income",
    description: "Reduces a receivable when someone repays you. Not counted as income."
  },
  [TRANSACTION_TYPES.BORROWING]: {
    label: "Borrowing (money borrowed)",
    shortLabel: "Borrowed",
    group: "Lending & borrowing",
    tone: "debt",
    description: "Creates a liability you owe. Not counted as ordinary income."
  },
  [TRANSACTION_TYPES.BORROWING_REPAYMENT]: {
    label: "Loan / borrowing repayment",
    shortLabel: "Debt repaid",
    group: "Lending & borrowing",
    tone: "transfer",
    description: "Reduces your borrowing liability from an asset account. Not an expense."
  },
  [TRANSACTION_TYPES.CUSTODIAL_DEPOSIT]: {
    label: "Friend's saving held (deposit)",
    shortLabel: "Friend held +",
    group: "Friends' savings",
    tone: "debt",
    description: "Friend's money placed inside your account. Deducted from your money; NOT income."
  },
  [TRANSACTION_TYPES.CUSTODIAL_WITHDRAWAL]: {
    label: "Friend's saving returned",
    shortLabel: "Friend held −",
    group: "Friends' savings",
    tone: "transfer",
    description: "Friend's money returned from your account. NOT counted as an expense."
  }
};

export const TRANSACTION_TYPE_GROUPS = [
  {
    label: "Core",
    types: [
      TRANSACTION_TYPES.EXPENSE,
      TRANSACTION_TYPES.INCOME,
      TRANSACTION_TYPES.TRANSFER
    ]
  },
  {
    label: "Credit cards",
    types: [
      TRANSACTION_TYPES.CREDIT_PURCHASE,
      TRANSACTION_TYPES.CREDIT_REPAYMENT
    ]
  },
  {
    label: "Reversals",
    types: [
      TRANSACTION_TYPES.REFUND,
      TRANSACTION_TYPES.REIMBURSEMENT
    ]
  },
  {
    label: "Lending & borrowing",
    types: [
      TRANSACTION_TYPES.LENDING,
      TRANSACTION_TYPES.LENDING_REPAYMENT,
      TRANSACTION_TYPES.BORROWING,
      TRANSACTION_TYPES.BORROWING_REPAYMENT
    ]
  },
  {
    label: "Friends' savings",
    types: [
      TRANSACTION_TYPES.CUSTODIAL_DEPOSIT,
      TRANSACTION_TYPES.CUSTODIAL_WITHDRAWAL
    ]
  }
];

export const PAYMENT_METHOD_OPTIONS = [
  { value: "", label: "Not specified" },
  { value: "upi", label: "UPI" },
  { value: "bank-transfer", label: "Bank transfer (NEFT/IMPS/RTGS)" },
  { value: "debit-card", label: "Debit card" },
  { value: "credit-card", label: "Credit card" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "auto-debit", label: "Auto-debit / Mandate" },
  { value: "other", label: "Other" }
];

export const PAYMENT_METHOD_LABELS = Object.fromEntries(
  PAYMENT_METHOD_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label])
);

export const UPI_APP_OPTIONS = [
  "PhonePe",
  "Google Pay (GPay)",
  "Paytm",
  "BHIM",
  "Amazon Pay",
  "CRED",
  "Navi",
  "Super.money",
  "WhatsApp Pay",
  "Other"
];

export const CHEQUE_TYPE_OPTIONS = [
  "Crossed / Account payee",
  "Bearer cheque",
  "Order cheque",
  "Post-dated cheque (PDC)",
  "Self cheque",
  "Other"
];

export const BANK_TRANSFER_TYPE_OPTIONS = ["IMPS", "NEFT", "RTGS", "Other"];

export const AUTO_DEBIT_TYPE_OPTIONS = [
  "UPI Autopay",
  "NACH / e-Mandate",
  "Card standing instruction",
  "Other"
];

export const PAYMENT_DETAIL_LABELS = {
  upi: "UPI app",
  "debit-card": "Debit card",
  "credit-card": "Credit card",
  cheque: "Cheque type",
  "bank-transfer": "Transfer type",
  "auto-debit": "Mandate type"
};

/**
 * Returns the contextual secondary dropdown options for a selected payment method.
 * For debit cards and credit cards, dynamically derives options from the user's accounts.
 */
export function getPaymentDetailOptions(paymentMethod, accounts = []) {
  if (paymentMethod === "upi") {
    return UPI_APP_OPTIONS.map((name) => ({ value: name, label: name }));
  }
  if (paymentMethod === "debit-card") {
    const bankAccounts = accounts.filter(
      (a) => a.type !== "credit-card" && a.type !== "cash" && a.status === "active"
    );
    const derived = bankAccounts.map((a) => {
      const label = `${a.name} Debit Card`;
      return { value: label, label };
    });
    return [...derived, { value: "Other", label: "Other" }];
  }
  if (paymentMethod === "credit-card") {
    const cards = accounts.filter((a) => a.type === "credit-card" && a.status === "active");
    const derived = cards.map((a) => ({ value: a.name, label: a.name }));
    return [...derived, { value: "Other", label: "Other" }];
  }
  if (paymentMethod === "cheque") {
    return CHEQUE_TYPE_OPTIONS.map((name) => ({ value: name, label: name }));
  }
  if (paymentMethod === "bank-transfer") {
    return BANK_TRANSFER_TYPE_OPTIONS.map((name) => ({ value: name, label: name }));
  }
  if (paymentMethod === "auto-debit") {
    return AUTO_DEBIT_TYPE_OPTIONS.map((name) => ({ value: name, label: name }));
  }
  return [];
}

export function formatPaymentMethodLabel(paymentMethod, paymentDetail = "") {
  if (!paymentMethod) return "";
  const base = PAYMENT_METHOD_LABELS[paymentMethod] || paymentMethod;
  return paymentDetail ? `${base} · ${paymentDetail}` : base;
}

export const SUGGESTED_ACCOUNTS = [
  { name: "SBI Savings", institution: "State Bank of India", type: "savings", color: "#54d5e8" },
  { name: "Axis Bank Savings", institution: "Axis Bank", type: "savings", color: "#9b82ff" },
  { name: "ICICI Bank Salary", institution: "ICICI Bank", type: "salary", color: "#f5ad72" }
];

export function getTransactionTypeMeta(type) {
  return (
    TRANSACTION_TYPE_META[type] || {
      label: type || "Transaction",
      shortLabel: type || "Entry",
      group: "Core",
      tone: "transfer",
      description: ""
    }
  );
}

export function isCategoryRelevantType(type) {
  return (
    type === TRANSACTION_TYPES.EXPENSE ||
    type === TRANSACTION_TYPES.INCOME ||
    type === TRANSACTION_TYPES.CREDIT_PURCHASE ||
    type === TRANSACTION_TYPES.REFUND ||
    type === TRANSACTION_TYPES.REIMBURSEMENT
  );
}

export function getCategoryTypeForTransaction(type) {
  return type === TRANSACTION_TYPES.INCOME ? "income" : "expense";
}

export function needsDestinationAccount(type) {
  return type === TRANSACTION_TYPES.TRANSFER || type === TRANSACTION_TYPES.CREDIT_REPAYMENT;
}

export function isPersonRelevantType(type) {
  return (
    type === TRANSACTION_TYPES.LENDING ||
    type === TRANSACTION_TYPES.LENDING_REPAYMENT ||
    type === TRANSACTION_TYPES.BORROWING ||
    type === TRANSACTION_TYPES.BORROWING_REPAYMENT ||
    type === TRANSACTION_TYPES.REIMBURSEMENT
  );
}
