import {
  applyCors,
  epochToIso,
  getAuthenticatedUser,
  getServerConfig,
  getSubscriptionRow,
  isConfigReady,
  razorpayAuthHeader,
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

  const existing = await getSubscriptionRow(cfg, user.id);
  const subId = existing?.razorpay_subscription_id;
  if (!subId) {
    return res.status(404).json({ error: "No active Razorpay subscription found for this account." });
  }

  try {
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subId)}/cancel`,
      {
        method: "POST",
        headers: {
          Authorization: razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ cancel_at_cycle_end: 1 })
      }
    );

    const sub = await rzpRes.json();
    if (!rzpRes.ok) {
      return res.status(502).json({
        error: sub?.error?.description || "Could not cancel subscription with Razorpay."
      });
    }

    const dbRes = await upsertSubscriptionRow(cfg, {
      user_id: user.id,
      plan: existing.plan,
      status: sub.status === "cancelled" ? "cancelled" : existing.status,
      razorpay_subscription_id: subId,
      current_period_end: epochToIso(sub.current_end) || existing.current_period_end,
      cancel_at_period_end: true
    });

    if (!dbRes.ok) {
      return res.status(500).json({ error: dbRes.error });
    }

    return res.status(200).json({ ok: true, subscription: dbRes.data });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Unexpected cancellation error." });
  }
}
