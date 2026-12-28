import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  buildMergePayload,
  createBackupPayload,
  formatBytes,
  parseAndValidateBackup
} from "../backupService.js";

describe("Phase 10: Backup & Restore service", () => {
  const sampleState = {
    accounts: [{ id: "a1", name: "SBI" }, { id: "a2", name: "Axis" }],
    transactions: [{ id: "t1", amount: 500 }],
    categories: [],
    budgets: [],
    goals: [],
    people: [],
    debts: [],
    splits: [],
    settlements: [],
    recurringSchedules: [],
    friendSavings: [{ id: "fs1", friendName: "Rohan", currentHeld: 10000 }]
  };

  it("creates a complete, versioned backup including metadata and friendSavings", () => {
    const payload = createBackupPayload(sampleState, { theme: "dark", currency: "INR" });
    expect(payload.format).toBe(BACKUP_FORMAT);
    expect(payload.schemaVersion).toBeGreaterThanOrEqual(1);
    expect(payload.exportedAt).toBeTruthy();
    expect(payload.totalRecords).toBe(4);
    expect(payload.data.friendSavings).toHaveLength(1);
    expect(payload.settings).toEqual({ theme: "dark", currency: "INR" });
  });

  it("validates JSON format, schema integrity, and rejects corrupted payloads", () => {
    expect(parseAndValidateBackup("").ok).toBe(false);
    expect(parseAndValidateBackup("{bad json").ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ format: "other" })).ok).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ format: BACKUP_FORMAT, data: { accounts: "not-an-array" } })
      ).ok
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({ format: BACKUP_FORMAT, data: { accounts: [{ name: "No ID" }] } })
      ).ok
    ).toBe(false);
  });

  it("detects exact duplicates and merges only new records safely", () => {
    const incoming = {
      ...sampleState,
      accounts: [{ id: "a1", name: "SBI Overwritten" }, { id: "a3", name: "ICICI" }],
      transactions: [{ id: "t1", amount: 999 }, { id: "t2", amount: 1200 }]
    };
    const json = JSON.stringify(createBackupPayload(incoming));
    const parsed = parseAndValidateBackup(json, sampleState);

    expect(parsed.ok).toBe(true);
    expect(parsed.preview.totalIncoming).toBe(5); // a1, a3, t1, t2, fs1
    expect(parsed.preview.totalDuplicates).toBe(3); // a1, t1, fs1
    expect(parsed.preview.totalNew).toBe(2); // a3, t2

    const merged = buildMergePayload(parsed.backup.data, sampleState);
    expect(merged.accounts.map((a) => a.id)).toEqual(["a3"]);
    expect(merged.transactions.map((t) => t.id)).toEqual(["t2"]);
    expect(merged.friendSavings).toEqual([]);
  });

  it("formats storage sizes cleanly", () => {
    expect(formatBytes(0)).toBe("0 KB");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
  });
});
