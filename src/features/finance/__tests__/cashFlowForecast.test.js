import { describe, expect, it } from "vitest";
import { computeCashFlowForecast } from "../cashFlowForecast";

describe("computeCashFlowForecast", () => {
  it("computes lowest projected balance before payday and safe-to-spend amount", () => {
    const result = computeCashFlowForecast({
      currentAvailable: 20000,
      todayISO: "2026-12-01",
      horizonDays: 30,
      recurringSchedules: [
        { id: "r1", title: "Rent", type: "expense", amount: 12000, frequency: "monthly", nextDueDate: "2026-12-05" },
        { id: "r2", title: "Internet", type: "expense", amount: 1000, frequency: "monthly", nextDueDate: "2026-12-10" },
        { id: "r3", title: "Salary", type: "income", amount: 50000, frequency: "monthly", nextDueDate: "2026-12-25" },
        { id: "r4", title: "Paused Sub", type: "expense", amount: 999, frequency: "monthly", nextDueDate: "2026-12-06", status: "paused" }
      ]
    });

    expect(result.upcomingBills).toBe(13000);
    expect(result.upcomingIncome).toBe(50000);
    expect(result.lowestProjectedBalance).toBe(7000);
    expect(result.lowestBalanceDate).toBe("2026-12-10");
    expect(result.safeToSpend).toBe(7000);
    expect(result.projectedEndingBalance).toBe(57000);
    expect(result.willGoNegative).toBe(false);
    expect(result.nextPayday?.date).toBe("2026-12-25");
  });

  it("flags shortfall risk and clamps safe-to-spend to zero when balance drops negative", () => {
    const result = computeCashFlowForecast({
      currentAvailable: 5000,
      todayISO: "2026-12-01",
      horizonDays: 15,
      recurringSchedules: [
        { id: "r1", title: "EMI", type: "expense", amount: 8500, frequency: "monthly", nextDueDate: "2026-12-05" }
      ]
    });

    expect(result.willGoNegative).toBe(true);
    expect(result.lowestProjectedBalance).toBe(-3500);
    expect(result.safeToSpend).toBe(0);
  });
});
