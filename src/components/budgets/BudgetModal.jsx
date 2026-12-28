import { useMemo, useState } from "react";
import { format, parseISO, subMonths } from "date-fns";
import { Sparkles } from "lucide-react";
import Modal from "../ui/Modal";
import { computeBudgetProgress } from "../../utils/ledger";
import { formatCurrency, getCurrentMonthISO, getTodayISO } from "../../utils/format";

export default function BudgetModal({
  budget = null,
  defaultMonth = getCurrentMonthISO(),
  categories = [],
  budgets = [],
  transactions = [],
  onSave,
  onClose
}) {
  const isEditing = Boolean(budget);
  const [form, setForm] = useState(() =>
    budget
      ? {
          name: budget.name || "",
          periodType: budget.periodType || "monthly",
          month: budget.month || defaultMonth,
          startDate: budget.startDate || getTodayISO(),
          endDate: budget.endDate || getTodayISO(),
          categoryId: budget.categoryId || "",
          limitAmount: String(budget.limitAmount ?? ""),
          carryForward: budget.carryForward ? String(budget.carryForward) : "",
          notes: budget.notes || ""
        }
      : {
          name: "",
          periodType: "monthly",
          month: defaultMonth,
          startDate: getTodayISO(),
          endDate: getTodayISO(),
          categoryId: "",
          limitAmount: "",
          carryForward: "",
          notes: ""
        }
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const expenseCategories = useMemo(
    () =>
      categories
        .filter((c) => c.type === "expense" && (c.status !== "archived" || c.id === form.categoryId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories, form.categoryId]
  );

  // Find matching budget from previous month to offer one-click carry-forward
  const prevMonthCarry = useMemo(() => {
    if (form.periodType !== "monthly" || !form.month) return null;
    const prevKey = format(subMonths(parseISO(`${form.month}-01`), 1), "yyyy-MM");
    const prevBudget = budgets.find(
      (b) =>
        b.periodType === "monthly" &&
        b.month === prevKey &&
        (b.categoryId || "") === (form.categoryId || "") &&
        b.id !== budget?.id
    );
    if (!prevBudget) return null;
    const progress = computeBudgetProgress(prevBudget, transactions);
    return {
      month: prevKey,
      remaining: progress.remaining
    };
  }, [form.periodType, form.month, form.categoryId, budgets, transactions, budget]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const limit = Number(form.limitAmount);
    const carry = form.carryForward === "" ? 0 : Number(form.carryForward);

    if (!Number.isFinite(limit) || limit <= 0) {
      return setError("Enter a spending limit greater than zero.");
    }
    if (!Number.isFinite(carry)) {
      return setError("Carry-forward must be a valid number.");
    }
    if (form.periodType === "monthly" && !form.month) {
      return setError("Select a budget month.");
    }
    if (form.periodType === "custom") {
      if (!form.startDate || !form.endDate || form.startDate > form.endDate) {
        return setError("Select a valid start and end date range.");
      }
    }

    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        periodType: form.periodType,
        month: form.periodType === "monthly" ? form.month : null,
        startDate: form.periodType === "custom" ? form.startDate : null,
        endDate: form.periodType === "custom" ? form.endDate : null,
        categoryId: form.categoryId || null,
        limitAmount: limit,
        carryForward: carry,
        notes: form.notes.trim()
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this budget.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={isEditing ? "EDIT BUDGET" : "NEW BUDGET"}
      title={isEditing ? "Edit budget" : "Create budget"}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="segmented-control">
          <button
            type="button"
            className={form.periodType === "monthly" ? "active" : ""}
            onClick={() => setForm({ ...form, periodType: "monthly" })}
          >
            Monthly budget
          </button>
          <button
            type="button"
            className={form.periodType === "custom" ? "active" : ""}
            onClick={() => setForm({ ...form, periodType: "custom" })}
          >
            Custom period
          </button>
        </div>

        <label>
          Scope (category or overall)
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
          >
            <option value="">Overall spending (all expense categories)</option>
            {expenseCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </label>

        {form.periodType === "monthly" ? (
          <div className="form-row-2">
            <label>
              Month
              <input
                type="month"
                value={form.month}
                onChange={(e) => setForm({ ...form, month: e.target.value })}
              />
            </label>
            <label>
              Label (optional)
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Household cap"
              />
            </label>
          </div>
        ) : (
          <>
            <label>
              Budget name
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Goa Trip Budget"
              />
            </label>
            <div className="form-row-2">
              <label>
                Start date
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                />
              </label>
            </div>
          </>
        )}

        <div className="form-row-2">
          <label>
            Spending limit (₹)
            <input
              autoFocus
              type="number"
              min="1"
              step="0.01"
              value={form.limitAmount}
              onChange={(e) => setForm({ ...form, limitAmount: e.target.value })}
              placeholder="e.g. 10000"
            />
          </label>
          <label>
            Carry-forward (₹, optional)
            <input
              type="number"
              step="0.01"
              value={form.carryForward}
              onChange={(e) => setForm({ ...form, carryForward: e.target.value })}
              placeholder="0.00"
            />
          </label>
        </div>

        {prevMonthCarry && (
          <div className="form-hint info carry-hint">
            <span>
              Last month ({prevMonthCarry.month}) ended with{" "}
              <strong>{formatCurrency(prevMonthCarry.remaining)}</strong> remaining.
            </span>
            <button
              type="button"
              className="inline-link-button"
              onClick={() => setForm({ ...form, carryForward: String(prevMonthCarry.remaining) })}
            >
              <Sparkles size={12} /> Apply
            </button>
          </div>
        )}

        <div className="form-hint">
          Only valid expenses and credit card purchases (net of refunds) count toward budgets. Transfers and card repayments are excluded.
        </div>

        <label>
          Notes (optional)
          <textarea
            rows="2"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Any reminders or breakdown…"
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : "Save budget"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
