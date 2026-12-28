import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Crown,
  Database,
  Download,
  HardDrive,
  LogOut,
  Moon,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Wifi,
  WifiOff
} from "lucide-react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useSubscription } from "../context/SubscriptionContext";
import RestorePreviewModal from "../components/settings/RestorePreviewModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { clearAllStores, importBackupAtomic } from "../database/db";
import { DB_VERSION } from "../database/schema";
import { computeMonthlySeries } from "../features/finance/analytics";
import {
  APP_VERSION,
  BACKUP_STORE_KEYS,
  buildMergePayload,
  createBackupPayload,
  estimateStorageUsage,
  formatBytes,
  parseAndValidateBackup,
  STORE_LABELS
} from "../services/backupService";
import { getSettings, saveSettings } from "../services/storageService";
import {
  downloadBlob,
  exportAccountsToCSV,
  exportMonthlyReportToCSV,
  exportTransactionsToCSV
} from "../utils/export";

export default function Settings() {
  const { state, accountBalances, refreshAll } = useApp();
  const {
    user,
    isAuthenticated,
    isSupabaseConfigured,
    syncStatus,
    syncError,
    lastSyncedAt,
    syncNow,
    pushToCloud,
    pullFromCloud,
    signOut,
    leaveLocalMode
  } = useAuth();
  const { isPro, isOwnerBypass } = useSubscription();

  const [prefs, setPrefs] = useState(() => getSettings());
  const [storageInfo, setStorageInfo] = useState(null);
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [installPrompt, setInstallPrompt] = useState(null);

  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);

  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    estimateStorageUsage().then(setStorageInfo);
  }, [state.accounts.length, state.transactions.length]);

  useEffect(() => {
    function handleOnline() { setOnline(true); }
    function handleOffline() { setOnline(false); }
    function handleInstallPrompt(e) {
      e.preventDefault();
      setInstallPrompt(e);
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, []);

  function updatePref(patch) {
    const next = saveSettings(patch);
    setPrefs(next);
    if (patch.theme) {
      document.documentElement.dataset.theme = patch.theme;
    }
    setFeedback("Preference saved locally.");
    setError("");
  }

  const totalRecords = useMemo(
    () => BACKUP_STORE_KEYS.reduce((sum, key) => sum + (state[key]?.length || 0), 0),
    [state]
  );

  function handleExportJSON() {
    setError("");
    const payload = createBackupPayload(state, prefs);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      JSON.stringify(payload, null, 2),
      `velora-local-backup-${stamp}.json`,
      "application/json;charset=utf-8"
    );
    setFeedback(`Exported complete JSON backup (${payload.totalRecords} records).`);
  }

  async function handleFileSelected(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setFeedback("");
    setRestoreError("");

    try {
      const text = await file.text();
      const result = parseAndValidateBackup(text, state);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRestorePreview(result);
    } catch {
      setError("Could not read the selected backup file.");
    }
  }

  async function handleConfirmRestore(mode) {
    if (!restorePreview) return;
    setRestoreBusy(true);
    setRestoreError("");
    try {
      const payloadToWrite =
        mode === "merge"
          ? buildMergePayload(restorePreview.backup.data, state)
          : restorePreview.backup.data;

      await importBackupAtomic(payloadToWrite, mode);

      if (mode === "replace" && restorePreview.backup.settings) {
        const nextPrefs = saveSettings(restorePreview.backup.settings);
        setPrefs(nextPrefs);
        if (nextPrefs.theme) {
          document.documentElement.dataset.theme = nextPrefs.theme;
        }
      }

      await refreshAll();
      setRestorePreview(null);
      setFeedback(
        mode === "merge"
          ? `Backup merged safely (${restorePreview.preview.totalNew} new records added).`
          : `Backup restored (${restorePreview.preview.totalIncoming} records loaded).`
      );
    } catch (e) {
      setRestoreError(e.message || "Restore failed. Existing data was not modified.");
    } finally {
      setRestoreBusy(false);
    }
  }

  async function handleClearAllData() {
    setClearBusy(true);
    setError("");
    try {
      await clearAllStores();
      await refreshAll();
      setShowClearConfirm(false);
      setFeedback("All financial records have been cleared from this device.");
    } catch (e) {
      setError(e.message || "Could not clear local data.");
    } finally {
      setClearBusy(false);
    }
  }

  async function handleInstallPWA() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      setFeedback("Velora Local installed on your device.");
      setInstallPrompt(null);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">PREFERENCES & DATA</div>
          <h1>Settings</h1>
          <p>Manage preferences, complete JSON backups, CSV exports, and local device storage.</p>
        </div>
      </section>

      {error && <div className="alert error">{error}</div>}
      {feedback && (
        <div className="alert success">
          <CheckCircle2 size={15} /> {feedback}
        </div>
      )}

      {/* Security & local storage disclosure */}
      <div className="alert warning-banner">
        <ShieldAlert size={18} />
        <div>
          <strong>
            {isAuthenticated
              ? "Hybrid local + Supabase cloud storage"
              : "Local-only, unencrypted browser storage"}
          </strong>
          <p>
            {isAuthenticated
              ? "Your financial records are cached offline in IndexedDB and synced to your Supabase account with Row Level Security. Local browser cache is not encrypted — sign out on shared devices and export JSON backups regularly."
              : "In Local Mode, your financial records stay only on this device. Browser storage is not encrypted and clearing browser data can erase your records — sign in with Supabase or export a JSON backup regularly."}
          </p>
        </div>
      </div>

      {/* Account & Supabase Cloud Sync */}
      <section className="panel settings-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">ACCOUNT & CLOUD SYNC</span>
            <h2>Supabase authentication</h2>
          </div>
          <button
            type="button"
            className="secondary-button sm"
            onClick={() => (isAuthenticated ? signOut() : leaveLocalMode())}
          >
            <LogOut size={14} />
            {isAuthenticated ? "Log out" : "Open login screen"}
          </button>
        </div>

        <div className="settings-meta-list">
          <div className="settings-meta-row">
            <span>Status</span>
            <strong className="inline-status">
              {isAuthenticated ? (
                <>
                  <Cloud size={14} className="amount-income" /> Signed in
                </>
              ) : isSupabaseConfigured ? (
                <>
                  <CloudOff size={14} /> Local Mode (Supabase ready)
                </>
              ) : (
                <>
                  <CloudOff size={14} /> Local Mode (.env not set)
                </>
              )}
            </strong>
          </div>
          <div className="settings-meta-row">
            <span>Account</span>
            <strong>
              {isAuthenticated
                ? user?.user_metadata?.full_name
                  ? `${user.user_metadata.full_name} (${user.email})`
                  : user?.email || "Authenticated user"
                : "Not signed in"}
            </strong>
          </div>
          <div className="settings-meta-row">
            <span>Plan</span>
            <strong className={isPro ? "inline-status amount-income" : "inline-status"}>
              {isOwnerBypass ? (
                <>
                  <Crown size={14} /> Velora Pro (Owner)
                </>
              ) : isPro ? (
                <>
                  <Crown size={14} /> Velora Pro (₹99/mo)
                </>
              ) : (
                "Free (Local Mode)"
              )}
            </strong>
          </div>
          <div className="settings-meta-row">
            <span>Cloud sync state</span>
            <strong>
              {!isPro
                ? "Pro plan required"
                : syncStatus === "syncing"
                  ? "Syncing…"
                  : syncStatus === "synced" && lastSyncedAt
                    ? `Synced · ${new Date(lastSyncedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                    : syncStatus === "error"
                      ? "Sync error"
                      : syncStatus === "offline"
                        ? "Offline"
                        : "Ready"}
            </strong>
          </div>
        </div>

        {syncError && <div className="alert error">{syncError}</div>}

        {isAuthenticated ? (
          isPro ? (
            <div className="inline-actions">
              <button
                type="button"
                className="primary-button sm"
                disabled={syncStatus === "syncing"}
                onClick={async () => {
                  const res = await syncNow();
                  if (res.ok) setFeedback("Cloud sync completed.");
                  else setError(res.error || "Sync failed.");
                }}
              >
                <RefreshCw size={14} /> Sync now
              </button>
              <button
                type="button"
                className="secondary-button sm"
                disabled={syncStatus === "syncing"}
                onClick={async () => {
                  const res = await pushToCloud();
                  if (res.ok) setFeedback(`Uploaded ${res.pushedCount} records to Supabase.`);
                  else setError(res.error || "Push failed.");
                }}
              >
                <Upload size={14} /> Push local → cloud
              </button>
              <button
                type="button"
                className="secondary-button sm"
                disabled={syncStatus === "syncing"}
                onClick={async () => {
                  const res = await pullFromCloud();
                  if (res.ok) setFeedback(`Loaded ${res.totalRecords} records from Supabase.`);
                  else setError(res.error || "Pull failed.");
                }}
              >
                <Download size={14} /> Pull cloud → local
              </button>
              <Link to="/billing" className="secondary-button sm">
                <Crown size={14} /> Manage plan
              </Link>
            </div>
          ) : (
            <div className="inline-actions">
              <Link to="/billing" className="primary-button sm">
                <Crown size={14} /> Upgrade to Pro — ₹99/mo
              </Link>
              <span className="field-note">All local features stay free forever. Upgrade anytime to unlock Supabase Cloud Sync.</span>
            </div>
          )
        ) : (
          <p className="field-note">
            To enable Email/Password login, <strong>Continue with Google</strong>, and cloud backup,
            copy <code>.env.example</code> to <code>.env</code>, add your Supabase URL and Anon Key,
            and run <code>supabase/schema.sql</code>. See <code>SUPABASE_SETUP.md</code> for the full guide.
          </p>
        )}
      </section>

      {/* General & Appearance */}
      <section className="settings-grid">
        <article className="panel settings-card">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">GENERAL</span>
              <h2>Regional preferences</h2>
            </div>
          </div>

          <div className="settings-fields">
            <label>
              Default currency
              <select
                value={prefs.currency}
                onChange={(e) => updatePref({ currency: e.target.value })}
              >
                <option value="INR">INR (₹) — Indian Rupee</option>
              </select>
              <small className="field-note">
                Designed for future multi-currency support. Mixed currencies are never summed without conversion.
              </small>
            </label>

            <div className="form-row-2">
              <label>
                Date format
                <select
                  value={prefs.dateFormat}
                  onChange={(e) => updatePref({ dateFormat: e.target.value })}
                >
                  <option value="dd MMM yyyy">28 Dec 2026</option>
                  <option value="dd/MM/yyyy">28/12/2026</option>
                  <option value="yyyy-MM-dd">2026-12-28</option>
                </select>
              </label>
              <label>
                Number format
                <select
                  value={prefs.numberFormat}
                  onChange={(e) => updatePref({ numberFormat: e.target.value })}
                >
                  <option value="en-IN">Indian (1,00,000.00)</option>
                  <option value="en-US">International (100,000.00)</option>
                </select>
              </label>
            </div>

            <label>
              First day of week
              <select
                value={prefs.weekStart}
                onChange={(e) => updatePref({ weekStart: e.target.value })}
              >
                <option value="sunday">Sunday</option>
                <option value="monday">Monday</option>
              </select>
            </label>
          </div>
        </article>

        <article className="panel settings-card">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">APPEARANCE</span>
              <h2>Theme</h2>
            </div>
          </div>

          <div className="segmented-control">
            <button
              type="button"
              className={prefs.theme === "dark" ? "active" : ""}
              onClick={() => updatePref({ theme: "dark" })}
            >
              <Moon size={14} /> Dark theme
            </button>
            <button
              type="button"
              className={prefs.theme === "light" ? "active" : ""}
              onClick={() => updatePref({ theme: "light" })}
            >
              <Sun size={14} /> Light theme
            </button>
          </div>

          <div className="settings-meta-list">
            <div className="settings-meta-row">
              <span>App version</span>
              <strong>v{APP_VERSION}</strong>
            </div>
            <div className="settings-meta-row">
              <span>IndexedDB schema</span>
              <strong>v{DB_VERSION}</strong>
            </div>
            <div className="settings-meta-row">
              <span>Connection status</span>
              <strong className={online ? "amount-income" : "amount-expense"}>
                {online ? (
                  <span className="inline-status"><Wifi size={13} /> Online</span>
                ) : (
                  <span className="inline-status"><WifiOff size={13} /> Offline ready</span>
                )}
              </strong>
            </div>
            <div className="settings-meta-row">
              <span>Cloud sync</span>
              <strong className="delta-flat">None (local only)</strong>
            </div>
          </div>

          {installPrompt && (
            <button className="primary-button" onClick={handleInstallPWA}>
              <Smartphone size={16} /> Install Velora Local app
            </button>
          )}
        </article>
      </section>

      {/* Data Management: Backup, Restore, CSV Exports */}
      <section className="panel settings-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">DATA MANAGEMENT</span>
            <h2>Backup, restore & exports</h2>
          </div>
          <Database size={18} className="muted-icon" />
        </div>

        <div className="backup-actions-grid">
          <div className="backup-box">
            <strong>Complete JSON backup</strong>
            <p>Exports every account, transaction, category, budget, goal, debt, split, settlement, recurring schedule, and friend's saving.</p>
            <button className="primary-button sm" onClick={handleExportJSON}>
              <Download size={15} /> Export JSON backup
            </button>
          </div>

          <div className="backup-box">
            <strong>Restore from JSON</strong>
            <p>Validates schema, detects duplicate IDs, and previews every store before you choose Merge or Replace.</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleFileSelected}
            />
            <button className="secondary-button sm" onClick={() => fileInputRef.current?.click()}>
              <Upload size={15} /> Choose backup file
            </button>
          </div>

          <div className="backup-box">
            <strong>CSV exports</strong>
            <p>Spreadsheet-ready files with formula-injection protection for transactions, accounts, and monthly summaries.</p>
            <div className="inline-actions">
              <button
                className="secondary-button sm"
                onClick={() => exportTransactionsToCSV(state.transactions, state.accounts, state.categories)}
                disabled={state.transactions.length === 0}
              >
                Transactions
              </button>
              <button
                className="secondary-button sm"
                onClick={() => exportAccountsToCSV(state.accounts, accountBalances)}
                disabled={state.accounts.length === 0}
              >
                Accounts
              </button>
              <button
                className="secondary-button sm"
                onClick={() => exportMonthlyReportToCSV(computeMonthlySeries(state.transactions, 12))}
              >
                12-mo summary
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Local storage breakdown */}
      <section className="panel settings-card">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">INDEXEDDB STORAGE</span>
            <h2>Stored records ({totalRecords})</h2>
          </div>
          <HardDrive size={18} className="muted-icon" />
        </div>

        {storageInfo && (
          <div className="form-hint info">
            Estimated browser storage used: <strong>{formatBytes(storageInfo.usageBytes)}</strong>
            {storageInfo.quotaBytes > 0 && ` of ${formatBytes(storageInfo.quotaBytes)}`}
          </div>
        )}

        <div className="store-counts-grid">
          {BACKUP_STORE_KEYS.map((key) => (
            <div className="store-count-item" key={key}>
              <span>{STORE_LABELS[key] || key}</span>
              <strong>{(state[key] || []).length}</strong>
            </div>
          ))}
        </div>
      </section>

      {/* Danger zone */}
      <section className="panel danger-zone-panel">
        <div>
          <span className="eyebrow">DANGER ZONE</span>
          <h3>Clear all local financial data</h3>
          <p>
            Permanently deletes all accounts, transactions, budgets, goals, debts, splits, recurring schedules, and friends' savings from this browser. Export a backup first!
          </p>
        </div>
        <button
          className="danger-button sm"
          onClick={() => setShowClearConfirm(true)}
          disabled={totalRecords === 0}
        >
          <Trash2 size={15} /> Clear all data
        </button>
      </section>

      {restorePreview && (
        <RestorePreviewModal
          preview={restorePreview.preview}
          busy={restoreBusy}
          error={restoreError}
          onConfirm={handleConfirmRestore}
          onCancel={() => {
            setRestorePreview(null);
            setRestoreError("");
          }}
        />
      )}

      {showClearConfirm && (
        <ConfirmDialog
          eyebrow="PERMANENT ACTION"
          title="Clear all local financial data?"
          message={`This will permanently remove all ${totalRecords} stored records from IndexedDB on this device. This action cannot be undone unless you have a JSON backup.`}
          confirmLabel="Yes, erase everything"
          danger
          busy={clearBusy}
          onConfirm={handleClearAllData}
          onCancel={() => setShowClearConfirm(false)}
        />
      )}
    </div>
  );
}
