import {
  epochToIso,
  getServerConfig,
  getSubscriptionByRazorpayId,
  hmacSha256Hex,
  isConfigReady,
  safeCompareHex,
  upsertSubscriptionRow
} from "./_helpers.js";

// Disable automatic body parsing so we can verify Razorpay's exact raw JSON signature
export const config = {
  api: {
    bodyParser: false
  }
};

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const cfg = getServerConfig();
  if (
    !isConfigReady(cfg, [
      "razorpayWebhookSecret",
      "supabaseUrl",
      "supabaseServiceRoleKey"
    ])
  ) {
    return res.status(503).json({ error: "Webhook secret is not configured yet." });
  }

  const signature = req.headers["x-razorpay-signature"] || "";
  const rawBody = await readRawBody(req);
  const expected = hmacSha256Hex(rawBody, cfg.razorpayWebhookSecret);

  if (!safeCompareHex(expected, String(signature))) {
    return res.status(400).json({ error: "Invalid webhook signature." });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }

  const eventName = event?.event || "";
  const subEntity = event?.payload?.subscription?.entity;
  const paymentEntity = event?.payload?.payment?.entity;

  if (!subEntity?.id) {
    return res.status(200).json({ ok: true, ignored: true });
  }

  const existing = await getSubscriptionByRazorpayId(cfg, subEntity.id);
  const userId = subEntity.notes?.user_id || existing?.user_id;
  if (!userId) {
    return res.status(200).json({ ok: true, ignored: "No matching user_id" });
  }

  const isActiveEvent =
    eventName === "subscription.activated" ||
    eventName === "subscription.charged" ||
    eventName === "subscription.resumed";
  const isEndEvent =
    eventName === "subscription.halted" ||
    eventName === "subscription.cancelled" ||
    eventName === "subscription.completed" ||
    eventName === "subscription.expired";

  if (!isActiveEvent && !isEndEvent) {
    return res.status(200).json({ ok: true, ignored: eventName });
  }

  const nextPlan = isActiveEvent ? "pro" : "free";
  const nextStatus = isActiveEvent ? "active" : subEntity.status || eventName.replace("subscription.", "");

  const dbRes = await upsertSubscriptionRow(cfg, {
    user_id: userId,
    plan: nextPlan,
    status: nextStatus,
    razorpay_subscription_id: subEntity.id,
    razorpay_payment_id: paymentEntity?.id || existing?.razorpay_payment_id || null,
    razorpay_customer_id: subEntity.customer_id || existing?.razorpay_customer_id || null,
    current_period_end: epochToIso(subEntity.current_end) || existing?.current_period_end || null,
    cancel_at_period_end: eventName === "subscription.cancelled" ? true : Boolean(existing?.cancel_at_period_end && isActiveEvent)
  });

  if (!dbRes.ok) {
    return res.status(500).json({ error: dbRes.error });
  }

  return res.status(200).json({ ok: true, event: eventName });
}
