import {
  applyCors,
  epochToIso,
  getAuthenticatedUser,
  getServerConfig,
  hmacSha256Hex,
  isConfigReady,
  razorpayAuthHeader,
  safeCompareHex,
  upsertSubscriptionRow
} from "./_helpers.js";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const cfg = getServerConfig();
  if (
    !isConfigReady(cfg, [
      "razorpayKeyId",
      "razorpayKeySecret",
      "supabaseUrl",
      "supabaseServiceRoleKey"
    ])
  ) {
    return res.status(503).json({ error: "Razorpay billing is not configured on this server yet." });
  }

  const { user, error: authError } = await getAuthenticatedUser(req, cfg);
  if (authError || !user) {
    return res.status(401).json({ error: authError || "Unauthorized." });
  }

  const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } = req.body || {};
  if (!razorpay_payment_id || !razorpay_subscription_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing Razorpay payment verification fields." });
  }

  // Verify HMAC-SHA256 signature for subscription checkout
  const expected = hmacSha256Hex(
    `${razorpay_payment_id}|${razorpay_subscription_id}`,
    cfg.razorpayKeySecret
  );

  if (!safeCompareHex(expected, razorpay_signature)) {
    return res.status(400).json({ error: "Invalid payment signature. Verification failed." });
  }

  try {
    // Double-check subscription state & ownership directly with Razorpay
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(razorpay_subscription_id)}`,
      {
        headers: {
          Authorization: razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret)
        }
      }
    );

    const sub = await rzpRes.json();
    if (!rzpRes.ok || !sub?.id) {
      return res.status(502).json({ error: "Could not confirm subscription status with Razorpay." });
    }

    if (sub.notes?.user_id && sub.notes.user_id !== user.id) {
      return res.status(403).json({ error: "Subscription does not belong to this account." });
    }

    const activeLike = ["active", "authenticated", "pending"].includes(sub.status);
    const dbRes = await upsertSubscriptionRow(cfg, {
      user_id: user.id,
      plan: activeLike ? "pro" : "free",
      status: activeLike ? "active" : sub.status || "inactive",
      razorpay_subscription_id: sub.id,
      razorpay_payment_id,
      razorpay_customer_id: sub.customer_id || null,
      current_period_end: epochToIso(sub.current_end),
      cancel_at_period_end: false
    });

    if (!dbRes.ok) {
      return res.status(500).json({ error: dbRes.error });
    }

    return res.status(200).json({ ok: true, subscription: dbRes.data });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Unexpected verification error." });
  }
}
