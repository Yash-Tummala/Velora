import { supabase } from "./supabaseClient";

const RAZORPAY_CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
const DEFAULT_REMOTE_BILLING_API = "https://velora-phi-amber.vercel.app";

export const PRO_PRICE_INR = 99;
export const PRO_PLAN_NAME = "Velora Pro";

function resolveBillingApiUrl(path) {
  const configured = String(import.meta.env.VITE_BILLING_API_BASE || "").trim().replace(/\/+$/, "");
  if (configured) return `${configured}${path}`;

  if (typeof window !== "undefined") {
    const host = window.location.hostname || "";
    const isLocalOrVercel =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".vercel.app");
    if (!isLocalOrVercel) {
      return `${DEFAULT_REMOTE_BILLING_API}${path}`;
    }
  }
  return path;
}

/**
 * Pure helper: parses comma-separated owner/admin emails from VITE_OWNER_EMAILS.
 */
export function parseOwnerEmails(raw = import.meta.env.VITE_OWNER_EMAILS || "") {
  return String(raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isOwnerEmail(email, ownerEmails = parseOwnerEmails()) {
  if (!email) return false;
  return ownerEmails.includes(String(email).trim().toLowerCase());
}

/**
 * Pure helper: checks whether a subscription row grants active Pro access.
 */
export function isSubscriptionEntitled(row) {
  if (!row) return false;
  if (row.plan !== "pro") return false;
  if (row.status === "active" || row.status === "authenticated") return true;
  if (row.cancel_at_period_end && row.current_period_end) {
    return Date.parse(row.current_period_end) > Date.now();
  }
  return false;
}

export async function fetchUserSubscription(userId) {
  if (!supabase || !userId) {
    return { ok: true, data: null };
  }

  const { data, error } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message || "Could not load subscription status.", data: null };
  }

  return { ok: true, data: data || null };
}

let scriptPromise = null;
export function loadRazorpayScript() {
  if (typeof window === "undefined") {
    return Promise.resolve(false);
  }
  if (window.Razorpay) {
    return Promise.resolve(true);
  }
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = RAZORPAY_CHECKOUT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

async function getAccessToken() {
  if (!supabase) return "";
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || "";
}

async function postBillingApi(path, body = {}) {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, error: "Please sign in first." };
  }

  let res;
  try {
    res = await fetch(resolveBillingApiUrl(path), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
  } catch {
    return { ok: false, error: "Could not reach billing server. Please check your connection and try again." };
  }

  const contentType = res.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await res.json().catch(() => ({}))
    : {};

  if (!res.ok) {
    return { ok: false, error: payload?.error || `Billing request failed (${res.status}).` };
  }
  if (!contentType.includes("application/json")) {
    return { ok: false, error: "Billing endpoint returned an unexpected response." };
  }

  return { ok: true, data: payload };
}

export function createRazorpaySubscription() {
  return postBillingApi("/api/razorpay/create-subscription");
}

export function verifyRazorpaySubscription(verificationFields) {
  return postBillingApi("/api/razorpay/verify-subscription", verificationFields);
}

export function cancelRazorpaySubscription() {
  return postBillingApi("/api/razorpay/cancel-subscription");
}
