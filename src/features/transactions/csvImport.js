import { TRANSACTION_TYPES } from "../finance/types.js";
import { toMinorUnits } from "../../utils/ledger.js";

/**
 * RFC-4180 compliant CSV tokenizer returning array of row arrays.
 * Handles quoted fields, escaped quotes (""), CRLF/LF, and BOM.
 */
export function parseCSVText(text = "") {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  // Drop fully empty trailing/blank lines
  return rows.filter((r) => r.some((cell) => cell !== ""));
}

/**
 * Skips bank preamble lines (like "Account Statement for...") and finds the
 * most likely header row containing date/description/amount-like columns.
 */
export function extractCSVTable(text = "") {
  const rows = parseCSVText(text);
  if (rows.length === 0) return { headers: [], dataRows: [] };

  let headerIdx = 0;
  for (let i = 0; i < Math.min(rows.length, 12); i += 1) {
    const lower = rows[i].map((c) => c.toLowerCase());
    const hasDate = lower.some((c) => c.includes("date") || c === "dt");
    const hasDesc = lower.some((c) =>
      ["description", "narration", "particulars", "details", "remarks", "merchant"].some((k) => c.includes(k))
    );
    const hasAmt = lower.some((c) =>
      ["debit", "credit", "withdrawal", "deposit", "amount"].some((k) => c.includes(k))
    );
    if (hasDate && (hasDesc || hasAmt)) {
      headerIdx = i;
      break;
    }
  }

  const headers = rows[headerIdx] || [];
  const dataRows = rows.slice(headerIdx + 1).filter((r) => r.length >= 2);
  return { headers, dataRows };
}

function findHeaderIndex(headers, patterns) {
  const lower = headers.map((h) => String(h || "").toLowerCase().trim());
  for (const pattern of patterns) {
    const exact = lower.findIndex((h) => h === pattern);
    if (exact !== -1) return exact;
  }
  for (const pattern of patterns) {
    const partial = lower.findIndex((h) => h.includes(pattern));
    if (partial !== -1) return partial;
  }
  return -1;
}

/**
 * Auto-detects column mapping for SBI, Axis, ICICI, HDFC and generic CSV exports.
 */
export function detectColumnMapping(headers = []) {
  return {
    date: findHeaderIndex(headers, ["txn date", "transaction date", "value date", "value dt", "date"]),
    description: findHeaderIndex(headers, ["narration", "description", "particulars", "transaction remarks", "remarks", "details", "merchant"]),
    debit: findHeaderIndex(headers, ["withdrawal amt", "withdrawal", "debit amount", "debit", "paid out", "dr"]),
    credit: findHeaderIndex(headers, ["deposit amt", "deposit", "credit amount", "credit", "paid in", "cr"]),
    amount: findHeaderIndex(headers, ["transaction amount", "txn amount", "amount"]),
    type: findHeaderIndex(headers, ["cr/dr", "dr/cr", "type"])
  };
}

const MONTH_MAP = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
};

/**
 * Parses common ISO and Indian bank date formats into YYYY-MM-DD.
 */
export function parseFlexibleDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    const [, y, mo, d] = m;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    let [, d, mo, y] = m;
    if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`;
    const numM = Number(mo);
    const numD = Number(d);
    if (numM >= 1 && numM <= 12 && numD >= 1 && numD <= 31) {
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }

  // DD MMM YYYY or DD-MMM-YYYY
  m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s,]?\s*(\d{2,4})/);
  if (m) {
    let [, d, mon, y] = m;
    const mo = MONTH_MAP[mon.toLowerCase()];
    if (mo) {
      if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`;
      return `${y}-${mo}-${d.padStart(2, "0")}`;
    }
  }

  return "";
}

/**
 * Parses currency strings like "₹1,250.50", "(500.00)", "1200 Dr".
 */
export function parseFlexibleAmount(raw) {
  const s = String(raw || "").trim();
  if (!s) return NaN;
  const isParenNegative = /^\(.*\)$/.test(s);
  const cleaned = s
    .replace(/[₹$,\s]/g, "")
    .replace(/[()]/g, "")
    .replace(/(dr|cr)\.?$/i, "");
  if (!cleaned || cleaned === "-") return NaN;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return NaN;
  return isParenNegative ? -Math.abs(num) : num;
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDuplicateFingerprint(date, amount, type, title) {
  const amtMinor = toMinorUnits(Math.abs(Number(amount) || 0));
  return `${date || ""}|${amtMinor}|${type || ""}|${normalizeText(title)}`;
}

/**
 * Builds a structured import preview with automatic duplicate detection against
 * existing transactions (exact fingerprint + same-date/same-amount/same-direction match).
 */
export function buildImportPreview(dataRows = [], mapping = {}, existingTransactions = []) {
  const exactSet = new Set();
  const looseSet = new Set();

  for (const tx of existingTransactions || []) {
    if (!tx || !tx.date) continue;
    const amtMinor = toMinorUnits(Math.abs(Number(tx.amount) || 0));
    exactSet.add(buildDuplicateFingerprint(tx.date, tx.amount, tx.type, tx.title));
    looseSet.add(`${tx.date}|${amtMinor}|${tx.type}`);
  }

  const seenInFile = new Set();
  const rows = [];

  dataRows.forEach((cols, index) => {
    const rawDate = mapping.date >= 0 ? cols[mapping.date] : "";
    const rawDesc = mapping.description >= 0 ? cols[mapping.description] : "";
    const rawDebit = mapping.debit >= 0 ? cols[mapping.debit] : "";
    const rawCredit = mapping.credit >= 0 ? cols[mapping.credit] : "";
    const rawAmount = mapping.amount >= 0 ? cols[mapping.amount] : "";
    const rawType = mapping.type >= 0 ? String(cols[mapping.type] || "").toLowerCase() : "";

    const date = parseFlexibleDate(rawDate);
    const title = String(rawDesc || "").trim() || "Bank transaction";

    let type = TRANSACTION_TYPES.EXPENSE;
    let amount = NaN;

    const debitNum = parseFlexibleAmount(rawDebit);
    const creditNum = parseFlexibleAmount(rawCredit);
    const singleAmt = parseFlexibleAmount(rawAmount);

    if (Number.isFinite(creditNum) && creditNum > 0) {
      type = TRANSACTION_TYPES.INCOME;
      amount = creditNum;
    } else if (Number.isFinite(debitNum) && debitNum > 0) {
      type = TRANSACTION_TYPES.EXPENSE;
      amount = debitNum;
    } else if (Number.isFinite(singleAmt) && singleAmt !== 0) {
      if (rawType.includes("cr") || rawType.includes("credit") || rawType.includes("income") || rawType.includes("dep")) {
        type = TRANSACTION_TYPES.INCOME;
        amount = Math.abs(singleAmt);
      } else if (rawType.includes("dr") || rawType.includes("debit") || rawType.includes("exp") || rawType.includes("with")) {
        type = TRANSACTION_TYPES.EXPENSE;
        amount = Math.abs(singleAmt);
      } else if (singleAmt < 0) {
        type = TRANSACTION_TYPES.EXPENSE;
        amount = Math.abs(singleAmt);
      } else {
        type = TRANSACTION_TYPES.INCOME;
        amount = singleAmt;
      }
    }

    let error = "";
    if (!date) error = "Invalid date";
    else if (!Number.isFinite(amount) || amount <= 0) error = "Invalid or zero amount";

    const amtMinor = Number.isFinite(amount) ? toMinorUnits(amount) : 0;
    const fp = buildDuplicateFingerprint(date, amount, type, title);
    const looseKey = `${date}|${amtMinor}|${type}`;

    const isDuplicate =
      !error && (exactSet.has(fp) || seenInFile.has(fp) || looseSet.has(looseKey));

    if (!error) seenInFile.add(fp);

    rows.push({
      rowIndex: index,
      date,
      title,
      amount: Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0,
      type,
      categoryId: "",
      isDuplicate,
      error,
      selected: !error && !isDuplicate
    });
  });

  const newCount = rows.filter((r) => !r.error && !r.isDuplicate).length;
  const duplicateCount = rows.filter((r) => r.isDuplicate).length;
  const invalidCount = rows.filter((r) => Boolean(r.error)).length;
  const selectedCount = rows.filter((r) => r.selected).length;

  return { rows, newCount, duplicateCount, invalidCount, selectedCount };
}
