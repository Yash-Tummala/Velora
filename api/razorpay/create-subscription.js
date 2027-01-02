import {
  applyCors,
  getAuthenticatedUser,
  getServerConfig,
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
      "razorpayPlanId",
      "supabaseUrl",
      "supabaseServiceRoleKey"
    ])
  ) {
    return res.status(503).json({
      error: "Razorpay billing is not configured on this server yet."
    });
  }

  const { user, error: authError } = await getAuthenticatedUser(req, cfg);
  if (authError || !user) {
    return res.status(401).json({ error: authError || "Unauthorized." });
  }

  try {
    const subscriptionBody = {
      plan_id: cfg.razorpayPlanId,
      total_count: 120, // 10 years max monthly cycles; user can cancel anytime
      quantity: 1,
      customer_notify: 1,
      notes: {
        user_id: user.id,
        email: user.email || ""
      }
    };
    if (cfg.razorpayOfferId) {
      subscriptionBody.offer_id = cfg.razorpayOfferId;
    }

    const rzpRes = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: {
        Authorization: razorpayAuthHeader(cfg.razorpayKeyId, cfg.razorpayKeySecret),
        "Content-Type": "application/json"
      },
      body: JSON.stringify(subscriptionBody)
    });

    const subscription = await rzpRes.json();
    if (!rzpRes.ok || !subscription?.id) {
      return res.status(502).json({
        error: subscription?.error?.description || "Could not create Razorpay subscription."
      });
    }

    // Store pending link so webhook & verification can trace user_id securely
    await upsertSubscriptionRow(cfg, {
      user_id: user.id,
      plan: "free",
      status: subscription.status || "created",
      razorpay_subscription_id: subscription.id,
      cancel_at_period_end: false
    });

    return res.status(200).json({
      subscriptionId: subscription.id,
      keyId: cfg.razorpayKeyId,
      planId: cfg.razorpayPlanId
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Unexpected server error." });
  }
}
