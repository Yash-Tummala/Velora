import { Link, NavLink } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { getSettings, saveSettings } from "../../services/storageService";

export default function PublicPageLayout({ children }) {
  const [theme, setTheme] = useState(() => getSettings().theme);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    saveSettings({ theme: next });
  }

  return (
    <div className="public-shell">
      <div className="ambient-sky" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <header className="public-topbar">
        <Link to="/" className="public-brand" aria-label="Velora home">
          <div className="brand-mark small" aria-hidden="true">V</div>
          <strong>velora</strong>
        </Link>

        <nav className="public-nav" aria-label="Public navigation">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            Home
          </NavLink>
          <NavLink to="/guides" className={({ isActive }) => (isActive ? "active" : "")}>
            Guides
          </NavLink>
          <NavLink to="/about" className={({ isActive }) => (isActive ? "active" : "")}>
            About
          </NavLink>
          <NavLink to="/contact" className={({ isActive }) => (isActive ? "active" : "")}>
            Contact
          </NavLink>
        </nav>

        <div className="public-actions">
          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <Link to="/" className="primary-button small-btn">
            Open app
          </Link>
        </div>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-footer">
        <span>© {new Date().getFullYear()} Velora · velorafinance.xyz</span>
        <nav className="public-footer-links" aria-label="Footer legal">
          <Link to="/guides">Guides</Link>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms of Service</Link>
        </nav>
      </footer>
    </div>
  );
}
