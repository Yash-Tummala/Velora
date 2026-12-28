import { useState } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import Modal from "../ui/Modal";

function formatExportTime(iso) {
  if (!iso) return "Unknown date";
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

export default function RestorePreviewModal({
  preview,
  onConfirm,
  onCancel,
  busy = false,
  error = ""
}) {
  const [mode, setMode] = useState("merge");
  const [confirmReplace, setConfirmReplace] = useState(false);

  const canProceed = mode === "merge" || confirmReplace;

  return (
    <Modal eyebrow="RESTORE BACKUP PREVIEW" title="Review JSON import" onClose={onCancel} size="lg">
      <div className="form-hint info">
        <ShieldCheck size={15} />
        <span>
          Backup exported <strong>{formatExportTime(preview.exportedAt)}</strong> · App v{preview.appVersion} · Schema v{preview.schemaVersion}
        </span>
      </div>

      <div className="repayment-summary-bar">
        <div>
          <span>Records in file</span>
          <strong>{preview.totalIncoming}</strong>
        </div>
        <div>
          <span>New records</span>
          <strong className="amount-income">{preview.totalNew}</strong>
        </div>
        <div>
          <span>Duplicates detected</span>
          <strong className={preview.totalDuplicates > 0 ? "amount-expense" : ""}>
            {preview.totalDuplicates}
          </strong>
        </div>
      </div>

      {preview.breakdown.length > 0 && (
        <div className="table-scroll compact-table">
          <table className="data-table">
            <thead>
              <tr>
                <th>Store</th>
                <th className="num">Existing</th>
                <th className="num">In backup</th>
                <th className="num">Duplicates</th>
                <th className="num">New</th>
              </tr>
            </thead>
            <tbody>
              {preview.breakdown.map((row) => (
                <tr key={row.key}>
                  <td><strong>{row.label}</strong></td>
                  <td className="num">{row.existing}</td>
                  <td className="num">{row.incoming}</td>
                  <td className={`num ${row.duplicates > 0 ? "amount-expense" : ""}`}>{row.duplicates}</td>
                  <td className="num amount-income">{row.newCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="field-group">
        <label>Import mode</label>
        <div className="segmented-control">
          <button
            type="button"
            className={mode === "merge" ? "active income" : ""}
            onClick={() => {
              setMode("merge");
              setConfirmReplace(false);
            }}
          >
            Merge (skip duplicates)
          </button>
          <button
            type="button"
            className={mode === "replace" ? "active expense" : ""}
            onClick={() => setMode("replace")}
          >
            Replace all data
          </button>
        </div>
      </div>

      {mode === "merge" ? (
        <div className="form-hint">
          Adds only the <strong>{preview.totalNew}</strong> new record{preview.totalNew === 1 ? "" : "s"}. Existing records with matching IDs are kept safely untouched.
        </div>
      ) : (
        <>
          <div className="form-hint warn">
            <AlertTriangle size={15} />
            <span>
              <strong>Warning:</strong> Replace mode permanently wipes all existing financial records in this browser before loading the backup file.
            </span>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={confirmReplace}
              onChange={(e) => setConfirmReplace(e.target.checked)}
            />
            <span>I understand this will replace all current Velora Local records on this device.</span>
          </label>
        </>
      )}

      {error && <div className="form-error">{error}</div>}

      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className={mode === "replace" ? "danger-button" : "primary-button"}
          onClick={() => onConfirm(mode)}
          disabled={busy || !canProceed}
        >
          {busy
            ? "Importing…"
            : mode === "replace"
              ? "Replace & restore"
              : "Merge backup"}
        </button>
      </div>
    </Modal>
  );
}
