import { z } from "zod";
import { toMinorUnits } from "./money.js";

/**
 * Canonical financial classifications & Zod validation schemas.
 *
 * Asset accounts represent money you own (bank accounts, cash).
 * Liability accounts represent money you owe (credit cards).
 */
export const ACCOUNT_CLASS = {
  ASSET: "asset",
  LIABILITY: "liability"
};

export const ACCOUNT_TYPE_VALUES = [
  "savings",
  "salary",
  "current",
  "credit-card",
  "cash",
  "other"
];

export const TRANSACTION_TYPES = {
  INCOME: "income",
  EXPENSE: "expense",
  TRANSFER: "transfer",
  CREDIT_PURCHASE: "credit-purchase",
  CREDIT_REPAYMENT: "credit-repayment",
  REFUND: "refund",
  LENDING: "lending",
  LENDING_REPAYMENT: "lending-repayment",
  BORROWING: "borrowing",
  BORROWING_REPAYMENT: "borrowing-repayment",
  REIMBURSEMENT: "reimbursement",
  CUSTODIAL_DEPOSIT: "custodial-deposit",
  CUSTODIAL_WITHDRAWAL: "custodial-withdrawal"
};

export const TRANSACTION_TYPE_VALUES = Object.values(TRANSACTION_TYPES);

export const PAYMENT_METHODS = [
  "upi",
  "bank-transfer",
  "debit-card",
  "credit-card",
  "cash",
  "cheque",
  "auto-debit",
  "other"
];

export const SPLIT_MODES = ["equal", "percentage", "exact", "custom"];

export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isLiabilityAccount(account) {
  return account?.type === "credit-card" || account?.accountClass === ACCOUNT_CLASS.LIABILITY;
}

export function getAccountClass(account) {
  return isLiabilityAccount(account) ? ACCOUNT_CLASS.LIABILITY : ACCOUNT_CLASS.ASSET;
}

const positiveAmountSchema = z
  .union([z.number(), z.string()])
  .transform((v) => Number(v))
  .refine((n) => Number.isFinite(n) && toMinorUnits(n) > 0, {
    message: "Enter an amount greater than zero."
  });

const nonNegativeAmountSchema = z
  .union([z.number(), z.string()])
  .transform((v) => (v === "" ? 0 : Number(v)))
  .refine((n) => Number.isFinite(n) && toMinorUnits(n) >= 0, {
    message: "Amount must be zero or greater."
  });

const isoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX, "Select a valid date (YYYY-MM-DD).");

export const accountSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1, "Enter an account name.").max(80, "Account name is too long."),
  institution: z.string().trim().max(80).optional().default("Other"),
  type: z.enum(ACCOUNT_TYPE_VALUES).default("savings"),
  openingBalance: nonNegativeAmountSchema,
  openingDate: isoDateSchema,
  creditLimit: nonNegativeAmountSchema.optional().default(0),
  currency: z.string().trim().length(3).default("INR"),
  color: z.string().trim().optional(),
  icon: z.string().trim().optional(),
  status: z.enum(["active", "archived"]).default("active")
});

export const transactionSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPE_VALUES, {
      errorMap: () => ({ message: "Select a valid transaction type." })
    }),
    amount: positiveAmountSchema,
    date: isoDateSchema,
    accountId: z.string().min(1, "Select an account."),
    toAccountId: z.string().nullable().optional().default(null),
    categoryId: z.string().nullable().optional().default(null),
    subcategory: z.string().trim().max(60).optional().default(""),
    title: z.string().trim().max(120).optional().default(""),
    notes: z.string().trim().max(500).optional().default(""),
    paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable().default(null),
    paymentDetail: z.string().trim().max(80).optional().nullable().default(null),
    tags: z.array(z.string().trim().min(1)).optional().default([]),
    personId: z.string().nullable().optional().default(null),
    debtId: z.string().nullable().optional().default(null),
    linkedTransactionId: z.string().nullable().optional().default(null),
    linkedSplitId: z.string().nullable().optional().default(null),
    /**
     * For expense splitting: when the user pays a bill shared with others,
     * `userShare` is the portion that counts as the user's actual expense.
     * The remainder is tracked as a receivable owed by other participants.
     */
    userShare: nonNegativeAmountSchema.optional().nullable().default(null),
    isSettlement: z.boolean().optional().default(false)
  })
  .superRefine((data, ctx) => {
    if (data.type === TRANSACTION_TYPES.TRANSFER || data.type === TRANSACTION_TYPES.CREDIT_REPAYMENT) {
      if (!data.toAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["toAccountId"],
          message: "Select a destination account."
        });
      } else if (data.toAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["toAccountId"],
          message: "Source and destination accounts must be different."
        });
      }
    }

    if (data.userShare !== null && data.userShare !== undefined) {
      if (toMinorUnits(data.userShare) > toMinorUnits(data.amount)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["userShare"],
          message: "Your share cannot exceed the total transaction amount."
        });
      }
    }
  });

export const debtSchema = z.object({
  id: z.string().min(1).optional(),
  direction: z.enum(["lending", "borrowing"]),
  personName: z.string().trim().min(1, "Enter a person or lender name."),
  principalAmount: positiveAmountSchema,
  repaidAmount: nonNegativeAmountSchema.optional().default(0),
  interestAmount: nonNegativeAmountSchema.optional().default(0),
  date: isoDateSchema,
  expectedDate: isoDateSchema.nullable().optional().default(null),
  accountId: z.string().nullable().optional().default(null),
  reason: z.string().trim().max(160).optional().default(""),
  notes: z.string().trim().max(500).optional().default("")
});
