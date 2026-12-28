import { ArrowLeft, FileText } from "lucide-react";
import { Link } from "react-router-dom";

export default function TermsOfService() {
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
            <FileText size={14} /> Terms of Service
          </span>
        </div>

        <header className="legal-header">
          <h1>Terms of Service</h1>
          <p>Effective date: December 28, 2026 · Velora Personal Finance</p>
        </header>

        <section>
          <h2>1. Acceptance of Terms</h2>
          <p>
            By accessing or using Velora, you agree to these Terms of Service. If you do not agree,
            please discontinue using the application.
          </p>
        </section>

        <section>
          <h2>2. Nature of the Service</h2>
          <p>
            Velora is a personal finance tracking and budgeting tool. It does{" "}
            <strong>not</strong> provide financial, tax, accounting, legal, or investment advice,
            and it does not connect directly to banks or process financial transactions.
          </p>
        </section>

        <section>
          <h2>3. Accounts &amp; Security</h2>
          <ul>
            <li>
              You are responsible for maintaining the security of your Google or email login
              credentials and any device where your browser stores local IndexedDB data.
            </li>
            <li>
              Never store bank passwords, UPI PINs, OTPs, card CVVs, or sensitive banking secrets
              inside transaction notes or custom fields.
            </li>
            <li>
              Each account is strictly isolated for personal use via Row Level Security; do not
              attempt to access another user&apos;s data or disrupt the service.
            </li>
          </ul>
        </section>

        <section>
          <h2>4. Data Ownership &amp; Backups</h2>
          <p>
            You retain full ownership of all financial data you enter into Velora. While Supabase
            cloud sync is provided as a convenience when signed in, you are encouraged to export
            regular JSON backups from <strong>Settings</strong>. Clearing browser storage in Local
            Mode can permanently remove unsynced local records.
          </p>
        </section>

        <section>
          <h2>5. Availability &amp; Warranty Disclaimer</h2>
          <p>
            Velora is provided <strong>&ldquo;as is&rdquo;</strong> and{" "}
            <strong>&ldquo;as available&rdquo;</strong> without warranties of any kind. We do not
            guarantee uninterrupted availability, error-free calculations, or zero data loss. Please
            verify important financial figures independently.
          </p>
        </section>

        <section>
          <h2>6. Limitation of Liability</h2>
          <p>
            To the maximum extent permitted by law, the creator and maintainers of Velora shall not
            be liable for any indirect, incidental, or consequential damages, including financial
            decisions made based on information displayed in the app.
          </p>
        </section>

        <section>
          <h2>7. Updates &amp; Contact</h2>
          <p>
            These terms may be updated from time to time. Questions or issues can be submitted via{" "}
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
