import { Mail, MessageSquare, ShieldAlert } from "lucide-react";
import PublicPageLayout from "../components/layout/PublicPageLayout";

export default function Contact() {
  return (
    <PublicPageLayout>
      <section className="public-hero">
        <span className="eyebrow">CONTACT &amp; SUPPORT</span>
        <h1>
          Questions, feedback, or <em>a bug to report?</em>
        </h1>
        <p>
          Velora is actively maintained. Reach out anytime for support, billing questions, feature
          suggestions, or privacy requests.
        </p>
      </section>

      <section className="landing-grid">
        <article className="landing-card">
          <Mail size={20} />
          <h3>Email Support</h3>
          <p>
            For account, subscription, privacy, or general inquiries:
          </p>
          <a href="mailto:yashtummala11122@gmail.com" className="public-contact-link">
            yashtummala11122@gmail.com
          </a>
        </article>

        <article className="landing-card">
          <MessageSquare size={20} />
          <h3>What to Include</h3>
          <p>
            When reporting a bug or sync issue, sharing your browser/device name, approximate time,
            and steps to reproduce helps us fix it quickly (typically within 1–2 business days).
          </p>
        </article>

        <article className="landing-card">
          <ShieldAlert size={20} />
          <h3>Security Reminder</h3>
          <p>
            Please never email bank passwords, card numbers, CVVs, PINs, OTPs, or unredacted bank
            statements. Velora support will never ask for sensitive banking credentials.
          </p>
        </article>
      </section>
    </PublicPageLayout>
  );
}
