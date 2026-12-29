import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import CommandPalette from "../common/CommandPalette";
import { getSettings, saveSettings } from "../../services/storageService";

export default function AppLayout() {
  const { pathname } = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => Boolean(getSettings().sidebarCollapsed));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCompact, setMobileCompact] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    saveSettings({ sidebarCollapsed });
  }, [sidebarCollapsed]);

  // Close mobile vertical drawer automatically whenever the user navigates
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Detect scroll so the sticky topbar transitions into a clean frosted glass strip
  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette & Escape handling
  useEffect(() => {
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === "Escape") {
        if (paletteOpen) setPaletteOpen(false);
        else if (mobileNavOpen) setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen, paletteOpen]);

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
          onOpenPalette={() => setPaletteOpen(true)}
          scrolled={scrolled}
        />
        <main className="page-content">
          <Outlet />
        </main>
      </div>
      {paletteOpen && <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
