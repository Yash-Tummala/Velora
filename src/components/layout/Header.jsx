import {
  Cloud,
  CloudOff,
  Crown,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Sun,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { getSettings, saveSettings } from "../../services/storageService";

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
    syncNow,
    signOut,
    leaveLocalMode
  } = useAuth();
  const { isPro } = useSubscription();

  const [theme, setTheme] = useState(() => getSettings().theme);
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));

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

  const userLabel =
    user?.user_metadata?.full_name ||
    user?.email ||
    (localMode ? "Local Mode" : "");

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
        <div className="mobile-brand">
          <div className="brand-mark small">V</div>
          <strong>velora</strong>
        </div>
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
          <button
            type="button"
            className={`icon-button sync-btn ${syncStatus === "syncing" ? "is-syncing" : syncStatus === "error" ? "has-error" : ""}`}
            onClick={() => syncNow()}
            aria-label="Sync with Supabase"
            title={
              syncStatus === "syncing"
                ? "Syncing with Supabase…"
                : syncStatus === "error"
                  ? "Sync failed — click to retry"
                  : syncStatus === "synced"
                    ? "Synced with Supabase — click to sync now"
                    : "Sync with Supabase"
            }
          >
            {syncStatus === "syncing" ? (
              <RefreshCw size={16} />
            ) : syncStatus === "error" || !online ? (
              <CloudOff size={16} />
            ) : (
              <Cloud size={16} />
            )}
          </button>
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
            onClick={() => (isAuthenticated ? signOut() : leaveLocalMode())}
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
    </header>
  );
}
