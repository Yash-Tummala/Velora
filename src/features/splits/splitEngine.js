import { fromMinorUnits, toMinorUnits } from "../finance/money.js";

/**
 * Computes person-wise net balances from the current user's perspective
 * using exact integer minor units (paise).
 *
 * Sign convention:
 *   netBalance > 0  -> person OWES the current user (receivable)
 *   netBalance < 0  -> current user OWES the person (payable)
 *   netBalance === 0 -> settled
 */
export function computeSplitBalances(splits = [], settlements = []) {
  const map = new Map();

  function getBucket(name) {
    const clean = String(name || "").trim();
    const key = clean.toLowerCase();
    if (!map.has(key)) {
      map.set(key, { name: clean, netMinor: 0, splitCount: 0, settlementCount: 0 });
    }
    return map.get(key);
  }

  let totalSharedMinor = 0;
  let totalUserShareMinor = 0;

  for (const split of splits) {
    const totalMinor = toMinorUnits(split.totalAmount);
    totalSharedMinor += totalMinor;

    const shares = Array.isArray(split.shares) ? split.shares : [];
    const payer = shares.find((p) => p.isPayer);
    const userShareEntry = shares.find((p) => p.isCurrentUser);
    const userShareMinor = userShareEntry ? toMinorUnits(userShareEntry.shareAmount) : 0;
    totalUserShareMinor += userShareMinor;

    if (!payer) continue;

    if (payer.isCurrentUser) {
      // Every other participant owes their share to the current user
      for (const participant of shares) {
        if (participant.isCurrentUser) continue;
        const shareMinor = toMinorUnits(participant.shareAmount);
        if (shareMinor <= 0) continue;
        const bucket = getBucket(participant.name);
        bucket.netMinor += shareMinor;
        bucket.splitCount += 1;
      }
    } else if (userShareMinor > 0) {
      // Someone else paid — current user owes their own share to the payer
      const bucket = getBucket(payer.name);
      bucket.netMinor -= userShareMinor;
      bucket.splitCount += 1;
    }
  }

  for (const settlement of settlements) {
    const amtMinor = toMinorUnits(settlement.amount);
    if (amtMinor <= 0 || !settlement.personName) continue;
    const bucket = getBucket(settlement.personName);
    if (settlement.direction === "received") {
      // Person paid current user back -> reduces what they owe us
      bucket.netMinor -= amtMinor;
    } else {
      // Current user paid person back -> reduces what we owe them
      bucket.netMinor += amtMinor;
    }
    bucket.settlementCount += 1;
  }

  let owedToYouMinor = 0;
  let youOweMinor = 0;
  const people = [];

  for (const b of map.values()) {
    if (b.netMinor > 0) owedToYouMinor += b.netMinor;
    if (b.netMinor < 0) youOweMinor += Math.abs(b.netMinor);
    people.push({
      name: b.name,
      netBalance: fromMinorUnits(b.netMinor),
      status: b.netMinor > 0 ? "owes-you" : b.netMinor < 0 ? "you-owe" : "settled",
      splitCount: b.splitCount,
      settlementCount: b.settlementCount
    });
  }

  people.sort((a, b) => Math.abs(b.netBalance) - Math.abs(a.netBalance));

  const groups = [...new Set(splits.map((s) => s.groupName?.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );

  return {
    people,
    totalOwedToYou: fromMinorUnits(owedToYouMinor),
    totalYouOwe: fromMinorUnits(youOweMinor),
    netPosition: fromMinorUnits(owedToYouMinor - youOweMinor),
    totalSharedSpend: fromMinorUnits(totalSharedMinor),
    totalUserShare: fromMinorUnits(totalUserShareMinor),
    groups
  };
}
