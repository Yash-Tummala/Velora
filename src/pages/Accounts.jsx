import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  Wallet
} from "lucide-react";
import { useApp } from "../context/AppContext";
import AccountModal from "../components/accounts/AccountModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { isLiabilityAccount } from "../features/finance/types";
import { formatCurrency, formatSignedCurrency } from "../utils/format";
import { countTransactionsForAccount } from "../utils/ledger";

function AccountIcon({ type }) {
  if (type === "credit-card") return <CreditCard size={19} />;
  if (type === "cash") return <Banknote size={19} />;
  return <Landmark size={19} />;
}

export default function Accounts() {
  const {
    state,
    dbReady,
    dbError,
    accountBalances,
    portfolioTotals,
    netWorthSnapshot,
    addAccount,
    updateAccount,
    toggleArchiveAccount,
    deleteAccount
  } = useApp();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const visibleAccounts = useMemo(() => {
    const list = showArchived
      ? state.accounts
      : state.accounts.filter((a) => a.status === "active");
    return [...list].sort((a, b) => {
      if (a.status !== b.status) return a.status === "active" ? -1 : 1;
      const aCard = isLiabilityAccount(a);
      const bCard = isLiabilityAccount(b);
      if (aCard !== bCard) return aCard ? 1 : -1;
      return a.name.localeCompare(b.name);
    });
  }, [state.accounts, showArchived]);

  const linkedDeleteCount = deletingAccount
    ? countTransactionsForAccount(deletingAccount.id, state.transactions)
    : 0;

  async function handleConfirmDelete() {
    if (!deletingAccount) return;
    setDeleteError("");
    setDeleteBusy(true);
    try {
      await deleteAccount(deletingAccount.id);
      setDeletingAccount(null);
    } catch (e) {
      setDeleteError(e.message || "Could not delete account.");
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleToggleArchive(account) {
    setActionError("");
    try {
      await toggleArchiveAccount(account);
    } catch (e) {
      setActionError(e.message || "Could not update account status.");
    }
  }

  const liquidAssets = netWorthSnapshot?.liquidAssets ?? portfolioTotals.activeNetBalance;
  const heldForFriends = netWorthSnapshot?.heldForFriends ?? 0;
  const myMoney = netWorthSnapshot?.myLiquidSavings ?? liquidAssets;
  const cardLiabilities = netWorthSnapshot?.creditCardLiabilities ?? 0;

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">YOUR MONEY, ORGANIZED</div>
          <h1>Accounts</h1>
          <p>Manage bank accounts, cash wallets and credit cards with friends' money cleanly deducted.</p>
        </div>
        <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
          <Plus size={17} /> Add account
        </button>
      </section>

      {(dbError || actionError) && <div className="alert error">{dbError || actionError}</div>}

      <div className="tx-summary-strip">
        <div>
          <span>Active accounts</span>
          <strong>
            {portfolioTotals.activeCount}
            {portfolioTotals.archivedCount > 0 && (
              <small className="strip-sub"> / {portfolioTotals.totalCount}</small>
            )}
          </strong>
        </div>
        <div>
          <span>{heldForFriends > 0 ? "My money (excl. friends)" : "Liquid assets"}</span>
          <strong className="amount-income">{formatCurrency(myMoney)}</strong>
          {heldForFriends > 0 && (
            <small className="strip-sub">Bank {formatCurrency(liquidAssets)} − {formatCurrency(heldForFriends)}</small>
          )}
        </div>
        <div>
          <span>Card liabilities</span>
          <strong className={cardLiabilities > 0 ? "amount-expense" : ""}>
            {formatCurrency(cardLiabilities)}
          </strong>
        </div>
        <div>
          <span>{heldForFriends > 0 ? "Held for friends" : "Net account balance"}</span>
          <strong className={heldForFriends > 0 ? "amount-transfer" : portfolioTotals.activeNetBalance < 0 ? "amount-expense" : ""}>
            {formatCurrency(heldForFriends > 0 ? heldForFriends : portfolioTotals.activeNetBalance)}
          </strong>
        </div>
      </div>

      {portfolioTotals.archivedCount > 0 && (
        <div className="filter-inline-bar">
          <button
            type="button"
            className={`pill-toggle ${showArchived ? "active" : ""}`}
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived
              ? `Showing archived (${portfolioTotals.archivedCount})`
              : `Show archived accounts (${portfolioTotals.archivedCount})`}
          </button>
        </div>
      )}

      {state.accounts.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Wallet size={27} />
          </div>
          <h2>No accounts added</h2>
          <p>
            Start by adding a savings account, salary account, cash wallet or credit card. Suggested names are available in the form — nothing is created automatically.
          </p>
          <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
            <Plus size={17} /> Create your first account
          </button>
        </section>
      ) : visibleAccounts.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon muted">
            <Archive size={26} />
          </div>
          <h2>All accounts are archived</h2>
          <p>Restore an archived account or create a new active account to continue recording transactions.</p>
          <div className="inline-actions">
            <button className="secondary-button" onClick={() => setShowArchived(true)}>
              Show archived ({portfolioTotals.archivedCount})
            </button>
            <button className="primary-button" onClick={() => setShowAddModal(true)}>
              <Plus size={16} /> Add account
            </button>
          </div>
        </section>
      ) : (
        <section className="accounts-grid">
          {visibleAccounts.map((account) => {
            const summary = accountBalances.get(account.id) || {
              openingBalance: account.openingBalance,
              netChange: 0,
              currentBalance: account.openingBalance,
              amountOwed: isLiabilityAccount(account) ? account.openingBalance : 0,
              availableCredit: null,
              creditUtilization: null,
              transactionCount: 0
            };
            const isArchived = account.status === "archived";
            const isCard = isLiabilityAccount(account);
            const hasLimit = isCard && Number(account.creditLimit || 0) > 0;
            const utilPct = hasLimit ? Math.min(100, Math.max(0, summary.creditUtilization || 0)) : 0;
            const accentStyle = account.color
              ? { color: account.color, background: `${account.color}20` }
              : undefined;

            return (
              <article className={`account-card ${isArchived ? "archived" : ""}`} key={account.id}>
                <div className="account-card-top">
                  <div className="account-symbol" style={accentStyle}>
                    <AccountIcon type={account.type} />
                  </div>
                  <div className="account-card-controls">
                    <span className={`account-status ${isArchived ? "archived" : isCard ? "liability" : ""}`}>
                      {isArchived ? "archived" : isCard ? "liability" : "asset"}
                    </span>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => setEditingAccount(account)}
                      title="Edit account"
                      aria-label={`Edit ${account.name}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => handleToggleArchive(account)}
                      title={isArchived ? "Restore account" : "Archive account"}
                      aria-label={isArchived ? `Restore ${account.name}` : `Archive ${account.name}`}
                    >
                      {isArchived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => {
                        setDeleteError("");
                        setDeletingAccount(account);
                      }}
                      title="Delete account"
                      aria-label={`Delete ${account.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="account-card-name">{account.name}</div>
                <div className="account-institution">
                  {account.institution} · {account.type.replace("-", " ")}
                </div>

                {(() => {
                  const friendHeldHere = !isCard
                    ? (netWorthSnapshot?.heldByAccount?.get(account.id) || 0)
                    : 0;
                  const ownBalance = !isCard
                    ? Number((summary.currentBalance - friendHeldHere).toFixed(2))
                    : summary.amountOwed;
                  return (
                    <>
                      <div className="account-card-balance">
                        <span>
                          {isCard
                            ? "Amount owed"
                            : friendHeldHere > 0
                              ? "Your money (friends deducted)"
                              : "Current balance"}
                        </span>
                        <strong
                          className={
                            isCard
                              ? summary.amountOwed > 0
                                ? "amount-expense"
                                : "amount-income"
                              : ownBalance < 0
                                ? "amount-expense"
                                : ""
                          }
                        >
                          {formatCurrency(ownBalance)}
                        </strong>
                        {friendHeldHere > 0 && (
                          <small className="strip-sub">
                            Bank {formatCurrency(summary.currentBalance)} · Friends −{formatCurrency(friendHeldHere)}
                          </small>
                        )}
                      </div>
                    </>
                  );
                })()}

                {hasLimit && (
                  <div className="credit-limit-block">
                    <div className="credit-limit-meta">
                      <span>Limit {formatCurrency(account.creditLimit)}</span>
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

                <div className="account-card-bottom">
                  <span title="Opening balance + Net change from transactions = Bank balance">
                    Opening {formatCurrency(summary.openingBalance)}
                    {summary.transactionCount > 0 && (
                      <>
                        {" · Net "}
                        <em
                          className={
                            isCard
                              ? summary.netChange > 0
                                ? "delta-neg"
                                : summary.netChange < 0
                                  ? "delta-pos"
                                  : ""
                              : summary.netChange > 0
                                ? "delta-pos"
                                : summary.netChange < 0
                                  ? "delta-neg"
                                  : ""
                          }
                        >
                          {formatSignedCurrency(summary.netChange)}
                        </em>
                      </>
                    )}
                  </span>
                  <Link className="text-link compact" to={`/transactions?account=${encodeURIComponent(account.id)}`}>
                    Ledger <ArrowRight size={13} />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {showAddModal && (
        <AccountModal
          onSave={addAccount}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingAccount && (
        <AccountModal
          account={editingAccount}
          onSave={updateAccount}
          onClose={() => setEditingAccount(null)}
        />
      )}

      {deletingAccount && (
        <ConfirmDialog
          eyebrow={linkedDeleteCount > 0 ? "CANNOT DELETE ACCOUNT" : "DELETE ACCOUNT"}
          title={linkedDeleteCount > 0 ? `Keep "${deletingAccount.name}" safe` : `Delete "${deletingAccount.name}"?`}
          message={
            linkedDeleteCount > 0
              ? `This account is linked to ${linkedDeleteCount} transaction${linkedDeleteCount === 1 ? "" : "s"}. To protect your ledger balances, archive it instead or delete/reassign those transactions first.`
              : "This account has no transactions linked to it and will be permanently removed from this device."
          }
          confirmLabel={linkedDeleteCount > 0 ? "Archive instead" : "Delete account"}
          cancelLabel="Cancel"
          danger={linkedDeleteCount === 0}
          busy={deleteBusy}
          error={deleteError}
          onConfirm={
            linkedDeleteCount > 0
              ? async () => {
                  setDeleteBusy(true);
                  try {
                    if (deletingAccount.status !== "archived") {
                      await toggleArchiveAccount(deletingAccount);
                    }
                    setDeletingAccount(null);
                  } catch (e) {
                    setDeleteError(e.message || "Could not archive account.");
                  } finally {
                    setDeleteBusy(false);
                  }
                }
              : handleConfirmDelete
          }
          onCancel={() => setDeletingAccount(null)}
        />
      )}
    </div>
  );
}
