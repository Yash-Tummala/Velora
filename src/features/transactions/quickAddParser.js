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
  food: ["coffee", "tea", "chai", "lunch", "dinner", "breakfast", "snack", "pizza", "burger", "cafe", "restaurant", "swiggy", "zomato", "food"],
  groceries: ["grocery", "groceries", "milk", "veggies", "vegetables", "fruits", "blinkit", "zepto", "bigbasket", "supermarket"],
  transport: ["uber", "ola", "rapido", "metro", "bus", "auto", "cab", "taxi", "train", "flight", "commute"],
  fuel: ["petrol", "diesel", "fuel", "gas", "ev charge"],
  shopping: ["amazon", "flipkart", "myntra", "shopping", "clothes", "shoes", "shirt"],
  rent: ["rent", "lease", "maintenance"],
  utilities: ["electricity", "power", "water", "wifi", "internet", "broadband", "recharge", "mobile bill", "bill"],
  entertainment: ["movie", "cinema", "netflix", "spotify", "game", "concert"],
  healthcare: ["doctor", "pharmacy", "medicine", "hospital", "clinic", "health"],
  education: ["course", "book", "books", "tuition", "fees", "exam"],
  subscriptions: ["subscription", "icloud", "youtube", "prime", "membership"],
  salary: ["salary", "payroll", "paycheck"],
  freelance: ["freelance", "client", "invoice"],
  interest: ["interest", "fd interest", "savings interest"],
  cashback: ["cashback", "reward"]
};

function detectType(lower) {
  if (REFUND_KEYWORDS.some((kw) => lower.includes(kw))) return "refund";
  if (INCOME_KEYWORDS.some((kw) => lower.includes(kw))) return "income";
  if (TRANSFER_KEYWORDS.some((kw) => lower.includes(kw))) return "transfer";
  return "expense";
}

function matchCategoryId(lower, type, categories = []) {
  const targetCatType = type === "income" ? "income" : "expense";
  const pool = categories.filter((c) => !c.archived && c.type === targetCatType);

  // 1. Direct name match against user's real categories
  const direct = pool.find((c) => lower.includes(c.name.toLowerCase()));
  if (direct) return direct.id;

  // 2. Keyword hint match mapped to user's real categories
  for (const [hintKey, words] of Object.entries(CATEGORY_HINTS)) {
    if (words.some((w) => lower.includes(w))) {
      const matched = pool.find((c) => c.name.toLowerCase().includes(hintKey));
      if (matched) return matched.id;
    }
  }
  return "";
}

/**
 * Parses a plain-sentence entry like "coffee 150" or "salary ₹45,000"
 * into a pre-filled TransactionModal draft (never auto-saves without review).
 */
export function parseQuickAddText(rawInput, categories = []) {
  const text = String(rawInput || "").trim();
  if (!text) return null;

  // Extract first monetary number (handles ₹, Rs, commas, decimals)
  const amountRegex = /(?:₹|rs\.?|inr|\$)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i;
  const match = text.match(amountRegex);

  let amount = "";
  let cleanedTitle = text;

  if (match) {
    const rawNum = match[1].replace(/,/g, "");
    const minor = toMinorUnits(rawNum);
    if (minor > 0) {
      amount = String(fromMinorUnits(minor));
      cleanedTitle = (text.slice(0, match.index) + " " + text.slice(match.index + match[0].length))
        .replace(/\s+/g, " ")
        .trim();
    }
  }

  const lower = text.toLowerCase();
  const type = detectType(lower);
  const categoryId = type === "transfer" ? "" : matchCategoryId(lower, type, categories);

  // Capitalize first letter of title cleanly
  const title = cleanedTitle
    ? cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1)
    : "";

  return {
    type,
    amount,
    title,
    categoryId,
    date: getTodayISO()
  };
}
