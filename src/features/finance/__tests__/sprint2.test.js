import { describe, expect, it } from "vitest";
import { getCardBillingCycle, getDayInMonthISO, getDaysUntilISO } from "../creditCardCycle";
import { buildUpiDeepLink, isValidUpiId } from "../../../utils/upi";
import { parseQuickAddText } from "../../transactions/quickAddParser";

describe("Sprint 2 — Cards & Payments pure helpers", () => {
  it("computes next credit card billing cycle and due countdown accurately", () => {
    const ref = new Date(2026, 11, 10); // 10 Dec 2026
    const cycle = getCardBillingCycle({ statementDay: 15, dueDay: 5 }, ref);
    expect(cycle.statementDate).toBe("2026-12-15");
    expect(cycle.daysUntilStatement).toBe(5);
    expect(cycle.dueDate).toBe("2027-01-05");
    expect(cycle.daysUntilDue).toBe(26);
    expect(getDayInMonthISO("2026-02", 31)).toBe("2026-02-28");
    expect(getDaysUntilISO("2026-12-10", ref)).toBe(0);
  });

  it("validates UPI IDs and builds standard NPCI deep links", () => {
    expect(isValidUpiId("rohan@ybl")).toBe(true);
    expect(isValidUpiId("bad-upi")).toBe(false);
    const link = buildUpiDeepLink({
      upiId: "rohan@ybl",
      name: "Rohan",
      amount: 650,
      note: "Dinner split"
    });
    expect(link).toContain("upi://pay?");
    expect(link).toContain("pa=rohan%40ybl");
    expect(link).toContain("am=650.00");
    expect(link).toContain("cu=INR");
  });

  it("parses payment methods and UPI apps in Quick-Add text", () => {
    const categories = [{ id: "c-food", name: "Food", type: "expense", archived: false }];
    const d1 = parseQuickAddText("tiffin 30 phonepe", categories);
    expect(d1.paymentMethod).toBe("upi");
    expect(d1.paymentDetail).toBe("PhonePe");
    expect(d1.title).toBe("Tiffin");
    expect(d1.amount).toBe("30");
    expect(d1.categoryId).toBe("c-food");

    const d2 = parseQuickAddText("rent 15000 imps", categories);
    expect(d2.paymentMethod).toBe("bank-transfer");
    expect(d2.paymentDetail).toBe("IMPS");
    expect(d2.amount).toBe("15000");
  });
});
