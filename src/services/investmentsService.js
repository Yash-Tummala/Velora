import { createId } from "../utils/format";

const INVESTMENTS_KEY = "velora-investments";

export const INVESTMENT_TYPES = [
  { value: "fd", label: "Fixed Deposit (FD)", color: "#38bdf8" },
  { value: "mutual-fund", label: "Mutual Fund / SIP", color: "#8b5cf6" },
  { value: "ppf-epf", label: "PPF / EPF", color: "#10b981" },
  { value: "gold", label: "Gold / SGB", color: "#f59e0b" },
  { value: "stocks", label: "Stocks / ETF", color: "#ec4899" },
  { value: "other", label: "Bonds / Other", color: "#94a3b8" }
];

export function getInvestmentTypeMeta(type) {
  return INVESTMENT_TYPES.find((t) => t.value === type) || INVESTMENT_TYPES[INVESTMENT_TYPES.length - 1];
}

export function loadInvestments() {
  try {
    const raw = localStorage.getItem(INVESTMENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInvestments(list) {
  try {
    localStorage.setItem(INVESTMENTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
  return list;
}

export function createInvestmentRecord(input = {}) {
  const now = new Date().toISOString();
  return {
    id: input.id || createId("inv"),
    name: String(input.name || "").trim(),
    assetType: input.assetType || "mutual-fund",
    institution: String(input.institution || "").trim(),
    investedAmount: Math.max(0, Number(input.investedAmount) || 0),
    currentValue: Math.max(0, Number(input.currentValue) || 0),
    maturityDate: input.maturityDate || "",
    notes: String(input.notes || "").trim(),
    createdAt: input.createdAt || now,
    updatedAt: now
  };
}

export function computeInvestmentSummary(investments = []) {
  let totalInvested = 0;
  let totalCurrent = 0;
  const byType = new Map();

  for (const inv of investments) {
    const invested = Number(inv?.investedAmount) || 0;
    const current = Number(inv?.currentValue) || 0;
    totalInvested += invested;
    totalCurrent += current;
    const typeKey = inv?.assetType || "other";
    byType.set(typeKey, (byType.get(typeKey) || 0) + current);
  }

  const gainLoss = totalCurrent - totalInvested;
  const gainLossPct = totalInvested > 0 ? (gainLoss / totalInvested) * 100 : 0;

  const allocation = Array.from(byType.entries())
    .map(([type, value]) => ({
      type,
      ...getInvestmentTypeMeta(type),
      value,
      sharePct: totalCurrent > 0 ? (value / totalCurrent) * 100 : 0
    }))
    .sort((a, b) => b.value - a.value);

  return {
    count: investments.length,
    totalInvested: Math.round(totalInvested * 100) / 100,
    totalCurrent: Math.round(totalCurrent * 100) / 100,
    gainLoss: Math.round(gainLoss * 100) / 100,
    gainLossPct: Math.round(gainLossPct * 10) / 10,
    allocation
  };
}
