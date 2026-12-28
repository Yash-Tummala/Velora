import { ArrowLeft, Shield } from "lucide-react";
import { Link } from "react-router-dom";

export default function PrivacyPolicy() {
  return (
    <div className="legal-shell">
      <div className="ambient-sky" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <article className="legal-card">
        <div className="legal-top">
          <Link to="/" className="secondary-button sm">
            <ArrowLeft size={15} /> Back to Velora
          </Link>
          <span className="legal-badge">
            <Shield size={14} /> Privacy Policy
          </span>
        </div>

        <header className="legal-header">
          <h1>Privacy Policy</h1>
          <p>Effective date: December 28, 2026 · Velora Personal Finance</p>
        </header>

        <section>
          <h2>1. Overview</h2>
          <p>
            Velora is a personal finance tracking application designed with privacy first. You can
            use Velora locally in your browser (<strong>Local Mode</strong>) or optionally sign in
            with Email or <strong>Google OAuth</strong> via Supabase to back up and sync your
            records across your devices.
          </p>
        </section>

        <section>
          <h2>2. Information We Collect</h2>
          <ul>
            <li>
              <strong>Account Information (Optional Sign-In):</strong> When you sign in using
              Email/Password or Google Sign-In, Supabase Authentication stores your email address,
              display name, and profile identifier solely to authenticate your account. Velora does{" "}
              <strong>not</strong> request access to your Gmail, Drive, contacts, or bank accounts.
            </li>
            <li>
              <strong>Financial Records You Enter:</strong> Accounts, transactions, categories,
              budgets, savings goals, lending/borrowing entries, split expenses, recurring schedules,
              and friends&apos; savings records that you manually add.
            </li>
            <li>
              <strong>Preferences:</strong> Lightweight UI preferences (theme, currency format,
              sidebar state) stored locally in your browser&apos;s <code>localStorage</code>.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. How Your Data Is Stored &amp; Protected</h2>
          <ul>
            <li>
              <strong>Local Browser Storage (IndexedDB):</strong> Financial records are cached
              locally in your browser for fast offline access. Browser storage is{" "}
              <strong>not encrypted</strong> and may be accessible to other users of the same
              device or browser profile.
            </li>
            <li>
              <strong>Cloud Sync (Supabase):</strong> When you are signed in, your records are
              stored in a Supabase PostgreSQL database protected by strict{" "}
              <strong>Row Level Security (RLS)</strong> policies so only your authenticated account
              can read, write, or delete your records.
            </li>
            <li>
              <strong>No Banking Credentials:</strong> Velora never asks for, connects to, or stores
              bank passwords, PINs, OTPs, or card CVVs.
            </li>
          </ul>
        </section>

        <section>
          <h2>4. How We Use Your Data</h2>
          <p>
            Your data is used strictly to calculate balances, budgets, goals, reports, and to sync
            your ledger when signed in. We do <strong>not</strong> sell, rent, or share your
            personal financial records with third-party data brokers.
          </p>
        </section>

        <section>
          <h2>5. Advertising (Google AdSense)</h2>
          <p>
            The free tier of Velora may display advertisements served by{" "}
            <strong>Google AdSense</strong>. Google and its partners may use cookies to serve ads
            based on prior visits to this or other websites. Velora <strong>never</strong> shares
            your financial ledger, balances, or transaction entries with advertisers. Users can opt
            out of personalized advertising via{" "}
            <a
              className="text-link inline-link"
              href="https://adssettings.google.com/"
              target="_blank"
              rel="noreferrer"
            >
              Google Ad Settings
            </a>{" "}
            or upgrade to <strong>Velora Pro</strong> for a completely ad-free experience.
          </p>
        </section>

        <section>
          <h2>6. Your Control &amp; Data Deletion</h2>
          <ul>
            <li>Export a complete JSON backup or CSV report anytime from <strong>Settings</strong>.</li>
            <li>Delete individual records or clear all local data from <strong>Settings</strong>.</li>
            <li>Sign out anytime to end your authenticated session on the current device.</li>
          </ul>
        </section>

        <section>
          <h2>7. Changes to This Policy</h2>
          <p>
            We may update this Privacy Policy as Velora evolves. Continued use of the application
            after updates means you accept the revised policy.
          </p>
        </section>

        <section>
          <h2>8. Contact</h2>
          <p>
            For privacy questions or data deletion requests, contact the project maintainer via{" "}
            <a
              className="text-link inline-link"
              href="https://github.com/Yash-Tummala/Velora"
              target="_blank"
              rel="noreferrer"
            >
              github.com/Yash-Tummala/Velora
            </a>
            .
          </p>
        </section>
      </article>
    </div>
  );
}
