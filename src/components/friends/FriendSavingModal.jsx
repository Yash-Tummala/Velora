import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import Modal from "../ui/Modal";
import { isLiabilityAccount } from "../../features/finance/types";
import { getTodayISO } from "../../utils/format";

export default function FriendSavingModal({
  record = null,
  accounts = [],
  existingPeople = [],
  onSave,
  onClose
}) {
  const isEditing = Boolean(record);
  const assetAccounts = useMemo(
    () => accounts.filter((a) => !isLiabilityAccount(a) && (a.status === "active" || a.id === record?.accountId)),
    [accounts, record]
  );

  const [friendName, setFriendName] = useState(record?.friendName || "");
  const [accountId, setAccountId] = useState(() => record?.accountId || assetAccounts[0]?.id || "");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [alreadyInBalance, setAlreadyInBalance] = useState(true);
  const [notes, setNotes] = useState(record?.notes || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    if (!friendName.trim()) return setError("Enter your friend's name.");
    if (!accountId) return setError("Select the account holding this money.");

    if (!isEditing) {
      const amt = Number(amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return setError("Enter an amount greater than zero.");
      }
    }

    setSaving(true);
    try {
      await onSave(
        isEditing
          ? { friendName: friendName.trim(), accountId, notes: notes.trim() }
          : {
              friendName: friendName.trim(),
              accountId,
              amount: Number(amount),
              date,
              alreadyInBalance,
              notes: notes.trim()
            }
      );
      onClose();
    } catch (e) {
      setError(e.message || "Could not save this record.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      eyebrow={isEditing ? "EDIT FRIEND'S SAVING" : "CUSTODIAL SAVINGS"}
      title={isEditing ? `Edit ${record.friendName}` : "Add friend's saving"}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="form-hint info">
          <Info size={14} />
          <span>
            Money saved by friends with you is <strong>deducted from your displayed savings and Net Worth</strong> so you always see only your own money.
          </span>
        </div>

        <label>
          Friend's name
          <input
            autoFocus
            list="velora-friends-list"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            placeholder="e.g. Rohan"
          />
          {existingPeople.length > 0 && (
            <datalist id="velora-friends-list">
              {existingPeople.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
        </label>

        <label>
          Account holding this money
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Select account…</option>
            {assetAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
                {acc.status === "archived" ? " [Archived]" : ""}
              </option>
            ))}
          </select>
        </label>

        {!isEditing && (
          <>
            <div className="form-row-2">
              <label>
                Amount held for friend (₹)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 10000"
                />
              </label>
              <label>
                Date
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={alreadyInBalance}
                onChange={(e) => setAlreadyInBalance(e.target.checked)}
              />
              <span>
                <strong>Already included in my current account balance.</strong> Leave checked if this money is already part of your account's opening balance (so your displayed money drops by this amount without double-adding cash). Uncheck if your friend is making a new deposit today.
              </span>
            </label>
          </>
        )}

        <label>
          Notes (optional)
          <textarea
            rows="2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Keeping for trip, emergency backup…"
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : isEditing ? "Save changes" : "Save friend's saving"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
