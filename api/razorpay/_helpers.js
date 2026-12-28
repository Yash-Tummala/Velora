import crypto from "crypto";

export function getRequiredEnv(name) {
  const value = String(process.env[name] || "").trim();
  return value || null;
}

export function getServerConfig() {
  return {
    razorpayKeyId: getRequiredEnv("RAZORPAY_KEY_ID"),
    razorpayKeySecret: getRequiredEnv("RAZORPAY_KEY_SECRET"),
    razorpayPlanId: getRequiredEnv("RAZORPAY_PLAN_ID"),
    razorpayOfferId: getRequiredEnv("RAZORPAY_OFFER_ID"),
    razorpayWebhookSecret: getRequiredEnv("RAZORPAY_WEBHOOK_SECRET"),
    supabaseUrl: getRequiredEnv("SUPABASE_URL") || getRequiredEnv("VITE_SUPABASE_URL"),
    supabaseServiceRoleKey: getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY")
  };
}

export function isConfigReady(cfg, keys = []) {
  return keys.every((k) => Boolean(cfg[k]));
}

export function safeCompareHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hmacSha256Hex(payload, secret) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function razorpayAuthHeader(keyId, keySecret) {
  const encoded = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  return `Basic ${encoded}`;
}

/**
 * Verifies the caller's Supabase JWT using Supabase Auth REST API.
 * Prevents any client from spoofing another user's user_id.
 */
export async function getAuthenticatedUser(req, cfg) {
  const authHeader = req.headers.authorization || req.headers.Authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { user: null, error: "Missing authorization token." };
  }

  const res = await fetch(`${cfg.supabaseUrl}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: cfg.supabaseServiceRoleKey
    }
  });

  if (!res.ok) {
    return { user: null, error: "Invalid or expired session. Please sign in again." };
  }

  const user = await res.json();
  if (!user?.id) {
    return { user: null, error: "Unable to identify authenticated user." };
  }

  return { user, error: null };
}

/**
 * Server-side upsert into public.subscriptions using Supabase Service Role Key.
 */
export async function upsertSubscriptionRow(cfg, row) {
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/subscriptions?on_conflict=user_id`,
    {
      method: "POST",
      headers: {
        apikey: cfg.supabaseServiceRoleKey,
        Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation"
      },
      body: JSON.stringify({
        ...row,
        updated_at: new Date().toISOString()
      })
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return { ok: false, error: text || "Failed to update subscription record." };
  }

  const data = await res.json().catch(() => []);
  return { ok: true, data: Array.isArray(data) ? data[0] : data };
}

export async function getSubscriptionRow(cfg, userId) {
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=*`,
    {
      headers: {
        apikey: cfg.supabaseServiceRoleKey,
        Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`
      }
    }
  );

  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? rows[0] || null : null;
}

export async function getSubscriptionByRazorpayId(cfg, subId) {
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/subscriptions?razorpay_subscription_id=eq.${encodeURIComponent(subId)}&select=*`,
    {
      headers: {
        apikey: cfg.supabaseServiceRoleKey,
        Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`
      }
    }
  );

  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? rows[0] || null : null;
}

export function epochToIso(epochSeconds) {
  if (!epochSeconds || !Number.isFinite(Number(epochSeconds))) return null;
  return new Date(Number(epochSeconds) * 1000).toISOString();
}
