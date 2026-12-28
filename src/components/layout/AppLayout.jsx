import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { getSettings, saveSettings } from "../../services/storageService";

export default function AppLayout() {
  const { pathname } = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => Boolean(getSettings().sidebarCollapsed));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCompact, setMobileCompact] = useState(false);

  useEffect(() => {
    saveSettings({ sidebarCollapsed });
  }, [sidebarCollapsed]);

  // Close mobile vertical drawer automatically whenever the user navigates
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Allow Escape key to close the mobile vertical drawer
  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") setMobileNavOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  return (
    <div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <div className="ambient-sky" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileNavOpen}
        mobileCompact={mobileCompact}
        onToggleMobileCompact={() => setMobileCompact((v) => !v)}
        onCloseMobile={() => setMobileNavOpen(false)}
      />
      <div className="main-column">
        <Header
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
          mobileNavOpen={mobileNavOpen}
          onToggleMobileNav={() => setMobileNavOpen((v) => !v)}
        />
        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
