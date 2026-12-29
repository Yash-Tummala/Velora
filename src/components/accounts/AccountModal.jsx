import { useState } from "react";
import Modal from "../ui/Modal";
import { ACCOUNT_TYPES, CATEGORY_COLORS } from "../../constants/categories";
import { SUGGESTED_ACCOUNTS } from "../../constants/transactions";
import { getTodayISO } from "../../utils/format";

export default function AccountModal({ account, defaultType = "savings", onSave, onClose }) {
  const isEditing = Boolean(account);
  const [form, setForm] = useState(() =>
    account
      ? {
          name: account.name || "",
          institution: account.institution || "",
          type: account.type || defaultType,
          openingBalance: String(account.openingBalance ?? 0),
          openingDate: account.openingDate || getTodayISO(),
          creditLimit: account.creditLimit ? String(account.creditLimit) : "",
          statementDay: account.statementDay ? String(account.statementDay) : "",
          dueDay: account.dueDay ? String(account.dueDay) : "",
          color: account.color || CATEGORY_COLORS[0],
          status: account.status || "active"
        }
      : {
          name: "",
          institution: "",
          type: defaultType,
          openingBalance: "",
          openingDate: getTodayISO(),
          creditLimit: "",
          statementDay: "",
          dueDay: "",
          color: CATEGORY_COLORS[0],
          status: "active"
        }
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const isCreditCard = form.type === "credit-card";

  function applySuggestion(preset) {
    setForm((prev) => ({
      ...prev,
      name: preset.name,
      institution: preset.institution,
      type: preset.type,
      color: preset.color
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const amount = form.openingBalance === "" ? 0 : Number(form.openingBalance);
    const limit = form.creditLimit === "" ? 0 : Number(form.creditLimit);
    const statementDay = form.statementDay === "" ? null : Number(form.statementDay);
    const dueDay = form.dueDay === "" ? null : Number(form.dueDay);

    if (!form.name.trim()) return setError("Enter an account name.");
    if (!Number.isFinite(amount) || amount < 0) return setError("Opening balance must be zero or greater.");
    if (isCreditCard && (!Number.isFinite(limit) || limit < 0)) {
      return setError("Credit limit must be zero or greater.");
    }
    if (isCreditCard && statementDay !== null && (!Number.isInteger(statementDay) || statementDay < 1 || statementDay > 31)) {
      return setError("Statement day must be between 1 and 31.");
    }
    if (isCreditCard && dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) {
      return setError("Due day must be between 1 and 31.");
    }
    if (!form.openingDate) return setError("Select an opening balance date.");

    setSaving(true);
    try {
      await onSave({
        ...(account || {}),
        name: form.name.trim(),
        institution: form.institution.trim() || "Other",
        type: form.type,
        openingBalance: amount,
        openingDate: form.openingDate,
        creditLimit: isCreditCard ? limit : 0,
        statementDay: isCreditCard ? statementDay : null,
        dueDay: isCreditCard ? dueDay : null,
        color: form.color,
        status: form.status,
        currency: account?.currency || "INR"
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this account.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={
        isEditing
          ? isCreditCard ? "EDIT CREDIT CARD" : "EDIT FINANCIAL ACCOUNT"
          : isCreditCard ? "NEW CREDIT CARD" : "NEW FINANCIAL ACCOUNT"
      }
      title={
        isEditing
          ? isCreditCard ? "Edit credit card" : "Edit account"
          : isCreditCard ? "Add credit card" : "Add account"
      }
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        {!isEditing && !isCreditCard && (
          <div className="suggestion-strip">
            <span className="suggestion-label">Quick fill (optional):</span>
            <div className="suggestion-chips">
              {SUGGESTED_ACCOUNTS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  className="suggestion-chip"
                  onClick={() => applySuggestion(preset)}
                >
                  <i style={{ background: preset.color }} />
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <label>
          Account name
          <input
            autoFocus
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={isCreditCard ? "e.g. Axis Magnus Credit Card" : "e.g. SBI Savings"}
          />
        </label>

        <label>
          Bank / institution
          <input
            value={form.institution}
            onChange={(e) => setForm({ ...form, institution: e.target.value })}
            placeholder="e.g. State Bank of India"
          />
        </label>

        <div className="form-row-2">
          <label>
            Account type
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {ACCOUNT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          {isEditing ? (
            <label>
              Status
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          ) : (
            <label>
              Accent color
              <div className="color-picker-row field-height">
                {CATEGORY_COLORS.slice(0, 6).map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    className={`color-swatch ${form.color === swatch ? "selected" : ""}`}
                    style={{ background: swatch }}
                    onClick={() => setForm({ ...form, color: swatch })}
                    aria-label={`Color ${swatch}`}
                  />
                ))}
              </div>
            </label>
          )}
        </div>

        {isEditing && (
          <label>
            Accent color
            <div className="color-picker-row">
              {CATEGORY_COLORS.slice(0, 8).map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className={`color-swatch ${form.color === swatch ? "selected" : ""}`}
                  style={{ background: swatch }}
                  onClick={() => setForm({ ...form, color: swatch })}
                  aria-label={`Color ${swatch}`}
                />
              ))}
            </div>
          </label>
        )}

        <div className="form-row-2">
          <label>
            {isCreditCard ? "Opening amount owed (₹)" : "Opening balance (₹)"}
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.openingBalance}
              onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
              placeholder="0.00"
            />
          </label>
          <label>
            Opening balance date
            <input
              type="date"
              value={form.openingDate}
              onChange={(e) => setForm({ ...form, openingDate: e.target.value })}
            />
          </label>
        </div>

        {isCreditCard && (
          <>
            <label>
              Credit limit (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.creditLimit}
                onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
                placeholder="e.g. 100000"
              />
            </label>
            <div className="form-row-2">
              <label>
                Statement day (1–31, optional)
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={form.statementDay}
                  onChange={(e) => setForm({ ...form, statementDay: e.target.value })}
                  placeholder="e.g. 15"
                />
              </label>
              <label>
                Payment due day (1–31, optional)
                <input
                  type="number"
                  min="1"
                  max="31"
                  value={form.dueDay}
                  onChange={(e) => setForm({ ...form, dueDay: e.target.value })}
                  placeholder="e.g. 5"
                />
              </label>
            </div>
          </>
        )}

        {isCreditCard && (
          <div className="form-hint">
            Credit cards are tracked as liabilities: purchases increase amount owed, and repayments reduce it without counting as a second expense.
          </div>
        )}

        {isEditing && !isCreditCard && (
          <div className="form-hint">
            Changing the opening balance recalculates this account's current balance automatically.
          </div>
        )}

        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : "Save account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
