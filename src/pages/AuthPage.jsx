import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDrive,
  Lock,
  Mail,
  Moon,
  PiggyBank,
  ShieldCheck,
  Sun,
  User,
  Users
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getSettings, saveSettings } from "../services/storageService";

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.8 2.1-8.4 4.9z"
        opacity="0.01"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1 2.2-2.1 2.9l3.1 2.4c1.8-1.7 2.7-4.1 2.7-7.6z"
      />
      <path
        fill="#FBBC05"
        d="M6.1 12c0-.7.1-1.4.4-2L3.3 7.5C2.8 8.9 2.5 10.4 2.5 12s.3 3.1.8 4.5l3.2-2.5c-.3-.6-.4-1.3-.4-2z"
      />
      <path
        fill="#34A853"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3.1-2.4c-.9.6-2 .9-3.3.9-2.5 0-4.7-1.7-5.5-4l-3.2 2.5c1.6 3.2 4.9 5.4 8.7 5.4z"
      />
    </svg>
  );
}

export default function AuthPage() {
  const {
    isSupabaseConfigured,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    enterLocalMode
  } = useAuth();

  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [theme, setTheme] = useState(() => getSettings().theme);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    saveSettings({ theme: next });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!email.trim() || !password) {
      setError("Please enter both your email and password.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    const result =
      mode === "login"
        ? await signInWithEmail(email, password)
        : await signUpWithEmail(email, password, fullName);
    setBusy(false);

    if (!result.ok) {
      setError(result.error || "Authentication failed.");
      return;
    }

    if (mode === "signup" && result.needsEmailConfirmation) {
      setNotice("Account created! Check your email to confirm your address, then sign in.");
      setMode("login");
      setPassword("");
    }
  }

  async function handleGoogleLogin() {
    setError("");
    setNotice("");
    setGoogleBusy(true);
    const result = await signInWithGoogle();
    if (!result.ok) {
      setGoogleBusy(false);
      setError(result.error || "Could not start Google sign-in.");
    }
  }

  return (
    <div className="auth-shell">
      <div className="ambient-sky" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <button
        type="button"
        className="icon-button auth-theme-btn"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">V</div>
          <div>
            <strong>velora</strong>
            <span>LOCAL + CLOUD FINANCE</span>
          </div>
        </div>

        <div className="auth-heading">
          <h1>
            {mode === "login" ? "Welcome back." : "Create your space."}
            <em>{mode === "login" ? "your money, synced safely." : "start private, sync anytime."}</em>
          </h1>
          <p>
            {mode === "login"
              ? "Sign in with Google or email to access your Supabase-synced ledger."
              : "Create an account to back up and sync your IndexedDB records via Supabase."}
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="auth-setup-banner" role="status">
            <AlertCircle size={17} />
            <div>
              <strong>Supabase not connected yet</strong>
              <span>
                Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to{" "}
                <code>.env</code> (see <code>SUPABASE_SETUP.md</code>) to enable cloud login. You
                can still use Velora right now in Local Mode.
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          className="auth-google-btn"
          onClick={handleGoogleLogin}
          disabled={!isSupabaseConfigured || googleBusy || busy}
        >
          <GoogleLogo />
          <span>{googleBusy ? "Redirecting to Google…" : "Continue with Google"}</span>
        </button>

        <div className="auth-divider">
          <span>or continue with email</span>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label className="auth-field">
              <span>Full name</span>
              <div className="auth-input-wrap">
                <User size={16} />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Yash Tummala"
                  autoComplete="name"
                  disabled={!isSupabaseConfigured || busy}
                />
              </div>
            </label>
          )}

          <label className="auth-field">
            <span>Email address</span>
            <div className="auth-input-wrap">
              <Mail size={16} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={!isSupabaseConfigured || busy}
              />
            </div>
          </label>

          <label className="auth-field">
            <span>Password</span>
            <div className="auth-input-wrap">
              <Lock size={16} />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 6 characters" : "Enter password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                disabled={!isSupabaseConfigured || busy}
              />
              <button
                type="button"
                className="auth-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>

          {error && <div className="form-error">{error}</div>}
          {notice && (
            <div className="alert success">
              <CheckCircle2 size={16} /> {notice}
            </div>
          )}

          <button
            type="submit"
            className="primary-button auth-submit-btn"
            disabled={!isSupabaseConfigured || busy || googleBusy}
          >
            {busy
              ? mode === "login"
                ? "Signing in…"
                : "Creating account…"
              : mode === "login"
                ? "Sign in"
                : "Create account"}
          </button>
        </form>

        <div className="auth-switch">
          <span>
            {mode === "login" ? "New to Velora?" : "Already have an account?"}
          </span>
          <button
            type="button"
            className="inline-link-button"
            onClick={() => {
              setMode((m) => (m === "login" ? "signup" : "login"));
              setError("");
              setNotice("");
            }}
          >
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </div>

        <div className="auth-local-row">
          <button
            type="button"
            className="secondary-button auth-local-btn"
            onClick={enterLocalMode}
          >
            <HardDrive size={16} />
            <span>Continue in Local Mode</span>
          </button>
          <small>
            Offline-first IndexedDB storage — no account required on this device.
          </small>
        </div>

        <nav className="auth-legal-links" aria-label="Legal">
          <Link to="/privacy">Privacy Policy</Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms">Terms of Service</Link>
        </nav>
      </div>

      {/* Public publisher content for visitors and search crawlers */}
      <section className="landing-content" aria-label="About Velora">
        <div className="landing-hero">
          <span className="eyebrow">VELORA v2.0 · PERSONAL FINANCE &amp; MONEY PLANNER</span>
          <h2>
            Clarity for every rupee, <em>without giving up your privacy.</em>
          </h2>
          <p>
            Velora is a local-first personal finance tracker built for everyday banking in India.
            Track savings accounts, credit card billing cycles, friends&apos; custodial money,
            shared expenses, budgets, and 30-day cash-flow forecasts in one clean workspace — with
            zero bank password sharing and optional cloud sync.
          </p>
        </div>

        {/* Cohesive frosted-glass product visual (Composition Rule 4: One piece of art) */}
        <div className="landing-preview-frame" aria-label="Velora interface preview illustration">
          <div className="landing-preview-badge">Interface preview</div>
          <div className="landing-preview-arc">
            <svg viewBox="0 0 260 144" aria-hidden="true">
              <path className="lp-arc-track" d="M 20 130 A 110 110 0 0 1 240 130" />
              <path className="lp-arc-fill" d="M 20 130 A 110 110 0 0 1 206 50" />
            </svg>
            <div className="landing-preview-center">
              <small>Money that is yours</small>
              <strong>Your real balance</strong>
              <span>Friends&apos; money excluded</span>
            </div>
          </div>
          <div className="landing-preview-pills">
            <div><small>Safe for 30 days</small><strong>Forecast</strong></div>
            <div><small>Zero double-count</small><strong>Ledger</strong></div>
            <div><small>Offline-first</small><strong>IndexedDB</strong></div>
          </div>
        </div>

        <div className="landing-grid">
          <article className="landing-card">
            <ShieldCheck size={20} />
            <h3>Private, Double-Entry Accuracy</h3>
            <p>
              All calculations run through one integer-paise financial engine. Internal transfers
              never inflate income or expenses, and credit card repayments are never double-counted.
            </p>
          </article>

          <article className="landing-card">
            <CreditCard size={20} />
            <h3>Credit Cards &amp; Billing Cycles</h3>
            <p>
              Track limits, utilization bars, statement dates, and due-date countdowns in a
              dedicated Credit Cards view that automatically surfaces due dates on your Calendar.
            </p>
          </article>

          <article className="landing-card">
            <PiggyBank size={20} />
            <h3>Ring-Fenced Friends&apos; Savings</h3>
            <p>
              Holding a friend&apos;s money in your bank account? Velora keeps custodial funds
              separate from both your personal savings and your liabilities so your real balance
              stays clear.
            </p>
          </article>

          <article className="landing-card">
            <Users size={20} />
            <h3>Splits, Lending &amp; UPI Links</h3>
            <p>
              Split group bills equally, by percentage, or exact share. Track partial loan
              repayments and settle directly with zero-fee UPI payment deep links.
            </p>
          </article>

          <article className="landing-card">
            <FileSpreadsheet size={20} />
            <h3>CSV Bank Statement Import</h3>
            <p>
              Import SBI, Axis, ICICI, and HDFC CSV statements locally inside your browser with
              column mapping, preview tables, and automatic duplicate detection.
            </p>
          </article>

          <article className="landing-card">
            <BarChart3 size={20} />
            <h3>30-Day Safe-to-Spend &amp; PDF</h3>
            <p>
              Project upcoming recurring bills and salary to find your lowest balance before
              payday, track optional investments (FD, Mutual Funds, PPF, Gold), and print clean PDF
              monthly statements.
            </p>
          </article>
        </div>

        <div className="landing-faq">
          <h3>Frequently asked questions</h3>
          <div className="landing-faq-grid">
            <div>
              <strong>Do I need to link my bank account or share passwords?</strong>
              <p>
                No. Velora never asks for banking credentials, OTPs, or PINs. You log transactions
                manually, use Quick-Add, or import a CSV statement parsed strictly on your device.
              </p>
            </div>
            <div>
              <strong>Can I use Velora without creating an account?</strong>
              <p>
                Yes. Choose <em>Continue in Local Mode</em> above to store everything offline in
                your browser&apos;s IndexedDB, with full JSON backup and CSV export anytime.
              </p>
            </div>
            <div>
              <strong>How does multi-device sync work?</strong>
              <p>
                Velora Pro uses delta sync with soft-delete tombstones and Supabase Realtime so
                updates move quickly between your laptop and phone while staying offline-first.
              </p>
            </div>
            <div>
              <strong>Is my data kept when I log out on a shared computer?</strong>
              <p>
                On logout, Velora asks whether to keep your offline cache (for personal devices) or
                export a backup and wipe the local IndexedDB cache completely.
              </p>
            </div>
          </div>
        </div>

        <footer className="landing-footer">
          <span>© {new Date().getFullYear()} Velora · velorafinance.xyz</span>
          <nav className="public-footer-links" aria-label="Resources">
            <Link to="/guides">Finance Guides</Link>
            <Link to="/about">About</Link>
            <Link to="/contact">Contact</Link>
          </nav>
        </footer>
      </section>
    </div>
  );
}
