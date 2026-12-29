# Velora (v2.0.0)

A private, offline-first personal finance management application built with **React**, **Vite**, **IndexedDB**, **Recharts**, **Zod**, **date-fns**, **vite-plugin-pwa**, and optional **Supabase Auth + Realtime Delta Cloud Sync**.

- **Offline-first IndexedDB primary ledger** (works without login in Local Mode)
- **Optional Supabase Cloud Sync** with soft-delete tombstones, Realtime updates & Pro billing
- **Zero fake data** (empty initial database)

---

## Requirements
- Node.js 20.19+ or 22.12+
- npm

## Commands
```bash
npm install        # install dependencies
npm run dev        # start local Vite dev server
npm test           # run Vitest unit & component tests (75 tests)
npm run build      # production build + PWA service worker generation
npm run preview    # preview production build locally
```

---

## Modules

1. **Overview (Dashboard)** — 8 live KPIs (Net worth, Total assets, Total liabilities, Available balances / My savings excl. friends, Monthly income, Monthly expenses, Monthly savings, Active accounts), 4 Recharts visualizations, Account overview, Recent transactions, and live module status widgets.
2. **Transactions** — All 11 types (`expense`, `income`, `transfer`, `credit-purchase`, `credit-repayment`, `refund`, `reimbursement`, `lending`, `lending-repayment`, `borrowing`, `borrowing-repayment`, plus custodial `custodial-deposit` / `custodial-withdrawal`), search, type/account/category/date/amount filters, sorting, pagination, duplicate, detail modal, linked refunds, subcategories, payment method, and tags.
3. **Accounts** — Bank accounts, cash wallets, credit cards (with credit limits & utilization bars), accent colors, optional quick-fill suggestions, archive/restore, safe delete protection, and friends' money deduction per account.
4. **Categories** — Custom income/expense categories, icons, colors, inline subcategories, archive/restore, monthly totals, and optional starter list.
5. **Budgets** — Monthly & custom-period budgets, overall or category caps, carry-forward calculation, historical comparison, and overspending warnings.
6. **Savings Goals** — Target tracking, priorities, target pacing, auto-completion status, and deposit/withdrawal earmark history (never double-counted in Net Worth).
7. **Friends' Savings** — Custodial savings held inside your bank accounts, automatically deducted so Accounts, Dashboard, and Net Worth always show **only your money**.
8. **Lending** — Receivables owed to you, person-wise breakdown, overdue status, partial/full repayments, and atomic ledger sync.
9. **Borrowing** — Payables you owe with optional interest tracking, overdue status, partial/full repayments, and atomic ledger sync.
10. **Expense Splitting** — Equal, percentage, exact, and custom splits (`calculateSplitShares` in integer paise), who-owes-whom balances, group filtering, settlements, and zero double-counting of `userShare`.
11. **Calendar & Recurring Schedules** — Monthly event grid showing transactions, due dates, budget/goal deadlines, and projected recurring items (`daily`/`weekly`/`monthly`/`quarterly`/`yearly`/`custom`) with duplicate-safe explicit **Post due entry**.
12. **Reports & Analytics** — Multi-filter Recharts suite, account summary & budget performance tables, and formula-safe RFC-4180 CSV exports.
13. **Settings** — Regional preferences, dark/light theme, live online/offline status, PWA install prompt, complete versioned JSON backup, validated restore preview (Merge / Replace), storage breakdown, and confirmed Clear All Data.

---

## Centralized Accounting Rules

All math runs inside **`src/features/finance/financialEngine.js`** using **integer minor units (paise)** to eliminate floating-point drift:

- **Internal transfers** move money between accounts and are excluded from income & expenses.
- **Credit card purchases** increase card liability and count as expenses; **credit card repayments** reduce both liability and the paying asset account without counting as a second expense.
- **Refunds & non-settlement reimbursements** reduce net expenses.
- **Lending / Borrowing** create receivables / payables and keep Net Worth neutral.
- **Expense splits** count only your real share (`userShare`) as an expense.
- **Friends' custodial savings** are treated as custodial liabilities and deducted from your displayed savings and Net Worth without counting as income or expenses.
- **Net Worth** = `(Active Asset Accounts + Receivables) − (Credit Card Liabilities + Borrowing Payables + Friends' Custodial Savings)`.

---

## Storage & Privacy Notice

- **IndexedDB (`velora-local-db`)**: Stores all primary financial records across 12 object stores with automatic non-destructive schema upgrades.
- **LocalStorage (`velora-local-settings`)**: Lightweight UI preferences only (theme, currency, date/number format, week start, collapsed sidebar).
- **Important**: Browser storage is **not encrypted** and may be accessible to other users of the same browser/OS profile. Clearing browser storage may permanently erase your records. Export a **JSON backup** regularly from **Settings**.
