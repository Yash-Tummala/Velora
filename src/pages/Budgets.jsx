import { useMemo, useState } from "react";
import { addMonths, format, parseISO, subMonths } from "date-fns";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Pencil,
  Plus,
  Trash2
} from "lucide-react";
import { useApp } from "../context/AppContext";
import BudgetModal from "../components/budgets/BudgetModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { formatCurrency, formatDate, formatMonthLabel, getCurrentMonthISO } from "../utils/format";
import { computeBudgetProgress, fromMinorUnits, toMinorUnits } from "../utils/ledger";

export default function Budgets() {
  const {
    state,
    dbReady,
    dbError,
    addBudget,
    updateBudget,
    deleteBudget
  } = useApp();

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthISO());
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  const [deletingBudget, setDeletingBudget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const prevMonthKey = useMemo(
    () => format(subMonths(parseISO(`${selectedMonth}-01`), 1), "yyyy-MM"),
    [selectedMonth]
  );

  const monthlyBudgets = useMemo(
    () =>
      state.budgets
        .filter((b) => b.periodType === "monthly" && b.month === selectedMonth)
        .map((b) => {
          const progress = computeBudgetProgress(b, state.transactions);
          const prevProgress = computeBudgetProgress(
            { month: prevMonthKey, categoryId: b.categoryId, limitAmount: b.limitAmount },
            state.transactions
          );
          return { ...b, progress, prevSpent: prevProgress.spent };
        }),
    [state.budgets, state.transactions, selectedMonth, prevMonthKey]
  );

  const customBudgets = useMemo(
    () =>
      state.budgets
        .filter((b) => b.periodType === "custom")
        .map((b) => ({
          ...b,
          progress: computeBudgetProgress(b, state.transactions)
        }))
        .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || "")),
    [state.budgets, state.transactions]
  );

  const summary = useMemo(() => {
    // Prefer an explicit overall budget if one exists; otherwise sum category budgets
    const overall = monthlyBudgets.find((b) => !b.categoryId);
    if (overall) {
      return {
        limit: overall.progress.effectiveLimit,
        spent: overall.progress.spent,
        remaining: overall.progress.remaining,
        overspentCount: monthlyBudgets.filter((b) => b.progress.isOverspent).length
      };
    }
    const limitMinor = monthlyBudgets.reduce((s, b) => s + toMinorUnits(b.progress.effectiveLimit), 0);
    const spentMinor = monthlyBudgets.reduce((s, b) => s + toMinorUnits(b.progress.spent), 0);
    return {
      limit: fromMinorUnits(limitMinor),
      spent: fromMinorUnits(spentMinor),
      remaining: fromMinorUnits(limitMinor - spentMinor),
      overspentCount: monthlyBudgets.filter((b) => b.progress.isOverspent).length
    };
  }, [monthlyBudgets]);

  function stepMonth(delta) {
    const base = parseISO(`${selectedMonth}-01`);
    setSelectedMonth(format(delta > 0 ? addMonths(base, 1) : subMonths(base, 1), "yyyy-MM"));
  }

  async function handleConfirmDelete() {
    if (!deletingBudget) return;
    setDeleteBusy(true);
    try {
      await deleteBudget(deletingBudget.id);
      setDeletingBudget(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  function renderBudgetCard(budget, isCustom = false) {
    const cat = budget.categoryId ? categoryMap.get(budget.categoryId) : null;
    const title = budget.name || (cat ? cat.name : "Overall spending");
    const p = budget.progress;
    const barWidth = Math.min(100, Math.max(0, p.utilizationPercent));
    const toneClass = p.isOverspent ? "danger" : p.utilizationPercent >= 80 ? "warn" : "";

    const diffFromPrev =
      !isCustom && budget.prevSpent !== undefined
        ? fromMinorUnits(toMinorUnits(p.spent) - toMinorUnits(budget.prevSpent))
        : null;

    return (
      <article className={`account-card budget-card ${p.isOverspent ? "overspent" : ""}`} key={budget.id}>
        <div className="account-card-top">
          <div className="budget-title-group">
            {cat ? (
              <span className="category-dot lg" style={{ background: cat.color || "#9b82ff" }} />
            ) : (
              <span className="category-dot lg" style={{ background: "#54d5e8" }} />
            )}
            <div>
              <div className="budget-card-title">{title}</div>
              <div className="budget-card-sub">
                {isCustom
                  ? `${formatDate(budget.startDate)} → ${formatDate(budget.endDate)}`
                  : cat
                    ? "Category budget"
                    : "Overall monthly cap"}
              </div>
            </div>
          </div>
          <div className="account-card-controls">
            <button
              type="button"
              className="icon-button tiny"
              onClick={() => setEditingBudget(budget)}
              aria-label={`Edit ${title}`}
            >
              <Pencil size={13} />
            </button>
            <button
              type="button"
              className="icon-button tiny danger"
              onClick={() => setDeletingBudget(budget)}
              aria-label={`Delete ${title}`}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="budget-figures">
          <div>
            <span>Spent</span>
            <strong className={p.isOverspent ? "amount-expense" : ""}>{formatCurrency(p.spent)}</strong>
          </div>
          <div className="align-right">
            <span>{p.isOverspent ? "Overspent by" : "Remaining"}</span>
            <strong className={p.isOverspent ? "amount-expense" : "amount-income"}>
              {formatCurrency(p.isOverspent ? p.overspentBy : p.remaining)}
            </strong>
          </div>
        </div>

        <div className="progress-track lg">
          <div className={`progress-fill ${toneClass}`} style={{ width: `${barWidth}%` }} />
        </div>

        <div className="budget-meta-row">
          <span>
            Limit {formatCurrency(p.effectiveLimit)}
            {p.carryForward !== 0 && (
              <small> ({p.carryForward > 0 ? "+" : ""}{formatCurrency(p.carryForward)} carry)</small>
            )}
          </span>
          <strong className={p.isOverspent ? "amount-expense" : ""}>
            {p.utilizationPercent.toFixed(0)}%
          </strong>
        </div>

        {p.isOverspent && (
          <div className="form-hint warn">
            <AlertTriangle size={14} /> Exceeded budget by {formatCurrency(p.overspentBy)}.
          </div>
        )}

        {!isCustom && diffFromPrev !== null && (budget.prevSpent > 0 || p.spent > 0) && (
          <div className="budget-compare">
            Last month: {formatCurrency(budget.prevSpent)}
            {diffFromPrev !== 0 && (
              <span className={diffFromPrev > 0 ? "amount-expense" : "amount-income"}>
                {" "}({diffFromPrev > 0 ? `+${formatCurrency(diffFromPrev)}` : `-${formatCurrency(Math.abs(diffFromPrev))}`})
              </span>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SPENDING GUARDRAILS</div>
          <h1>Budgets</h1>
          <p>Monthly & custom-period spending limits with carry-forward and overspending warnings.</p>
        </div>
        <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
          <Plus size={17} /> Add budget
        </button>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      <div className="month-switcher-bar">
        <button type="button" className="icon-button tiny" onClick={() => stepMonth(-1)} aria-label="Previous month">
          <ChevronLeft size={16} />
        </button>
        <strong>{formatMonthLabel(selectedMonth)}</strong>
        <button type="button" className="icon-button tiny" onClick={() => stepMonth(1)} aria-label="Next month">
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="tx-summary-strip">
        <div>
          <span>Budgeted ({formatMonthLabel(selectedMonth)})</span>
          <strong>{formatCurrency(summary.limit)}</strong>
        </div>
        <div>
          <span>Actual spent</span>
          <strong className={summary.spent > summary.limit && summary.limit > 0 ? "amount-expense" : ""}>
            {formatCurrency(summary.spent)}
          </strong>
        </div>
        <div>
          <span>Remaining</span>
          <strong className={summary.remaining < 0 ? "amount-expense" : "amount-income"}>
            {formatCurrency(summary.remaining)}
          </strong>
        </div>
        <div>
          <span>Overspent alerts</span>
          <strong className={summary.overspentCount > 0 ? "amount-expense" : ""}>
            {summary.overspentCount}
          </strong>
        </div>
      </div>

      {monthlyBudgets.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <CreditCard size={26} />
          </div>
          <h2>No budgets for {formatMonthLabel(selectedMonth)}</h2>
          <p>Set an overall monthly spending cap or category-specific limits. Transfers and credit card repayments are automatically excluded.</p>
          <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
            <Plus size={16} /> Create first budget
          </button>
        </section>
      ) : (
        <section className="accounts-grid">
          {monthlyBudgets.map((b) => renderBudgetCard(b, false))}
        </section>
      )}

      {customBudgets.length > 0 && (
        <>
          <div className="section-subhead">
            <span className="eyebrow">CUSTOM PERIODS</span>
            <h2>Project & event budgets</h2>
          </div>
          <section className="accounts-grid">
            {customBudgets.map((b) => renderBudgetCard(b, true))}
          </section>
        </>
      )}

      {showAddModal && (
        <BudgetModal
          defaultMonth={selectedMonth}
          categories={state.categories}
          budgets={state.budgets}
          transactions={state.transactions}
          onSave={addBudget}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingBudget && (
        <BudgetModal
          budget={editingBudget}
          defaultMonth={selectedMonth}
          categories={state.categories}
          budgets={state.budgets}
          transactions={state.transactions}
          onSave={(payload) => updateBudget(editingBudget, payload)}
          onClose={() => setEditingBudget(null)}
        />
      )}

      {deletingBudget && (
        <ConfirmDialog
          eyebrow="DELETE BUDGET"
          title="Delete this budget?"
          message="Deleting this budget removes only the spending limit. Your transactions and account balances remain untouched."
          confirmLabel="Delete budget"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingBudget(null)}
        />
      )}
    </div>
  );
}
