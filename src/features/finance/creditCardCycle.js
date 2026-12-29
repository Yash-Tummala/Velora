function clampDay(year, monthIndex, day) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  return Math.min(Math.max(1, Number(day)), daysInMonth);
}

function toISODate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

/**
 * Returns the next occurrence ISO date for a monthly day-of-month (1–31)
 * on or after `referenceDate`.
 */
export function getNextMonthlyDayISO(dayOfMonth, referenceDate = new Date()) {
  const dayNum = Number(dayOfMonth);
  if (!Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) return null;

  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const todayDay = referenceDate.getDate();

  const thisMonthDay = clampDay(y, m, dayNum);
  if (thisMonthDay >= todayDay) {
    return toISODate(y, m, thisMonthDay);
  }

  const nextMonth = m + 1;
  const nextYear = nextMonth > 11 ? y + 1 : y;
  const normalizedMonth = nextMonth % 12;
  return toISODate(nextYear, normalizedMonth, clampDay(nextYear, normalizedMonth, dayNum));
}

export function getDaysUntilISO(targetISO, referenceDate = new Date()) {
  if (!targetISO) return null;
  const [y, m, d] = targetISO.split("-").map(Number);
  if (!y || !m || !d) return null;
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / 86400_000);
}

/**
 * Returns the exact ISO date for `dayOfMonth` within a given YYYY-MM month key.
 */
export function getDayInMonthISO(monthKey, dayOfMonth) {
  const dayNum = Number(dayOfMonth);
  if (!monthKey || !Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) return null;
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return null;
  const monthIndex = m - 1;
  return toISODate(y, monthIndex, clampDay(y, monthIndex, dayNum));
}

/**
 * Pure helper computing a credit card's next statement and payment due countdowns.
 */
export function getCardBillingCycle(card, referenceDate = new Date()) {
  const statementDate = getNextMonthlyDayISO(card?.statementDay, referenceDate);
  const dueDate = getNextMonthlyDayISO(card?.dueDay, referenceDate);
  return {
    statementDate,
    daysUntilStatement: getDaysUntilISO(statementDate, referenceDate),
    dueDate,
    daysUntilDue: getDaysUntilISO(dueDate, referenceDate)
  };
}
