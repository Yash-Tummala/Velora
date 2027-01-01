import { Link } from "react-router-dom";
import { ArrowRight, Lock, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import PublicPageLayout from "../components/layout/PublicPageLayout";

export default function About() {
  return (
    <PublicPageLayout>
      <section className="public-hero">
        <span className="eyebrow">ABOUT VELORA</span>
        <h1>
          Calm, honest personal finance <em>without sharing bank passwords.</em>
        </h1>
        <p>
          Velora (<strong>velorafinance.xyz</strong>) is a privacy-first personal finance and money
          planning web app built for everyday banking in India. It helps you see your real spendable
          balance, track accounts and credit cards accurately, and plan ahead without invasive bank
          scraping or noisy dashboards.
        </p>
      </section>

      <section className="landing-grid">
        <article className="landing-card">
          <ShieldCheck size={20} />
          <h3>Local-First by Default</h3>
          <p>
            Your primary financial ledger lives right inside your browser&apos;s IndexedDB. You can
            use Velora completely offline in Local Mode with full JSON backups and CSV exports.
          </p>
        </article>
        <article className="landing-card">
          <Wallet size={20} />
          <h3>Built Around Real Accounting</h3>
          <p>
            Internal transfers never inflate income or expenses. Credit card repayments never count
            as a second expense. Money held for friends stays cleanly ring-fenced from both your
            savings and your liabilities.
          </p>
        </article>
        <article className="landing-card">
          <Lock size={20} />
          <h3>No Banking Credentials Ever</h3>
          <p>
            Velora never asks for netbanking passwords, MPINs, card CVVs, or OTPs. Import CSV bank
            statements locally inside your browser with duplicate detection before saving.
          </p>
        </article>
        <article className="landing-card">
          <Smartphone size={20} />
          <h3>Installable &amp; Multi-Device</h3>
          <p>
            Install Velora as a Progressive Web App on desktop or mobile. Pro subscribers can turn on
            optional Supabase Realtime delta sync to keep laptop and phone in sync automatically.
          </p>
        </article>
      </section>

      <article className="public-article-card">
        <h2>Our mission</h2>
        <p>
          Most personal finance tools either push aggressive loan ads or break basic math the moment
          you transfer money between two bank accounts, pay a credit card bill, or hold cash for a
          friend. Velora was created by independent developer Yaswanth Tummala to solve those
          real-world frustrations with one strict, integer-paise calculation engine and a calm,
          readable interface.
        </p>
        <div className="public-cta-inline">
          <Link to="/guides" className="secondary-button">
            Explore finance guides
          </Link>
          <Link to="/" className="primary-button">
            Open Velora <ArrowRight size={15} />
          </Link>
        </div>
      </article>
    </PublicPageLayout>
  );
}
