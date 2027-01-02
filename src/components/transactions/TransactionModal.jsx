import { useMemo, useState } from "react";
import { AlertCircle, Crown, Plus, Info } from "lucide-react";
import Modal from "../ui/Modal";
import { useSubscription } from "../../context/SubscriptionContext";
import { getRecentTxDefaults, saveRecentTxDefaults } from "../../services/storageService";
import { CATEGORY_COLORS } from "../../constants/categories";
import {
  getCategoryTypeForTransaction,
  getPaymentDetailOptions,
  getTransactionTypeMeta,
  isCategoryRelevantType,
  isPersonRelevantType,
  needsDestinationAccount,
  PAYMENT_DETAIL_LABELS,
  PAYMENT_METHOD_OPTIONS,
  TRANSACTION_TYPE_GROUPS,
  TRANSACTION_TYPE_META
} from "../../constants/transactions";
import { isLiabilityAccount, TRANSACTION_TYPES } from "../../features/finance/types";
import { checkCreditLimit, fromMinorUnits, toMinorUnits } from "../../utils/ledger";
import { formatCurrency, getTodayISO } from "../../utils/format";

export default function TransactionModal({
  transaction = null,
  initialDraft = null,
  accounts,
  transactions = [],
  categories,
  accountBalances,
  friendSavings = [],
  defaultAccountId = "",
  defaultType = "expense",
  onSave,
  onQuickAddCategory,
  onClose
}) {
  const { isPro } = useSubscription();
  const isEditing = Boolean(transaction);
  const seed = transaction || initialDraft;

  const selectableAccounts = useMemo(() => {
    const active = accounts.filter((a) => a.status === "active");
    if (!seed) return active.length > 0 ? active : accounts;
    const includedIds = new Set([seed.accountId, seed.toAccountId].filter(Boolean));
    return accounts.filter((a) => a.status === "active" || includedIds.has(a.id));
  }, [accounts, seed]);

  const assetAccounts = useMemo(
    () => selectableAccounts.filter((a) => !isLiabilityAccount(a)),
    [selectableAccounts]
  );

  const cardAccounts = useMemo(
    () => selectableAccounts.filter((a) => isLiabilityAccount(a)),
    [selectableAccounts]
  );

  const [form, setForm] = useState(() => {
    if (seed) {
      return {
        type: seed.type || defaultType,
        amount: seed.amount !== undefined && seed.amount !== "" ? String(seed.amount) : "",
        date: seed.date || getTodayISO(),
        accountId: seed.accountId || "",
        toAccountId: seed.toAccountId || "",
        categoryId: seed.categoryId || "",
        subcategory: seed.subcategory || "",
        title: seed.title || "",
        notes: seed.notes || "",
        paymentMethod: seed.paymentMethod || "",
        paymentDetail: seed.paymentDetail || "",
        tagsInput: Array.isArray(seed.tags) ? seed.tags.join(", ") : "",
        personName: seed.personName || "",
        linkedTransactionId: seed.linkedTransactionId || "",
        isSettlement: Boolean(seed.isSettlement)
      };
    }

    const recentDefaults = !seed && isPro ? getRecentTxDefaults() : null;
    const recentAccountValid =
      recentDefaults?.accountId &&
      (defaultType === TRANSACTION_TYPES.CREDIT_PURCHASE
        ? cardAccounts.some((a) => a.id === recentDefaults.accountId)
        : assetAccounts.some((a) => a.id === recentDefaults.accountId) ||
          selectableAccounts.some((a) => a.id === recentDefaults.accountId));

    const preferredFrom =
      defaultType === TRANSACTION_TYPES.CREDIT_PURCHASE
        ? (recentAccountValid ? recentDefaults.accountId : cardAccounts[0]?.id || selectableAccounts[0]?.id || "")
        : defaultAccountId && selectableAccounts.some((a) => a.id === defaultAccountId)
          ? defaultAccountId
          : recentAccountValid
            ? recentDefaults.accountId
            : assetAccounts[0]?.id || selectableAccounts[0]?.id || "";

    const preferredTo =
      defaultType === TRANSACTION_TYPES.CREDIT_REPAYMENT
        ? cardAccounts[0]?.id || ""
        : selectableAccounts.find((a) => a.id !== preferredFrom)?.id || "";

    return {
      type: defaultType,
      amount: "",
      date: getTodayISO(),
      accountId: preferredFrom,
      toAccountId: preferredTo,
      categoryId: "",
      subcategory: "",
      title: "",
      notes: "",
      paymentMethod: recentDefaults?.paymentMethod || "",
      paymentDetail: recentDefaults?.paymentMethod ? (recentDefaults?.paymentDetail || "") : "",
      tagsInput: "",
      personName: "",
      linkedTransactionId: "",
      isSettlement: false
    };
  });

  const [showQuickCat, setShowQuickCat] = useState(false);
  const [quickCatName, setQuickCatName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const typeMeta = getTransactionTypeMeta(form.type);
  const showCategory = isCategoryRelevantType(form.type);
  const showDestination = needsDestinationAccount(form.type);
  const showPerson = isPersonRelevantType(form.type);
  const catType = getCategoryTypeForTransaction(form.type);

  const matchingCategories = useMemo(
    () =>
      categories
        .filter((c) => c.type === catType)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories, catType]
  );

  // Eligible source/destination options based on transaction type
  const fromAccountOptions = useMemo(() => {
    if (form.type === TRANSACTION_TYPES.CREDIT_PURCHASE && cardAccounts.length > 0) {
      return cardAccounts;
    }
    if (form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT && assetAccounts.length > 0) {
      return assetAccounts;
    }
    return selectableAccounts;
  }, [form.type, cardAccounts, assetAccounts, selectableAccounts]);

  const toAccountOptions = useMemo(() => {
    if (form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT) {
      return cardAccounts.filter((a) => a.id !== form.accountId);
    }
    return selectableAccounts.filter((a) => a.id !== form.accountId);
  }, [form.type, cardAccounts, selectableAccounts, form.accountId]);

  // Refundable expenses for `refund` type
  const refundableExpenses = useMemo(() => {
    if (form.type !== TRANSACTION_TYPES.REFUND) return [];
    return transactions
      .filter(
        (t) =>
          t.type === TRANSACTION_TYPES.EXPENSE ||
          t.type === TRANSACTION_TYPES.CREDIT_PURCHASE
      )
      .map((t) => {
        const refundedMinor = transactions
          .filter(
            (r) =>
              r.type === TRANSACTION_TYPES.REFUND &&
              r.linkedTransactionId === t.id &&
              r.id !== transaction?.id
          )
          .reduce((sum, r) => sum + toMinorUnits(r.amount), 0);
        const remainingMinor = Math.max(0, toMinorUnits(t.amount) - refundedMinor);
        return {
          ...t,
          remainingRefundable: fromMinorUnits(remainingMinor)
        };
      })
      .filter((t) => t.remainingRefundable > 0 || t.id === form.linkedTransactionId)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [form.type, form.linkedTransactionId, transactions, transaction]);

  const selectedAccount = accounts.find((a) => a.id === form.accountId);
  const selectedToAccount = accounts.find((a) => a.id === form.toAccountId);

  const isBeforeOpeningDate =
    (selectedAccount?.openingDate && form.date && form.date < selectedAccount.openingDate) ||
    (showDestination &&
      selectedToAccount?.openingDate &&
      form.date &&
      form.date < selectedToAccount.openingDate);

  // Detect if an expense/transfer might actually be returning a friend's custodial saving
  const matchedFriendSaving = useMemo(() => {
    if (!Array.isArray(friendSavings) || friendSavings.length === 0) return null;
    if (
      form.type !== TRANSACTION_TYPES.EXPENSE &&
      form.type !== TRANSACTION_TYPES.TRANSFER
    ) {
      return null;
    }
    const text = `${form.personName || ""} ${form.title || ""}`.trim().toLowerCase();
    if (text.length < 2) return null;
    return (
      friendSavings.find((fs) => {
        const name = String(fs?.friendName || "").trim().toLowerCase();
        if (!name || name.length < 2) return false;
        const held = (Array.isArray(fs.entries) ? fs.entries : []).reduce(
          (sum, e) => (e.type === "withdrawal" ? sum - Number(e.amount || 0) : sum + Number(e.amount || 0)),
          0
        );
        return held > 0 && text.includes(name);
      }) || null
    );
  }, [friendSavings, form.type, form.personName, form.title]);

  // Live credit limit warning for purchases on credit cards
  const creditLimitCheck = useMemo(() => {
    if (!selectedAccount || !isLiabilityAccount(selectedAccount)) return null;
    if (
      form.type !== TRANSACTION_TYPES.CREDIT_PURCHASE &&
      form.type !== TRANSACTION_TYPES.EXPENSE
    ) {
      return null;
    }
    const amountNum = Number(form.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) return null;
    const existingAmount =
      isEditing && transaction.accountId === selectedAccount.id
        ? Number(transaction.amount || 0)
        : 0;
    const currentOwed =
      (accountBalances.get(selectedAccount.id)?.amountOwed ?? selectedAccount.openingBalance) -
      existingAmount;
    const check = checkCreditLimit(selectedAccount, currentOwed, amountNum);
    return check.hasLimit ? check : null;
  }, [selectedAccount, form.type, form.amount, isEditing, transaction, accountBalances]);

  function handleTypeChange(nextType) {
    setError("");
    const nextCatType = getCategoryTypeForTransaction(nextType);
    const keepCat =
      isCategoryRelevantType(nextType) &&
      categories.some((c) => c.id === form.categoryId && c.type === nextCatType);

    let nextFrom = form.accountId;
    let nextTo = "";

    if (nextType === TRANSACTION_TYPES.CREDIT_PURCHASE) {
      if (!cardAccounts.some((a) => a.id === nextFrom)) {
        nextFrom = cardAccounts[0]?.id || selectableAccounts[0]?.id || "";
      }
    } else if (nextType === TRANSACTION_TYPES.CREDIT_REPAYMENT) {
      if (!assetAccounts.some((a) => a.id === nextFrom)) {
        nextFrom = assetAccounts[0]?.id || selectableAccounts[0]?.id || "";
      }
      nextTo = cardAccounts[0]?.id || "";
    } else if (nextType === TRANSACTION_TYPES.TRANSFER) {
      nextTo =
        form.toAccountId && form.toAccountId !== nextFrom
          ? form.toAccountId
          : selectableAccounts.find((a) => a.id !== nextFrom)?.id || "";
    }

    setForm({
      ...form,
      type: nextType,
      accountId: nextFrom,
      toAccountId: nextTo,
      categoryId: keepCat ? form.categoryId : "",
      subcategory: keepCat ? form.subcategory : "",
      linkedTransactionId: nextType === TRANSACTION_TYPES.REFUND ? form.linkedTransactionId : "",
      isSettlement: nextType === TRANSACTION_TYPES.REIMBURSEMENT ? form.isSettlement : false
    });
    setShowQuickCat(false);
    setQuickCatName("");
  }

  function handleLinkedExpenseChange(expenseId) {
    const exp = refundableExpenses.find((e) => e.id === expenseId);
    if (!exp) {
      setForm({ ...form, linkedTransactionId: "" });
      return;
    }
    setForm((prev) => ({
      ...prev,
      linkedTransactionId: exp.id,
      accountId: exp.accountId || prev.accountId,
      categoryId: exp.categoryId || prev.categoryId,
      subcategory: exp.subcategory || prev.subcategory,
      amount: prev.amount || String(exp.remainingRefundable),
      title: prev.title || (exp.title ? `Refund: ${exp.title}` : "Refund")
    }));
  }

  async function handleQuickCategoryAdd() {
    setError("");
    if (!quickCatName.trim()) return setError("Enter a category name.");
    try {
      const color = CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length];
      const created = await onQuickAddCategory({
        name: quickCatName.trim(),
        type: catType,
        color
      });
      setForm({ ...form, categoryId: created.id });
      setQuickCatName("");
      setShowQuickCat(false);
    } catch (e) {
      setError(e.message || "Could not create category.");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return setError("Enter an amount greater than zero.");
    }
    if (!form.accountId) {
      return setError(showDestination ? "Select a source account." : "Select an account.");
    }
    if (form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT && cardAccounts.length === 0) {
      return setError("Add a credit card account first to record a card repayment.");
    }
    if (showDestination) {
      if (!form.toAccountId) return setError("Select a destination account.");
      if (form.toAccountId === form.accountId) {
        return setError("Source and destination accounts must be different.");
      }
    }

    const parsedTags = form.tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await onSave({
        type: form.type,
        amount,
        date: form.date,
        accountId: form.accountId,
        toAccountId: showDestination ? form.toAccountId : null,
        categoryId: showCategory ? (form.categoryId || null) : null,
        subcategory: showCategory ? form.subcategory.trim() : "",
        title: form.title.trim(),
        notes: form.notes.trim(),
        paymentMethod: form.paymentMethod || null,
        paymentDetail: form.paymentMethod ? (form.paymentDetail || null) : null,
        tags: parsedTags,
        personName: form.personName.trim(),
        linkedTransactionId: form.type === TRANSACTION_TYPES.REFUND ? (form.linkedTransactionId || null) : null,
        isSettlement: form.type === TRANSACTION_TYPES.REIMBURSEMENT ? form.isSettlement : false
      });
      if (isPro && !isEditing) {
        saveRecentTxDefaults({
          accountId: form.accountId,
          paymentMethod: form.paymentMethod,
          paymentDetail: form.paymentDetail
        });
      }
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this transaction.");
    } finally {
      setSaving(false);
    }
  }

  function formatAccountOption(acc) {
    const summary = accountBalances.get(acc.id);
    const bal = isLiabilityAccount(acc)
      ? summary?.amountOwed ?? acc.openingBalance
      : summary?.currentBalance ?? acc.openingBalance;
    const tag = acc.status === "archived" ? " [Archived]" : "";
    const label = isLiabilityAccount(acc) ? `Owed ${formatCurrency(bal)}` : formatCurrency(bal);
    return `${acc.name}${tag} (${label})`;
  }

  const isCoreType =
    form.type === TRANSACTION_TYPES.EXPENSE ||
    form.type === TRANSACTION_TYPES.INCOME ||
    form.type === TRANSACTION_TYPES.TRANSFER;

  const modalTitle = isEditing
    ? "Edit transaction"
    : initialDraft
      ? "Duplicate transaction"
      : "Add transaction";

  return (
    <Modal
      eyebrow={isEditing ? "EDIT LEDGER ENTRY" : initialDraft ? "COPY LEDGER ENTRY" : "NEW LEDGER ENTRY"}
      title={modalTitle}
      onClose={onClose}
      size="lg"
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="segmented-control">
          <button
            type="button"
            className={form.type === "expense" ? "active expense" : ""}
            onClick={() => handleTypeChange("expense")}
          >
            Expense
          </button>
          <button
            type="button"
            className={form.type === "income" ? "active income" : ""}
            onClick={() => handleTypeChange("income")}
          >
            Income
          </button>
          <button
            type="button"
            className={form.type === "transfer" ? "active transfer" : ""}
            onClick={() => handleTypeChange("transfer")}
          >
            Transfer
          </button>
        </div>

        <label>
          <span className="label-with-action">
            Transaction type
            {!isCoreType && <span className="type-group-badge">{typeMeta.group}</span>}
          </span>
          <select value={form.type} onChange={(e) => handleTypeChange(e.target.value)}>
            {TRANSACTION_TYPE_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.types.map((t) => (
                  <option key={t} value={t}>
                    {TRANSACTION_TYPE_META[t].label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        {typeMeta.description && (
          <div className="form-hint info">
            <Info size={14} /> <span>{typeMeta.description}</span>
          </div>
        )}

        <div className="form-row-2 tx-amount-date-row">
          <label className="tx-hero-amount-field">
            <span>Amount (₹)</span>
            <div className="tx-hero-amount-wrap">
              <span className="tx-hero-currency" aria-hidden="true">₹</span>
              <input
                autoFocus
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
              />
            </div>
          </label>
          <label className="tx-date-field">
            <span className="label-with-action">
              Date
              <span className="tx-quick-date-chips">
                <button
                  type="button"
                  className={form.date === getTodayISO() ? "tx-mini-chip active" : "tx-mini-chip"}
                  onClick={() => setForm({ ...form, date: getTodayISO() })}
                >
                  Today
                </button>
                <button
                  type="button"
                  className="tx-mini-chip"
                  onClick={() => {
                    const y = new Date();
                    y.setDate(y.getDate() - 1);
                    const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
                    setForm({ ...form, date: iso });
                  }}
                >
                  Yesterday
                </button>
              </span>
            </span>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </label>
        </div>

        {form.type === TRANSACTION_TYPES.REFUND && refundableExpenses.length > 0 && (
          <label>
            Link to original expense (optional)
            <select
              value={form.linkedTransactionId}
              onChange={(e) => handleLinkedExpenseChange(e.target.value)}
            >
              <option value="">Standalone refund (not linked)</option>
              {refundableExpenses.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.title || "Expense"} · {exp.date} ({formatCurrency(exp.remainingRefundable)} refundable)
                </option>
              ))}
            </select>
          </label>
        )}

        {showDestination ? (
          <div className="form-row-2">
            <label>
              {form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT ? "Paying from account" : "From account"}
              <select
                value={form.accountId}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  const nextTo =
                    form.toAccountId === nextFrom
                      ? toAccountOptions.find((a) => a.id !== nextFrom)?.id || ""
                      : form.toAccountId;
                  setForm({ ...form, accountId: nextFrom, toAccountId: nextTo });
                }}
              >
                <option value="">Select source…</option>
                {fromAccountOptions.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {formatAccountOption(acc)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT ? "Credit card to repay" : "To account"}
              <select
                value={form.toAccountId}
                onChange={(e) => setForm({ ...form, toAccountId: e.target.value })}
              >
                <option value="">
                  {form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT && cardAccounts.length === 0
                    ? "No credit card accounts"
                    : "Select destination…"}
                </option>
                {toAccountOptions.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {formatAccountOption(acc)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="form-row-2">
            <label>
              {form.type === TRANSACTION_TYPES.CREDIT_PURCHASE ? "Credit card" : "Account"}
              <select
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
              >
                <option value="">Select account…</option>
                {fromAccountOptions.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {formatAccountOption(acc)}
                  </option>
                ))}
              </select>
            </label>
            {showCategory ? (
              <div className="field-group">
                <span className="label-with-action">
                  <label htmlFor="tx-category-select">Category</label>
                  <button
                    type="button"
                    className="inline-link-button"
                    onClick={() => setShowQuickCat((v) => !v)}
                  >
                    <Plus size={12} /> {showQuickCat ? "Close" : "New"}
                  </button>
                </span>
                <select
                  id="tx-category-select"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                >
                  <option value="">Uncategorized</option>
                  {matchingCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <label>
                Person / lender (optional)
                <input
                  value={form.personName}
                  onChange={(e) => setForm({ ...form, personName: e.target.value })}
                  placeholder="e.g. Aarav Sharma"
                />
              </label>
            )}
          </div>
        )}

        {showQuickCat && showCategory && (
          <div className="quick-category-box">
            <input
              value={quickCatName}
              onChange={(e) => setQuickCatName(e.target.value)}
              placeholder={`New ${catType} category name…`}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleQuickCategoryAdd();
                }
              }}
            />
            <button type="button" className="secondary-button sm" onClick={handleQuickCategoryAdd}>
              Add
            </button>
          </div>
        )}

        {form.type === TRANSACTION_TYPES.CREDIT_PURCHASE && cardAccounts.length === 0 && (
          <div className="form-hint warn">
            <AlertCircle size={14} /> No credit card account exists yet. Add one in Accounts to track card liabilities properly.
          </div>
        )}

        {form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT && cardAccounts.length === 0 && (
          <div className="form-hint warn">
            <AlertCircle size={14} /> Add a credit card account in Accounts before recording a card repayment.
          </div>
        )}

        {matchedFriendSaving && (
          <div className="form-hint warn" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <AlertCircle size={14} />
              Returning money held for <strong>{matchedFriendSaving.friendName}</strong>? Record it as a friend return so their balance drops cleanly too.
            </span>
            <button
              type="button"
              className="secondary-button sm"
              onClick={() => handleTypeChange(TRANSACTION_TYPES.CUSTODIAL_WITHDRAWAL)}
            >
              Switch to return
            </button>
          </div>
        )}

        {creditLimitCheck && !creditLimitCheck.withinLimit && (
          <div className="form-hint warn">
            <AlertCircle size={14} />
            <span>
              Exceeds credit limit by <strong>{formatCurrency(creditLimitCheck.exceededBy)}</strong> ({creditLimitCheck.utilizationPercent}% projected utilization).
            </span>
          </div>
        )}

        {isBeforeOpeningDate && (
          <div className="form-hint warn">
            <AlertCircle size={14} /> This date is earlier than the account's opening balance date. It will still adjust the balance.
          </div>
        )}

        <label>
          Description
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder={
              form.type === TRANSACTION_TYPES.TRANSFER
                ? "e.g. Monthly savings transfer"
                : form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT
                  ? "e.g. Axis card bill payment"
                  : form.type === TRANSACTION_TYPES.LENDING
                    ? "e.g. Lent for travel booking"
                    : form.type === TRANSACTION_TYPES.INCOME
                      ? "e.g. Monthly salary"
                      : "e.g. Grocery run at D-Mart"
            }
          />
        </label>

        {(() => {
          const detailOptions = getPaymentDetailOptions(form.paymentMethod, accounts);
          const detailLabel = PAYMENT_DETAIL_LABELS[form.paymentMethod] || "Payment detail";
          return (
            <div className="form-row-2">
              <label>
                Payment method
                <select
                  value={form.paymentMethod}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      paymentMethod: e.target.value,
                      paymentDetail: ""
                    })
                  }
                >
                  {PAYMENT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value || "none"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              {detailOptions.length > 0 ? (
                <label>
                  {detailLabel}
                  <select
                    value={form.paymentDetail}
                    onChange={(e) => setForm({ ...form, paymentDetail: e.target.value })}
                  >
                    <option value="">Not specified</option>
                    {detailOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : showCategory ? (
                <label>
                  Subcategory (optional)
                  <input
                    value={form.subcategory}
                    onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                    placeholder="e.g. Coffee, Uber, Electricity"
                  />
                </label>
              ) : (
                <label>
                  Tags (comma separated)
                  <input
                    value={form.tagsInput}
                    onChange={(e) => setForm({ ...form, tagsInput: e.target.value })}
                    placeholder="e.g. family, urgent"
                  />
                </label>
              )}
            </div>
          );
        })()}

        {getPaymentDetailOptions(form.paymentMethod, accounts).length > 0 && showCategory && (
          <div className="form-row-2">
            <label>
              Subcategory (optional)
              <input
                value={form.subcategory}
                onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                placeholder="e.g. Coffee, Uber, Electricity"
              />
            </label>
            <label>
              Tags (comma separated)
              <input
                value={form.tagsInput}
                onChange={(e) => setForm({ ...form, tagsInput: e.target.value })}
                placeholder="e.g. work, trip, monthly"
              />
            </label>
          </div>
        )}

        {getPaymentDetailOptions(form.paymentMethod, accounts).length > 0 && !showCategory && (
          <label>
            Tags (comma separated)
            <input
              value={form.tagsInput}
              onChange={(e) => setForm({ ...form, tagsInput: e.target.value })}
              placeholder="e.g. family, urgent"
            />
          </label>
        )}

        {getPaymentDetailOptions(form.paymentMethod, accounts).length === 0 && showCategory && (
          <div className="form-row-2">
            <label>
              Tags (comma separated)
              <input
                value={form.tagsInput}
                onChange={(e) => setForm({ ...form, tagsInput: e.target.value })}
                placeholder="e.g. work, trip, monthly"
              />
            </label>
            {showPerson ? (
              <label>
                Person (optional)
                <input
                  value={form.personName}
                  onChange={(e) => setForm({ ...form, personName: e.target.value })}
                  placeholder="Who reimbursed you?"
                />
              </label>
            ) : (
              <div />
            )}
          </div>
        )}

        {getPaymentDetailOptions(form.paymentMethod, accounts).length > 0 && showCategory && showPerson && (
          <label>
            Person (optional)
            <input
              value={form.personName}
              onChange={(e) => setForm({ ...form, personName: e.target.value })}
              placeholder="Who reimbursed you?"
            />
          </label>
        )}

        {form.type === TRANSACTION_TYPES.REIMBURSEMENT && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.isSettlement}
              onChange={(e) => setForm({ ...form, isSettlement: e.target.checked })}
            />
            <span>
              Mark as split/receivable settlement (reduces owed receivable instead of reducing expenses again)
            </span>
          </label>
        )}

        <label>
          Notes (optional)
          <textarea
            rows="2"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Any extra context or reference number…"
          />
        </label>

        {!isPro && !isEditing && (
          <div className="pro-memory-hint">
            <Crown size={13} />
            <span>
              <strong>Pro:</strong> Auto-remember your last bank account, payment method &amp; UPI app.{" "}
              <a href="/billing">Upgrade</a>
            </span>
          </div>
        )}

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions tx-sticky-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            className="primary-button tx-save-cta"
            disabled={
              saving ||
              (form.type === TRANSACTION_TYPES.TRANSFER && selectableAccounts.length < 2) ||
              (form.type === TRANSACTION_TYPES.CREDIT_REPAYMENT && cardAccounts.length === 0)
            }
          >
            {saving ? "Saving…" : isEditing ? "Save changes" : initialDraft ? "Save copy" : "Record entry"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
