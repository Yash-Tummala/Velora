import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { formatCurrency, formatDate, getTodayISO } from "../../utils/format";

export default function GoalContributionModal({
  goal,
  accounts = [],
  onAdd,
  onDeleteEntry,
  onClose
}) {
  const [type, setType] = useState("deposit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState("");
  const [accountId, setAccountId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const contributions = Array.isArray(goal.contributions) ? goal.contributions : [];
  const accountMap = new Map(accounts.map((a) => [a.id, a]));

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
      await onAdd({
        type,
        amount: num,
        date,
        note: note.trim(),
        accountId: accountId || null
      });
      setAmount("");
      setNote("");
    } catch (e) {
      setError(e.message || "Could not record entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal eyebrow="GOAL CONTRIBUTIONS" title={goal.name} onClose={onClose} size="lg">
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="segmented-control">
          <button
            type="button"
            className={type === "deposit" ? "active income" : ""}
            onClick={() => setType("deposit")}
          >
            Add contribution
          </button>
          <button
            type="button"
            className={type === "withdrawal" ? "active expense" : ""}
            onClick={() => setType("withdrawal")}
          >
            Withdraw earmark
          </button>
        </div>

        <div className="form-row-2">
          <label>
            Amount (₹)
            <input
              autoFocus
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

        <div className="form-row-2">
          <label>
            Reference account (optional)
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Not linked to an account</option>
              {accounts.filter((a) => a.type !== "credit-card").map((acc) => (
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
              placeholder="e.g. Monthly allocation"
            />
          </label>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-actions">
          <button className="primary-button" disabled={busy}>
            {busy ? "Saving…" : type === "deposit" ? "Record contribution" : "Record withdrawal"}
          </button>
        </div>
      </form>

      <div className="contribution-history">
        <div className="eyebrow">CONTRIBUTION HISTORY ({contributions.length})</div>
        {contributions.length === 0 ? (
          <div className="category-empty">No contributions recorded for this goal yet.</div>
        ) : (
          <div className="category-list">
            {contributions.map((entry) => {
              const isWithdrawal = entry.type === "withdrawal";
              const acc = entry.accountId ? accountMap.get(entry.accountId) : null;
              return (
                <div className="category-item" key={entry.id}>
                  <div className="category-info">
                    <div className={`tx-icon sm ${isWithdrawal ? "expense" : "income"}`}>
                      {isWithdrawal ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                    </div>
                    <div>
                      <strong className={isWithdrawal ? "amount-expense" : "amount-income"}>
                        {isWithdrawal ? "-" : "+"}{formatCurrency(entry.amount)}
                      </strong>
                      <div className="category-usage">
                        {formatDate(entry.date)}
                        {acc ? ` · ${acc.name}` : ""}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button tiny danger"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="Delete contribution"
                    title="Remove entry"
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
