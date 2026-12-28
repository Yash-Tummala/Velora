import { BACKUP_STORE_KEYS } from "./backupService";
import { supabase } from "./supabaseClient";

const TABLE = "velora_records";

function getTimestampMs(record) {
  const raw = record?.updatedAt || record?.createdAt || record?.date || 0;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Pure merge helper: combines local and cloud store maps by record ID,
 * keeping whichever version has the newer timestamp.
 */
export function mergeStoresByTimestamp(localData = {}, cloudData = {}) {
  const merged = {};
  let totalRecords = 0;

  for (const store of BACKUP_STORE_KEYS) {
    const localList = Array.isArray(localData[store]) ? localData[store] : [];
    const cloudList = Array.isArray(cloudData[store]) ? cloudData[store] : [];
    const byId = new Map();

    for (const item of cloudList) {
      if (item && item.id !== undefined) {
        byId.set(String(item.id), item);
      }
    }

    for (const item of localList) {
      if (!item || item.id === undefined) continue;
      const key = String(item.id);
      const existing = byId.get(key);
      if (!existing || getTimestampMs(item) >= getTimestampMs(existing)) {
        byId.set(key, item);
      }
    }

    const list = Array.from(byId.values());
    merged[store] = list;
    totalRecords += list.length;
  }

  return { data: merged, totalRecords };
}

export function extractStoreSnapshot(state = {}) {
  const data = {};
  let totalRecords = 0;
  for (const store of BACKUP_STORE_KEYS) {
    const records = Array.isArray(state[store]) ? state[store] : [];
    data[store] = records;
    totalRecords += records.length;
  }
  return { data, totalRecords };
}

/**
 * Pulls all records owned by `userId` from Supabase and groups them by IndexedDB store.
 */
export async function pullAllStoresFromCloud(userId) {
  if (!supabase || !userId) {
    return { ok: false, error: "Supabase is not configured or user is signed out." };
  }

  const { data: rows, error } = await supabase
    .from(TABLE)
    .select("store, record_id, payload, updated_at")
    .eq("user_id", userId);

  if (error) {
    return { ok: false, error: error.message || "Could not load records from Supabase." };
  }

  const grouped = {};
  for (const store of BACKUP_STORE_KEYS) {
    grouped[store] = [];
  }

  let totalRecords = 0;
  for (const row of rows || []) {
    if (!grouped[row.store] || !row.payload) continue;
    grouped[row.store].push(row.payload);
    totalRecords += 1;
  }

  return { ok: true, data: grouped, totalRecords };
}

/**
 * Replaces the user's cloud snapshot with `localData` by upserting current records
 * and deleting any remote records that no longer exist locally.
 */
export async function pushAllStoresToCloud(userId, localData = {}) {
  if (!supabase || !userId) {
    return { ok: false, error: "Supabase is not configured or user is signed out." };
  }

  const nowIso = new Date().toISOString();
  const upsertRows = [];
  const localKeys = new Set();

  for (const store of BACKUP_STORE_KEYS) {
    const list = Array.isArray(localData[store]) ? localData[store] : [];
    for (const item of list) {
      if (!item || item.id === undefined) continue;
      const recordId = String(item.id);
      localKeys.add(`${store}::${recordId}`);
      upsertRows.push({
        user_id: userId,
        store,
        record_id: recordId,
        payload: item,
        updated_at: item.updatedAt || item.createdAt || nowIso
      });
    }
  }

  // Upsert in chunks so large ledgers stay safely within request limits
  const CHUNK_SIZE = 250;
  for (let i = 0; i < upsertRows.length; i += CHUNK_SIZE) {
    const chunk = upsertRows.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase
      .from(TABLE)
      .upsert(chunk, { onConflict: "user_id,store,record_id" });
    if (error) {
      return { ok: false, error: error.message || "Could not upload records to Supabase." };
    }
  }

  // Remove cloud rows that were deleted locally
  const { data: existingRows, error: fetchError } = await supabase
    .from(TABLE)
    .select("store, record_id")
    .eq("user_id", userId);

  if (fetchError) {
    return { ok: false, error: fetchError.message || "Uploaded, but could not clean deleted cloud records." };
  }

  const stale = (existingRows || []).filter(
    (row) => !localKeys.has(`${row.store}::${row.record_id}`)
  );

  for (const row of stale) {
    const { error: delError } = await supabase
      .from(TABLE)
      .delete()
      .eq("user_id", userId)
      .eq("store", row.store)
      .eq("record_id", row.record_id);
    if (delError) {
      return { ok: false, error: delError.message || "Could not remove a deleted cloud record." };
    }
  }

  return { ok: true, pushedCount: upsertRows.length, deletedCount: stale.length };
}
