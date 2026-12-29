import { fromMinorUnits, toMinorUnits } from "../finance/money";
import { getTodayISO } from "../../utils/format";

const INCOME_KEYWORDS = [
  "salary",
  "freelance",
  "bonus",
  "dividend",
  "interest",
  "cashback",
  "income",
  "payout",
  "stipend",
  "gift",
  "received"
];

const REFUND_KEYWORDS = ["refund", "return", "reversal", "cashback return"];

const TRANSFER_KEYWORDS = ["transfer", "moved", "self transfer"];

const CATEGORY_HINTS = {
  food: ["coffee", "tea", "chai", "tiffin", "lunch", "dinner", "breakfast", "snack", "pizza", "burger", "cafe", "restaurant", "swiggy", "zomato", "food"],
  groceries: ["grocery", "groceries", "milk", "veggies", "vegetables", "fruits", "blinkit", "zepto", "bigbasket", "supermarket"],
  transport: ["uber", "ola", "rapido", "metro", "bus", "auto", "cab", "taxi", "train", "flight", "commute"],
  fuel: ["petrol", "diesel", "fuel", "gas", "ev charge"],
  shopping: ["amazon", "flipkart", "myntra", "shopping", "clothes", "shoes", "shirt"],
  rent: ["rent", "lease", "maintenance"],
  utilities: ["electricity", "power", "water", "wifi", "internet", "broadband", "recharge", "mobile bill", "bill"],
  entertainment: ["movie", "cinema", "netflix", "spotify", "game", "concert"],
  healthcare: ["doctor", "pharmacy", "medicine", "hospital", "clinic", "health", "tablets"],
  education: ["course", "book", "books", "tuition", "fees", "exam"],
  subscriptions: ["subscription", "icloud", "youtube", "prime", "membership"],
  salary: ["salary", "payroll", "paycheck"],
  freelance: ["freelance", "client", "invoice"],
  interest: ["interest", "fd interest", "savings interest"],
  cashback: ["cashback", "reward"]
};

const PAYMENT_HINTS = [
  { regex: /\b(phonepe|phone\s*pe)\b/i, paymentMethod: "upi", paymentDetail: "PhonePe" },
  { regex: /\b(gpay|google\s*pay)\b/i, paymentMethod: "upi", paymentDetail: "Google Pay (GPay)" },
  { regex: /\bpaytm\b/i, paymentMethod: "upi", paymentDetail: "Paytm" },
  { regex: /\bbhim\b/i, paymentMethod: "upi", paymentDetail: "BHIM" },
  { regex: /\bamazon\s*pay\b/i, paymentMethod: "upi", paymentDetail: "Amazon Pay" },
  { regex: /\bcred\b/i, paymentMethod: "upi", paymentDetail: "CRED" },
  { regex: /\bnavi\b/i, paymentMethod: "upi", paymentDetail: "Navi" },
  { regex: /\bsuper\.?money\b/i, paymentMethod: "upi", paymentDetail: "Super.money" },
  { regex: /\bwhatsapp\s*pay\b/i, paymentMethod: "upi", paymentDetail: "WhatsApp Pay" },
  { regex: /\bupi\s*autopay\b/i, paymentMethod: "auto-debit", paymentDetail: "UPI Autopay" },
  { regex: /\bupi\b/i, paymentMethod: "upi", paymentDetail: "" },
  { regex: /\bimps\b/i, paymentMethod: "bank-transfer", paymentDetail: "IMPS" },
  { regex: /\bneft\b/i, paymentMethod: "bank-transfer", paymentDetail: "NEFT" },
  { regex: /\brtgs\b/i, paymentMethod: "bank-transfer", paymentDetail: "RTGS" },
  { regex: /\bcheque\b|\bcheck\b/i, paymentMethod: "cheque", paymentDetail: "" },
  { regex: /\bdebit\s*card\b|\bdebit\b/i, paymentMethod: "debit-card", paymentDetail: "" },
  { regex: /\bcredit\s*card\b/i, paymentMethod: "credit-card", paymentDetail: "" },
  { regex: /\bcash\b/i, paymentMethod: "cash", paymentDetail: "" }
];

function detectType(lower) {
  if (REFUND_KEYWORDS.some((kw) => lower.includes(kw))) return "refund";
  if (INCOME_KEYWORDS.some((kw) => lower.includes(kw))) return "income";
  if (TRANSFER_KEYWORDS.some((kw) => lower.includes(kw))) return "transfer";
  return "expense";
}

function detectPayment(text) {
  for (const hint of PAYMENT_HINTS) {
    const match = text.match(hint.regex);
    if (match) {
      const stripped = text.replace(hint.regex, " ").replace(/\s+/g, " ").trim();
      return {
        paymentMethod: hint.paymentMethod,
        paymentDetail: hint.paymentDetail,
        stripped
      };
    }
  }
  return { paymentMethod: "", paymentDetail: "", stripped: text };
}

function matchCategoryId(lower, type, categories = []) {
  const targetCatType = type === "income" ? "income" : "expense";
  const pool = categories.filter((c) => !c.archived && c.type === targetCatType);

  const direct = pool.find((c) => lower.includes(c.name.toLowerCase()));
  if (direct) return direct.id;

  for (const [hintKey, words] of Object.entries(CATEGORY_HINTS)) {
    if (words.some((w) => lower.includes(w))) {
      const matched = pool.find((c) => c.name.toLowerCase().includes(hintKey));
      if (matched) return matched.id;
    }
  }
  return "";
}

/**
 * Parses a plain-sentence entry like "coffee 150", "tiffin 30 phonepe",
 * or "salary ₹45,000 neft" into a pre-filled TransactionModal draft.
 */
export function parseQuickAddText(rawInput, categories = []) {
  const text = String(rawInput || "").trim();
  if (!text) return null;

  const amountRegex = /(?:₹|rs\.?|inr|\$)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i;
  const match = text.match(amountRegex);

  let amount = "";
  let working = text;

  if (match) {
    const rawNum = match[1].replace(/,/g, "");
    const minor = toMinorUnits(rawNum);
    if (minor > 0) {
      amount = String(fromMinorUnits(minor));
      working = (text.slice(0, match.index) + " " + text.slice(match.index + match[0].length))
        .replace(/\s+/g, " ")
        .trim();
    }
  }

  const { paymentMethod, paymentDetail, stripped } = detectPayment(working);
  const lower = text.toLowerCase();
  const type = detectType(lower);
  const categoryId = type === "transfer" ? "" : matchCategoryId(lower, type, categories);

  // Strip trailing prepositions like "via", "by", "on", "using" left after removing payment app
  const cleanedTitle = stripped.replace(/\b(via|by|using|on|with)\s*$/i, "").trim();
  const title = cleanedTitle
    ? cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1)
    : "";

  return {
    type,
    amount,
    title,
    categoryId,
    paymentMethod,
    paymentDetail,
    date: getTodayISO()
  };
}
