import {
  addDays,
  addMonths,
  addQuarters,
  addWeeks,
  addYears,
  endOfMonth,
  format,
  isAfter,
  isBefore,
  isValid,
  parseISO,
  startOfMonth
} from "date-fns";
import { fromMinorUnits, toMinorUnits } from "../finance/money.js";
import { getDayInMonthISO } from "../finance/creditCardCycle.js";

export const RECURRING_FREQUENCIES = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom (every N days)" }
];

function advanceDate(date, frequency, intervalDays = 30) {
  switch (frequency) {
    case "daily":
      return addDays(date, 1);
    case "weekly":
      return addWeeks(date, 1);
    case "monthly":
      return addMonths(date, 1);
    case "quarterly":
      return addQuarters(date, 1);
    case "yearly":
      return addYears(date, 1);
    case "custom":
      return addDays(date, Math.max(1, Number(intervalDays) || 1));
    default:
      return addMonths(date, 1);
  }
}

/**
 * Generates projected occurrence ISO dates for a recurring schedule within
 * `[rangeStartISO, rangeEndISO]`. Never mutates balances or transactions.
 */
export function getOccurrencesInRange(schedule, rangeStartISO, rangeEndISO, maxIterations = 400) {
  if (!schedule || schedule.status === "paused" || !schedule.startDate) return [];

  const start = parseISO(schedule.startDate);
  const rangeStart = parseISO(rangeStartISO);
  const rangeEnd = parseISO(rangeEndISO);
  const endBound = schedule.endDate ? parseISO(schedule.endDate) : null;

  if (!isValid(start) || !isValid(rangeStart) || !isValid(rangeEnd)) return [];
  if (isAfter(start, rangeEnd)) return [];

  const results = [];
  let cursor = start;
  let guard = 0;

  while (guard < maxIterations) {
    guard += 1;
    if (isAfter(cursor, rangeEnd)) break;
    if (endBound && isValid(endBound) && isAfter(cursor, endBound)) break;

    if (!isBefore(cursor, rangeStart)) {
      results.push(format(cursor, "yyyy-MM-dd"));
    }
    const next = advanceDate(cursor, schedule.frequency, schedule.intervalDays);
    if (!isAfter(next, cursor)) break;
    cursor = next;
  }

  return results;
}

/**
 * Duplicate-prevention check: ensures a schedule cannot generate two transactions
 * for the same occurrence date.
 */
export function isOccurrencePosted(schedule, dateISO, transactions = []) {
  if (!schedule || !dateISO) return false;
  if (Array.isArray(schedule.postedDates) && schedule.postedDates.includes(dateISO)) {
    return true;
  }
  return transactions.some(
    (tx) => tx.recurringScheduleId === schedule.id && tx.date === dateISO
  );
}

/**
 * Finds the next unposted due occurrence date on or after `schedule.startDate`
 * up to `upToISO` (default today). Returns `null` if none is currently due.
 */
export function getNextDueOccurrence(schedule, transactions = [], todayISO = format(new Date(), "yyyy-MM-dd")) {
  if (!schedule || schedule.status === "paused") return null;
  const occurrences = getOccurrencesInRange(schedule, schedule.startDate, todayISO);
  for (const dateISO of occurrences) {
    if (!isOccurrencePosted(schedule, dateISO, transactions)) {
      return dateISO;
    }
  }
  return null;
}

/**
 * Builds a Map<dateISO, Event[]> combining real transactions, lending/borrowing due dates,
 * budget deadlines, savings goal deadlines, and projected recurring schedule occurrences.
 */
export function buildCalendarEvents({
  monthKey,
  accounts = [],
  transactions = [],
  debts = [],
  goals = [],
  budgets = [],
  recurringSchedules = []
}) {
  const map = new Map();
  const baseDate = parseISO(`${monthKey}-01`);
  if (!isValid(baseDate)) return map;

  const monthStartISO = format(startOfMonth(baseDate), "yyyy-MM-dd");
  const monthEndISO = format(endOfMonth(baseDate), "yyyy-MM-dd");

  function pushEvent(dateISO, event) {
    if (!dateISO || dateISO < monthStartISO || dateISO > monthEndISO) return;
    if (!map.has(dateISO)) map.set(dateISO, []);
    map.get(dateISO).push(event);
  }

  for (const tx of transactions) {
    if (!tx.date?.startsWith(monthKey)) continue;
    pushEvent(tx.date, {
      id: `tx-${tx.id}`,
      kind: tx.type === "income" ? "income" : tx.type === "transfer" ? "transfer" : "expense",
      title: tx.title || tx.type.replace(/-/g, " "),
      amount: tx.amount,
      subtitle: tx.type.replace(/-/g, " ")
    });
  }

  for (const debt of debts) {
    if (!debt.expectedDate?.startsWith(monthKey)) continue;
    const principalMinor = toMinorUnits(debt.principalAmount || 0);
    const interestMinor = debt.direction === "borrowing" ? toMinorUnits(debt.interestAmount || 0) : 0;
    const repaidMinor = Array.isArray(debt.repayments) && debt.repayments.length > 0
      ? debt.repayments.reduce((s, r) => s + toMinorUnits(r.amount), 0)
      : toMinorUnits(debt.repaidAmount || 0);
    const outstanding = fromMinorUnits(Math.max(0, principalMinor + interestMinor - repaidMinor));
    if (outstanding <= 0) continue;
    pushEvent(debt.expectedDate, {
      id: `debt-${debt.id}`,
      kind: "repayment",
      title: debt.direction === "lending"
        ? `Due from ${debt.personName}`
        : `Repay ${debt.personName}`,
      amount: outstanding,
      subtitle: debt.direction === "lending" ? "Lending due date" : "Borrowing due date"
    });
  }

  for (const goal of goals) {
    if (!goal.targetDate?.startsWith(monthKey)) continue;
    if (goal.status === "completed") continue;
    pushEvent(goal.targetDate, {
      id: `goal-${goal.id}`,
      kind: "deadline",
      title: `Goal target: ${goal.name}`,
      amount: goal.targetAmount,
      subtitle: "Savings goal deadline"
    });
  }

  for (const budget of budgets) {
    if (budget.periodType === "custom" && budget.endDate?.startsWith(monthKey)) {
      pushEvent(budget.endDate, {
        id: `budget-${budget.id}`,
        kind: "deadline",
        title: `Budget ends: ${budget.name || "Custom budget"}`,
        amount: budget.limitAmount,
        subtitle: "Budget deadline"
      });
    } else if (budget.periodType === "monthly" && budget.month === monthKey) {
      pushEvent(monthEndISO, {
        id: `budget-${budget.id}`,
        kind: "deadline",
        title: `Monthly budget check: ${budget.name || "Spending limit"}`,
        amount: budget.limitAmount,
        subtitle: "Budget period end"
      });
    }
  }

  for (const schedule of recurringSchedules) {
    const dates = getOccurrencesInRange(schedule, monthStartISO, monthEndISO);
    for (const dateISO of dates) {
      const posted = isOccurrencePosted(schedule, dateISO, transactions);
      pushEvent(dateISO, {
        id: `rec-${schedule.id}-${dateISO}`,
        kind: "recurring",
        title: schedule.title,
        amount: schedule.amount,
        subtitle: `${schedule.frequency}${posted ? " · posted" : " · scheduled"}`,
        posted
      });
    }
  }

  // Credit card payment due dates and statement dates
  for (const acc of accounts) {
    if (acc.type !== "credit-card" || acc.status === "archived") continue;
    if (acc.dueDay) {
      const dueISO = getDayInMonthISO(monthKey, acc.dueDay);
      if (dueISO) {
        pushEvent(dueISO, {
          id: `cc-due-${acc.id}-${dueISO}`,
          kind: "repayment",
          title: `${acc.name} bill due`,
          amount: 0,
          subtitle: "Credit card payment due date"
        });
      }
    }
    if (acc.statementDay) {
      const stmtISO = getDayInMonthISO(monthKey, acc.statementDay);
      if (stmtISO) {
        pushEvent(stmtISO, {
          id: `cc-stmt-${acc.id}-${stmtISO}`,
          kind: "deadline",
          title: `${acc.name} statement`,
          amount: 0,
          subtitle: "Credit card statement date"
        });
      }
    }
  }

  return map;
}
