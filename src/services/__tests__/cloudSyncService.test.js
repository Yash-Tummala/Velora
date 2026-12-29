import { describe, expect, it } from "vitest";
import {
  applyRemoteDelta,
  computeLocalDelta,
  isTombstone,
  mergeStoresByTimestamp
} from "../cloudSyncService";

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

  it("ignores soft-delete tombstones during timestamp merge", () => {
    const result = mergeStoresByTimestamp(
      { accounts: [{ id: "a1", name: "Active" }] },
      { accounts: [{ id: "a2", _deleted: true, deletedAt: "2026-12-22T00:00:00Z" }] }
    );
    expect(isTombstone({ _deleted: true })).toBe(true);
    expect(result.data.accounts).toHaveLength(1);
    expect(result.data.accounts[0].id).toBe("a1");
  });
});

describe("delta sync helpers", () => {
  it("computes only changed, added, and deleted records", () => {
    const prev = {
      transactions: [
        { id: "t1", title: "Coffee", amount: 50, updatedAt: "2026-12-01T00:00:00Z" },
        { id: "t2", title: "Bus", amount: 20, updatedAt: "2026-12-01T00:00:00Z" }
      ]
    };
    const curr = {
      transactions: [
        { id: "t1", title: "Coffee", amount: 60, updatedAt: "2026-12-02T00:00:00Z" },
        { id: "t3", title: "Lunch", amount: 150, updatedAt: "2026-12-02T00:00:00Z" }
      ]
    };

    const delta = computeLocalDelta(prev, curr);
    expect(delta.upserts.map((u) => u.recordId).sort()).toEqual(["t1", "t3"]);
    expect(delta.deletes).toEqual([{ store: "transactions", recordId: "t2" }]);
  });

  it("applies remote delta rows including soft-delete tombstones", () => {
    const local = {
      transactions: [
        { id: "t1", title: "Old", amount: 50, updatedAt: "2026-12-01T00:00:00Z" },
        { id: "t2", title: "Remove me", amount: 20, updatedAt: "2026-12-01T00:00:00Z" }
      ]
    };
    const remoteRows = [
      {
        store: "transactions",
        record_id: "t1",
        payload: { id: "t1", title: "Updated", amount: 55, updatedAt: "2026-12-03T00:00:00Z" },
        updated_at: "2026-12-03T00:00:00Z"
      },
      {
        store: "transactions",
        record_id: "t2",
        payload: { id: "t2", _deleted: true, deletedAt: "2026-12-04T00:00:00Z" },
        updated_at: "2026-12-04T00:00:00Z"
      },
      {
        store: "transactions",
        record_id: "t3",
        payload: { id: "t3", title: "Added on phone", amount: 300, updatedAt: "2026-12-05T00:00:00Z" },
        updated_at: "2026-12-05T00:00:00Z"
      }
    ];

    const res = applyRemoteDelta(local, remoteRows);
    expect(res.changedCount).toBe(2);
    expect(res.deletedCount).toBe(1);
    expect(res.data.transactions.map((t) => t.id)).toEqual(["t1", "t3"]);
    expect(res.data.transactions[0].title).toBe("Updated");
    expect(res.maxUpdatedAt).toBe("2026-12-05T00:00:00Z");
  });
});
