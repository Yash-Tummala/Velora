import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import Modal from "../ui/Modal";
import { isLiabilityAccount } from "../../features/finance/types";
import { getTodayISO } from "../../utils/format";

export default function DebtModal({
  direction = "lending",
  debt = null,
  accounts = [],
  existingPeople = [],
  onSave,
  onClose
}) {
  const isEditing = Boolean(debt);
  const isLending = direction === "lending";

  const assetAccounts = useMemo(
    () => accounts.filter((a) => !isLiabilityAccount(a) && (a.status === "active" || a.id === debt?.accountId)),
    [accounts, debt]
  );

  const [form, setForm] = useState(() =>
    debt
      ? {
          personName: debt.personName || "",
          principalAmount: String(debt.principalAmount ?? ""),
          interestAmount: debt.interestAmount ? String(debt.interestAmount) : "",
          date: debt.date || getTodayISO(),
          expectedDate: debt.expectedDate || "",
          accountId: debt.accountId || "",
          reason: debt.reason || "",
          notes: debt.notes || ""
        }
      : {
          personName: "",
          principalAmount: "",
          interestAmount: "",
          date: getTodayISO(),
          expectedDate: "",
          accountId: assetAccounts[0]?.id || "",
          reason: "",
          notes: ""
        }
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const principal = Number(form.principalAmount);
    const interest = isLending || form.interestAmount === "" ? 0 : Number(form.interestAmount);

    if (!form.personName.trim()) {
      return setError(isLending ? "Enter the borrower's name." : "Enter the lender's name.");
    }
    if (!Number.isFinite(principal) || principal <= 0) {
      return setError("Enter a principal amount greater than zero.");
    }
    if (!Number.isFinite(interest) || interest < 0) {
      return setError("Interest amount must be zero or greater.");
    }
    if (form.expectedDate && form.date && form.expectedDate < form.date) {
      return setError("Expected repayment date cannot be earlier than the record date.");
    }

    setSaving(true);
    try {
      await onSave({
        direction,
        personName: form.personName.trim(),
        principalAmount: principal,
        interestAmount: interest,
        date: form.date,
        expectedDate: form.expectedDate || null,
        accountId: form.accountId || null,
        reason: form.reason.trim(),
        notes: form.notes.trim()
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this record.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={isLending ? "LENDING RECORD" : "BORROWING RECORD"}
      title={isEditing ? `Edit ${isLending ? "lending" : "borrowing"}` : isLending ? "Record money lent" : "Record money borrowed"}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="form-hint info">
          <Info size={14} />
          <span>
            {isLending
              ? "Lending creates a receivable owed to you — it is NOT counted as an expense, keeping Net Worth neutral."
              : "Borrowing creates a liability you owe — it is NOT counted as income, keeping Net Worth neutral."}
          </span>
        </div>

        <label>
          {isLending ? "Person (borrower)" : "Lender name"}
          <input
            autoFocus
            list="velora-people-list"
            value={form.personName}
            onChange={(e) => setForm({ ...form, personName: e.target.value })}
            placeholder={isLending ? "e.g. Aarav Sharma" : "e.g. Priya Verma"}
          />
          {existingPeople.length > 0 && (
            <datalist id="velora-people-list">
              {existingPeople.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
        </label>

        <div className={isLending ? "" : "form-row-2"}>
          <label>
            {isLending ? "Amount lent (₹)" : "Principal borrowed (₹)"}
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.principalAmount}
              onChange={(e) => setForm({ ...form, principalAmount: e.target.value })}
              placeholder="0.00"
            />
          </label>
          {!isLending && (
            <label>
              Interest (₹, optional)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.interestAmount}
                onChange={(e) => setForm({ ...form, interestAmount: e.target.value })}
                placeholder="0.00"
              />
            </label>
          )}
        </div>

        <div className="form-row-2">
          <label>
            {isLending ? "Date lent" : "Date borrowed"}
            <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <label>
            Expected repayment date
            <input
              type="date"
              value={form.expectedDate}
              onChange={(e) => setForm({ ...form, expectedDate: e.target.value })}
            />
          </label>
        </div>

        <label>
          {isLending ? "Source account (deducts cash atomically)" : "Receiving account (adds cash atomically)"}
          <select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
            <option value="">Track receivable/payable only (no account entry)</option>
            {assetAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
                {acc.status === "archived" ? " [Archived]" : ""}
              </option>
            ))}
          </select>
        </label>

        <label>
          Reason (optional)
          <input
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder={isLending ? "e.g. Travel booking advance" : "e.g. Emergency medical help"}
          />
        </label>

        <label>
          Notes (optional)
          <textarea
            rows="2"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Terms, reminders, or reference…"
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : isLending ? "Save lending" : "Save borrowing"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
