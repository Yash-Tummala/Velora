import { useState } from "react";
import { Check, Copy, ExternalLink, Smartphone } from "lucide-react";
import Modal from "../ui/Modal";
import { buildUpiDeepLink, isValidUpiId } from "../../utils/upi";
import { formatCurrency } from "../../utils/format";

export default function UpiPayModal({
  recipientName = "",
  defaultAmount = 0,
  defaultNote = "",
  defaultUpiId = "",
  onClose
}) {
  const [upiId, setUpiId] = useState(defaultUpiId);
  const [amount, setAmount] = useState(defaultAmount > 0 ? String(defaultAmount) : "");
  const [note, setNote] = useState(defaultNote || `Settlement to ${recipientName || "friend"}`);
  const [copied, setCopied] = useState(false);

  const valid = isValidUpiId(upiId);
  const link = valid
    ? buildUpiDeepLink({
        upiId,
        name: recipientName,
        amount: Number(amount) || 0,
        note
      })
    : "";

  async function handleCopy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors gracefully
    }
  }

  return (
    <Modal eyebrow="ZERO-FEE UPI SETTLEMENT" title={`Pay ${recipientName || "via UPI"}`} onClose={onClose}>
      <div className="modal-form">
        <div className="form-hint info">
          <Smartphone size={15} />
          <span>
            Opens your installed UPI app (Google Pay, PhonePe, Paytm, BHIM) with the amount pre-filled.
            Zero fees, and nothing is sent through Velora servers.
          </span>
        </div>

        <label>
          Recipient UPI ID
          <input
            autoFocus
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="e.g. rohan@ybl or name@okicici"
          />
        </label>

        <div className="form-row-2">
          <label>
            Amount (₹)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            Note (optional)
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Dinner split / repayment"
            />
          </label>
        </div>

        {upiId.trim() && !valid && (
          <div className="form-error">Enter a valid UPI ID (example: name@ybl or user@okhdfcbank).</div>
        )}

        {valid && (
          <div className="detail-hero" style={{ padding: "14px" }}>
            <span className="detail-type-badge income">Ready to pay</span>
            <div className="detail-amount">{formatCurrency(Number(amount) || 0)}</div>
            <span className="detail-date">to {upiId.trim()}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={!link}
            onClick={handleCopy}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied!" : "Copy link"}
          </button>
          {link ? (
            <a href={link} className="primary-button">
              <ExternalLink size={15} /> Open UPI app
            </a>
          ) : (
            <button type="button" className="primary-button" disabled>
              <ExternalLink size={15} /> Open UPI app
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
