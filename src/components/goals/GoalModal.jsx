import { useState } from "react";
import Modal from "../ui/Modal";
import { CATEGORY_COLORS } from "../../constants/categories";

export default function GoalModal({ goal = null, onSave, onClose }) {
  const isEditing = Boolean(goal);
  const [form, setForm] = useState(() =>
    goal
      ? {
          name: goal.name || "",
          targetAmount: String(goal.targetAmount ?? ""),
          targetDate: goal.targetDate || "",
          priority: goal.priority || "medium",
          description: goal.description || "",
          color: goal.color || CATEGORY_COLORS[0],
          initialSaved: ""
        }
      : {
          name: "",
          targetAmount: "",
          targetDate: "",
          priority: "medium",
          description: "",
          color: CATEGORY_COLORS[0],
          initialSaved: ""
        }
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const target = Number(form.targetAmount);
    const initial = form.initialSaved === "" ? 0 : Number(form.initialSaved);

    if (!form.name.trim()) return setError("Enter a goal name.");
    if (!Number.isFinite(target) || target <= 0) {
      return setError("Target amount must be greater than zero.");
    }
    if (!isEditing && (!Number.isFinite(initial) || initial < 0)) {
      return setError("Initial saved amount must be zero or greater.");
    }

    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        targetAmount: target,
        targetDate: form.targetDate || null,
        priority: form.priority,
        description: form.description.trim(),
        color: form.color,
        initialSaved: initial
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this goal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={isEditing ? "EDIT SAVINGS GOAL" : "NEW SAVINGS GOAL"}
      title={isEditing ? "Edit goal" : "Create savings goal"}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <label>
          Goal name
          <input
            autoFocus
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Emergency fund, New laptop, Japan trip"
          />
        </label>

        <div className="form-row-2">
          <label>
            Target amount (₹)
            <input
              type="number"
              min="1"
              step="0.01"
              value={form.targetAmount}
              onChange={(e) => setForm({ ...form, targetAmount: e.target.value })}
              placeholder="e.g. 100000"
            />
          </label>
          <label>
            Target date (optional)
            <input
              type="date"
              value={form.targetDate}
              onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
            />
          </label>
        </div>

        <div className="form-row-2">
          <label>
            Priority
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
          </label>
          {!isEditing ? (
            <label>
              Already earmarked (₹, optional)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.initialSaved}
                onChange={(e) => setForm({ ...form, initialSaved: e.target.value })}
                placeholder="0.00"
              />
            </label>
          ) : (
            <div />
          )}
        </div>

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

        <label>
          Description (optional)
          <textarea
            rows="2"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Why this goal matters…"
          />
        </label>

        <div className="form-hint info">
          Savings goals earmark funds already in your accounts — they never double-count or inflate your Net Worth.
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : "Create goal"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
