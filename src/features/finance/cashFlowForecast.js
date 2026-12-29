import { fromMinorUnits, toMinorUnits } from "../../utils/ledger.js";

function parseISODate(iso) {
  if (!iso || typeof iso !== "string") return null;
  const parts = iso.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date, days) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

function advanceDate(date, frequency, interval = 1) {
  const step = Math.max(1, Number(interval) || 1);
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  switch (frequency) {
    case "daily":
      d.setDate(d.getDate() + step);
      break;
    case "weekly":
      d.setDate(d.getDate() + 7 * step);
      break;
    case "quarterly":
      d.setMonth(d.getMonth() + 3 * step);
      break;
    case "yearly":
      d.setFullYear(d.getFullYear() + step);
      break;
    case "monthly":
    default:
      d.setMonth(d.getMonth() + step);
      break;
  }
  return d;
}

function isIncomeSchedule(schedule) {
  return schedule?.type === "income" || schedule?.type === "reimbursement" || schedule?.type === "refund";
}

function isOutflowSchedule(schedule) {
  return (
    schedule?.type === "expense" ||
    schedule?.type === "credit-purchase" ||
    schedule?.type === "credit-repayment" ||
    schedule?.type === "borrowing-repayment"
  );
}

/**
 * Projects upcoming recurring cash flow from `todayISO` through `horizonDays` (default 30).
 * Identifies the lowest projected balance so the user knows what is truly "Safe to Spend".
 */
export function computeCashFlowForecast({
  currentAvailable = 0,
  recurringSchedules = [],
  horizonDays = 30,
  todayISO
} = {}) {
  const today = parseISODate(todayISO) || new Date();
  today.setHours(0, 0, 0, 0);
  const endDate = addDays(today, Math.max(1, horizonDays));
  const endISO = formatISODate(endDate);
  const startISO = formatISODate(today);

  const upcomingEvents = [];

  for (const schedule of recurringSchedules || []) {
    if (!schedule || schedule.status === "paused" || schedule.active === false) continue;
    const isIn = isIncomeSchedule(schedule);
    const isOut = isOutflowSchedule(schedule);
    if (!isIn && !isOut) continue;

    const amountMinor = toMinorUnits(Math.abs(Number(schedule.amount) || 0));
    if (amountMinor <= 0) continue;

    let cursor = parseISODate(schedule.nextDueDate || schedule.startDate);
    if (!cursor) continue;

    // Fast-forward occurrences before today (cap iterations for safety)
    let guard = 0;
    while (cursor < today && guard < 400) {
      cursor = advanceDate(cursor, schedule.frequency, schedule.interval);
      guard += 1;
    }

    const scheduleEnd = schedule.endDate ? parseISODate(schedule.endDate) : null;

    while (cursor <= endDate && guard < 500) {
      if (scheduleEnd && cursor > scheduleEnd) break;
      upcomingEvents.push({
        id: `${schedule.id}-${formatISODate(cursor)}`,
        scheduleId: schedule.id,
        title: schedule.title || "Recurring item",
        date: formatISODate(cursor),
        direction: isIn ? "in" : "out",
        amountMinor,
        amount: fromMinorUnits(amountMinor)
      });
      cursor = advanceDate(cursor, schedule.frequency, schedule.interval);
      guard += 1;
    }
  }

  upcomingEvents.sort((a, b) => a.date.localeCompare(b.date) || (a.direction === "in" ? -1 : 1));

  let runningMinor = toMinorUnits(Number(currentAvailable) || 0);
  let lowestMinor = runningMinor;
  let lowestDate = startISO;
  let totalInMinor = 0;
  let totalOutMinor = 0;
  let nextPayday = null;

  for (const evt of upcomingEvents) {
    if (evt.direction === "in") {
      runningMinor += evt.amountMinor;
      totalInMinor += evt.amountMinor;
      if (!nextPayday) nextPayday = { date: evt.date, title: evt.title, amount: evt.amount };
    } else {
      runningMinor -= evt.amountMinor;
      totalOutMinor += evt.amountMinor;
    }

    if (runningMinor < lowestMinor) {
      lowestMinor = runningMinor;
      lowestDate = evt.date;
    }
  }

  const safeToSpendMinor = Math.max(0, lowestMinor);

  return {
    startISO,
    endISO,
    horizonDays,
    startingBalance: fromMinorUnits(toMinorUnits(Number(currentAvailable) || 0)),
    upcomingIncome: fromMinorUnits(totalInMinor),
    upcomingBills: fromMinorUnits(totalOutMinor),
    projectedEndingBalance: fromMinorUnits(runningMinor),
    lowestProjectedBalance: fromMinorUnits(lowestMinor),
    lowestBalanceDate: lowestDate,
    safeToSpend: fromMinorUnits(safeToSpendMinor),
    willGoNegative: lowestMinor < 0,
    nextPayday,
    upcomingEvents
  };
}
