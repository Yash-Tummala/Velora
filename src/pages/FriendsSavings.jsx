import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Search,
  Trash2,
  Wallet
} from "lucide-react";
import { useApp } from "../context/AppContext";
import FriendSavingModal from "../components/friends/FriendSavingModal";
import FriendSavingEntriesModal from "../components/friends/FriendSavingEntriesModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { formatCurrency } from "../utils/format";
import { fromMinorUnits, toMinorUnits } from "../utils/ledger";

function computeHeld(record) {
  const entries = Array.isArray(record.entries) ? record.entries : [];
  const minor = entries.reduce((sum, e) => {
    const amt = toMinorUnits(e.amount);
    return e.type === "withdrawal" ? sum - amt : sum + amt;
  }, 0);
  return fromMinorUnits(Math.max(0, minor));
}

export default function FriendsSavings() {
  const {
    state,
    dbReady,
    dbError,
    accountBalances,
    netWorthSnapshot,
    addFriendSaving,
    updateFriendSaving,
    addFriendSavingEntry,
    deleteFriendSavingEntry,
    deleteFriendSaving
  } = useApp();

  const [filterMode, setFilterMode] = useState("active");
  const [search, setSearch] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [managingId, setManagingId] = useState(null);
  const [deletingRecord, setDeletingRecord] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const enriched = useMemo(() => {
    return state.friendSavings
      .map((r) => ({ ...r, held: computeHeld(r) }))
      .sort((a, b) => b.held - a.held || a.friendName.localeCompare(b.friendName));
  }, [state.friendSavings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((r) => {
      if (filterMode === "active" && r.held <= 0) return false;
      if (q) {
        const accName = accountMap.get(r.accountId)?.name || "";
        const hay = `${r.friendName} ${accName} ${r.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, filterMode, search, accountMap]);

  const existingPeople = useMemo(() => {
    const set = new Set([
      ...state.friendSavings.map((f) => f.friendName),
      ...state.debts.map((d) => d.personName)
    ]);
    return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [state.friendSavings, state.debts]);

  const heldForFriends = netWorthSnapshot?.heldForFriends ?? 0;
  const bankBalance = netWorthSnapshot?.liquidAssets ?? 0;
  const myMoney = netWorthSnapshot?.myLiquidSavings ?? bankBalance;
  const activeCount = enriched.filter((r) => r.held > 0).length;

  // Per-account breakdown showing Bank Balance − Held for Friends = Your Money
  const affectedAccounts = useMemo(() => {
    const heldMap = netWorthSnapshot?.heldByAccount;
    if (!heldMap || heldMap.size === 0) return [];
    const list = [];
    for (const [accId, held] of heldMap.entries()) {
      const acc = accountMap.get(accId);
      if (!acc) continue;
      const bank = accountBalances.get(accId)?.currentBalance ?? acc.openingBalance;
      const own = fromMinorUnits(toMinorUnits(bank) - toMinorUnits(held));
      list.push({ id: accId, name: acc.name, bank, held, own });
    }
    return list;
  }, [netWorthSnapshot, accountMap, accountBalances]);

  const managingRecord = useMemo(
    () => state.friendSavings.find((r) => r.id === managingId) || null,
    [state.friendSavings, managingId]
  );

  async function handleConfirmDelete() {
    if (!deletingRecord) return;
    setDeleteBusy(true);
    try {
      await deleteFriendSaving(deletingRecord);
      if (managingId === deletingRecord.id) setManagingId(null);
      setDeletingRecord(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SEPARATE FRIENDS' MONEY</div>
          <h1>Friends' savings</h1>
          <p>Track money friends keep inside your accounts — automatically deducted so Velora shows only your money.</p>
        </div>
        <button
          className="primary-button"
          onClick={() => setShowAddModal(true)}
          disabled={!dbReady || state.accounts.length === 0}
        >
          <Plus size={17} /> Add friend's saving
        </button>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      <div className="tx-summary-strip">
        <div>
          <span>My actual money</span>
          <strong className={myMoney < 0 ? "amount-expense" : "amount-income"}>
            {formatCurrency(myMoney)}
          </strong>
        </div>
        <div>
          <span>Held for friends</span>
          <strong className={heldForFriends > 0 ? "amount-transfer" : ""}>
            {formatCurrency(heldForFriends)}
          </strong>
        </div>
        <div>
          <span>Total bank balance</span>
          <strong>{formatCurrency(bankBalance)}</strong>
        </div>
        <div>
          <span>Active friends</span>
          <strong>{activeCount}</strong>
        </div>
      </div>

      {affectedAccounts.length > 0 && (
        <section className="panel person-summary-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">ACCOUNT-WISE BREAKDOWN</span>
              <h2>Your money vs. friends' money</h2>
            </div>
            <Landmark size={18} className="muted-icon" />
          </div>
          <div className="person-chip-grid">
            {affectedAccounts.map((row) => (
              <div className="custody-account-card" key={row.id}>
                <strong>{row.name}</strong>
                <div className="custody-lines">
                  <span>Bank balance: <em>{formatCurrency(row.bank)}</em></span>
                  <span>Friends' money: <em className="amount-expense">−{formatCurrency(row.held)}</em></span>
                  <span className="custody-own">Your money: <em className="amount-income">{formatCurrency(row.own)}</em></span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {state.accounts.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Wallet size={26} />
          </div>
          <h2>Add an account first</h2>
          <p>Add the bank account or cash wallet that holds your friends' money first.</p>
          <Link to="/accounts" className="primary-button">
            <Plus size={16} /> Go to Accounts
          </Link>
        </section>
      ) : enriched.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <PiggyBank size={26} />
          </div>
          <h2>No friends' savings recorded</h2>
          <p>
            If a friend keeps money inside your bank account, record it here. It will automatically be deducted from your current savings, Accounts, Dashboard, and Net Worth.
          </p>
          <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
            <Plus size={16} /> Add first friend's saving
          </button>
        </section>
      ) : (
        <>
          <div className="toolbar-row-split">
            <div className="filter-pill-row">
              <button
                type="button"
                className={`pill-toggle ${filterMode === "active" ? "active" : ""}`}
                onClick={() => setFilterMode("active")}
              >
                Holding ({activeCount})
              </button>
              <button
                type="button"
                className={`pill-toggle ${filterMode === "all" ? "active" : ""}`}
                onClick={() => setFilterMode("all")}
              >
                All ({enriched.length})
              </button>
            </div>
            <div className="search-field compact-search">
              <Search size={15} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search friend or account…"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <section className="panel large-empty">
              <div className="empty-icon muted">
                <Search size={24} />
              </div>
              <h2>No matching records</h2>
              <button
                className="secondary-button"
                onClick={() => {
                  setFilterMode("all");
                  setSearch("");
                }}
              >
                Show all records
              </button>
            </section>
          ) : (
            <section className="accounts-grid">
              {filtered.map((rec) => {
                const acc = accountMap.get(rec.accountId);
                const isReturned = rec.held <= 0;
                return (
                  <article className={`account-card budget-card ${isReturned ? "goal-done" : ""}`} key={rec.id}>
                    <div className="account-card-top">
                      <div className="budget-title-group">
                        <div className={`tx-icon sm ${isReturned ? "income" : "debt"}`}>
                          {isReturned ? <CheckCircle2 size={16} /> : <PiggyBank size={16} />}
                        </div>
                        <div>
                          <div className="budget-card-title">{rec.friendName}</div>
                          <div className="budget-card-sub">
                            In {acc?.name || "Unknown account"}
                          </div>
                        </div>
                      </div>
                      <div className="account-card-controls">
                        <span className={`priority-pill ${isReturned ? "done" : "medium"}`}>
                          {isReturned ? "Returned" : "Holding"}
                        </span>
                        <button
                          type="button"
                          className="icon-button tiny"
                          onClick={() => setEditingRecord(rec)}
                          aria-label={`Edit ${rec.friendName}`}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-button tiny danger"
                          onClick={() => setDeletingRecord(rec)}
                          aria-label={`Delete ${rec.friendName}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="account-card-balance">
                      <span>Currently held for {rec.friendName}</span>
                      <strong className={isReturned ? "amount-income" : "amount-expense"}>
                        {formatCurrency(rec.held)}
                      </strong>
                    </div>

                    {rec.notes && <div className="budget-compare">{rec.notes}</div>}

                    <div className="account-card-bottom">
                      <span>{(rec.entries || []).length} entries</span>
                      <button
                        type="button"
                        className="secondary-button sm"
                        onClick={() => setManagingId(rec.id)}
                      >
                        {isReturned ? "View history" : "Add / Return"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {showAddModal && (
        <FriendSavingModal
          accounts={state.accounts}
          existingPeople={existingPeople}
          onSave={addFriendSaving}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingRecord && (
        <FriendSavingModal
          record={editingRecord}
          accounts={state.accounts}
          existingPeople={existingPeople}
          onSave={(patch) => updateFriendSaving(editingRecord, patch)}
          onClose={() => setEditingRecord(null)}
        />
      )}

      {managingRecord && (
        <FriendSavingEntriesModal
          record={managingRecord}
          accountName={accountMap.get(managingRecord.accountId)?.name}
          onAddEntry={(entry) => addFriendSavingEntry(managingRecord, entry)}
          onDeleteEntry={(entryId) => deleteFriendSavingEntry(managingRecord, entryId)}
          onClose={() => setManagingId(null)}
        />
      )}

      {deletingRecord && (
        <ConfirmDialog
          eyebrow="DELETE FRIEND'S SAVING"
          title={`Delete "${deletingRecord.friendName}" record?`}
          message="This removes the custodial saving record AND any linked deposit/return transactions atomically. Your own savings figure will recalculate immediately."
          confirmLabel="Delete"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingRecord(null)}
        />
      )}
    </div>
  );
}
