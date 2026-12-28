import { describe, expect, it } from "vitest";
import { mergeStoresByTimestamp } from "../cloudSyncService";

describe("mergeStoresByTimestamp", () => {
  it("keeps the newer record when local and cloud contain the same ID", () => {
    const localData = {
      accounts: [
        { id: "a1", name: "SBI New", updatedAt: "2026-12-20T10:00:00Z" }
      ],
      transactions: [
        { id: "t1", title: "Old local", updatedAt: "2026-12-10T10:00:00Z" }
      ]
    };
    const cloudData = {
      accounts: [
        { id: "a1", name: "SBI Old", updatedAt: "2026-12-15T10:00:00Z" },
        { id: "a2", name: "Axis Cloud", updatedAt: "2026-12-18T10:00:00Z" }
      ],
      transactions: [
        { id: "t1", title: "New cloud", updatedAt: "2026-12-21T10:00:00Z" }
      ]
    };

    const result = mergeStoresByTimestamp(localData, cloudData);
    const accMap = new Map(result.data.accounts.map((a) => [a.id, a]));
    expect(accMap.get("a1").name).toBe("SBI New");
    expect(accMap.get("a2").name).toBe("Axis Cloud");
    expect(result.data.transactions[0].title).toBe("New cloud");
    expect(result.totalRecords).toBe(3);
  });
});
