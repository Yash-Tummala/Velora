import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import {
  cancelRazorpaySubscription,
  createRazorpaySubscription,
  fetchUserSubscription,
  isOwnerEmail,
  isSubscriptionEntitled,
  loadRazorpayScript,
  PRO_PLAN_NAME,
  verifyRazorpaySubscription
} from "../services/billingService";

const SubscriptionContext = createContext(null);

export function SubscriptionProvider({ children }) {
  const { user, isAuthenticated, isSupabaseConfigured } = useAuth();
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(false);
  const [billingError, setBillingError] = useState("");

  const isOwnerBypass = useMemo(
    () => Boolean(user?.email && isOwnerEmail(user.email)),
    [user?.email]
  );

  const refreshSubscription = useCallback(async () => {
    if (!user?.id || !isSupabaseConfigured) {
      setSubscription(null);
      return null;
    }

    setLoading(true);
    setBillingError("");
    const res = await fetchUserSubscription(user.id);
    setLoading(false);

    if (!res.ok) {
      // Missing table before running SQL shouldn't crash the app
      setBillingError(res.error);
      setSubscription(null);
      return null;
    }

    setSubscription(res.data);
    return res.data;
  }, [user?.id, isSupabaseConfigured]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !isSupabaseConfigured) {
      setSubscription(null);
      setBillingError("");
      return;
    }
    refreshSubscription();
  }, [isAuthenticated, user?.id, isSupabaseConfigured, refreshSubscription]);

  const isPro = useMemo(
    () => isOwnerBypass || isSubscriptionEntitled(subscription),
    [isOwnerBypass, subscription]
  );

  const startUpgrade = useCallback(async () => {
    if (!isAuthenticated) {
      return { ok: false, error: "Sign in with Google or email before subscribing." };
    }

    setBillingError("");
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      const msg = "Could not load Razorpay Checkout. Check your internet connection.";
      setBillingError(msg);
      return { ok: false, error: msg };
    }

    const created = await createRazorpaySubscription();
    if (!created.ok) {
      setBillingError(created.error);
      return created;
    }

    const { subscriptionId, keyId } = created.data;

    return new Promise((resolve) => {
      const rzp = new window.Razorpay({
        key: keyId,
        subscription_id: subscriptionId,
        name: "Velora",
        description: `${PRO_PLAN_NAME} — ₹99/month (Cloud Sync)`,
        prefill: {
          name: user?.user_metadata?.full_name || "",
          email: user?.email || ""
        },
        theme: { color: "#5e34e2" },
        handler: async (response) => {
          const verified = await verifyRazorpaySubscription({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_subscription_id: response.razorpay_subscription_id,
            razorpay_signature: response.razorpay_signature
          });
          if (!verified.ok) {
            setBillingError(verified.error);
            resolve(verified);
            return;
          }
          setSubscription(verified.data.subscription);
          resolve({ ok: true, subscription: verified.data.subscription });
        },
        modal: {
          ondismiss: () => resolve({ ok: false, dismissed: true })
        }
      });

      rzp.on("payment.failed", (resp) => {
        const msg = resp?.error?.description || "Payment failed. Please try again.";
        setBillingError(msg);
        resolve({ ok: false, error: msg });
      });

      rzp.open();
    });
  }, [isAuthenticated, user]);

  const cancelPlan = useCallback(async () => {
    setBillingError("");
    const res = await cancelRazorpaySubscription();
    if (!res.ok) {
      setBillingError(res.error);
      return res;
    }
    setSubscription(res.data.subscription);
    return { ok: true, subscription: res.data.subscription };
  }, []);

  const value = useMemo(
    () => ({
      subscription,
      plan: isPro ? "pro" : "free",
      status: isOwnerBypass ? "owner" : subscription?.status || "inactive",
      isPro,
      isOwnerBypass,
      currentPeriodEnd: subscription?.current_period_end || null,
      cancelAtPeriodEnd: Boolean(subscription?.cancel_at_period_end),
      loading,
      billingError,
      refreshSubscription,
      startUpgrade,
      cancelPlan
    }),
    [
      subscription,
      isPro,
      isOwnerBypass,
      loading,
      billingError,
      refreshSubscription,
      startUpgrade,
      cancelPlan
    ]
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

const FALLBACK_SUBSCRIPTION = {
  subscription: null,
  plan: "free",
  status: "inactive",
  isPro: false,
  isOwnerBypass: false,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  loading: false,
  billingError: "",
  refreshSubscription: async () => null,
  startUpgrade: async () => ({ ok: false, error: "Billing unavailable." }),
  cancelPlan: async () => ({ ok: false, error: "Billing unavailable." })
};

export function useSubscription() {
  return useContext(SubscriptionContext) || FALLBACK_SUBSCRIPTION;
}
