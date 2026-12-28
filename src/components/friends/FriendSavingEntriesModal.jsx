import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { formatCurrency, formatDate, getTodayISO } from "../../utils/format";
import { fromMinorUnits, toMinorUnits } from "../../utils/ledger";

function computeHeld(entries) {
  const minor = (entries || []).reduce((sum, e) => {
    const amt = toMinorUnits(e.amount);
    return e.type === "withdrawal" ? sum - amt : sum + amt;
  }, 0);
  return fromMinorUnits(Math.max(0, minor));
}

export default function FriendSavingEntriesModal({
  record,
  accountName,
  onAddEntry,
  onDeleteEntry,
  onClose
}) {
  const entries = Array.isArray(record.entries) ? record.entries : [];
  const currentHeld = computeHeld(entries);

  const [type, setType] = useState("deposit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState("");
  const [syncLedger, setSyncLedger] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      return setError("Enter an amount greater than zero.");
    }
    setBusy(true);
    try {
      await onAddEntry({ type, amount: num, date, note: note.trim(), syncLedger });
      setAmount("");
      setNote("");
    } catch (e) {
      setError(e.message || "Could not record entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal eyebrow={`HELD IN ${accountName || "ACCOUNT"}`} title={record.friendName} onClose={onClose} size="lg">
      <div className="repayment-summary-bar">
        <div>
          <span>Currently held</span>
          <strong className="amount-expense">{formatCurrency(currentHeld)}</strong>
        </div>
        <div>
          <span>Entries</span>
          <strong>{entries.length}</strong>
        </div>
        <div>
          <span>Status</span>
          <strong className={currentHeld > 0 ? "" : "amount-income"}>
            {currentHeld > 0 ? "Holding" : "Returned"}
          </strong>
        </div>
      </div>

      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="segmented-control">
          <button
            type="button"
            className={type === "deposit" ? "active income" : ""}
            onClick={() => setType("deposit")}
          >
            Friend gave more
          </button>
          <button
            type="button"
            className={type === "withdrawal" ? "active expense" : ""}
            onClick={() => setType("withdrawal")}
          >
            Return to friend
          </button>
        </div>

        <div className="form-row-2">
          <div className="field-group">
            <span className="label-with-action">
              <label htmlFor="fs-entry-amt">Amount (₹)</label>
              {type === "withdrawal" && currentHeld > 0 && (
                <button
                  type="button"
                  className="inline-link-button"
                  onClick={() => setAmount(String(currentHeld))}
                >
                  Return full
                </button>
              )}
            </span>
            <input
              id="fs-entry-amt"
              autoFocus
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </div>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <label>
          Note (optional)
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={type === "withdrawal" ? "e.g. Returned via UPI" : "e.g. Monthly saving"}
          />
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={syncLedger}
            onChange={(e) => setSyncLedger(e.target.checked)}
          />
          <span>
            Also update {accountName || "the account"} balance in ledger ({type === "withdrawal" ? "custodial withdrawal — NOT an expense" : "custodial deposit — NOT income"}).
          </span>
        </label>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button className="primary-button" disabled={busy || (type === "withdrawal" && currentHeld <= 0)}>
            {busy ? "Saving…" : type === "withdrawal" ? "Record return" : "Record deposit"}
          </button>
        </div>
      </form>

      <div className="contribution-history">
        <div className="eyebrow">HISTORY ({entries.length})</div>
        {entries.length === 0 ? (
          <div className="category-empty">No entries recorded yet.</div>
        ) : (
          <div className="category-list">
            {entries.map((entry) => {
              const isWithdraw = entry.type === "withdrawal";
              return (
                <div className="category-item" key={entry.id}>
                  <div className="category-info">
                    <div className={`tx-icon sm ${isWithdraw ? "transfer" : "debt"}`}>
                      {isWithdraw ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                    </div>
                    <div>
                      <strong>
                        {isWithdraw ? "Returned " : "Received "}
                        {formatCurrency(entry.amount)}
                      </strong>
                      <div className="category-usage">
                        {formatDate(entry.date)}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button tiny danger"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="Remove entry"
                    title="Undo entry"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
