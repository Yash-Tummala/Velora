import { describe, expect, it } from "vitest";
import {
  isOwnerEmail,
  isSubscriptionEntitled,
  parseOwnerEmails
} from "../billingService";

describe("billingService pure helpers", () => {
  it("parses comma-separated owner emails case-insensitively", () => {
    const list = parseOwnerEmails(" Yash@Example.com , admin@velora.app , ");
    expect(list).toEqual(["yash@example.com", "admin@velora.app"]);
    expect(isOwnerEmail("yash@example.com", list)).toBe(true);
    expect(isOwnerEmail("friend@example.com", list)).toBe(false);
  });

  it("grants Pro entitlement for active or unexpired cancelled subscriptions only", () => {
    expect(isSubscriptionEntitled(null)).toBe(false);
    expect(isSubscriptionEntitled({ plan: "free", status: "active" })).toBe(false);
    expect(isSubscriptionEntitled({ plan: "pro", status: "active" })).toBe(true);
    expect(isSubscriptionEntitled({ plan: "pro", status: "halted" })).toBe(false);

    const futureIso = new Date(Date.now() + 86400_000).toISOString();
    const pastIso = new Date(Date.now() - 86400_000).toISOString();
    expect(
      isSubscriptionEntitled({
        plan: "pro",
        status: "cancelled",
        cancel_at_period_end: true,
        current_period_end: futureIso
      })
    ).toBe(true);
    expect(
      isSubscriptionEntitled({
        plan: "pro",
        status: "cancelled",
        cancel_at_period_end: true,
        current_period_end: pastIso
      })
    ).toBe(false);
  });
});
