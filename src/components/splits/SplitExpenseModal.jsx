import { useMemo, useState } from "react";
import { AlertCircle, Info, Plus, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { calculateSplitShares } from "../../utils/ledger";
import { createId, formatCurrency, getTodayISO } from "../../utils/format";

const MODES = [
  { value: "equal", label: "Equal" },
  { value: "percentage", label: "Percentage" },
  { value: "exact", label: "Exact" },
  { value: "custom", label: "Custom" }
];

export default function SplitExpenseModal({
  accounts = [],
  categories = [],
  existingPeople = [],
  existingGroups = [],
  onSave,
  onClose
}) {
  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status === "active"),
    [accounts]
  );
  const expenseCategories = useMemo(
    () =>
      categories
        .filter((c) => c.type === "expense" && c.status !== "archived")
        .sort((a, b) => a.name.localeCompare(b.name)),
    [categories]
  );

  const [title, setTitle] = useState("");
  const [groupName, setGroupName] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [mode, setMode] = useState("equal");
  const [payerId, setPayerId] = useState("me");
  const [accountId, setAccountId] = useState(() => activeAccounts[0]?.id || "");
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [participants, setParticipants] = useState([
    { id: "me", name: "You", isCurrentUser: true, percentage: "50", amount: "" },
    { id: "p-1", name: "", isCurrentUser: false, percentage: "50", amount: "" }
  ]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const payerIsCurrentUser = payerId === "me";

  function addParticipant() {
    setParticipants((prev) => [
      ...prev,
      { id: createId(), name: "", isCurrentUser: false, percentage: "", amount: "" }
    ]);
  }

  function removeParticipant(id) {
    if (id === "me" || participants.length <= 2) return;
    setParticipants((prev) => prev.filter((p) => p.id !== id));
    if (payerId === id) setPayerId("me");
  }

  function updateParticipant(id, patch) {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  }

  const preview = useMemo(() => {
    const amountNum = Number(totalAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) return { data: null, error: "" };
    try {
      const result = calculateSplitShares(
        amountNum,
        mode,
        participants.map((p) => ({
          id: p.id,
          name: p.isCurrentUser ? "You" : (p.name.trim() || "Participant"),
          isCurrentUser: p.isCurrentUser,
          isPayer: p.id === payerId,
          percentage: Number(p.percentage || 0),
          amount: Number(p.amount || 0)
        }))
      );
      return { data: result, error: "" };
    } catch (e) {
      return { data: null, error: e.message };
    }
  }, [totalAmount, mode, participants, payerId]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!title.trim()) return setError("Enter a description for the shared expense.");
    const amountNum = Number(totalAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return setError("Enter a total amount greater than zero.");
    }
    const unnamed = participants.some((p) => !p.isCurrentUser && !p.name.trim());
    if (unnamed) return setError("Enter a name for every participant.");
    if (preview.error || !preview.data) {
      return setError(preview.error || "Check your split values.");
    }

    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        groupName: groupName.trim(),
        totalAmount: amountNum,
        mode,
        shares: preview.data.shares,
        userShare: preview.data.userShare,
        date,
        accountId: payerIsCurrentUser ? (accountId || null) : null,
        categoryId: categoryId || null,
        notes: notes.trim()
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this split expense.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal eyebrow="SHARED EXPENSE" title="Split an expense" onClose={onClose} size="lg">
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="form-hint info">
          <Info size={14} />
          <span>
            Only <strong>your actual share</strong> counts as an expense — others' shares are tracked separately so nothing is ever double-counted.
          </span>
        </div>

        <div className="form-row-2">
          <label>
            Description
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dinner, Cab, Groceries"
            />
          </label>
          <label>
            Group (optional)
            <input
              list="velora-groups-list"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Flatmates, Goa Trip"
            />
            {existingGroups.length > 0 && (
              <datalist id="velora-groups-list">
                {existingGroups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            )}
          </label>
        </div>

        <div className="form-row-2">
          <label>
            Total bill (₹)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <div className="form-row-2">
          <label>
            Who paid?
            <select value={payerId} onChange={(e) => setPayerId(e.target.value)}>
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isCurrentUser ? "You" : (p.name.trim() || "Participant")}
                </option>
              ))}
            </select>
          </label>
          {payerIsCurrentUser ? (
            <label>
              Paying account (ledger sync)
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Track split only (no ledger entry)</option>
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Category (optional)
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Uncategorized</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {payerIsCurrentUser && expenseCategories.length > 0 && (
          <label>
            Category (optional)
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Uncategorized</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="field-group">
          <span className="label-with-action">
            <label>Split method</label>
          </span>
          <div className="segmented-control">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                className={mode === m.value ? "active" : ""}
                onClick={() => setMode(m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="label-with-action">
            <label>Participants ({participants.length})</label>
            <button type="button" className="inline-link-button" onClick={addParticipant}>
              <Plus size={12} /> Add person
            </button>
          </span>
          {existingPeople.length > 0 && (
            <datalist id="velora-split-people">
              {existingPeople.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}

          <div className="participants-list">
            {participants.map((p) => {
              const shareRow = preview.data?.shares.find((s) => s.id === p.id);
              return (
                <div className="participant-row" key={p.id}>
                  <input
                    className="participant-name"
                    list="velora-split-people"
                    value={p.isCurrentUser ? "You" : p.name}
                    disabled={p.isCurrentUser}
                    placeholder={p.isCurrentUser ? "You" : "Friend's name"}
                    onChange={(e) => updateParticipant(p.id, { name: e.target.value })}
                  />
                  {mode === "percentage" && (
                    <input
                      className="participant-num"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      placeholder="%"
                      aria-label={`${p.isCurrentUser ? "You" : (p.name || "Participant")} percentage`}
                      value={p.percentage}
                      onChange={(e) => updateParticipant(p.id, { percentage: e.target.value })}
                    />
                  )}
                  {(mode === "exact" || mode === "custom") && (
                    <input
                      className="participant-num"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="₹"
                      aria-label={`${p.isCurrentUser ? "You" : (p.name || "Participant")} amount`}
                      value={p.amount}
                      onChange={(e) => updateParticipant(p.id, { amount: e.target.value })}
                    />
                  )}
                  <strong className="participant-share">
                    {shareRow ? formatCurrency(shareRow.shareAmount) : "—"}
                  </strong>
                  {!p.isCurrentUser && participants.length > 2 ? (
                    <button
                      type="button"
                      className="icon-button tiny danger"
                      onClick={() => removeParticipant(p.id)}
                      aria-label="Remove participant"
                    >
                      <Trash2 size={13} />
                    </button>
                  ) : (
                    <span className="participant-spacer" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {preview.error && (
          <div className="form-hint warn">
            <AlertCircle size={14} /> {preview.error}
          </div>
        )}

        {preview.data && (
          <div className="split-preview-strip">
            <div>
              <span>Your real share</span>
              <strong>{formatCurrency(preview.data.userShare)}</strong>
            </div>
            <div>
              <span>Others' total</span>
              <strong>{formatCurrency(preview.data.othersTotal)}</strong>
            </div>
            <div>
              <span>Net impact</span>
              <strong className={preview.data.userNetPosition > 0 ? "amount-income" : preview.data.userNetPosition < 0 ? "amount-expense" : ""}>
                {preview.data.userNetPosition > 0
                  ? `+${formatCurrency(preview.data.userNetPosition)} owed`
                  : preview.data.userNetPosition < 0
                    ? `-${formatCurrency(Math.abs(preview.data.userNetPosition))} owe`
                    : "Settled"}
              </strong>
            </div>
          </div>
        )}

        <label>
          Notes (optional)
          <textarea
            rows="2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Receipt details or context…"
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving || Boolean(preview.error)}>
            {saving ? "Saving…" : "Save split expense"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
