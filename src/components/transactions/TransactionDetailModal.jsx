import { Copy, Pencil, RotateCcw, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { formatPaymentMethodLabel, getTransactionTypeMeta } from "../../constants/transactions";
import { TRANSACTION_TYPES } from "../../features/finance/types";
import { formatCurrency, formatDate } from "../../utils/format";
import { fromMinorUnits, toMinorUnits } from "../../utils/ledger";

function formatTimestamp(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(d);
}

export default function TransactionDetailModal({
  transaction,
  accounts,
  categories,
  allTransactions,
  onEdit,
  onDuplicate,
  onRefund,
  onDelete,
  onClose
}) {
  const meta = getTransactionTypeMeta(transaction.type);
  const fromAcc = accounts.find((a) => a.id === transaction.accountId);
  const toAcc = accounts.find((a) => a.id === transaction.toAccountId);
  const category = transaction.categoryId
    ? categories.find((c) => c.id === transaction.categoryId)
    : null;

  const isExpenseLike =
    transaction.type === TRANSACTION_TYPES.EXPENSE ||
    transaction.type === TRANSACTION_TYPES.CREDIT_PURCHASE;

  const linkedOriginal = transaction.linkedTransactionId
    ? allTransactions.find((t) => t.id === transaction.linkedTransactionId)
    : null;

  const issuedRefunds = isExpenseLike
    ? allTransactions.filter(
        (t) => t.type === TRANSACTION_TYPES.REFUND && t.linkedTransactionId === transaction.id
      )
    : [];

  const refundedTotal = fromMinorUnits(
    issuedRefunds.reduce((sum, r) => sum + toMinorUnits(r.amount), 0)
  );
  const remainingRefundable = isExpenseLike
    ? fromMinorUnits(Math.max(0, toMinorUnits(transaction.amount) - toMinorUnits(refundedTotal)))
    : 0;

  return (
    <Modal eyebrow={meta.group.toUpperCase()} title={transaction.title || meta.label} onClose={onClose}>
      <div className="detail-hero">
        <span className={`detail-type-badge ${meta.tone}`}>{meta.label}</span>
        <div className="detail-amount">{formatCurrency(transaction.amount)}</div>
        <span className="detail-date">{formatDate(transaction.date)}</span>
      </div>

      <dl className="detail-grid">
        <div>
          <dt>{toAcc ? "From account" : "Account"}</dt>
          <dd>{fromAcc?.name || "Unknown account"}</dd>
        </div>
        {toAcc && (
          <div>
            <dt>To account</dt>
            <dd>{toAcc.name}</dd>
          </div>
        )}
        {category && (
          <div>
            <dt>Category</dt>
            <dd>
              <span className="category-pill">
                <i style={{ background: category.color || "#9b82ff" }} />
                {category.name}
                {transaction.subcategory ? ` / ${transaction.subcategory}` : ""}
              </span>
            </dd>
          </div>
        )}
        {!category && transaction.subcategory && (
          <div>
            <dt>Subcategory</dt>
            <dd>{transaction.subcategory}</dd>
          </div>
        )}
        {transaction.paymentMethod && (
          <div>
            <dt>Payment method</dt>
            <dd>{formatPaymentMethodLabel(transaction.paymentMethod, transaction.paymentDetail)}</dd>
          </div>
        )}
        {transaction.personName && (
          <div>
            <dt>Person</dt>
            <dd>{transaction.personName}</dd>
          </div>
        )}
        {transaction.type === TRANSACTION_TYPES.REIMBURSEMENT && (
          <div>
            <dt>Accounting treatment</dt>
            <dd>{transaction.isSettlement ? "Settles receivable" : "Reduces expense"}</dd>
          </div>
        )}
        {linkedOriginal && (
          <div className="full-span">
            <dt>Refund for</dt>
            <dd>
              {linkedOriginal.title || "Original expense"} ({formatCurrency(linkedOriginal.amount)} on{" "}
              {formatDate(linkedOriginal.date)})
            </dd>
          </div>
        )}
        {isExpenseLike && issuedRefunds.length > 0 && (
          <div className="full-span">
            <dt>Refunds linked ({issuedRefunds.length})</dt>
            <dd>
              {formatCurrency(refundedTotal)} refunded · {formatCurrency(remainingRefundable)} remaining
            </dd>
          </div>
        )}
        {Array.isArray(transaction.tags) && transaction.tags.length > 0 && (
          <div className="full-span">
            <dt>Tags</dt>
            <dd className="tag-row">
              {transaction.tags.map((tag) => (
                <span className="tag-chip" key={tag}>
                  #{tag}
                </span>
              ))}
            </dd>
          </div>
        )}
        {transaction.notes && (
          <div className="full-span">
            <dt>Notes</dt>
            <dd className="detail-notes">{transaction.notes}</dd>
          </div>
        )}
        <div>
          <dt>Created</dt>
          <dd className="mono-meta">{formatTimestamp(transaction.createdAt)}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd className="mono-meta">{formatTimestamp(transaction.updatedAt)}</dd>
        </div>
      </dl>

      <div className="detail-actions">
        <div className="inline-actions">
          <button type="button" className="secondary-button sm" onClick={onEdit}>
            <Pencil size={14} /> Edit
          </button>
          <button type="button" className="secondary-button sm" onClick={onDuplicate}>
            <Copy size={14} /> Duplicate
          </button>
          {isExpenseLike && remainingRefundable > 0 && (
            <button type="button" className="secondary-button sm" onClick={onRefund}>
              <RotateCcw size={14} /> Issue refund
            </button>
          )}
        </div>
        <button type="button" className="danger-button sm" onClick={onDelete}>
          <Trash2 size={14} /> Delete
        </button>
      </div>
    </Modal>
  );
}
