import { useMemo, useState } from "react";
import { Landmark, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import Modal from "../components/ui/Modal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import {
  computeInvestmentSummary,
  createInvestmentRecord,
  getInvestmentTypeMeta,
  INVESTMENT_TYPES,
  loadInvestments,
  saveInvestments
} from "../services/investmentsService";
import { formatCurrency, formatSignedCurrency } from "../utils/format";

const EMPTY_FORM = {
  name: "",
  assetType: "mutual-fund",
  institution: "",
  investedAmount: "",
  currentValue: "",
  maturityDate: "",
  notes: ""
};

export default function Investments() {
  const { netWorthSnapshot } = useApp();
  const [investments, setInvestments] = useState(() => loadInvestments());
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [deleting, setDeleting] = useState(null);

  const summary = useMemo(() => computeInvestmentSummary(investments), [investments]);
  const liquidNetWorth = netWorthSnapshot?.netWorth ?? 0;
  const totalWealth = liquidNetWorth + summary.totalCurrent;

  function persist(next) {
    setInvestments(next);
    saveInvestments(next);
  }

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setShowModal(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      name: item.name || "",
      assetType: item.assetType || "mutual-fund",
      institution: item.institution || "",
      investedAmount: String(item.investedAmount ?? ""),
      currentValue: String(item.currentValue ?? ""),
      maturityDate: item.maturityDate || "",
      notes: item.notes || ""
    });
    setFormError("");
    setShowModal(true);
  }

  function handleSave(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      setFormError("Enter an investment name (e.g., SBI FD or Nifty 50 Index).");
      return;
    }
    const invested = Number(form.investedAmount);
    const current = Number(form.currentValue);
    if (!Number.isFinite(invested) || invested < 0 || !Number.isFinite(current) || current < 0) {
      setFormError("Enter valid non-negative invested and current values.");
      return;
    }

    const record = createInvestmentRecord({
      ...(editing || {}),
      name: form.name,
      assetType: form.assetType,
      institution: form.institution,
      investedAmount: invested,
      currentValue: current,
      maturityDate: form.maturityDate,
      notes: form.notes
    });

    if (editing) {
      persist(investments.map((i) => (i.id === editing.id ? record : i)));
    } else {
      persist([record, ...investments]);
    }
    setShowModal(false);
  }

  function handleConfirmDelete() {
    if (!deleting) return;
    persist(investments.filter((i) => i.id !== deleting.id));
    setDeleting(null);
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">LONG-TERM WEALTH</div>
          <h1>Investments</h1>
          <p>Optional read-only tracker for FDs, Mutual Funds, PPF/EPF, Gold &amp; ETFs. Stored locally without altering bank balances.</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="primary-button" onClick={openAdd}>
            <Plus size={16} /> Add investment
          </button>
        </div>
      </section>

      <div className="tx-summary-strip">
        <div>
          <span>Total invested</span>
          <strong>{formatCurrency(summary.totalInvested)}</strong>
        </div>
        <div>
          <span>Current value</span>
          <strong>{formatCurrency(summary.totalCurrent)}</strong>
        </div>
        <div>
          <span>Unrealized P&amp;L</span>
          <strong className={summary.gainLoss >= 0 ? "amount-income" : "amount-expense"}>
            {formatSignedCurrency(summary.gainLoss)} ({summary.gainLossPct >= 0 ? "+" : ""}{summary.gainLossPct}%)
          </strong>
        </div>
        <div>
          <span>Est. total wealth</span>
          <strong>{formatCurrency(totalWealth)}</strong>
        </div>
      </div>

      {summary.allocation.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">PORTFOLIO MIX</span>
              <h2>Allocation</h2>
            </div>
          </div>
          <div className="inv-alloc-bar" aria-label="Investment allocation bar">
            {summary.allocation.map((slice) => (
              <div
                key={slice.type}
                style={{ width: `${slice.sharePct}%`, background: slice.color }}
                title={`${slice.label}: ${formatCurrency(slice.value)} (${slice.sharePct.toFixed(1)}%)`}
              />
            ))}
          </div>
          <div className="inv-alloc-legend">
            {summary.allocation.map((slice) => (
              <span key={slice.type}>
                <i style={{ background: slice.color }} />
                {slice.label} · <strong>{slice.sharePct.toFixed(0)}%</strong> ({formatCurrency(slice.value)})
              </span>
            ))}
          </div>
        </section>
      )}

      {investments.length === 0 ? (
        <section className="panel large-empty">
          <div className="empty-icon">
            <Landmark size={26} />
          </div>
          <h2>No investments tracked yet</h2>
          <p>Log Fixed Deposits, Mutual Funds, PPF/EPF, or Gold holdings to view your complete wealth alongside bank balances.</p>
          <button type="button" className="primary-button" onClick={openAdd}>
            <Plus size={16} /> Add first investment
          </button>
        </section>
      ) : (
        <section className="account-grid">
          {investments.map((item) => {
            const meta = getInvestmentTypeMeta(item.assetType);
            const pnl = (Number(item.currentValue) || 0) - (Number(item.investedAmount) || 0);
            const pnlPct = item.investedAmount > 0 ? (pnl / item.investedAmount) * 100 : 0;
            return (
              <article className="panel inv-card" key={item.id}>
                <div className="inv-card-head">
                  <div>
                    <span className="inv-type-chip" style={{ color: meta.color, borderColor: `${meta.color}55` }}>
                      {meta.label}
                    </span>
                    <h3>{item.name}</h3>
                    {item.institution && <small className="muted">{item.institution}</small>}
                  </div>
                  <div className="inv-card-actions">
                    <button type="button" className="icon-button tiny" onClick={() => openEdit(item)} aria-label="Edit investment">
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="icon-button tiny" onClick={() => setDeleting(item)} aria-label="Delete investment">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="inv-card-value">{formatCurrency(item.currentValue)}</div>
                <div className="inv-card-foot">
                  <span>Invested {formatCurrency(item.investedAmount)}</span>
                  <strong className={pnl >= 0 ? "amount-income" : "amount-expense"}>
                    {formatSignedCurrency(pnl)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(1)}%)
                  </strong>
                </div>
                {item.maturityDate && (
                  <small className="muted">Maturity: {item.maturityDate}</small>
                )}
              </article>
            );
          })}
        </section>
      )}

      {showModal && (
        <Modal
          open={showModal}
          onClose={() => setShowModal(false)}
          title={editing ? "Edit investment" : "Add investment"}
          size="md"
        >
          <form className="modal-form" onSubmit={handleSave}>
            {formError && <div className="alert error">{formError}</div>}
            <label>
              Investment name
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., HDFC FD 2027, Parag Parikh Flexi Cap"
                required
              />
            </label>
            <div className="form-two-col">
              <label>
                Asset type
                <select
                  value={form.assetType}
                  onChange={(e) => setForm({ ...form, assetType: e.target.value })}
                >
                  {INVESTMENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Platform / Bank (optional)
                <input
                  value={form.institution}
                  onChange={(e) => setForm({ ...form, institution: e.target.value })}
                  placeholder="e.g., Groww, Zerodha, SBI"
                />
              </label>
            </div>
            <div className="form-two-col">
              <label>
                Invested amount (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.investedAmount}
                  onChange={(e) => setForm({ ...form, investedAmount: e.target.value })}
                  required
                />
              </label>
              <label>
                Current value (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.currentValue}
                  onChange={(e) => setForm({ ...form, currentValue: e.target.value })}
                  required
                />
              </label>
            </div>
            <label>
              Maturity date (optional)
              <input
                type="date"
                value={form.maturityDate}
                onChange={(e) => setForm({ ...form, maturityDate: e.target.value })}
              />
            </label>
            <label>
              Notes (optional)
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Interest rate, folio note, etc."
              />
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-button">
                {editing ? "Save changes" : "Add investment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          eyebrow="DELETE INVESTMENT"
          title="Remove this holding?"
          message={`Remove "${deleting.name}" from your optional Investments tracker? Bank account balances are unaffected.`}
          confirmLabel="Remove"
          danger
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
