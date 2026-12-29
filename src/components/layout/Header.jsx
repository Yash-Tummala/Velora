import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Crown,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  Search,
  Sun,
  X
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { getSettings, saveSettings } from "../../services/storageService";
import LogoutModal from "../auth/LogoutModal";

function formatRelativeSyncTime(isoString) {
  if (!isoString) return "Not synced yet";
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return "Unknown";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 10) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ms).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export default function Header({
  sidebarCollapsed = false,
  onToggleSidebar,
  mobileNavOpen = false,
  onToggleMobileNav,
  onOpenPalette,
  scrolled = false
}) {
  const {
    user,
    isAuthenticated,
    localMode,
    syncStatus,
    syncError,
    lastSyncedAt,
    pendingChangesCount,
    realtimeConnected,
    syncNow,
    leaveLocalMode
  } = useAuth();
  const { isPro } = useSubscription();

  const [theme, setTheme] = useState(() => getSettings().theme);
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [syncPopoverOpen, setSyncPopoverOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const syncPopoverRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveSettings({ theme });
  }, [theme]);

  useEffect(() => {
    function handleOnline() { setOnline(true); }
    function handleOffline() { setOnline(false); }
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!syncPopoverOpen) return undefined;
    function handleClickOutside(event) {
      if (syncPopoverRef.current && !syncPopoverRef.current.contains(event.target)) {
        setSyncPopoverOpen(false);
      }
    }
    function handleKey(event) {
      if (event.key === "Escape") setSyncPopoverOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [syncPopoverOpen]);

  const userLabel =
    user?.user_metadata?.full_name ||
    user?.email ||
    (localMode ? "Local Mode" : "");

  const syncStatusLabel = !online
    ? "Offline"
    : syncStatus === "syncing"
      ? "Syncing…"
      : syncStatus === "error"
        ? "Sync error"
        : pendingChangesCount > 0
          ? `${pendingChangesCount} pending`
          : syncStatus === "synced"
            ? "Synced"
            : "Ready";

  return (
    <header className={`topbar ${scrolled ? "is-scrolled" : ""}`}>
      <div className="topbar-left">
        <button
          type="button"
          className="icon-button mobile-nav-trigger"
          onClick={onToggleMobileNav}
          aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileNavOpen}
        >
          {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        <button
          type="button"
          className="icon-button desktop-nav-trigger"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar to icons"}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
        <Link to="/" className="mobile-brand brand-home-link" aria-label="Go to Overview" title="Go to Overview">
          <div className="brand-mark small">V</div>
          <strong>velora</strong>
        </Link>
        <div className="breadcrumb">
          Personal workspace <span>/</span> <strong>My finances</strong>
        </div>
      </div>

      <div className="topbar-actions">
        {onOpenPalette && (
          <button
            type="button"
            className="auth-header-btn cmd-trigger"
            onClick={onOpenPalette}
            aria-label="Open command palette"
            title="Search pages, accounts & transactions (Ctrl+K)"
          >
            <Search size={14} />
            <span>Search</span>
            <kbd className="cmd-kbd mini">⌘K</kbd>
          </button>
        )}

        <span
          className={`local-status ${online ? "" : "offline"}`}
          title={online ? "All financial records stay in this browser" : "Working offline using cached app shell and IndexedDB"}
        >
          <i /> {online ? (isAuthenticated && isPro ? "Cloud + local active" : "Local storage active") : "Offline · local data ready"}
        </span>

        {isAuthenticated && isPro && (
          <div className="sync-popover-anchor" ref={syncPopoverRef}>
            <button
              type="button"
              className={`icon-button sync-btn ${syncStatus === "syncing" ? "is-syncing" : syncStatus === "error" ? "has-error" : ""}`}
              onClick={() => setSyncPopoverOpen((open) => !open)}
              aria-label="Cloud sync status"
              aria-expanded={syncPopoverOpen}
              title={`Cloud sync: ${syncStatusLabel}`}
            >
              {syncStatus === "syncing" ? (
                <RefreshCw size={16} />
              ) : syncStatus === "error" || !online ? (
                <CloudOff size={16} />
              ) : (
                <Cloud size={16} />
              )}
              {pendingChangesCount > 0 && online && (
                <span className="sync-dot-badge" aria-hidden="true" />
              )}
            </button>

            {syncPopoverOpen && (
              <div className="sync-popover" role="dialog" aria-label="Sync status">
                <div className="sync-popover-head">
                  <strong>Cloud sync</strong>
                  <span className={`sync-state-pill ${!online ? "offline" : syncStatus}`}>
                    {syncStatus === "synced" && online ? <CheckCircle2 size={12} /> : null}
                    {syncStatusLabel}
                  </span>
                </div>

                <div className="sync-popover-rows">
                  <div className="sync-popover-row">
                    <span>Last synced</span>
                    <strong>{formatRelativeSyncTime(lastSyncedAt)}</strong>
                  </div>
                  <div className="sync-popover-row">
                    <span>Pending changes</span>
                    <strong>{pendingChangesCount}</strong>
                  </div>
                  <div className="sync-popover-row">
                    <span>Live updates</span>
                    <strong className={realtimeConnected && online ? "text-positive" : "muted"}>
                      <Radio size={12} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                      {realtimeConnected && online ? "Realtime active" : "Offline / idle"}
                    </strong>
                  </div>
                </div>

                {syncError && (
                  <div className="sync-popover-error" role="alert">
                    {syncError}
                  </div>
                )}

                <button
                  type="button"
                  className="primary-btn full-width"
                  disabled={syncStatus === "syncing" || !online}
                  onClick={() => syncNow()}
                >
                  <RefreshCw size={14} className={syncStatus === "syncing" ? "spin" : ""} />
                  {syncStatus === "syncing" ? "Syncing…" : "Sync now"}
                </button>
              </div>
            )}
          </div>
        )}

        {isAuthenticated && !isPro && (
          <Link to="/billing" className="auth-header-btn upgrade-pill" title="Upgrade to Velora Pro for Cloud Sync">
            <Crown size={14} />
            <span>Upgrade</span>
          </Link>
        )}

        {userLabel && (
          <button
            type="button"
            className="auth-header-btn"
            onClick={() => (isAuthenticated ? setShowLogoutModal(true) : leaveLocalMode())}
            aria-label={isAuthenticated ? "Log out" : "Return to login"}
            title={isAuthenticated ? `Signed in as ${user?.email || userLabel} — click to log out` : "Open login screen"}
          >
            <LogOut size={15} />
            <span>{isAuthenticated ? "Log out" : "Sign in"}</span>
          </button>
        )}

        <button
          type="button"
          className="icon-button theme-toggle"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label="Toggle theme"
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>

      {showLogoutModal && (
        <LogoutModal open={showLogoutModal} onClose={() => setShowLogoutModal(false)} />
      )}
    </header>
  );
}
