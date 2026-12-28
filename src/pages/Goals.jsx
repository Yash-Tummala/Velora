import { useMemo, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  CheckCircle2,
  Pencil,
  Plus,
  Target,
  Trash2,
  Wallet
} from "lucide-react";
import { computeGoalSavedAmount, useApp } from "../context/AppContext";
import GoalModal from "../components/goals/GoalModal";
import GoalContributionModal from "../components/goals/GoalContributionModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { formatCurrency, formatDate } from "../utils/format";
import { fromMinorUnits, roundAmount, toMinorUnits } from "../utils/ledger";

export default function Goals() {
  const {
    state,
    dbReady,
    dbError,
    addGoal,
    updateGoal,
    addGoalContribution,
    deleteGoalContribution,
    deleteGoal
  } = useApp();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [managingGoalId, setManagingGoalId] = useState(null);
  const [deletingGoal, setDeletingGoal] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const enrichedGoals = useMemo(() => {
    const today = new Date();
    const priorityRank = { high: 0, medium: 1, low: 2 };

    return state.goals
      .map((goal) => {
        const saved = computeGoalSavedAmount(goal);
        const target = Number(goal.targetAmount || 0);
        const remaining = fromMinorUnits(Math.max(0, toMinorUnits(target) - toMinorUnits(saved)));
        const percent = target > 0 ? roundAmount(Math.min(100, (saved / target) * 100)) : 0;
        const completed = saved >= target && target > 0;

        let daysLeft = null;
        let monthlyNeeded = null;
        if (goal.targetDate && !completed) {
          const targetD = parseISO(goal.targetDate);
          if (!Number.isNaN(targetD.getTime())) {
            daysLeft = differenceInCalendarDays(targetD, today);
            if (daysLeft > 0) {
              const monthsLeft = Math.max(1, daysLeft / 30.4375);
              monthlyNeeded = roundAmount(remaining / monthsLeft);
            }
          }
        }

        return {
          ...goal,
          saved,
          remaining,
          percent,
          completed,
          daysLeft,
          monthlyNeeded
        };
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1);
      });
  }, [state.goals]);

  const managingGoal = useMemo(
    () => state.goals.find((g) => g.id === managingGoalId) || null,
    [state.goals, managingGoalId]
  );

  const totals = useMemo(() => {
    const targetMinor = enrichedGoals.reduce((s, g) => s + toMinorUnits(g.targetAmount), 0);
    const savedMinor = enrichedGoals.reduce((s, g) => s + toMinorUnits(g.saved), 0);
    const completedCount = enrichedGoals.filter((g) => g.completed).length;
    return {
      target: fromMinorUnits(targetMinor),
      saved: fromMinorUnits(savedMinor),
      remaining: fromMinorUnits(Math.max(0, targetMinor - savedMinor)),
      completedCount
    };
  }, [enrichedGoals]);

  async function handleConfirmDelete() {
    if (!deletingGoal) return;
    setDeleteBusy(true);
    try {
      await deleteGoal(deletingGoal.id);
      if (managingGoalId === deletingGoal.id) setManagingGoalId(null);
      setDeletingGoal(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">LONG-TERM TARGETS</div>
          <h1>Savings goals</h1>
          <p>Earmark savings targets and track contributions without double-counting your assets.</p>
        </div>
        <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
          <Plus size={17} /> Add goal
        </button>
      </section>

      {dbError && <div className="alert error">{dbError}</div>}

      <div className="tx-summary-strip">
        <div>
          <span>Active goals</span>
          <strong>{enrichedGoals.length - totals.completedCount}</strong>
        </div>
        <div>
          <span>Completed</span>
          <strong className="amount-income">{totals.completedCount}</strong>
        </div>
        <div>
          <span>Total earmarked</span>
          <strong className="amount-income">{formatCurrency(totals.saved)}</strong>
        </div>
        <div>
          <span>Remaining to target</span>
          <strong>{formatCurrency(totals.remaining)}</strong>
        </div>
      </div>

      {enrichedGoals.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Target size={26} />
          </div>
          <h2>No savings goals yet</h2>
          <p>Create targets for an emergency fund, laptop, travel, or vehicle. Contributions track earmarked progress without inflating your Net Worth.</p>
          <button className="primary-button" onClick={() => setShowAddModal(true)} disabled={!dbReady}>
            <Plus size={16} /> Create your first goal
          </button>
        </section>
      ) : (
        <section className="accounts-grid">
          {enrichedGoals.map((goal) => (
            <article className={`account-card budget-card ${goal.completed ? "goal-done" : ""}`} key={goal.id}>
              <div className="account-card-top">
                <div
                  className="account-symbol"
                  style={{ color: goal.color || "#9b82ff", background: `${goal.color || "#9b82ff"}20` }}
                >
                  {goal.completed ? <CheckCircle2 size={19} /> : <Target size={19} />}
                </div>
                <div className="account-card-controls">
                  <span className={`priority-pill ${goal.completed ? "done" : goal.priority}`}>
                    {goal.completed ? "Completed" : goal.priority}
                  </span>
                  <button
                    type="button"
                    className="icon-button tiny"
                    onClick={() => setEditingGoal(goal)}
                    aria-label={`Edit ${goal.name}`}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny danger"
                    onClick={() => setDeletingGoal(goal)}
                    aria-label={`Delete ${goal.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div className="account-card-name">{goal.name}</div>
              {goal.description && <div className="account-institution">{goal.description}</div>}

              <div className="budget-figures">
                <div>
                  <span>Saved</span>
                  <strong className="amount-income">{formatCurrency(goal.saved)}</strong>
                </div>
                <div className="align-right">
                  <span>Target</span>
                  <strong>{formatCurrency(goal.targetAmount)}</strong>
                </div>
              </div>

              <div className="progress-track lg">
                <div
                  className="progress-fill"
                  style={{
                    width: `${goal.percent}%`,
                    background: goal.completed ? "#4bd6a0" : (goal.color || undefined)
                  }}
                />
              </div>

              <div className="budget-meta-row">
                <span>
                  {goal.completed
                    ? "Target reached!"
                    : `${formatCurrency(goal.remaining)} remaining`}
                </span>
                <strong>{goal.percent.toFixed(0)}%</strong>
              </div>

              {goal.targetDate && !goal.completed && (
                <div className="budget-compare">
                  Target {formatDate(goal.targetDate)}
                  {goal.daysLeft !== null && goal.daysLeft >= 0 && ` · ${goal.daysLeft}d left`}
                  {goal.daysLeft !== null && goal.daysLeft < 0 && " · Past target date"}
                  {goal.monthlyNeeded !== null && ` · ~${formatCurrency(goal.monthlyNeeded)}/mo`}
                </div>
              )}

              <div className="account-card-bottom">
                <span>{(goal.contributions || []).length} entries</span>
                <button
                  type="button"
                  className="secondary-button sm"
                  onClick={() => setManagingGoalId(goal.id)}
                >
                  <Wallet size={13} /> Contributions
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {showAddModal && (
        <GoalModal onSave={addGoal} onClose={() => setShowAddModal(false)} />
      )}

      {editingGoal && (
        <GoalModal
          goal={editingGoal}
          onSave={(payload) => updateGoal(editingGoal, payload)}
          onClose={() => setEditingGoal(null)}
        />
      )}

      {managingGoal && (
        <GoalContributionModal
          goal={managingGoal}
          accounts={state.accounts}
          onAdd={(entry) => addGoalContribution(managingGoal, entry)}
          onDeleteEntry={(entryId) => deleteGoalContribution(managingGoal, entryId)}
          onClose={() => setManagingGoalId(null)}
        />
      )}

      {deletingGoal && (
        <ConfirmDialog
          eyebrow="DELETE GOAL"
          title={`Delete "${deletingGoal.name}"?`}
          message="Removing this savings goal deletes only the target and its earmark history. Your actual bank balances remain untouched."
          confirmLabel="Delete goal"
          danger
          busy={deleteBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingGoal(null)}
        />
      )}
    </div>
  );
}
