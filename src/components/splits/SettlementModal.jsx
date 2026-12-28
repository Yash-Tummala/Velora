import { useMemo, useState } from "react";
import Modal from "../ui/Modal";
import { isLiabilityAccount } from "../../features/finance/types";
import { formatCurrency, getTodayISO } from "../../utils/format";

export default function SettlementModal({
  defaultPerson = "",
  defaultDirection = "received",
  defaultAmount = "",
  accounts = [],
  existingPeople = [],
  onSave,
  onClose
}) {
  const assetAccounts = useMemo(
    () => accounts.filter((a) => !isLiabilityAccount(a) && a.status === "active"),
    [accounts]
  );

  const [personName, setPersonName] = useState(defaultPerson);
  const [direction, setDirection] = useState(defaultDirection);
  const [amount, setAmount] = useState(defaultAmount ? String(defaultAmount) : "");
  const [date, setDate] = useState(getTodayISO());
  const [accountId, setAccountId] = useState(() => assetAccounts[0]?.id || "");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");

    const num = Number(amount);
    if (!personName.trim()) return setError("Enter the participant's name.");
    if (!Number.isFinite(num) || num <= 0) {
      return setError("Enter a settlement amount greater than zero.");
    }

    setSaving(true);
    try {
      await onSave({
        personName: personName.trim(),
        direction,
        amount: num,
        date,
        accountId: accountId || null,
        note: note.trim()
      });
      onClose();
    } catch (e) {
      setError(e.message || "Could not record settlement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal eyebrow="SETTLE BALANCE" title="Record settlement" onClose={onClose}>
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="segmented-control">
          <button
            type="button"
            className={direction === "received" ? "active income" : ""}
            onClick={() => setDirection("received")}
          >
            Received from person
          </button>
          <button
            type="button"
            className={direction === "paid" ? "active expense" : ""}
            onClick={() => setDirection("paid")}
          >
            Paid to person
          </button>
        </div>

        <label>
          Participant name
          <input
            autoFocus={!defaultPerson}
            list="velora-settlement-people"
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder="e.g. Rohan"
          />
          {existingPeople.length > 0 && (
            <datalist id="velora-settlement-people">
              {existingPeople.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
        </label>

        <div className="form-row-2">
          <label>
            Amount (₹)
            <input
              autoFocus={Boolean(defaultPerson)}
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <label>
          {direction === "received" ? "Receiving account (ledger sync)" : "Paying account (ledger sync)"}
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Track settlement only (no account entry)</option>
            {assetAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Note (optional)
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Settled via UPI"
          />
        </label>

        <div className="form-hint">
          {direction === "received"
            ? `Receiving ${amount ? formatCurrency(amount) : "a settlement"} clears the split balance as a settlement reimbursement (never reduces expenses twice).`
            : "Paying a friend back for your share records your expense cleanly when linked to an account."}
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving}>
            {saving ? "Saving…" : "Record settlement"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
