import { DB_NAME, DB_VERSION, STORES } from "../database/schema.js";

export const BACKUP_FORMAT = "velora-local-backup";
export const APP_VERSION = "2.9.0";

export const BACKUP_STORE_KEYS = [
  STORES.accounts,
  STORES.transactions,
  STORES.categories,
  STORES.budgets,
  STORES.goals,
  STORES.people,
  STORES.debts,
  STORES.splits,
  STORES.settlements,
  STORES.recurringSchedules,
  STORES.friendSavings
];

export const STORE_LABELS = {
  [STORES.accounts]: "Accounts",
  [STORES.transactions]: "Transactions",
  [STORES.categories]: "Categories",
  [STORES.budgets]: "Budgets",
  [STORES.goals]: "Savings goals",
  [STORES.people]: "People",
  [STORES.debts]: "Lending & borrowing",
  [STORES.splits]: "Split expenses",
  [STORES.settlements]: "Settlements",
  [STORES.recurringSchedules]: "Recurring schedules",
  [STORES.friendSavings]: "Friends' savings"
};

/**
 * Builds a complete, versioned JSON backup object containing every financial store
 * plus lightweight UI preferences.
 */
export function createBackupPayload(state = {}, uiSettings = {}) {
  const data = {};
  let totalRecords = 0;

  for (const key of BACKUP_STORE_KEYS) {
    const records = Array.isArray(state[key]) ? state[key] : [];
    data[key] = records;
    totalRecords += records.length;
  }

  return {
    format: BACKUP_FORMAT,
    appName: "Velora Local",
    appVersion: APP_VERSION,
    dbName: DB_NAME,
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    totalRecords,
    settings: uiSettings,
    data
  };
}

/**
 * Parses and validates an uploaded backup JSON string, returning either
 * `{ ok: false, error }` or `{ ok: true, backup, preview }`.
 */
export function parseAndValidateBackup(jsonText, currentState = {}) {
  if (typeof jsonText !== "string" || !jsonText.trim()) {
    return { ok: false, error: "The selected file is empty." };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Invalid backup format: expected a JSON object." };
  }

  if (parsed.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      error: "Unrecognized backup file. Choose a JSON backup exported from Velora Local."
    };
  }

  if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
    return { ok: false, error: "Backup file is missing its financial data section." };
  }

  const normalizedData = {};
  const breakdown = [];
  let totalIncoming = 0;
  let totalDuplicates = 0;
  let totalNew = 0;

  for (const key of BACKUP_STORE_KEYS) {
    const rawList = parsed.data[key];
    if (rawList !== undefined && !Array.isArray(rawList)) {
      return {
        ok: false,
        error: `Backup section "${STORE_LABELS[key] || key}" is corrupted (expected an array).`
      };
    }

    const records = Array.isArray(rawList) ? rawList : [];
    const invalidRecord = records.find((r) => !r || typeof r !== "object" || !r.id || typeof r.id !== "string");
    if (invalidRecord !== undefined) {
      return {
        ok: false,
        error: `Backup section "${STORE_LABELS[key] || key}" contains a record without a valid ID.`
      };
    }

    const existingIds = new Set(
      (Array.isArray(currentState[key]) ? currentState[key] : []).map((r) => r.id)
    );
    let duplicateCount = 0;
    for (const r of records) {
      if (existingIds.has(r.id)) duplicateCount += 1;
    }
    const newCount = records.length - duplicateCount;

    normalizedData[key] = records;
    totalIncoming += records.length;
    totalDuplicates += duplicateCount;
    totalNew += newCount;

    if (records.length > 0 || existingIds.size > 0) {
      breakdown.push({
        key,
        label: STORE_LABELS[key] || key,
        incoming: records.length,
        duplicates: duplicateCount,
        newCount,
        existing: existingIds.size
      });
    }
  }

  return {
    ok: true,
    backup: {
      ...parsed,
      data: normalizedData
    },
    preview: {
      appVersion: parsed.appVersion || "unknown",
      schemaVersion: parsed.schemaVersion ?? "unknown",
      exportedAt: parsed.exportedAt || null,
      totalIncoming,
      totalDuplicates,
      totalNew,
      breakdown
    }
  };
}

/**
 * Builds the exact payload to write for `merge` mode (preserving existing records
 * on duplicate IDs so data is never silently overwritten).
 */
export function buildMergePayload(backupData, currentState = {}) {
  const merged = {};
  for (const key of BACKUP_STORE_KEYS) {
    const existingList = Array.isArray(currentState[key]) ? currentState[key] : [];
    const existingIds = new Set(existingList.map((r) => r.id));
    const incomingList = Array.isArray(backupData[key]) ? backupData[key] : [];
    merged[key] = incomingList.filter((r) => !existingIds.has(r.id));
  }
  return merged;
}

export async function estimateStorageUsage() {
  try {
    if (!navigator?.storage?.estimate) return null;
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage || 0,
      quotaBytes: est.quota || 0
    };
  } catch {
    return null;
  }
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
