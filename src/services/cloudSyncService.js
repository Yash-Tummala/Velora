import { BACKUP_STORE_KEYS } from "./backupService";
import { supabase } from "./supabaseClient";

const TABLE = "velora_records";
const CHUNK_SIZE = 250;

function getTimestampMs(record) {
  const raw = record?.updatedAt || record?.deletedAt || record?.createdAt || record?.date || 0;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function isTombstone(payload) {
  return Boolean(payload && typeof payload === "object" && payload._deleted === true);
}

/**
 * Pure merge helper: combines local and cloud store maps by record ID,
 * keeping whichever version has the newer timestamp and honoring tombstones.
 */
export function mergeStoresByTimestamp(localData = {}, cloudData = {}) {
  const merged = {};
  let totalRecords = 0;

  for (const store of BACKUP_STORE_KEYS) {
    const localList = Array.isArray(localData[store]) ? localData[store] : [];
    const cloudList = Array.isArray(cloudData[store]) ? cloudData[store] : [];
    const byId = new Map();

    for (const item of cloudList) {
      if (item && item.id !== undefined && !isTombstone(item)) {
        byId.set(String(item.id), item);
      }
    }

    for (const item of localList) {
      if (!item || item.id === undefined || isTombstone(item)) continue;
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
 * Computes the minimal record-level diff between `prevData` and `currentData`.
 * Returns `{ upserts, deletes }` so only changed records and tombstones hit Supabase.
 */
export function computeLocalDelta(prevData = {}, currentData = {}) {
  const upserts = [];
  const deletes = [];

  for (const store of BACKUP_STORE_KEYS) {
    const prevMap = new Map();
    const prevList = Array.isArray(prevData[store]) ? prevData[store] : [];
    for (const item of prevList) {
      if (item && item.id !== undefined) {
        prevMap.set(String(item.id), JSON.stringify(item));
      }
    }

    const seenIds = new Set();
    const currList = Array.isArray(currentData[store]) ? currentData[store] : [];
    for (const item of currList) {
      if (!item || item.id === undefined) continue;
      const recordId = String(item.id);
      seenIds.add(recordId);
      const prevJson = prevMap.get(recordId);
      const currJson = JSON.stringify(item);
      if (prevJson !== currJson) {
        upserts.push({ store, recordId, payload: item });
      }
    }

    for (const prevId of prevMap.keys()) {
      if (!seenIds.has(prevId)) {
        deletes.push({ store, recordId: prevId });
      }
    }
  }

  return { upserts, deletes };
}

/**
 * Applies remote delta rows (including soft-delete tombstones) onto `localData`.
 */
export function applyRemoteDelta(localData = {}, remoteRows = []) {
  const next = {};
  for (const store of BACKUP_STORE_KEYS) {
    next[store] = Array.isArray(localData[store]) ? [...localData[store]] : [];
  }

  let changedCount = 0;
  let deletedCount = 0;
  let maxUpdatedAt = "";

  for (const row of remoteRows || []) {
    if (!row || !next[row.store] || !row.record_id) continue;
    const recordId = String(row.record_id);
    const list = next[row.store];
    const idx = list.findIndex((item) => item && String(item.id) === recordId);

    const rowTs = row.updated_at || row.payload?.updatedAt || row.payload?.deletedAt || "";
    if (rowTs && (!maxUpdatedAt || Date.parse(rowTs) > Date.parse(maxUpdatedAt))) {
      maxUpdatedAt = rowTs;
    }

    if (isTombstone(row.payload)) {
      if (idx !== -1) {
        list.splice(idx, 1);
        deletedCount += 1;
      }
      continue;
    }

    if (!row.payload) continue;
    if (idx === -1) {
      list.push(row.payload);
      changedCount += 1;
    } else {
      const localTs = getTimestampMs(list[idx]);
      const remoteTs = getTimestampMs(row.payload) || (rowTs ? Date.parse(rowTs) : 0);
      if (remoteTs >= localTs && JSON.stringify(list[idx]) !== JSON.stringify(row.payload)) {
        list[idx] = row.payload;
        changedCount += 1;
      }
    }
  }

  return { data: next, changedCount, deletedCount, maxUpdatedAt };
}

/**
 * Pulls all active (non-tombstone) records owned by `userId` from Supabase.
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
  let maxUpdatedAt = "";
  for (const row of rows || []) {
    if (row.updated_at && (!maxUpdatedAt || Date.parse(row.updated_at) > Date.parse(maxUpdatedAt))) {
      maxUpdatedAt = row.updated_at;
    }
    if (!grouped[row.store] || !row.payload || isTombstone(row.payload)) continue;
    grouped[row.store].push(row.payload);
    totalRecords += 1;
  }

  return { ok: true, data: grouped, totalRecords, maxUpdatedAt };
}

/**
 * Pulls only rows updated at or after `sinceIso` (delta sync, cuts egress drastically).
 */
export async function pullDeltaFromCloud(userId, sinceIso) {
  if (!supabase || !userId) {
    return { ok: false, error: "Supabase is not configured or user is signed out." };
  }
  if (!sinceIso) {
    return { ok: false, error: "Missing delta sync cursor." };
  }

  const { data: rows, error } = await supabase
    .from(TABLE)
    .select("store, record_id, payload, updated_at")
    .eq("user_id", userId)
    .gte("updated_at", sinceIso);

  if (error) {
    return { ok: false, error: error.message || "Could not fetch delta changes from Supabase." };
  }

  return { ok: true, rows: rows || [] };
}

/**
 * Pushes only modified records and soft-delete tombstones to Supabase.
 */
export async function pushDeltaToCloud(userId, upserts = [], deletes = []) {
  if (!supabase || !userId) {
    return { ok: false, error: "Supabase is not configured or user is signed out." };
  }

  const nowIso = new Date().toISOString();
  const rows = [];

  for (const entry of upserts) {
    rows.push({
      user_id: userId,
      store: entry.store,
      record_id: String(entry.recordId),
      payload: entry.payload,
      updated_at: entry.payload?.updatedAt || entry.payload?.createdAt || nowIso
    });
  }

  for (const entry of deletes) {
    rows.push({
      user_id: userId,
      store: entry.store,
      record_id: String(entry.recordId),
      payload: {
        id: String(entry.recordId),
        _deleted: true,
        deletedAt: nowIso,
        updatedAt: nowIso
      },
      updated_at: nowIso
    });
  }

  if (rows.length === 0) {
    return { ok: true, pushedCount: 0, deletedCount: 0, syncedAt: nowIso };
  }

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase
      .from(TABLE)
      .upsert(chunk, { onConflict: "user_id,store,record_id" });
    if (error) {
      return { ok: false, error: error.message || "Could not upload changes to Supabase." };
    }
  }

  return {
    ok: true,
    pushedCount: upserts.length,
    deletedCount: deletes.length,
    syncedAt: nowIso
  };
}

/**
 * Replaces the user's cloud snapshot with `localData` by upserting current records
 * and soft-deleting any remote records that no longer exist locally.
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

  for (let i = 0; i < upsertRows.length; i += CHUNK_SIZE) {
    const chunk = upsertRows.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase
      .from(TABLE)
      .upsert(chunk, { onConflict: "user_id,store,record_id" });
    if (error) {
      return { ok: false, error: error.message || "Could not upload records to Supabase." };
    }
  }

  const { data: existingRows, error: fetchError } = await supabase
    .from(TABLE)
    .select("store, record_id, payload")
    .eq("user_id", userId);

  if (fetchError) {
    return { ok: false, error: fetchError.message || "Uploaded, but could not clean deleted cloud records." };
  }

  const stale = (existingRows || []).filter(
    (row) => !isTombstone(row.payload) && !localKeys.has(`${row.store}::${row.record_id}`)
  );

  if (stale.length > 0) {
    const tombstones = stale.map((row) => ({
      user_id: userId,
      store: row.store,
      record_id: row.record_id,
      payload: {
        id: String(row.record_id),
        _deleted: true,
        deletedAt: nowIso,
        updatedAt: nowIso
      },
      updated_at: nowIso
    }));

    for (let i = 0; i < tombstones.length; i += CHUNK_SIZE) {
      const chunk = tombstones.slice(i, i + CHUNK_SIZE);
      const { error: delError } = await supabase
        .from(TABLE)
        .upsert(chunk, { onConflict: "user_id,store,record_id" });
      if (delError) {
        return { ok: false, error: delError.message || "Could not mark deleted cloud records." };
      }
    }
  }

  return { ok: true, pushedCount: upsertRows.length, deletedCount: stale.length };
}
