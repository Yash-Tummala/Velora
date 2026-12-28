import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { computeDebtMetrics } from "../../context/AppContext";
import { isLiabilityAccount } from "../../features/finance/types";
import { formatCurrency, formatDate, getTodayISO } from "../../utils/format";

export default function DebtRepaymentModal({
  debt,
  accounts = [],
  onRecordRepayment,
  onDeleteRepayment,
  onClose
}) {
  const isLending = debt.direction === "lending";
  const metrics = computeDebtMetrics(debt);
  const repayments = Array.isArray(debt.repayments) ? debt.repayments : [];
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const assetAccounts = useMemo(
    () => accounts.filter((a) => !isLiabilityAccount(a) && a.status === "active"),
    [accounts]
  );

  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [accountId, setAccountId] = useState(() => debt.accountId || assetAccounts[0]?.id || "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");

    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      return setError("Enter a repayment amount greater than zero.");
    }
    setBusy(true);
    try {
      await onRecordRepayment({
        amount: num,
        date,
        accountId: accountId || null,
        note: note.trim()
      });
      setAmount("");
      setNote("");
    } catch (e) {
      setError(e.message || "Could not record repayment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      eyebrow={isLending ? "LENDING REPAYMENTS" : "BORROWING REPAYMENTS"}
      title={debt.personName}
      onClose={onClose}
      size="lg"
    >
      <div className="repayment-summary-bar">
        <div>
          <span>Total due</span>
          <strong>{formatCurrency(metrics.totalDue)}</strong>
        </div>
        <div>
          <span>Repaid</span>
          <strong className="amount-income">{formatCurrency(metrics.repaid)}</strong>
        </div>
        <div>
          <span>Outstanding</span>
          <strong className={metrics.outstanding > 0 ? "amount-expense" : "amount-income"}>
            {formatCurrency(metrics.outstanding)}
          </strong>
        </div>
      </div>

      {metrics.outstanding > 0 ? (
        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-row-2">
            <div className="field-group">
              <span className="label-with-action">
                <label htmlFor="repay-amount">Repayment amount (₹)</label>
                <button
                  type="button"
                  className="inline-link-button"
                  onClick={() => setAmount(String(metrics.outstanding))}
                >
                  Settle full
                </button>
              </span>
              <input
                id="repay-amount"
                autoFocus
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={String(metrics.outstanding)}
              />
            </div>
            <label>
              Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>

          <div className="form-row-2">
            <label>
              {isLending ? "Receiving account" : "Paying account"}
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">No linked account entry</option>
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
                placeholder="e.g. UPI transfer, cash"
              />
            </label>
          </div>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-actions">
            <button className="primary-button" disabled={busy}>
              {busy ? "Recording…" : isLending ? "Record received" : "Record payment"}
            </button>
          </div>
        </form>
      ) : (
        <div className="alert success">
          <CheckCircle2 size={16} /> Fully settled — nothing outstanding!
        </div>
      )}

      <div className="contribution-history">
        <div className="eyebrow">REPAYMENT HISTORY ({repayments.length})</div>
        {repayments.length === 0 ? (
          <div className="category-empty">No repayments recorded yet.</div>
        ) : (
          <div className="category-list">
            {repayments.map((rep) => {
              const acc = rep.accountId ? accountMap.get(rep.accountId) : null;
              return (
                <div className="category-item" key={rep.id}>
                  <div className="category-info">
                    <div className={`tx-icon sm ${isLending ? "income" : "transfer"}`}>
                      {isLending ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                    </div>
                    <div>
                      <strong>{formatCurrency(rep.amount)}</strong>
                      <div className="category-usage">
                        {formatDate(rep.date)}
                        {acc ? ` · ${acc.name}` : ""}
                        {rep.note ? ` · ${rep.note}` : ""}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button tiny danger"
                    onClick={() => onDeleteRepayment(rep.id)}
                    aria-label="Remove repayment"
                    title="Undo repayment"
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
