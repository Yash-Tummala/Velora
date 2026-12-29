import { describe, expect, it } from "vitest";
import {
  buildImportPreview,
  detectColumnMapping,
  extractCSVTable,
  parseFlexibleAmount,
  parseFlexibleDate
} from "../csvImport";

describe("CSV bank statement import", () => {
  it("skips bank preamble lines and detects SBI/HDFC columns", () => {
    const sample = [
      "Account Statement for Savings Account",
      "",
      'Txn Date,Description,Debit,Credit,Balance',
      '15/12/2026,"UPI-SWIGGY, BANGALORE",450.00,,12000.00',
      '16-Dec-2026,SALARY CREDIT,,50000.00,62000.00'
    ].join("\n");

    const { headers, dataRows } = extractCSVTable(sample);
    expect(headers).toEqual(["Txn Date", "Description", "Debit", "Credit", "Balance"]);
    expect(dataRows).toHaveLength(2);
    expect(dataRows[0][1]).toBe("UPI-SWIGGY, BANGALORE");

    const mapping = detectColumnMapping(headers);
    expect(mapping.date).toBe(0);
    expect(mapping.description).toBe(1);
    expect(mapping.debit).toBe(2);
    expect(mapping.credit).toBe(3);
  });

  it("parses flexible Indian dates and amounts", () => {
    expect(parseFlexibleDate("15/12/2026")).toBe("2026-12-15");
    expect(parseFlexibleDate("05-Jan-2026")).toBe("2026-01-05");
    expect(parseFlexibleDate("2026-12-29")).toBe("2026-12-29");
    expect(parseFlexibleAmount("₹1,250.50")).toBe(1250.5);
    expect(parseFlexibleAmount("(500.00)")).toBe(-500);
  });

  it("flags duplicate entries against existing transactions and within the file", () => {
    const rows = [
      ["15/12/2026", "Swiggy Order", "450.00", ""],
      ["16/12/2026", "Salary", "", "50000.00"],
      ["16/12/2026", "Salary", "", "50000.00"]
    ];
    const mapping = { date: 0, description: 1, debit: 2, credit: 3, amount: -1, type: -1 };
    const existing = [
      { id: "e1", date: "2026-12-15", title: "Swiggy Order", amount: 450, type: "expense" }
    ];

    const preview = buildImportPreview(rows, mapping, existing);
    expect(preview.newCount).toBe(1);
    expect(preview.duplicateCount).toBe(2);
    expect(preview.selectedCount).toBe(1);
    expect(preview.rows[0].isDuplicate).toBe(true);
    expect(preview.rows[0].selected).toBe(false);
    expect(preview.rows[1].isDuplicate).toBe(false);
    expect(preview.rows[1].selected).toBe(true);
    expect(preview.rows[2].isDuplicate).toBe(true);
  });
});
