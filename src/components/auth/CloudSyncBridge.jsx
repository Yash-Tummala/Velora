import { useCallback, useEffect, useRef } from "react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { importBackupAtomic } from "../../database/db";
import { BACKUP_STORE_KEYS } from "../../services/backupService";
import {
  extractStoreSnapshot,
  mergeStoresByTimestamp,
  pullAllStoresFromCloud,
  pushAllStoresToCloud
} from "../../services/cloudSyncService";

function computeSnapshotDigest(snapshot) {
  return JSON.stringify(snapshot.data);
}

function collectRecordKeys(data = {}) {
  const keys = new Set();
  for (const store of BACKUP_STORE_KEYS) {
    const list = Array.isArray(data[store]) ? data[store] : [];
    for (const item of list) {
      if (item && item.id !== undefined) {
        keys.add(`${store}::${item.id}`);
      }
    }
  }
  return keys;
}

function filterOutKeys(data = {}, excludedKeys = new Set()) {
  if (!excludedKeys.size) return data;
  const filtered = {};
  for (const store of BACKUP_STORE_KEYS) {
    const list = Array.isArray(data[store]) ? data[store] : [];
    filtered[store] = list.filter((item) => {
      if (!item || item.id === undefined) return false;
      return !excludedKeys.has(`${store}::${item.id}`);
    });
  }
  return filtered;
}

/**
 * Headless component mounted inside AuthProvider, SubscriptionProvider, and AppProvider.
 * Synchronizes local IndexedDB stores with Supabase safely across multiple devices:
 * - Pulls & merges on login, tab focus, visibility restore, and coming back online.
 * - Debounced sync merges with cloud first so a stale tab NEVER overwrites newer device edits.
 * - Tracks locally deleted IDs since the last sync so intentional deletions propagate cleanly.
 */
export default function CloudSyncBridge() {
  const { state, dbReady, refreshAll } = useApp();
  const {
    user,
    isSupabaseConfigured,
    setSyncStatus,
    setSyncError,
    setLastSyncedAt,
    registerSyncHandlers
  } = useAuth();
  const { isPro } = useSubscription();

  const stateRef = useRef(state);
  const initialSyncUserRef = useRef(null);
  const lastSyncedDigestRef = useRef("");
  const lastSyncedKeysRef = useRef(new Set());
  const debounceTimerRef = useRef(null);
  const busyRef = useRef(false);
  const pendingResyncRef = useRef(false);

  stateRef.current = state;

  const pushToCloud = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      return { ok: false, error: "Sign in with Supabase to push data to the cloud." };
    }
    if (!isPro) {
      return { ok: false, error: "Upgrade to Velora Pro (₹99/mo) to unlock Cloud Sync." };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("offline");
      return { ok: false, error: "You are currently offline." };
    }
    if (busyRef.current) {
      pendingResyncRef.current = true;
      return { ok: false, error: "A sync is already in progress." };
    }

    busyRef.current = true;
    setSyncStatus("syncing");
    setSyncError("");

    const snapshot = extractStoreSnapshot(stateRef.current);
    const result = await pushAllStoresToCloud(user.id, snapshot.data);

    busyRef.current = false;
    if (!result.ok) {
      setSyncStatus("error");
      setSyncError(result.error);
      return result;
    }

    lastSyncedDigestRef.current = computeSnapshotDigest(snapshot);
    lastSyncedKeysRef.current = collectRecordKeys(snapshot.data);
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus("synced");
    return result;
  }, [user, isSupabaseConfigured, isPro, setSyncStatus, setSyncError, setLastSyncedAt]);

  const pullFromCloud = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      return { ok: false, error: "Sign in with Supabase to pull data from the cloud." };
    }
    if (!isPro) {
      return { ok: false, error: "Upgrade to Velora Pro (₹99/mo) to unlock Cloud Sync." };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("offline");
      return { ok: false, error: "You are currently offline." };
    }
    if (busyRef.current) {
      pendingResyncRef.current = true;
      return { ok: false, error: "A sync is already in progress." };
    }

    busyRef.current = true;
    setSyncStatus("syncing");
    setSyncError("");

    const result = await pullAllStoresFromCloud(user.id);
    if (!result.ok) {
      busyRef.current = false;
      setSyncStatus("error");
      setSyncError(result.error);
      return result;
    }

    await importBackupAtomic(result.data, "replace");
    await refreshAll();

    lastSyncedDigestRef.current = JSON.stringify(result.data);
    lastSyncedKeysRef.current = collectRecordKeys(result.data);
    busyRef.current = false;
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus("synced");
    return { ok: true, totalRecords: result.totalRecords };
  }, [user, isSupabaseConfigured, isPro, refreshAll, setSyncStatus, setSyncError, setLastSyncedAt]);

  const syncNow = useCallback(async ({ detectLocalDeletes = false } = {}) => {
    if (!user || !isSupabaseConfigured) {
      return { ok: false, error: "Sign in with Supabase to sync your ledger." };
    }
    if (!isPro) {
      return { ok: false, error: "Upgrade to Velora Pro (₹99/mo) to unlock Cloud Sync." };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("offline");
      return { ok: false, error: "You are currently offline." };
    }
    if (busyRef.current) {
      pendingResyncRef.current = true;
      return { ok: false, error: "A sync is already in progress." };
    }

    busyRef.current = true;
    setSyncStatus("syncing");
    setSyncError("");

    const localSnapshot = extractStoreSnapshot(stateRef.current);
    const localKeys = collectRecordKeys(localSnapshot.data);

    // Only treat missing IDs as intentional deletes when triggered by a local mutation after an initial sync
    const deletedLocally = new Set();
    if (detectLocalDeletes && lastSyncedKeysRef.current.size > 0) {
      for (const prevKey of lastSyncedKeysRef.current) {
        if (!localKeys.has(prevKey)) deletedLocally.add(prevKey);
      }
    }

    const cloudResult = await pullAllStoresFromCloud(user.id);

    if (!cloudResult.ok) {
      busyRef.current = false;
      setSyncStatus("error");
      setSyncError(cloudResult.error);
      return cloudResult;
    }

    const cloudData = filterOutKeys(cloudResult.data, deletedLocally);
    const cloudDigest = JSON.stringify(cloudData);
    const localDigest = computeSnapshotDigest(localSnapshot);

    if (cloudResult.totalRecords === 0 && localSnapshot.totalRecords === 0) {
      lastSyncedDigestRef.current = localDigest;
      lastSyncedKeysRef.current = localKeys;
      busyRef.current = false;
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus("synced");
      return { ok: true, totalRecords: 0 };
    }

    // Both sides identical and nothing deleted locally → fast path (no redundant writes)
    if (cloudDigest === localDigest && deletedLocally.size === 0) {
      lastSyncedDigestRef.current = localDigest;
      lastSyncedKeysRef.current = localKeys;
      busyRef.current = false;
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus("synced");
      return { ok: true, totalRecords: localSnapshot.totalRecords, direction: "unchanged" };
    }

    // Cloud has data & local empty → pull cleanly
    if (cloudResult.totalRecords > 0 && localSnapshot.totalRecords === 0) {
      await importBackupAtomic(cloudData, "replace");
      await refreshAll();
      lastSyncedDigestRef.current = JSON.stringify(cloudData);
      lastSyncedKeysRef.current = collectRecordKeys(cloudData);
      busyRef.current = false;
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus("synced");
      return { ok: true, totalRecords: cloudResult.totalRecords, direction: "pulled" };
    }

    // Local has data & cloud empty → push cleanly
    if (localSnapshot.totalRecords > 0 && cloudResult.totalRecords === 0) {
      const pushRes = await pushAllStoresToCloud(user.id, localSnapshot.data);
      busyRef.current = false;
      if (!pushRes.ok) {
        setSyncStatus("error");
        setSyncError(pushRes.error);
        return pushRes;
      }
      lastSyncedDigestRef.current = localDigest;
      lastSyncedKeysRef.current = localKeys;
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus("synced");
      return { ok: true, totalRecords: localSnapshot.totalRecords, direction: "pushed" };
    }

    // Both sides have records → merge keeping newer updatedAt (and honoring local deletes)
    const merged = mergeStoresByTimestamp(localSnapshot.data, cloudData);
    const mergedDigest = JSON.stringify(merged.data);

    if (mergedDigest !== localDigest) {
      await importBackupAtomic(merged.data, "replace");
      await refreshAll();
    }

    if (mergedDigest !== JSON.stringify(cloudResult.data)) {
      const pushRes = await pushAllStoresToCloud(user.id, merged.data);
      busyRef.current = false;
      if (!pushRes.ok) {
        setSyncStatus("error");
        setSyncError(pushRes.error);
        return pushRes;
      }
    } else {
      busyRef.current = false;
    }

    lastSyncedDigestRef.current = mergedDigest;
    lastSyncedKeysRef.current = collectRecordKeys(merged.data);
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus("synced");
    return { ok: true, totalRecords: merged.totalRecords, direction: "merged" };
  }, [user, isSupabaseConfigured, isPro, refreshAll, setSyncStatus, setSyncError, setLastSyncedAt]);

  useEffect(() => {
    registerSyncHandlers({
      syncNow: () => syncNow({ detectLocalDeletes: false }),
      pushToCloud,
      pullFromCloud
    });
  }, [registerSyncHandlers, syncNow, pushToCloud, pullFromCloud]);

  // Run initial smart merge sync once per signed-in Pro session after IndexedDB is ready
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) {
      if (!user) {
        initialSyncUserRef.current = null;
        lastSyncedDigestRef.current = "";
        lastSyncedKeysRef.current = new Set();
      }
      return;
    }
    if (initialSyncUserRef.current === user.id) return;
    initialSyncUserRef.current = user.id;
    syncNow({ detectLocalDeletes: false });
  }, [dbReady, user, isSupabaseConfigured, isPro, syncNow]);

  // Auto-pull & merge whenever user switches back to this tab or reconnects to the internet
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) return undefined;

    function handleWakeSync() {
      if (document.visibilityState === "hidden") return;
      if (!navigator.onLine) return;
      syncNow({ detectLocalDeletes: false });
    }

    window.addEventListener("focus", handleWakeSync);
    window.addEventListener("online", handleWakeSync);
    document.addEventListener("visibilitychange", handleWakeSync);

    return () => {
      window.removeEventListener("focus", handleWakeSync);
      window.removeEventListener("online", handleWakeSync);
      document.removeEventListener("visibilitychange", handleWakeSync);
    };
  }, [dbReady, user, isSupabaseConfigured, isPro, syncNow]);

  // Debounced safe merge-sync on local mutations (never blindly overwrites newer cloud records)
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) return undefined;
    if (initialSyncUserRef.current !== user.id) return undefined;
    if (busyRef.current) return undefined;

    const currentSnapshot = extractStoreSnapshot(state);
    const currentDigest = computeSnapshotDigest(currentSnapshot);
    if (!lastSyncedDigestRef.current || currentDigest === lastSyncedDigestRef.current) {
      return undefined;
    }

    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      syncNow({ detectLocalDeletes: true });
    }, 1800);

    return () => clearTimeout(debounceTimerRef.current);
  }, [state, dbReady, user, isSupabaseConfigured, isPro, syncNow]);

  // Flush any queued resync that arrived while another sync was running
  useEffect(() => {
    if (!busyRef.current && pendingResyncRef.current && dbReady && user && isPro) {
      pendingResyncRef.current = false;
      syncNow({ detectLocalDeletes: false });
    }
  });

  return null;
}
