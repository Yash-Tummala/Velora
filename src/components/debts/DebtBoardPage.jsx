import { useMemo, useState } from "react";
import { isBefore, parseISO, isValid } from "date-fns";
import {
  AlertTriangle,
  CheckCircle2,
  HandCoins,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users
} from "lucide-react";
import { computeDebtMetrics, useApp } from "../../context/AppContext";
import DebtModal from "./DebtModal";
import DebtRepaymentModal from "./DebtRepaymentModal";
import ConfirmDialog from "../ui/ConfirmDialog";
import { formatCurrency, formatDate, getTodayISO } from "../../utils/format";
import { fromMinorUnits, roundAmount, toMinorUnits } from "../../utils/ledger";

export default function DebtBoardPage({ direction = "lending" }) {
  const isLending = direction === "lending";
  const {
    state,
    dbReady,
    dbError,
    addDebt,
    updateDebt,
    recordDebtRepayment,
    deleteDebtRepayment,
    deleteDebt
  } = useApp();

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [repayingDebtId, setRepayingDebtId] = useState(null);
  const [deletingDebt, setDeletingDebt] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const todayISO = getTodayISO();
  const todayDate = useMemo(() => parseISO(todayISO), [todayISO]);

  const enrichedDebts = useMemo(() => {
    return state.debts
      .filter((d) => d.direction === direction)
      .map((debt) => {
        const metrics = computeDebtMetrics(debt);
        const isOverdue = Boolean(
          metrics.outstanding > 0 &&
            debt.expectedDate &&
            isValid(parseISO(debt.expectedDate)) &&
            isBefore(parseISO(debt.expectedDate), todayDate)
        );
        const progressPercent =
          metrics.totalDue > 0
            ? roundAmount(Math.min(100, (metrics.repaid / metrics.totalDue) * 100))
            : 0;
        return {
          ...debt,
          metrics,
          isOverdue,
          progressPercent
        };
      })
      .sort((a, b) => {
        if (a.metrics.status === "settled" && b.metrics.status !== "settled") return 1;
        if (b.metrics.status === "settled" && a.metrics.status !== "settled") return -1;
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        return (b.date || "").localeCompare(a.date || "");
      });
  }, [state.debts, direction, todayDate]);

  const existingPeople = useMemo(() => {
    const set = new Set(state.debts.map((d) => d.personName).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [state.debts]);

  const summary = useMemo(() => {
    let totalDueMinor = 0;
    let totalRepaidMinor = 0;
    let totalOutstandingMinor = 0;
    let overdueCount = 0;

    for (const d of enrichedDebts) {
      totalDueMinor += toMinorUnits(d.metrics.totalDue);
      totalRepaidMinor += toMinorUnits(d.metrics.repaid);
      totalOutstandingMinor += toMinorUnits(d.metrics.outstanding);
      if (d.isOverdue) overdueCount += 1;
    }

    return {
      totalDue: fromMinorUnits(totalDueMinor),
      totalRepaid: fromMinorUnits(totalRepaidMinor),
      totalOutstanding: fromMinorUnits(totalOutstandingMinor),
      overdueCount
    };
  }, [enrichedDebts]);

  const personBreakdown = useMemo(() => {
    const map = new Map();
    for (const d of enrichedDebts) {
      const key = d.personName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: d.personName, count: 0, outstandingMinor: 0, overdue: false });
      }
      const bucket = map.get(key);
      bucket.count += 1;
      bucket.outstandingMinor += toMinorUnits(d.metrics.outstanding);
      if (d.isOverdue) bucket.overdue = true;
    }
    return [...map.values()]
      .filter((p) => p.outstandingMinor > 0)
      .sort((a, b) => b.outstandingMinor - a.outstandingMinor)
      .map((p) => ({ ...p, outstanding: fromMinorUnits(p.outstandingMinor) }));
  }, [enrichedDebts]);

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedDebts.filter((d) => {
      if (statusFilter === "overdue" && !d.isOverdue) return false;
      if (statusFilter !== "all" && statusFilter !== "overdue" && d.metrics.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${d.personName} ${d.reason || ""} ${d.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedDebts, statusFilter, search]);

  const repayingDebt = useMemo(
    () => state.debts.find((d) => d.id === repayingDebtId) || null,
    [state.debts, repayingDebtId]
  );

  const standaloneCount = useMemo(
    () =>
      state.transactions.filter(
        (t) =>
          !t.debtId &&
          (t.type === direction || t.type === `${direction}-repayment`)
      ).length,
    [state.transactions, direction]
  );

  async function handleConfirmDelete() {
    if (!deletingDebt) return;
    setDeleteBusy(true);
    try {
      await deleteDebt(deletingDebt);
      if (repayingDebtId === deletingDebt.id) setRepayingDebtId(null);
      setDeletingDebt(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">{isLending ? "RECEIVABLES" : "LIABILITIES"}</div>
          <h1>{isLending ? "Lending" : "Borrowing"}</h1>
          <p>
            {isLending
              ? "Track money lent to others, partial repayments, overdue reminders & receivables."
              : "Track money borrowed, optional interest, partial repayments & due dates."}
          </p>
        </div>
        <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
          <Plus size={17} /> {isLending ? "Add lending" : "Add borrowing"}
        </button>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      {standaloneCount > 0 && enrichedDebts.length > 0 && (
        <div className="form-hint info">
          Note: {standaloneCount} standalone {direction} ledger transaction{standaloneCount === 1 ? "" : "s"} exist outside this board. Net Worth uses these structured records to prevent double-counting.
        </div>
      )}

      <div className="tx-summary-strip">
        <div>
          <span>{isLending ? "Total lent" : "Total due (incl. interest)"}</span>
          <strong>{formatCurrency(summary.totalDue)}</strong>
        </div>
        <div>
          <span>Total repaid</span>
          <strong className="amount-income">{formatCurrency(summary.totalRepaid)}</strong>
        </div>
        <div>
          <span>{isLending ? "Outstanding receivable" : "Outstanding payable"}</span>
          <strong className={summary.totalOutstanding > 0 ? (isLending ? "amount-income" : "amount-expense") : ""}>
            {formatCurrency(summary.totalOutstanding)}
          </strong>
        </div>
        <div>
          <span>Overdue records</span>
          <strong className={summary.overdueCount > 0 ? "amount-expense" : ""}>
            {summary.overdueCount}
          </strong>
        </div>
      </div>

      {personBreakdown.length > 0 && (
        <section className="panel person-summary-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">PERSON-WISE OUTSTANDING</span>
              <h2>{isLending ? "Who owes you" : "Who you owe"}</h2>
            </div>
            <Users size={18} className="muted-icon" />
          </div>
          <div className="person-chip-grid">
            {personBreakdown.map((person) => (
              <button
                key={person.name}
                type="button"
                className={`person-card-chip ${person.overdue ? "overdue" : ""}`}
                onClick={() => setSearch(person.name)}
              >
                <strong>{person.name}</strong>
                <span className={isLending ? "amount-income" : "amount-expense"}>
                  {formatCurrency(person.outstanding)}
                </span>
                <small>
                  {person.count} {person.count === 1 ? "record" : "records"}
                  {person.overdue ? " · Overdue" : ""}
                </small>
              </button>
            ))}
          </div>
        </section>
      )}

      {enrichedDebts.length > 0 && (
        <div className="toolbar-row-split">
          <div className="filter-pill-row">
            {["all", "pending", "partial", "overdue", "settled"].map((key) => (
              <button
                key={key}
                type="button"
                className={`pill-toggle ${statusFilter === key ? "active" : ""}`}
                onClick={() => setStatusFilter(key)}
              >
                {key[0].toUpperCase() + key.slice(1)}
              </button>
            ))}
          </div>
          <div className="search-field compact-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search person or reason…"
            />
          </div>
        </div>
      )}

      {enrichedDebts.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <HandCoins size={26} />
          </div>
          <h2>{isLending ? "No lending records yet" : "No borrowing records yet"}</h2>
          <p>
            {isLending
              ? "When you lend money, Velora records it as a receivable and syncs the cash movement atomically with your bank account."
              : "When you borrow money, Velora records it as a liability with optional interest tracking without inflating your income."}
          </p>
          <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
            <Plus size={16} /> {isLending ? "Record first lending" : "Record first borrowing"}
          </button>
        </section>
      ) : filteredDebts.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon muted">
            <Search size={24} />
          </div>
          <h2>No matching records</h2>
          <p>Try clearing your search or selecting a different status filter.</p>
          <button
            className="secondary-button"
            onClick={() => {
              setStatusFilter("all");
              setSearch("");
            }}
          >
            Clear filters
          </button>
        </section>
      ) : (
        <section className="accounts-grid">
          {filteredDebts.map((debt) => {
            const { metrics, isOverdue, progressPercent } = debt;
            const isSettled = metrics.status === "settled";
            return (
              <article
                className={`account-card budget-card ${isOverdue ? "overspent" : isSettled ? "goal-done" : ""}`}
                key={debt.id}
              >
                <div className="account-card-top">
                  <div className="budget-title-group">
                    <div className={`tx-icon sm ${isSettled ? "income" : isOverdue ? "expense" : "debt"}`}>
                      {isSettled ? <CheckCircle2 size={16} /> : isOverdue ? <AlertTriangle size={16} /> : <HandCoins size={16} />}
                    </div>
                    <div>
                      <div className="budget-card-title">{debt.personName}</div>
                      <div className="budget-card-sub">
                        {debt.reason || (isLending ? "Personal lending" : "Personal borrowing")}
                      </div>
                    </div>
                  </div>
                  <div className="account-card-controls">
                    <span className={`priority-pill ${isSettled ? "done" : isOverdue ? "high" : metrics.status === "partial" ? "medium" : "low"}`}>
                      {isOverdue && !isSettled ? "Overdue" : metrics.status}
                    </span>
                    <button
                      type="button"
                      className="icon-button tiny"
                      onClick={() => setEditingDebt(debt)}
                      aria-label={`Edit ${debt.personName}`}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => setDeletingDebt(debt)}
                      aria-label={`Delete ${debt.personName}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="budget-figures">
                  <div>
                    <span>Outstanding</span>
                    <strong className={isSettled ? "amount-income" : isLending ? "amount-income" : "amount-expense"}>
                      {formatCurrency(metrics.outstanding)}
                    </strong>
                  </div>
                  <div className="align-right">
                    <span>{isLending ? "Lent" : "Total due"}</span>
                    <strong>{formatCurrency(metrics.totalDue)}</strong>
                  </div>
                </div>

                <div className="progress-track lg">
                  <div
                    className={`progress-fill ${isOverdue ? "danger" : ""}`}
                    style={{
                      width: `${progressPercent}%`,
                      background: isSettled ? "#4bd6a0" : undefined
                    }}
                  />
                </div>

                <div className="budget-meta-row">
                  <span>
                    Repaid {formatCurrency(metrics.repaid)}
                    {metrics.interest > 0 && ` · incl. ${formatCurrency(metrics.interest)} interest`}
                  </span>
                  <strong>{progressPercent.toFixed(0)}%</strong>
                </div>

                <div className="budget-compare">
                  Date {formatDate(debt.date)}
                  {debt.expectedDate && ` · Due ${formatDate(debt.expectedDate)}`}
                </div>

                <div className="account-card-bottom">
                  <span>{(debt.repayments || []).length} repayments</span>
                  <button
                    type="button"
                    className="secondary-button sm"
                    onClick={() => setRepayingDebtId(debt.id)}
                  >
                    {isSettled ? "View history" : isLending ? "Record received" : "Repay / Settle"}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {showAddModal && (
        <DebtModal
          direction={direction}
          accounts={state.accounts}
          existingPeople={existingPeople}
          onSave={addDebt}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingDebt && (
        <DebtModal
          direction={direction}
          debt={editingDebt}
          accounts={state.accounts}
          existingPeople={existingPeople}
          onSave={(payload) => updateDebt(editingDebt, payload)}
          onClose={() => setEditingDebt(null)}
        />
      )}

      {repayingDebt && (
        <DebtRepaymentModal
          debt={repayingDebt}
          accounts={state.accounts}
          onRecordRepayment={(entry) => recordDebtRepayment(repayingDebt, entry)}
          onDeleteRepayment={(repId) => deleteDebtRepayment(repayingDebt, repId)}
          onClose={() => setRepayingDebtId(null)}
        />
      )}

      {deletingDebt && (
        <ConfirmDialog
          eyebrow="DELETE RECORD"
          title={`Delete "${deletingDebt.personName}" record?`}
          message="This removes the debt record AND its linked principal and repayment transactions atomically from your ledger so account balances stay clean."
          confirmLabel="Delete record"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingDebt(null)}
        />
      )}
    </div>
  );
}
