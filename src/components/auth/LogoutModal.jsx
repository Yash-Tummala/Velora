import { useState } from "react";
import { Download, LogOut, ShieldAlert, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { clearAllStores } from "../../database/db";
import { createBackupPayload } from "../../services/backupService";
import {
  getSettings,
  setLastOwnerUserId,
  setLastSyncCursor
} from "../../services/storageService";
import { downloadBlob } from "../../utils/export";

/**
 * Shared-device-safe logout modal offering:
 * - Export JSON backup before leaving
 * - Keep local cache & log out (best for personal device)
 * - Clear local cache & log out (best for shared/public device)
 */
export default function LogoutModal({ open, onClose }) {
  const { state, refreshAll } = useApp();
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState("");
  const [error, setError] = useState("");

  function handleExportBackup() {
    setError("");
    const payload = createBackupPayload(state, getSettings());
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      JSON.stringify(payload, null, 2),
      `velora-local-backup-${stamp}.json`,
      "application/json;charset=utf-8"
    );
    setBackupMessage(`Backup exported (${payload.totalRecords} records).`);
  }

  async function handleKeepCacheLogout() {
    setError("");
    setBusy(true);
    try {
      await signOut();
      onClose();
    } catch (err) {
      setError(err.message || "Could not log out.");
    } finally {
      setBusy(false);
    }
  }

  async function handleClearCacheLogout() {
    setError("");
    setBusy(true);
    try {
      await clearAllStores();
      if (user?.id) {
        setLastSyncCursor(user.id, "");
      }
      setLastOwnerUserId("");
      await refreshAll();
      await signOut();
      onClose();
    } catch (err) {
      setError(err.message || "Could not clear local cache and log out.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Log out of Velora" size="md">
      <div className="logout-modal-body">
        <div className="logout-notice">
          <ShieldAlert size={18} />
          <div>
            <strong>What should happen to local data on this device?</strong>
            <p className="muted small">
              Signed in as <strong>{user?.email || "your account"}</strong>. Your synced records stay
              safe in the cloud, while this browser keeps an offline IndexedDB copy.
            </p>
          </div>
        </div>

        {backupMessage && <div className="form-banner success">{backupMessage}</div>}
        {error && <div className="form-banner error">{error}</div>}

        <div className="logout-modal-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={handleExportBackup}
            disabled={busy}
          >
            <Download size={15} />
            Export backup first
          </button>

          <div className="logout-choice-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={handleKeepCacheLogout}
              disabled={busy}
            >
              <LogOut size={15} />
              Keep cache &amp; log out
            </button>
            <button
              type="button"
              className="danger-btn"
              onClick={handleClearCacheLogout}
              disabled={busy}
            >
              <Trash2 size={15} />
              Clear cache &amp; log out
            </button>
          </div>

          <button type="button" className="ghost-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
