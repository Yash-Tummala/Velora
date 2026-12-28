export function formatCurrency(amount, currency = "INR") {
  const num = Number(amount || 0);
  const safe = Object.is(num, -0) ? 0 : num;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(safe);
}

export function formatSignedCurrency(amount, currency = "INR") {
  const num = Number(amount || 0);
  if (Math.abs(num) < 0.005) return formatCurrency(0, currency);
  const prefix = num > 0 ? "+" : "-";
  return `${prefix}${formatCurrency(Math.abs(num), currency)}`;
}

export function createId() {
  return globalThis.crypto?.randomUUID?.() ||
    `vl-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function formatDate(isoDate) {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

export function formatDateGroupLabel(isoDate) {
  const today = getTodayISO();
  if (isoDate === today) return "Today";
  const yDate = new Date();
  yDate.setDate(yDate.getDate() - 1);
  const yesterday = `${yDate.getFullYear()}-${String(yDate.getMonth() + 1).padStart(2, "0")}-${String(yDate.getDate()).padStart(2, "0")}`;
  if (isoDate === yesterday) return "Yesterday";
  return formatDate(isoDate);
}

export function formatMonthLabel(monthKey) {
  if (!monthKey) return "";
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, 1);
  if (Number.isNaN(date.getTime())) return monthKey;
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric"
  }).format(date);
}

export function getGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

export function getDayBanner(date = new Date()) {
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(date).toUpperCase();
  const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date).toUpperCase();
  return `${weekday}, ${dayMonth} · YOUR FINANCIAL SPACE`;
}
