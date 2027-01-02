import { useState } from "react";
import { LogOut, Trash2 } from "lucide-react";
import Modal from "../ui/Modal";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { clearAllStores } from "../../database/db";
import { setLastOwnerUserId, setLastSyncCursor } from "../../services/storageService";

/**
 * Calm, jargon-free logout confirmation modal.
 */
export default function LogoutModal({ open, onClose }) {
  const { refreshAll } = useApp();
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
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

  async function handleClearAndLogout() {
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
      setError(err.message || "Could not remove local data and log out.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Log out?" size="sm">
      <div className="logout-simple-body">
        <p className="logout-simple-copy">
          Signed in as <strong>{user?.email || "your account"}</strong>. Your data stays safe and
          will be right here when you sign back in.
        </p>

        {error && <div className="form-error">{error}</div>}

        <div className="logout-simple-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={handleLogout}
            disabled={busy}
          >
            <LogOut size={15} />
            {busy ? "Logging out…" : "Log out"}
          </button>
        </div>

        <button
          type="button"
          className="logout-shared-link"
          onClick={handleClearAndLogout}
          disabled={busy}
        >
          <Trash2 size={13} />
          On a shared device? Remove data &amp; log out
        </button>
      </div>
    </Modal>
  );
}
