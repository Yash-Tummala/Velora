import Modal from "./Modal";

export default function ConfirmDialog({
  eyebrow = "CONFIRM ACTION",
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  error = "",
  onConfirm,
  onCancel
}) {
  return (
    <Modal eyebrow={eyebrow} title={title} onClose={onCancel}>
      <p className="confirm-copy">{message}</p>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={danger ? "danger-button" : "primary-button"}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
