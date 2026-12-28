import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import Modal from "../ui/Modal";
import { RECURRING_FREQUENCIES } from "../../features/calendar/recurringEngine";
import { getTodayISO } from "../../utils/format";

export default function RecurringScheduleModal({
  schedule = null,
  accounts = [],
  categories = [],
  onSave,
  onClose
}) {
  const isEditing = Boolean(schedule);
  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status === "active" || a.id === schedule?.accountId),
    [accounts, schedule]
  );

  const [form, setForm] = useState(() =>
    schedule
      ? {
          title: schedule.title || "",
          type: schedule.type || "expense",
          amount: String(schedule.amount ?? ""),
          accountId: schedule.accountId || "",
          toAccountId: schedule.toAccountId || "",
          categoryId: schedule.categoryId || "",
          frequency: schedule.frequency || "monthly",
          intervalDays: schedule.intervalDays ? String(schedule.intervalDays) : "30",
          startDate: schedule.startDate || getTodayISO(),
          endDate: schedule.endDate || "",
          notes: schedule.notes || ""
        }
      : {
          title: "",
          type: "expense",
          amount: "",
          accountId: activeAccounts[0]?.id || "",
          toAccountId: activeAccounts[1]?.id || "",
          categoryId: "",
          frequency: "monthly",
          intervalDays: "30",
          startDate: getTodayISO(),
          endDate: "",
          notes: ""
        }
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const matchingCategories = useMemo(
    () =>
      categories
        .filter((c) => c.type === (form.type === "income" ? "income" : "expense") && c.status !== "archived")
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories, form.type]
  );

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const amount = Number(form.amount);
    if (!form.title.trim()) return setError("Enter a title for this schedule.");
    if (!Number.isFinite(amount) || amount <= 0) return setError("Enter an amount greater than zero.");
    if (!form.accountId) return setError("Select an account.");
    if (form.type === "transfer" && (!form.toAccountId || form.toAccountId === form.accountId)) {
      return setError("Select a different destination account for transfers.");
    }
    if (form.frequency === "custom" && (!Number.isFinite(Number(form.intervalDays)) || Number(form.intervalDays) < 1)) {
      return setError("Enter a custom interval of at least 1 day.");
    }
    if (form.endDate && form.endDate < form.startDate) {
      return setError("End date cannot be earlier than start date.");
    }

    setSaving(true);
    try {
      await onSave({
        title: form.title.trim(),
        type: form.type,
        amount,
        accountId: form.accountId,
        toAccountId: form.type === "transfer" ? form.toAccountId : null,
        categoryId: form.type === "transfer" ? null : (form.categoryId || null),
        frequency: form.frequency,
        intervalDays: form.frequency === "custom" ? Number(form.intervalDays) : null,
        startDate: form.startDate,
        endDate: form.endDate || null,
        notes: form.notes.trim()
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this schedule.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={isEditing ? "EDIT SCHEDULE" : "NEW RECURRING SCHEDULE"}
      title={isEditing ? "Edit recurring item" : "Add recurring schedule"}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="form-hint info">
          <Info size={14} />
          <span>
            Future occurrences appear on your calendar as reminders only — they never affect balances until you click <strong>Post due entry</strong>.
          </span>
        </div>

        <div className="segmented-control">
          <button
            type="button"
            className={form.type === "expense" ? "active expense" : ""}
            onClick={() => setForm({ ...form, type: "expense", categoryId: "" })}
          >
            Expense / Bill
          </button>
          <button
            type="button"
            className={form.type === "income" ? "active income" : ""}
            onClick={() => setForm({ ...form, type: "income", categoryId: "" })}
          >
            Income
          </button>
          <button
            type="button"
            className={form.type === "transfer" ? "active transfer" : ""}
            onClick={() => setForm({ ...form, type: "transfer", categoryId: "" })}
          >
            Transfer
          </button>
        </div>

        <label>
          Title
          <input
            autoFocus
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder={form.type === "income" ? "e.g. Monthly Salary" : "e.g. House Rent, Netflix"}
          />
        </label>

        <div className="form-row-2">
          <label>
            Amount (₹)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="0.00"
            />
          </label>
          <label>
            Frequency
            <select
              value={form.frequency}
              onChange={(e) => setForm({ ...form, frequency: e.target.value })}
            >
              {RECURRING_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {form.frequency === "custom" && (
          <label>
            Repeat every (days)
            <input
              type="number"
              min="1"
              step="1"
              value={form.intervalDays}
              onChange={(e) => setForm({ ...form, intervalDays: e.target.value })}
            />
          </label>
        )}

        <div className="form-row-2">
          <label>
            {form.type === "transfer" ? "From account" : "Account"}
            <select
              value={form.accountId}
              onChange={(e) => setForm({ ...form, accountId: e.target.value })}
            >
              <option value="">Select account…</option>
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </label>
          {form.type === "transfer" ? (
            <label>
              To account
              <select
                value={form.toAccountId}
                onChange={(e) => setForm({ ...form, toAccountId: e.target.value })}
              >
                <option value="">Select destination…</option>
                {activeAccounts
                  .filter((a) => a.id !== form.accountId)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label>
              Category (optional)
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Uncategorized</option>
                {matchingCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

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
            End date (optional)
            <input
              type="date"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </label>
        </div>

        <label>
          Notes (optional)
          <textarea
            rows="2"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Auto-debit note or reminder…"
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : "Save schedule"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
