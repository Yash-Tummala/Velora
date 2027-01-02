import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Filter,
  HandCoins,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Upload,
  Wallet
} from "lucide-react";
import { useApp } from "../context/AppContext";
import TransactionModal from "../components/transactions/TransactionModal";
import TransactionDetailModal from "../components/transactions/TransactionDetailModal";
import CategoryManagerModal from "../components/transactions/CategoryManagerModal";
import CsvImportModal from "../components/transactions/CsvImportModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import {
  formatPaymentMethodLabel,
  getTransactionTypeMeta,
  needsDestinationAccount,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_TYPE_GROUPS,
  TRANSACTION_TYPE_META
} from "../constants/transactions";
import { isLiabilityAccount, TRANSACTION_TYPES } from "../features/finance/types";
import {
  formatCurrency,
  formatDateGroupLabel,
  formatSignedCurrency,
  getTodayISO
} from "../utils/format";
import {
  computeFlowSummary,
  fromMinorUnits,
  sortTransactions,
  toMinorUnits
} from "../utils/ledger";

const PAGE_SIZE = 25;

function getTransactionIcon(type) {
  switch (type) {
    case TRANSACTION_TYPES.INCOME:
    case TRANSACTION_TYPES.LENDING_REPAYMENT:
    case TRANSACTION_TYPES.CUSTODIAL_DEPOSIT:
      return ArrowDownLeft;
    case TRANSACTION_TYPES.CREDIT_PURCHASE:
    case TRANSACTION_TYPES.CREDIT_REPAYMENT:
      return CreditCard;
    case TRANSACTION_TYPES.REFUND:
    case TRANSACTION_TYPES.REIMBURSEMENT:
      return RotateCcw;
    case TRANSACTION_TYPES.LENDING:
    case TRANSACTION_TYPES.BORROWING:
    case TRANSACTION_TYPES.BORROWING_REPAYMENT:
      return HandCoins;
    case TRANSACTION_TYPES.TRANSFER:
      return ArrowLeftRight;
    case TRANSACTION_TYPES.CUSTODIAL_WITHDRAWAL:
    default:
      return ArrowUpRight;
  }
}

export default function Transactions() {
  const {
    state,
    dbReady,
    dbError,
    accountBalances,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    deleteCategory,
    seedStarterCategories,
    refreshTransactions
  } = useApp();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlAccount = searchParams.get("account") || "all";
  const urlDate = searchParams.get("date") || "";

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState(urlAccount);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [sortBy, setSortBy] = useState("date-desc");
  const [showFilters, setShowFilters] = useState(urlAccount !== "all");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState("by-date"); // "by-date" | "all"
  const [selectedDate, setSelectedDate] = useState(urlDate);

  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [draftTx, setDraftTx] = useState(null);
  const [detailTx, setDetailTx] = useState(null);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [deletingTx, setDeletingTx] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    setAccountFilter(urlAccount);
    if (urlAccount !== "all") setShowFilters(true);
  }, [urlAccount]);

  useEffect(() => {
    if (urlDate) {
      setSelectedDate(urlDate);
      setViewMode("by-date");
    }
  }, [urlDate]);

  // Reset back to page 1 whenever filters or sorting change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, typeFilter, accountFilter, categoryFilter, dateFrom, dateTo, minAmount, maxAmount, sortBy]);

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const hasActiveFilters =
    search.trim() !== "" ||
    typeFilter !== "all" ||
    accountFilter !== "all" ||
    categoryFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    minAmount !== "" ||
    maxAmount !== "";

  function clearFilters() {
    setSearch("");
    setTypeFilter("all");
    setAccountFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
    setMinAmount("");
    setMaxAmount("");
    if (searchParams.has("account")) {
      searchParams.delete("account");
      setSearchParams(searchParams, { replace: true });
    }
  }

  function handleAccountFilterChange(value) {
    setAccountFilter(value);
    if (value === "all" && searchParams.has("account")) {
      searchParams.delete("account");
      setSearchParams(searchParams, { replace: true });
    } else if (value !== "all") {
      setSearchParams({ account: value }, { replace: true });
    }
  }

  function openDuplicate(tx) {
    setDetailTx(null);
    setEditingTx(null);
    setDraftTx({
      ...tx,
      date: getTodayISO(),
      title: tx.title ? `${tx.title} (copy)` : "",
      linkedTransactionId: null
    });
    setShowTxModal(true);
  }

  function openRefundFor(tx) {
    const refundedMinor = state.transactions
      .filter((r) => r.type === TRANSACTION_TYPES.REFUND && r.linkedTransactionId === tx.id)
      .reduce((sum, r) => sum + toMinorUnits(r.amount), 0);
    const remaining = fromMinorUnits(Math.max(0, toMinorUnits(tx.amount) - refundedMinor));

    setDetailTx(null);
    setEditingTx(null);
    setDraftTx({
      type: TRANSACTION_TYPES.REFUND,
      amount: remaining,
      date: getTodayISO(),
      accountId: tx.accountId,
      categoryId: tx.categoryId || "",
      subcategory: tx.subcategory || "",
      title: tx.title ? `Refund: ${tx.title}` : "Refund",
      linkedTransactionId: tx.id,
      paymentMethod: tx.paymentMethod || "",
      paymentDetail: tx.paymentDetail || "",
      tags: []
    });
    setShowTxModal(true);
  }

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minMinor = minAmount !== "" && Number.isFinite(Number(minAmount)) ? toMinorUnits(minAmount) : null;
    const maxMinor = maxAmount !== "" && Number.isFinite(Number(maxAmount)) ? toMinorUnits(maxAmount) : null;

    const list = state.transactions.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (
        accountFilter !== "all" &&
        tx.accountId !== accountFilter &&
        tx.toAccountId !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter === "uncategorized") {
        if (needsDestinationAccount(tx.type) || tx.categoryId) return false;
      } else if (categoryFilter !== "all" && tx.categoryId !== categoryFilter) {
        return false;
      }
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;

      const amtMinor = toMinorUnits(tx.amount);
      if (minMinor !== null && amtMinor < minMinor) return false;
      if (maxMinor !== null && amtMinor > maxMinor) return false;

      if (q) {
        const acc = accountMap.get(tx.accountId)?.name || "";
        const toAcc = accountMap.get(tx.toAccountId)?.name || "";
        const cat = categoryMap.get(tx.categoryId)?.name || "";
        const meta = getTransactionTypeMeta(tx.type).label;
        const method = formatPaymentMethodLabel(tx.paymentMethod, tx.paymentDetail);
        const tags = Array.isArray(tx.tags) ? tx.tags.join(" ") : "";
        const haystack = `${tx.title || ""} ${tx.notes || ""} ${acc} ${toAcc} ${cat} ${tx.subcategory || ""} ${tx.personName || ""} ${method} ${tags} ${meta} ${tx.type}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return sortTransactions(list, sortBy);
  }, [
    state.transactions,
    typeFilter,
    accountFilter,
    categoryFilter,
    dateFrom,
    dateTo,
    minAmount,
    maxAmount,
    search,
    sortBy,
    accountMap,
    categoryMap
  ]);

  const flowSummary = useMemo(
    () => computeFlowSummary(filteredTransactions),
    [filteredTransactions]
  );

  // Build unique descending date list with entry counts for fast date-wise navigation
  const availableDates = useMemo(() => {
    const counts = new Map();
    for (const tx of filteredTransactions) {
      if (!tx.date) continue;
      counts.set(tx.date, (counts.get(tx.date) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, count]) => ({ date, count }));
  }, [filteredTransactions]);

  const effectiveViewMode =
    search.trim() !== "" || dateFrom !== "" || dateTo !== "" ? "all" : viewMode;

  const activeDate = useMemo(() => {
    if (selectedDate && availableDates.some((d) => d.date === selectedDate)) {
      return selectedDate;
    }
    if (selectedDate && urlDate === selectedDate) {
      return selectedDate;
    }
    return availableDates[0]?.date || getTodayISO();
  }, [selectedDate, availableDates, urlDate]);

  const activeDateIndex = availableDates.findIndex((d) => d.date === activeDate);
  const olderDate = activeDateIndex >= 0 && activeDateIndex < availableDates.length - 1
    ? availableDates[activeDateIndex + 1].date
    : null;
  const newerDate = activeDateIndex > 0 ? availableDates[activeDateIndex - 1].date : null;

  const selectedDayTransactions = useMemo(
    () => filteredTransactions.filter((tx) => tx.date === activeDate),
    [filteredTransactions, activeDate]
  );

  const selectedDaySummary = useMemo(
    () => computeFlowSummary(selectedDayTransactions),
    [selectedDayTransactions]
  );

  function selectSpecificDate(nextDate) {
    setSelectedDate(nextDate);
    setViewMode("by-date");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("date", nextDate);
    setSearchParams(nextParams, { replace: true });
  }

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTransactions = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredTransactions.slice(start, start + PAGE_SIZE);
  }, [filteredTransactions, safePage]);

  const groupedByDate = useMemo(() => {
    if (!sortBy.startsWith("date")) return null;
    const groups = [];
    let current = null;
    for (const tx of paginatedTransactions) {
      if (!current || current.date !== tx.date) {
        current = { date: tx.date, items: [] };
        groups.push(current);
      }
      current.items.push(tx);
    }
    return groups;
  }, [paginatedTransactions, sortBy]);

  async function handleConfirmDelete() {
    if (!deletingTx) return;
    setDeleteError("");
    setDeleteBusy(true);
    try {
      await deleteTransaction(deletingTx.id);
      setDeletingTx(null);
      setDetailTx(null);
    } catch (e) {
      setDeleteError(e.message || "Could not delete this transaction.");
    } finally {
      setDeleteBusy(false);
    }
  }

  function renderTransactionRow(tx) {
    const fromAcc = accountMap.get(tx.accountId);
    const toAcc = accountMap.get(tx.toAccountId);
    const category = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
    const meta = getTransactionTypeMeta(tx.type);
    const hasDestination = needsDestinationAccount(tx.type);
    const Icon = getTransactionIcon(tx.type);

    const displayTitle =
      tx.title ||
      (hasDestination
        ? `${meta.shortLabel}: ${fromAcc?.name || "Account"} → ${toAcc?.name || "Account"}`
        : category?.name || meta.label);

    let amountClass = `amount-${meta.tone}`;
    let formattedAmount = formatCurrency(tx.amount);

    if (tx.type === TRANSACTION_TYPES.INCOME || tx.type === TRANSACTION_TYPES.REFUND || tx.type === TRANSACTION_TYPES.REIMBURSEMENT || tx.type === TRANSACTION_TYPES.LENDING_REPAYMENT) {
      amountClass = "amount-income";
      formattedAmount = formatSignedCurrency(tx.amount);
    } else if (tx.type === TRANSACTION_TYPES.EXPENSE || tx.type === TRANSACTION_TYPES.CREDIT_PURCHASE) {
      amountClass = "amount-expense";
      formattedAmount = formatSignedCurrency(-tx.amount);
    } else if (hasDestination && accountFilter !== "all") {
      const targetAcc = accountMap.get(accountFilter);
      const targetIsCard = isLiabilityAccount(targetAcc);
      if (tx.toAccountId === accountFilter) {
        amountClass = targetIsCard ? "amount-income" : "amount-income";
        formattedAmount = formatSignedCurrency(targetIsCard ? -tx.amount : tx.amount);
      } else if (tx.accountId === accountFilter) {
        amountClass = "amount-expense";
        formattedAmount = formatSignedCurrency(-tx.amount);
      }
    }

    return (
      <div
        className="tx-row clickable"
        key={tx.id}
        role="button"
        tabIndex={0}
        onClick={() => setDetailTx(tx)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setDetailTx(tx);
          }
        }}
      >
        <div className={`tx-icon ${meta.tone}`}>
          <Icon size={17} />
        </div>
        <div className="tx-main">
          <div className="tx-title-line">
            <strong>{displayTitle}</strong>
            {category && (
              <span className="category-pill">
                <i style={{ background: category.color || "#9b82ff" }} />
                {category.name}
                {tx.subcategory ? ` · ${tx.subcategory}` : ""}
              </span>
            )}
            {tx.type !== TRANSACTION_TYPES.EXPENSE && tx.type !== TRANSACTION_TYPES.INCOME && (
              <span className={`category-pill ${meta.tone}`}>{meta.shortLabel}</span>
            )}
            {tx.paymentMethod && (
              <span className="meta-chip">
                {PAYMENT_METHOD_LABELS[tx.paymentMethod]?.split(" ")[0] || tx.paymentMethod}
                {tx.paymentDetail ? ` · ${tx.paymentDetail}` : ""}
              </span>
            )}
          </div>
          <div className="tx-meta">
            <span>
              {hasDestination
                ? `${fromAcc?.name || "Deleted account"} → ${toAcc?.name || "Deleted account"}`
                : fromAcc?.name || "Deleted account"}
            </span>
            {tx.personName && <span>· {tx.personName}</span>}
            {!sortBy.startsWith("date") && <span>· {formatDateGroupLabel(tx.date)}</span>}
            {Array.isArray(tx.tags) && tx.tags.slice(0, 2).map((tag) => (
              <span className="tx-tag-inline" key={tag}>#{tag}</span>
            ))}
            {tx.notes && <span className="tx-note-preview">· {tx.notes}</span>}
          </div>
        </div>
        <div className="tx-right" onClick={(e) => e.stopPropagation()}>
          <strong className={`tx-amount ${amountClass}`}>{formattedAmount}</strong>
          <div className="tx-actions">
            <button
              type="button"
              className="icon-button tiny"
              onClick={() => openDuplicate(tx)}
              aria-label="Duplicate transaction"
              title="Duplicate"
            >
              <Copy size={13} />
            </button>
            <button
              type="button"
              className="icon-button tiny"
              onClick={() => setEditingTx(tx)}
              aria-label="Edit transaction"
              title="Edit"
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="icon-button tiny danger"
              onClick={() => {
                setDeleteError("");
                setDeletingTx(tx);
              }}
              aria-label="Delete transaction"
              title="Delete"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">MONEY IN MOTION</div>
          <h1>Transactions</h1>
          <p>Income, expenses, cards, refunds, transfers & debt entries backed by one ledger engine.</p>
        </div>
        <div className="heading-actions">
          <button className="secondary-button" onClick={() => setShowCsvModal(true)} disabled={!dbReady || state.accounts.length === 0}>
            <Upload size={15} /> <span>Import CSV</span>
          </button>
          <button className="secondary-button" onClick={() => setShowCatModal(true)} disabled={!dbReady}>
            <Tag size={15} /> <span>Categories</span>
          </button>
          <button
            className="primary-button"
            onClick={() => {
              setDraftTx(null);
              setEditingTx(null);
              setShowTxModal(true);
            }}
            disabled={!dbReady || state.accounts.length === 0}
          >
            <Plus size={17} /> <span>Add transaction</span>
          </button>
        </div>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      {state.accounts.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Wallet size={26} />
          </div>
          <h2>Add an account first</h2>
          <p>Every transaction belongs to an account so your balances stay accurate. Create your first bank account, card or cash wallet to start recording entries.</p>
          <Link to="/accounts" className="primary-button">
            <Plus size={16} /> Go to Accounts
          </Link>
        </section>
      ) : (
        <>
          <div className="tx-summary-strip">
            <div>
              <span>Income ({flowSummary.incomeCount})</span>
              <strong className="amount-income">{formatCurrency(flowSummary.income)}</strong>
            </div>
            <div>
              <span>
                Net expenses ({flowSummary.expenseCount})
                {flowSummary.refunds > 0 && ` · -${formatCurrency(flowSummary.refunds)} ref`}
              </span>
              <strong className="amount-expense">{formatCurrency(flowSummary.expenses)}</strong>
            </div>
            <div>
              <span>Net savings</span>
              <strong className={flowSummary.netSavings > 0 ? "amount-income" : flowSummary.netSavings < 0 ? "amount-expense" : ""}>
                {formatSignedCurrency(flowSummary.netSavings)}
              </strong>
            </div>
            <div>
              <span>Transfers & repayments</span>
              <strong className="amount-transfer">
                {formatCurrency(flowSummary.transfers + flowSummary.creditRepayments)}
              </strong>
            </div>
          </div>

          <section className="panel toolbar-panel">
            <div className="toolbar-top">
              <div className="search-field">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, notes, tags, person, payment method…"
                />
              </div>
              <div className="toolbar-controls">
                <select
                  aria-label="Sort transactions"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="date-desc">Newest first</option>
                  <option value="date-asc">Oldest first</option>
                  <option value="amount-desc">Highest amount</option>
                  <option value="amount-asc">Lowest amount</option>
                </select>
                <button
                  type="button"
                  className={`secondary-button sm ${showFilters || hasActiveFilters ? "active-filter-btn" : ""}`}
                  onClick={() => setShowFilters((v) => !v)}
                >
                  <Filter size={14} /> Filters
                </button>
                {hasActiveFilters && (
                  <button type="button" className="secondary-button sm" onClick={clearFilters}>
                    <RotateCcw size={13} /> Clear
                  </button>
                )}
              </div>
            </div>

            {showFilters && (
              <div className="filters-grid expanded">
                <label>
                  Type
                  <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    <option value="all">All types</option>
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
                <label>
                  Account
                  <select
                    value={accountFilter}
                    onChange={(e) => handleAccountFilterChange(e.target.value)}
                  >
                    <option value="all">All accounts</option>
                    {state.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                        {acc.status === "archived" ? " [Archived]" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Category
                  <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                    <option value="all">All categories</option>
                    <option value="uncategorized">Uncategorized</option>
                    {state.categories
                      .slice()
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} ({cat.type})
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  From date
                  <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                </label>
                <label>
                  To date
                  <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                </label>
                <label>
                  Min amount (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={minAmount}
                    onChange={(e) => setMinAmount(e.target.value)}
                  />
                </label>
                <label>
                  Max amount (₹)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Any"
                    value={maxAmount}
                    onChange={(e) => setMaxAmount(e.target.value)}
                  />
                </label>
              </div>
            )}
          </section>

          {state.transactions.length === 0 ? (
            <section className="panel large-empty">
              <div className="empty-icon">
                <ArrowLeftRight size={26} />
              </div>
              <h2>No transactions recorded yet</h2>
              <p>Start tracking your income, everyday spending, credit card purchases, refunds and transfers. All balances update immediately.</p>
              <div className="inline-actions">
                {state.categories.length === 0 && (
                  <button className="secondary-button" onClick={() => setShowCatModal(true)}>
                    <Tag size={15} /> Set up categories
                  </button>
                )}
                <button
                  className="primary-button"
                  onClick={() => {
                    setDraftTx(null);
                    setShowTxModal(true);
                  }}
                >
                  <Plus size={16} /> Record first transaction
                </button>
              </div>
            </section>
          ) : filteredTransactions.length === 0 ? (
            <section className="panel large-empty">
              <div className="empty-icon muted">
                <Search size={24} />
              </div>
              <h2>No matching transactions</h2>
              <p>Try broadening your search or clearing the active filters.</p>
              <button className="secondary-button" onClick={clearFilters}>
                <RotateCcw size={15} /> Clear filters
              </button>
            </section>
          ) : (
            <section className="panel ledger-panel">
              <div className="tx-ledger-topbar">
                <div className="tx-view-toggle" role="tablist" aria-label="Transaction view mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveViewMode === "by-date"}
                    className={effectiveViewMode === "by-date" ? "active" : ""}
                    onClick={() => setViewMode("by-date")}
                  >
                    By date
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveViewMode === "all"}
                    className={effectiveViewMode === "all" ? "active" : ""}
                    onClick={() => setViewMode("all")}
                  >
                    All entries ({filteredTransactions.length})
                  </button>
                </div>

                {effectiveViewMode === "by-date" ? (
                  <div className="tx-date-nav">
                    <button
                      type="button"
                      className="icon-button tiny"
                      disabled={!olderDate}
                      onClick={() => olderDate && selectSpecificDate(olderDate)}
                      aria-label="Previous date with transactions"
                      title={olderDate ? `Go to ${formatDateGroupLabel(olderDate)}` : "No older dates"}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <input
                      type="date"
                      className="tx-date-jump-input"
                      aria-label="Jump to date"
                      value={activeDate}
                      onChange={(e) => e.target.value && selectSpecificDate(e.target.value)}
                    />
                    <button
                      type="button"
                      className="icon-button tiny"
                      disabled={!newerDate}
                      onClick={() => newerDate && selectSpecificDate(newerDate)}
                      aria-label="Next date with transactions"
                      title={newerDate ? `Go to ${formatDateGroupLabel(newerDate)}` : "No newer dates"}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                ) : (
                  <span className="muted-tip">
                    Showing <strong>{(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredTransactions.length)}</strong> of{" "}
                    <strong>{filteredTransactions.length}</strong>
                  </span>
                )}
              </div>

              {effectiveViewMode === "by-date" ? (
                <>
                  <div className="tx-day-pills" aria-label="Jump to recent dates">
                    {availableDates.slice(0, 14).map((item) => (
                      <button
                        type="button"
                        key={item.date}
                        className={`tx-day-pill ${item.date === activeDate ? "active" : ""}`}
                        onClick={() => selectSpecificDate(item.date)}
                      >
                        <span>{formatDateGroupLabel(item.date)}</span>
                        <small>{item.count}</small>
                      </button>
                    ))}
                  </div>

                  <div className="tx-day-summary-bar">
                    <div>
                      <strong>{formatDateGroupLabel(activeDate)}</strong>
                      <span className="muted small">
                        {" "}· {selectedDayTransactions.length} {selectedDayTransactions.length === 1 ? "entry" : "entries"}
                      </span>
                    </div>
                    <div className="tx-day-summary-nums">
                      <span className="amount-income">+{formatCurrency(selectedDaySummary.income)}</span>
                      <span>Out {formatCurrency(selectedDaySummary.expenses)}</span>
                    </div>
                  </div>

                  {selectedDayTransactions.length === 0 ? (
                    <div className="ov-empty" style={{ padding: "32px 16px" }}>
                      No transactions recorded on <strong>{formatDateGroupLabel(activeDate)}</strong>.
                      {availableDates[0]?.date && (
                        <div style={{ marginTop: 10 }}>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => selectSpecificDate(availableDates[0].date)}
                          >
                            Jump to latest ({formatDateGroupLabel(availableDates[0].date)})
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="tx-list">{selectedDayTransactions.map(renderTransactionRow)}</div>
                  )}
                </>
              ) : (
                <>
                  {groupedByDate ? (
                    groupedByDate.map((group) => (
                      <div className="tx-date-group" key={group.date}>
                        <div className="tx-date-heading">{formatDateGroupLabel(group.date)}</div>
                        <div className="tx-list">{group.items.map(renderTransactionRow)}</div>
                      </div>
                    ))
                  ) : (
                    <div className="tx-list">{paginatedTransactions.map(renderTransactionRow)}</div>
                  )}

                  {totalPages > 1 && (
                    <div className="pagination-bar">
                      <button
                        type="button"
                        className="secondary-button sm"
                        disabled={safePage <= 1}
                        onClick={() => {
                          setCurrentPage((p) => Math.max(1, p - 1));
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        <ChevronLeft size={15} /> Previous
                      </button>
                      <span className="pagination-info">
                        Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
                      </span>
                      <button
                        type="button"
                        className="secondary-button sm"
                        disabled={safePage >= totalPages}
                        onClick={() => {
                          setCurrentPage((p) => Math.min(totalPages, p + 1));
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        Next <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}

      {showTxModal && (
        <TransactionModal
          initialDraft={draftTx}
          accounts={state.accounts}
          transactions={state.transactions}
          categories={state.categories}
          accountBalances={accountBalances}
          friendSavings={state.friendSavings}
          defaultAccountId={accountFilter !== "all" ? accountFilter : ""}
          defaultType={draftTx?.type || (typeFilter !== "all" ? typeFilter : "expense")}
          onSave={addTransaction}
          onQuickAddCategory={addCategory}
          onClose={() => {
            setShowTxModal(false);
            setDraftTx(null);
          }}
        />
      )}

      {editingTx && (
        <TransactionModal
          transaction={editingTx}
          accounts={state.accounts}
          transactions={state.transactions}
          categories={state.categories}
          accountBalances={accountBalances}
          onSave={(payload) => updateTransaction(editingTx, payload)}
          onQuickAddCategory={addCategory}
          onClose={() => setEditingTx(null)}
        />
      )}

      {detailTx && (
        <TransactionDetailModal
          transaction={detailTx}
          accounts={state.accounts}
          categories={state.categories}
          allTransactions={state.transactions}
          onEdit={() => {
            setEditingTx(detailTx);
            setDetailTx(null);
          }}
          onDuplicate={() => openDuplicate(detailTx)}
          onRefund={() => openRefundFor(detailTx)}
          onDelete={() => {
            setDeleteError("");
            setDeletingTx(detailTx);
          }}
          onClose={() => setDetailTx(null)}
        />
      )}

      {showCsvModal && (
        <CsvImportModal
          open={showCsvModal}
          onClose={() => setShowCsvModal(false)}
          accounts={state.accounts.filter((a) => a.status !== "archived")}
          existingTransactions={state.transactions}
          onImported={async () => {
            await refreshTransactions();
          }}
        />
      )}

      {showCatModal && (
        <CategoryManagerModal
          categories={state.categories}
          transactions={state.transactions}
          onAdd={addCategory}
          onUpdate={updateCategory}
          onDelete={deleteCategory}
          onSeedStarters={seedStarterCategories}
          onClose={() => setShowCatModal(false)}
        />
      )}

      {deletingTx && (
        <ConfirmDialog
          eyebrow="DELETE TRANSACTION"
          title="Delete this entry?"
          message={`Removing this ${getTransactionTypeMeta(deletingTx.type).label.toLowerCase()} of ${formatCurrency(deletingTx.amount)} will immediately recalculate all affected account balances and totals.`}
          confirmLabel="Delete entry"
          danger
          busy={deleteBusy}
          error={deleteError}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingTx(null)}
        />
      )}
    </div>
  );
}
