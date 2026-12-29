export function isValidUpiId(upiId) {
  const clean = String(upiId || "").trim();
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(clean);
}

/**
 * Builds a standard NPCI UPI deep link (`upi://pay?...`) that opens
 * Google Pay, PhonePe, Paytm, BHIM, etc. with exact amount pre-filled.
 */
export function buildUpiDeepLink({ upiId, name = "", amount = 0, note = "" }) {
  const cleanUpi = String(upiId || "").trim();
  if (!isValidUpiId(cleanUpi)) return "";

  const params = new URLSearchParams();
  params.set("pa", cleanUpi);
  if (name.trim()) params.set("pn", name.trim().slice(0, 60));
  const numAmount = Number(amount);
  if (Number.isFinite(numAmount) && numAmount > 0) {
    params.set("am", numAmount.toFixed(2));
  }
  params.set("cu", "INR");
  if (note.trim()) params.set("tn", note.trim().slice(0, 80));

  return `upi://pay?${params.toString()}`;
}
