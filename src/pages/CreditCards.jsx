import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2
} from "lucide-react";
import { useApp } from "../context/AppContext";
import AccountModal from "../components/accounts/AccountModal";
import TransactionModal from "../components/transactions/TransactionModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { isLiabilityAccount, TRANSACTION_TYPES } from "../features/finance/types";
import { getCardBillingCycle } from "../features/finance/creditCardCycle";
import {
  formatCurrency,
  formatDate,
  formatDateGroupLabel,
  formatSignedCurrency
} from "../utils/format";
import {
  countTransactionsForAccount,
  fromMinorUnits,
  sortTransactions,
  toMinorUnits
} from "../utils/ledger";

export default function CreditCards() {
  const {
    state,
    dbReady,
    dbError,
    accountBalances,
    addAccount,
    updateAccount,
    toggleArchiveAccount,
    deleteAccount,
    addTransaction,
    addCategory
  } = useApp();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCard, setEditingCard] = useState(null);
  const [deletingCard, setDeletingCard] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [txDraft, setTxDraft] = useState(null);
  const [txModalType, setTxModalType] = useState(TRANSACTION_TYPES.CREDIT_PURCHASE);
  const [showTxModal, setShowTxModal] = useState(false);

  const allCards = useMemo(
    () =>
      state.accounts
        .filter((a) => isLiabilityAccount(a))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.accounts]
  );

  const activeCards = useMemo(
    () => allCards.filter((c) => c.status === "active"),
    [allCards]
  );

  const archivedCount = allCards.length - activeCards.length;

  const visibleCards = useMemo(
    () => (showArchived ? allCards : activeCards),
    [allCards, activeCards, showArchived]
  );

  const cardIdSet = useMemo(() => new Set(allCards.map((c) => c.id)), [allCards]);

  const totals = useMemo(() => {
    let owedMinor = 0;
    let limitMinor = 0;
    for (const card of activeCards) {
      const bal = accountBalances.get(card.id);
      owedMinor += toMinorUnits(bal?.amountOwed ?? card.openingBalance ?? 0);
      limitMinor += toMinorUnits(card.creditLimit || 0);
    }
    const availableMinor = Math.max(0, limitMinor - owedMinor);
    const utilPct = limitMinor > 0 ? Math.round((Math.max(0, owedMinor) / limitMinor) * 100) : null;
    return {
      owed: fromMinorUnits(owedMinor),
      limit: fromMinorUnits(limitMinor),
      available: fromMinorUnits(availableMinor),
      utilPct
    };
  }, [activeCards, accountBalances]);

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const cardTransactions = useMemo(() => {
    const matching = state.transactions.filter(
      (tx) => cardIdSet.has(tx.accountId) || cardIdSet.has(tx.toAccountId)
    );
    return sortTransactions(matching, "date-desc").slice(0, 10);
  }, [state.transactions, cardIdSet]);

  const deleteUsageCount = deletingCard
    ? countTransactionsForAccount(deletingCard.id, state.transactions)
    : 0;

  function openPurchase(card) {
    setTxModalType(TRANSACTION_TYPES.CREDIT_PURCHASE);
    setTxDraft({
      type: TRANSACTION_TYPES.CREDIT_PURCHASE,
      accountId: card.id,
      paymentMethod: "credit-card",
      paymentDetail: card.name
    });
    setShowTxModal(true);
  }

  function openRepayment(card) {
    const firstAsset = state.accounts.find((a) => !isLiabilityAccount(a) && a.status === "active");
    const owed = accountBalances.get(card.id)?.amountOwed ?? card.openingBalance ?? 0;
    setTxModalType(TRANSACTION_TYPES.CREDIT_REPAYMENT);
    setTxDraft({
      type: TRANSACTION_TYPES.CREDIT_REPAYMENT,
      accountId: firstAsset?.id || "",
      toAccountId: card.id,
      amount: owed > 0 ? String(owed) : "",
      title: `${card.name} bill payment`,
      paymentMethod: "bank-transfer"
    });
    setShowTxModal(true);
  }

  async function handleDeleteConfirm() {
    if (!deletingCard) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await deleteAccount(deletingCard.id);
      setDeletingCard(null);
    } catch (e) {
      setDeleteError(e.message || "Could not delete this credit card.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">LIABILITIES & LIMITS</div>
          <h1>Credit cards</h1>
          <p>Track balances owed, credit limits, utilization, purchases, and bill repayments in one place.</p>
        </div>
        <button
          className="primary-button"
          onClick={() => setShowAddModal(true)}
          disabled={!dbReady}
        >
          <Plus size={17} /> Add credit card
        </button>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      <div className="tx-summary-strip">
        <div>
          <span>Total owed</span>
          <strong className={totals.owed > 0 ? "amount-expense" : "amount-income"}>
            {formatCurrency(totals.owed)}
          </strong>
        </div>
        <div>
          <span>Total credit limit</span>
          <strong>{formatCurrency(totals.limit)}</strong>
        </div>
        <div>
          <span>Available credit</span>
          <strong className="amount-income">
            {totals.limit > 0 ? formatCurrency(totals.available) : "—"}
          </strong>
        </div>
        <div>
          <span>Overall utilization</span>
          <strong
            className={
              totals.utilPct === null
                ? ""
                : totals.utilPct >= 90
                  ? "amount-expense"
                  : totals.utilPct >= 30
                    ? "delta-neg"
                    : "amount-income"
            }
          >
            {totals.utilPct !== null ? `${totals.utilPct}%` : "—"}
          </strong>
        </div>
      </div>

      {archivedCount > 0 && (
        <div className="filter-inline-bar">
          <button
            type="button"
            className={`pill-toggle ${showArchived ? "active" : ""}`}
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived
              ? "Hide archived cards"
              : `Show archived cards (${archivedCount})`}
          </button>
        </div>
      )}

      {allCards.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <CreditCard size={27} />
          </div>
          <h2>No credit cards added</h2>
          <p>
            Add your credit cards to track spending limits and monthly bills. Purchases increase
            your liability right away, and bill repayments reduce debt without double-counting as a
            second expense.
          </p>
          <button
            className="primary-button"
            onClick={() => setShowAddModal(true)}
            disabled={!dbReady}
          >
            <Plus size={17} /> Add your first credit card
          </button>
        </section>
      ) : (
        <section className="accounts-grid">
          {visibleCards.map((card) => {
            const summary = accountBalances.get(card.id) || {
              openingBalance: card.openingBalance,
              netChange: 0,
              amountOwed: card.openingBalance || 0,
              availableCredit: null,
              creditUtilization: null,
              transactionCount: 0
            };
            const isArchived = card.status === "archived";
            const hasLimit = Number(card.creditLimit || 0) > 0;
            const utilPct = hasLimit
              ? Math.min(100, Math.max(0, summary.creditUtilization || 0))
              : 0;
            const accentStyle = card.color
              ? { color: card.color, background: `${card.color}20` }
              : undefined;

            return (
              <article className={`account-card ${isArchived ? "archived" : ""}`} key={card.id}>
                <div className="account-card-top">
                  <div className="account-symbol" style={accentStyle}>
                    <CreditCard size={18} />
                  </div>
                  <div className="account-card-controls">
                    <span className={`account-status ${isArchived ? "archived" : "liability"}`}>
                      {isArchived ? "archived" : "liability"}
                    </span>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => setEditingCard(card)}
                      title="Edit credit card"
                      aria-label={`Edit ${card.name}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => toggleArchiveAccount(card)}
                      title={isArchived ? "Restore card" : "Archive card"}
                      aria-label={isArchived ? `Restore ${card.name}` : `Archive ${card.name}`}
                    >
                      {isArchived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => {
                        setDeleteError("");
                        setDeletingCard(card);
                      }}
                      title="Delete card"
                      aria-label={`Delete ${card.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="account-card-name">{card.name}</div>
                <div className="account-institution">{card.institution} · Credit card</div>

                {(() => {
                  const cycle = getCardBillingCycle(card);
                  if (!cycle.dueDate && !cycle.statementDate) return null;
                  const dueSoon = cycle.daysUntilDue !== null && cycle.daysUntilDue <= 7;
                  return (
                    <div className="inline-actions" style={{ marginTop: 10 }}>
                      {cycle.dueDate && (
                        <span className={`meta-chip ${dueSoon ? "amount-expense" : ""}`}>
                          Due {formatDate(cycle.dueDate)}
                          {cycle.daysUntilDue === 0
                            ? " · Today"
                            : cycle.daysUntilDue !== null
                              ? ` · in ${cycle.daysUntilDue}d`
                              : ""}
                        </span>
                      )}
                      {cycle.statementDate && (
                        <span className="meta-chip">Bill date {formatDate(cycle.statementDate)}</span>
                      )}
                    </div>
                  );
                })()}

                <div className="account-card-balance">
                  <span>Amount owed</span>
                  <strong className={summary.amountOwed > 0 ? "amount-expense" : "amount-income"}>
                    {formatCurrency(summary.amountOwed)}
                  </strong>
                </div>

                {hasLimit && (
                  <div className="credit-limit-block">
                    <div className="credit-limit-meta">
                      <span>Limit {formatCurrency(card.creditLimit)}</span>
                      <span className={summary.availableCredit < 0 ? "amount-expense" : ""}>
                        {summary.availableCredit < 0
                          ? `Over limit by ${formatCurrency(Math.abs(summary.availableCredit))}`
                          : `${formatCurrency(summary.availableCredit)} available`}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill ${utilPct >= 90 ? "danger" : utilPct >= 70 ? "warn" : ""}`}
                        style={{ width: `${utilPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {!isArchived && (
                  <div className="inline-actions" style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      className="secondary-button sm"
                      style={{ flex: 1 }}
                      onClick={() => openPurchase(card)}
                    >
                      <ShoppingBag size={13} /> Record purchase
                    </button>
                    <button
                      type="button"
                      className="primary-button sm"
                      style={{ flex: 1 }}
                      onClick={() => openRepayment(card)}
                    >
                      <ArrowLeftRight size={13} /> Pay bill
                    </button>
                  </div>
                )}

                <div className="account-card-bottom">
                  <span title="Opening balance owed + Net card activity = Current amount owed">
                    Opening {formatCurrency(summary.openingBalance)}
                    {summary.transactionCount > 0 && (
                      <>
                        {" · Net "}
                        <em
                          className={
                            summary.netChange > 0
                              ? "delta-neg"
                              : summary.netChange < 0
                                ? "delta-pos"
                                : ""
                          }
                        >
                          {formatSignedCurrency(summary.netChange)}
                        </em>
                      </>
                    )}
                  </span>
                  <Link
                    to={`/transactions?account=${encodeURIComponent(card.id)}`}
                    className="text-link compact"
                  >
                    Ledger <ArrowRight size={13} />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {allCards.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">CARD ACTIVITY</span>
              <h2>Recent credit card transactions</h2>
            </div>
            <Link to="/transactions?type=credit-purchase" className="text-link">
              View all <ArrowRight size={14} />
            </Link>
          </div>

          {cardTransactions.length === 0 ? (
            <div className="empty-state compact">
              <div className="empty-icon muted">
                <CreditCard size={22} />
              </div>
              <h3>No card transactions yet</h3>
              <p>Use Record purchase or Pay bill on any card above to get started.</p>
            </div>
          ) : (
            <div className="recent-tx-list">
              {cardTransactions.map((tx) => {
                const isRepay = tx.type === TRANSACTION_TYPES.CREDIT_REPAYMENT;
                const isRefund = tx.type === TRANSACTION_TYPES.REFUND;
                const fromAcc = accountMap.get(tx.accountId);
                const toAcc = accountMap.get(tx.toAccountId);
                const Icon = isRepay ? ArrowLeftRight : isRefund ? ArrowDownLeft : ArrowUpRight;
                return (
                  <div className="recent-tx-row" key={tx.id}>
                    <div className={`tx-icon sm ${isRefund ? "income" : isRepay ? "transfer" : "expense"}`}>
                      <Icon size={15} />
                    </div>
                    <div className="recent-tx-info">
                      <strong>{tx.title || tx.type.replace(/-/g, " ")}</strong>
                      <span>
                        {isRepay
                          ? `${fromAcc?.name || "Account"} → ${toAcc?.name || "Card"}`
                          : fromAcc?.name || "Card"}
                        {" · "}
                        {formatDateGroupLabel(tx.date)}
                      </span>
                    </div>
                    <strong className={`recent-tx-amount ${isRefund ? "amount-income" : isRepay ? "amount-transfer" : "amount-expense"}`}>
                      {isRefund
                        ? formatSignedCurrency(tx.amount)
                        : isRepay
                          ? formatCurrency(tx.amount)
                          : formatSignedCurrency(-tx.amount)}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {showAddModal && (
        <AccountModal
          defaultType="credit-card"
          onSave={addAccount}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingCard && (
        <AccountModal
          account={editingCard}
          defaultType="credit-card"
          onSave={(payload) => updateAccount(editingCard, payload)}
          onClose={() => setEditingCard(null)}
        />
      )}

      {showTxModal && (
        <TransactionModal
          initialDraft={txDraft}
          defaultType={txModalType}
          accounts={state.accounts}
          transactions={state.transactions}
          categories={state.categories}
          accountBalances={accountBalances}
          onSave={addTransaction}
          onQuickAddCategory={addCategory}
          onClose={() => {
            setShowTxModal(false);
            setTxDraft(null);
          }}
        />
      )}

      {deletingCard && (
        <ConfirmDialog
          title={`Delete ${deletingCard.name}?`}
          message={
            deleteError ||
            (deleteUsageCount > 0
              ? `This card is linked to ${deleteUsageCount} transaction${deleteUsageCount === 1 ? "" : "s"}. Archive it instead to keep your ledger accurate.`
              : "This permanently removes the credit card from your local ledger.")
          }
          confirmLabel="Delete card"
          danger
          busy={deleteBusy}
          confirmDisabled={deleteUsageCount > 0}
          onConfirm={handleDeleteConfirm}
          onCancel={() => {
            setDeletingCard(null);
            setDeleteError("");
          }}
        />
      )}
    </div>
  );
}
