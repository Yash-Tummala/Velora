import { describe, expect, it } from "vitest";
import {
  buildCalendarEvents,
  getNextDueOccurrence,
  getOccurrencesInRange,
  isOccurrencePosted
} from "../recurringEngine";
import { toCSV } from "../../../utils/export";

describe("Phase 9: Recurring schedules & Calendar", () => {
  it("projects monthly, weekly, and custom interval occurrences within a date range", () => {
    const monthly = {
      id: "m1",
      title: "Rent",
      frequency: "monthly",
      startDate: "2026-10-05",
      status: "active"
    };
    expect(getOccurrencesInRange(monthly, "2026-11-01", "2026-12-31")).toEqual([
      "2026-11-05",
      "2026-12-05"
    ]);

    const custom = {
      id: "c1",
      title: "Service",
      frequency: "custom",
      intervalDays: 10,
      startDate: "2026-12-01",
      endDate: "2026-12-25",
      status: "active"
    };
    expect(getOccurrencesInRange(custom, "2026-12-01", "2026-12-31")).toEqual([
      "2026-12-01",
      "2026-12-11",
      "2026-12-21"
    ]);

    const paused = { ...monthly, status: "paused" };
    expect(getOccurrencesInRange(paused, "2026-10-01", "2026-12-31")).toEqual([]);
  });

  it("prevents duplicate posting of recurring occurrences", () => {
    const schedule = {
      id: "r1",
      title: "Internet",
      frequency: "monthly",
      startDate: "2026-11-10",
      status: "active",
      postedDates: ["2026-11-10"]
    };

    expect(isOccurrencePosted(schedule, "2026-11-10", [])).toBe(true);
    expect(isOccurrencePosted(schedule, "2026-12-10", [])).toBe(false);
    expect(
      isOccurrencePosted(schedule, "2026-12-10", [
        { recurringScheduleId: "r1", date: "2026-12-10" }
      ])
    ).toBe(true);

    expect(getNextDueOccurrence(schedule, [], "2026-12-28")).toBe("2026-12-10");
    expect(
      getNextDueOccurrence(
        { ...schedule, postedDates: ["2026-11-10", "2026-12-10"] },
        [],
        "2026-12-28"
      )
    ).toBeNull();
  });

  it("aggregates transactions, debt due dates, deadlines, and recurring events on calendar", () => {
    const map = buildCalendarEvents({
      monthKey: "2026-12",
      transactions: [{ id: "t1", type: "income", amount: 50000, date: "2026-12-01", title: "Salary" }],
      debts: [{ id: "d1", direction: "lending", personName: "Aarav", principalAmount: 2000, repaidAmount: 0, expectedDate: "2026-12-15" }],
      goals: [{ id: "g1", name: "Laptop", targetAmount: 80000, targetDate: "2026-12-20", status: "active" }],
      budgets: [{ id: "b1", periodType: "monthly", month: "2026-12", limitAmount: 25000 }],
      recurringSchedules: [{ id: "r1", title: "Netflix", amount: 499, frequency: "monthly", startDate: "2026-12-01", status: "active", postedDates: [] }]
    });

    expect(map.get("2026-12-01")).toHaveLength(2); // Salary + Netflix
    expect(map.get("2026-12-15")[0].kind).toBe("repayment");
    expect(map.get("2026-12-20")[0].kind).toBe("deadline");
    expect(map.get("2026-12-31")[0].kind).toBe("deadline");
  });

  it("escapes CSV cells and neutralizes spreadsheet formula injection", () => {
    const csv = toCSV(
      ["Title", "Amount"],
      [
        ['Coffee, "Latte"', 250],
        ["=cmd|' /C calc'!A0", 0]
      ]
    );
    expect(csv).toContain('"Coffee, ""Latte"""');
    expect(csv).toContain("'=cmd|' /C calc'!A0");
  });
});
