import { describe, expect, it } from "vitest";
import { parseQuickAddText } from "../quickAddParser";

const SAMPLE_CATEGORIES = [
  { id: "c-food", name: "Food", type: "expense", archived: false },
  { id: "c-groc", name: "Groceries", type: "expense", archived: false },
  { id: "c-trans", name: "Transport", type: "expense", archived: false },
  { id: "c-sal", name: "Salary", type: "income", archived: false }
];

describe("parseQuickAddText", () => {
  it("parses an everyday expense and matches category by keyword", () => {
    const draft = parseQuickAddText("coffee 150", SAMPLE_CATEGORIES);
    expect(draft.type).toBe("expense");
    expect(draft.amount).toBe("150");
    expect(draft.title).toBe("Coffee");
    expect(draft.categoryId).toBe("c-food");
  });

  it("handles currency symbol and Indian comma separators", () => {
    const draft = parseQuickAddText("salary ₹1,25,000.50", SAMPLE_CATEGORIES);
    expect(draft.type).toBe("income");
    expect(draft.amount).toBe("125000.5");
    expect(draft.categoryId).toBe("c-sal");
  });

  it("detects refund keyword safely", () => {
    const draft = parseQuickAddText("refund amazon 699", SAMPLE_CATEGORIES);
    expect(draft.type).toBe("refund");
    expect(draft.amount).toBe("699");
  });

  it("returns null for empty input", () => {
    expect(parseQuickAddText("   ", SAMPLE_CATEGORIES)).toBeNull();
  });
});
