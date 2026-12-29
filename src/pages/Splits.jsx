import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Users
} from "lucide-react";
import { useApp } from "../context/AppContext";
import SplitExpenseModal from "../components/splits/SplitExpenseModal";
import SettlementModal from "../components/splits/SettlementModal";
import UpiPayModal from "../components/common/UpiPayModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { computeSplitBalances } from "../features/splits/splitEngine";
import { formatCurrency, formatDate } from "../utils/format";

export default function Splits() {
  const {
    state,
    dbReady,
    dbError,
    addSplitExpense,
    deleteSplitExpense,
    addSettlement,
    deleteSettlement
  } = useApp();

  const [tab, setTab] = useState("expenses");
  const [groupFilter, setGroupFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [settlementSeed, setSettlementSeed] = useState(null);
  const [upiTarget, setUpiTarget] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const summary = useMemo(
    () => computeSplitBalances(state.splits, state.settlements),
    [state.splits, state.settlements]
  );

  const existingPeople = useMemo(() => {
    const names = new Set([
      ...summary.people.map((p) => p.name),
      ...state.debts.map((d) => d.personName)
    ]);
    return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [summary.people, state.debts]);

  const filteredSplits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.splits]
      .filter((s) => {
        if (groupFilter !== "all" && (s.groupName || "") !== groupFilter) return false;
        if (q) {
          const participants = (s.shares || []).map((p) => p.name).join(" ");
          const hay = `${s.title} ${s.groupName || ""} ${s.paidByName || ""} ${participants} ${s.notes || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [state.splits, groupFilter, search]);

  const filteredSettlements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.settlements]
      .filter((st) => {
        if (!q) return true;
        return `${st.personName} ${st.note || ""}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [state.settlements, search]);

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleteBusy(true);
    try {
      if (pendingDelete.kind === "split") {
        await deleteSplitExpense(pendingDelete.item);
      } else {
        await deleteSettlement(pendingDelete.item);
      }
      setPendingDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SHARED EXPENSES</div>
          <h1>Expense splitting</h1>
          <p>Split bills fairly, track who owes whom, and settle balances without double-counting.</p>
        </div>
        <div className="heading-actions">
          <button
            className="secondary-button"
            onClick={() => setSettlementSeed({ person: "", direction: "received", amount: "" })}
            disabled={!dbReady}
          >
            <CheckCircle2 size={15} /> <span>Settle up</span>
          </button>
          <button className="primary-button" onClick={() => setShowSplitModal(true)} disabled={!dbReady}>
            <Plus size={17} /> <span>Split expense</span>
          </button>
        </div>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      <div className="tx-summary-strip">
        <div>
          <span>Owed to you</span>
          <strong className={summary.totalOwedToYou > 0 ? "amount-income" : ""}>
            {formatCurrency(summary.totalOwedToYou)}
          </strong>
        </div>
        <div>
          <span>You owe</span>
          <strong className={summary.totalYouOwe > 0 ? "amount-expense" : ""}>
            {formatCurrency(summary.totalYouOwe)}
          </strong>
        </div>
        <div>
          <span>Net split position</span>
          <strong className={summary.netPosition > 0 ? "amount-income" : summary.netPosition < 0 ? "amount-expense" : ""}>
            {formatCurrency(summary.netPosition)}
          </strong>
        </div>
        <div>
          <span>Your real share total</span>
          <strong>{formatCurrency(summary.totalUserShare)}</strong>
        </div>
      </div>

      {summary.people.length > 0 && (
        <section className="panel person-summary-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">WHO OWES WHOM</span>
              <h2>Participant balances</h2>
            </div>
            <Users size={18} className="muted-icon" />
          </div>
          <div className="person-chip-grid">
            {summary.people.map((person) => (
              <div className="person-balance-card" key={person.name}>
                <div>
                  <strong>{person.name}</strong>
                  <span
                    className={
                      person.status === "owes-you"
                        ? "amount-income"
                        : person.status === "you-owe"
                          ? "amount-expense"
                          : "delta-flat"
                    }
                  >
                    {person.status === "owes-you"
                      ? `Owes you ${formatCurrency(person.netBalance)}`
                      : person.status === "you-owe"
                        ? `You owe ${formatCurrency(Math.abs(person.netBalance))}`
                        : "Settled"}
                  </span>
                </div>
                {person.status !== "settled" && (
                  <div className="inline-actions" style={{ gap: 6 }}>
                    {person.status === "you-owe" && (
                      <button
                        type="button"
                        className="primary-button sm"
                        onClick={() =>
                          setUpiTarget({
                            recipientName: person.name,
                            defaultAmount: Math.abs(person.netBalance),
                            defaultNote: `Split settlement to ${person.name}`
                          })
                        }
                      >
                        <Smartphone size={13} /> Pay via UPI
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary-button sm"
                      onClick={() =>
                        setSettlementSeed({
                          person: person.name,
                          direction: person.status === "owes-you" ? "received" : "paid",
                          amount: Math.abs(person.netBalance)
                        })
                      }
                    >
                      Settle
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="toolbar-row-split">
        <div className="segmented-control compact-seg">
          <button
            type="button"
            className={tab === "expenses" ? "active" : ""}
            onClick={() => setTab("expenses")}
          >
            Expenses ({state.splits.length})
          </button>
          <button
            type="button"
            className={tab === "settlements" ? "active" : ""}
            onClick={() => setTab("settlements")}
          >
            Settlements ({state.settlements.length})
          </button>
        </div>

        <div className="inline-actions">
          {tab === "expenses" && summary.groups.length > 0 && (
            <select
              className="group-select"
              aria-label="Filter by group"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
            >
              <option value="all">All groups</option>
              {summary.groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
          <div className="search-field compact-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search splits or people…"
            />
          </div>
        </div>
      </div>

      {tab === "expenses" ? (
        state.splits.length === 0 ? (
          <section className="panel large-empty">
            <div className="empty-icon">
              <Users size={26} />
            </div>
            <h2>No split expenses yet</h2>
            <p>Divide dinners, trips, or rent with equal, percentage, exact, or custom shares. Your real expense share stays accurate down to the paisa.</p>
            <button className="primary-button" onClick={() => setShowSplitModal(true)} disabled={!dbReady}>
              <Plus size={16} /> Split your first expense
            </button>
          </section>
        ) : filteredSplits.length === 0 ? (
          <section className="panel large-empty">
            <div className="empty-icon muted">
              <Search size={24} />
            </div>
            <h2>No matching split expenses</h2>
            <button
              className="secondary-button"
              onClick={() => {
                setGroupFilter("all");
                setSearch("");
              }}
            >
              Clear filters
            </button>
          </section>
        ) : (
          <section className="accounts-grid">
            {filteredSplits.map((split) => (
              <article className="account-card budget-card" key={split.id}>
                <div className="account-card-top">
                  <div className="budget-title-group">
                    <div className="tx-icon sm debt">
                      <Users size={16} />
                    </div>
                    <div>
                      <div className="budget-card-title">{split.title}</div>
                      <div className="budget-card-sub">
                        {formatDate(split.date)}
                        {split.groupName ? ` · ${split.groupName}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="account-card-controls">
                    <span className="meta-chip">{split.mode}</span>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => setPendingDelete({ kind: "split", item: split })}
                      aria-label={`Delete ${split.title}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="budget-figures">
                  <div>
                    <span>Total bill</span>
                    <strong>{formatCurrency(split.totalAmount)}</strong>
                  </div>
                  <div className="align-right">
                    <span>Your share</span>
                    <strong className="amount-expense">{formatCurrency(split.userShare)}</strong>
                  </div>
                </div>

                <div className="split-shares-mini">
                  {(split.shares || []).map((p) => (
                    <div className="split-share-line" key={p.id || p.name}>
                      <span>
                        {p.isCurrentUser ? "You" : p.name}
                        {p.isPayer && <em className="payer-badge">paid</em>}
                      </span>
                      <strong>{formatCurrency(p.shareAmount)}</strong>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </section>
        )
      ) : state.settlements.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon muted">
            <CheckCircle2 size={24} />
          </div>
          <h2>No settlements recorded yet</h2>
          <p>When a friend pays you back (or you pay them), click <strong>Settle up</strong> to clear the balance cleanly.</p>
          <button
            className="secondary-button"
            onClick={() => setSettlementSeed({ person: "", direction: "received", amount: "" })}
          >
            <CheckCircle2 size={15} /> Record settlement
          </button>
        </section>
      ) : (
        <section className="panel ledger-panel">
          <div className="tx-list">
            {filteredSettlements.map((st) => {
              const isReceived = st.direction === "received";
              return (
                <div className="tx-row" key={st.id}>
                  <div className={`tx-icon sm ${isReceived ? "income" : "expense"}`}>
                    {isReceived ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                  </div>
                  <div className="tx-main">
                    <div className="tx-title-line">
                      <strong>
                        {isReceived ? `Received from ${st.personName}` : `Paid to ${st.personName}`}
                      </strong>
                      <span className="category-pill">{isReceived ? "Settlement in" : "Settlement out"}</span>
                    </div>
                    <div className="tx-meta">
                      <span>{formatDate(st.date)}</span>
                      {st.note && <span>· {st.note}</span>}
                    </div>
                  </div>
                  <div className="tx-right">
                    <strong className={`tx-amount ${isReceived ? "amount-income" : "amount-expense"}`}>
                      {formatCurrency(st.amount)}
                    </strong>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => setPendingDelete({ kind: "settlement", item: st })}
                      aria-label="Delete settlement"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showSplitModal && (
        <SplitExpenseModal
          accounts={state.accounts}
          categories={state.categories}
          existingPeople={existingPeople}
          existingGroups={summary.groups}
          onSave={addSplitExpense}
          onClose={() => setShowSplitModal(false)}
        />
      )}

      {settlementSeed && (
        <SettlementModal
          defaultPerson={settlementSeed.person}
          defaultDirection={settlementSeed.direction}
          defaultAmount={settlementSeed.amount}
          accounts={state.accounts}
          existingPeople={existingPeople}
          onSave={addSettlement}
          onClose={() => setSettlementSeed(null)}
        />
      )}

      {upiTarget && (
        <UpiPayModal
          recipientName={upiTarget.recipientName}
          defaultAmount={upiTarget.defaultAmount}
          defaultNote={upiTarget.defaultNote}
          onClose={() => setUpiTarget(null)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          eyebrow={pendingDelete.kind === "split" ? "DELETE SPLIT EXPENSE" : "DELETE SETTLEMENT"}
          title="Remove this record?"
          message="This removes the split/settlement record AND its linked ledger transaction atomically so balances stay accurate."
          confirmLabel="Delete"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
