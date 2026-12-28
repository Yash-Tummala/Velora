import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Cloud,
  Crown,
  HardDrive,
  RefreshCw,
  ShieldCheck
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSubscription } from "../context/SubscriptionContext";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import { PRO_PRICE_INR } from "../services/billingService";
import { formatDate } from "../utils/format";

const FREE_FEATURES = [
  "All 13 personal finance modules (Accounts, Transactions, Budgets, Goals, Splits, Lending, Borrowing, Friends' savings)",
  "Offline-first IndexedDB storage on this device",
  "Full JSON backup & restore + CSV exports",
  "Dark & light frosted glass themes"
];

const PRO_FEATURES = [
  "Everything in Free — zero limits on local features",
  "Ad-free experience across all pages",
  "Automatic Supabase Cloud Sync across phone & laptop",
  "Row Level Security (RLS) private per-user database isolation",
  "Manual Push, Pull, and smart conflict-merge sync anytime",
  "UPI Autopay, cards & netbanking via Razorpay — cancel anytime"
];

export default function Billing() {
  const { isAuthenticated, leaveLocalMode } = useAuth();
  const {
    isPro,
    isOwnerBypass,
    status,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    loading,
    billingError,
    refreshSubscription,
    startUpgrade,
    cancelPlan
  } = useSubscription();

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  async function handleSubscribe() {
    setError("");
    setFeedback("");
    setBusy(true);
    const res = await startUpgrade();
    setBusy(false);

    if (res?.dismissed) return;
    if (!res.ok) {
      setError(res.error || "Could not complete subscription.");
      return;
    }
    setFeedback("Welcome to Velora Pro! Automatic Supabase Cloud Sync is now unlocked.");
  }

  async function handleConfirmCancel() {
    setShowCancelConfirm(false);
    setError("");
    setFeedback("");
    setBusy(true);
    const res = await cancelPlan();
    setBusy(false);

    if (!res.ok) {
      setError(res.error || "Could not cancel subscription.");
      return;
    }
    setFeedback("Subscription set to cancel at the end of your current billing period.");
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">SUBSCRIPTION & CLOUD SYNC</div>
          <h1>
            Billing <em>&amp; Pro plan</em>
          </h1>
          <p>Use Velora free forever locally, or unlock private Supabase Cloud Sync for ₹{PRO_PRICE_INR}/month.</p>
        </div>
        {isAuthenticated && (
          <button
            type="button"
            className="secondary-button sm"
            onClick={() => refreshSubscription()}
            disabled={loading}
          >
            <RefreshCw size={14} /> Refresh status
          </button>
        )}
      </section>

      {(error || billingError) && <div className="alert error">{error || billingError}</div>}
      {feedback && (
        <div className="alert success">
          <CheckCircle2 size={15} /> {feedback}
        </div>
      )}

      {/* Current status strip */}
      <div className="tx-summary-strip">
        <div>
          <span>Current plan</span>
          <strong className={isPro ? "amount-income" : ""}>
            {isOwnerBypass ? "Velora Pro (Owner)" : isPro ? "Velora Pro" : "Free (Local)"}
          </strong>
        </div>
        <div>
          <span>Cloud sync access</span>
          <strong className={isPro ? "amount-income" : "amount-transfer"}>
            {isPro ? "Unlocked" : "Pro required"}
          </strong>
        </div>
        <div>
          <span>Subscription status</span>
          <strong className="capitalize">
            {isOwnerBypass ? "Lifetime bypass" : cancelAtPeriodEnd ? "Cancels at end" : status}
          </strong>
        </div>
        <div>
          <span>{cancelAtPeriodEnd ? "Access until" : "Next renewal"}</span>
          <strong>
            {currentPeriodEnd ? formatDate(currentPeriodEnd.slice(0, 10)) : "—"}
          </strong>
        </div>
      </div>

      {/* Pricing cards */}
      <section className="billing-grid">
        <article className="panel billing-card">
          <div className="billing-card-head">
            <span className="billing-badge">
              <HardDrive size={14} /> Free
            </span>
            <div className="billing-price">
              <strong>₹0</strong>
              <span>/ forever</span>
            </div>
            <p>Full personal finance tracker stored safely on your device.</p>
          </div>

          <ul className="billing-features">
            {FREE_FEATURES.map((item) => (
              <li key={item}>
                <Check size={16} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="billing-card-foot">
            <span className="muted-note">
              {!isPro ? "You are currently on the Free plan." : "Always available offline."}
            </span>
          </div>
        </article>

        <article className="mp-card mp-hero-safe billing-card pro">
          <div className="mp-sweep" aria-hidden="true" />
          <div className="billing-card-head">
            <span className="mp-tag">
              <Crown size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
              Velora Pro
            </span>
            <div className="billing-price pro">
              <strong>₹{PRO_PRICE_INR}</strong>
              <span>/ month</span>
            </div>
            <p className="mp-card-note">
              Keep your ledger automatically synced across every device with private Supabase backup.
            </p>
          </div>

          <ul className="billing-features pro">
            {PRO_FEATURES.map((item) => (
              <li key={item}>
                <Cloud size={16} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="billing-card-foot">
            {isOwnerBypass ? (
              <div className="form-hint" style={{ background: "rgba(255,255,255,0.14)", color: "#fff", borderColor: "rgba(255,255,255,0.22)" }}>
                <ShieldCheck size={16} />
                <span>Owner account — Pro Cloud Sync is unlocked automatically.</span>
              </div>
            ) : isPro ? (
              cancelAtPeriodEnd ? (
                <div className="form-hint" style={{ background: "rgba(255,255,255,0.14)", color: "#fff", borderColor: "rgba(255,255,255,0.22)" }}>
                  <CheckCircle2 size={16} />
                  <span>
                    Cancelled — Pro Cloud Sync stays active until{" "}
                    {currentPeriodEnd ? formatDate(currentPeriodEnd.slice(0, 10)) : "period end"}.
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="mp-outline-btn"
                  style={{ height: 42, padding: "0 18px" }}
                  onClick={() => setShowCancelConfirm(true)}
                  disabled={busy}
                >
                  Cancel subscription
                </button>
              )
            ) : isAuthenticated ? (
              <button
                type="button"
                className="primary-button"
                style={{ width: "100%", height: 46, background: "#fff", color: "#17133a" }}
                onClick={handleSubscribe}
                disabled={busy}
              >
                <Crown size={16} />
                {busy ? "Opening Razorpay…" : `Subscribe ₹${PRO_PRICE_INR}/month`}
              </button>
            ) : (
              <button
                type="button"
                className="primary-button"
                style={{ width: "100%", height: 46, background: "#fff", color: "#17133a" }}
                onClick={leaveLocalMode}
              >
                Sign in to subscribe
              </button>
            )}
          </div>
        </article>
      </section>

      <div className="footnote">
        <ShieldCheck size={15} /> Payments are securely processed by Razorpay. Velora verifies signatures server-side before activating Pro.
      </div>

      {showCancelConfirm && (
        <ConfirmDialog
          title="Cancel Velora Pro?"
          message="Your subscription will stop renewing at the end of the current billing cycle. Your local IndexedDB data will never be deleted, and you can resubscribe anytime."
          confirmLabel="Cancel at period end"
          danger
          busy={busy}
          onConfirm={handleConfirmCancel}
          onCancel={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
