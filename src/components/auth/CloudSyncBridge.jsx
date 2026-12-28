import { useCallback, useEffect, useRef } from "react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { importBackupAtomic } from "../../database/db";
import {
  extractStoreSnapshot,
  mergeStoresByTimestamp,
  pullAllStoresFromCloud,
  pushAllStoresToCloud
} from "../../services/cloudSyncService";

function computeSnapshotDigest(snapshot) {
  return JSON.stringify(snapshot.data);
}

/**
 * Headless component mounted inside AuthProvider, SubscriptionProvider, and AppProvider.
 * Synchronizes local IndexedDB stores with Supabase when signed in, Pro, and online.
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
  const debounceTimerRef = useRef(null);
  const busyRef = useRef(false);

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
    busyRef.current = false;
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus("synced");
    return { ok: true, totalRecords: result.totalRecords };
  }, [user, isSupabaseConfigured, isPro, refreshAll, setSyncStatus, setSyncError, setLastSyncedAt]);

  const syncNow = useCallback(async () => {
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
      return { ok: false, error: "A sync is already in progress." };
    }

    busyRef.current = true;
    setSyncStatus("syncing");
    setSyncError("");

    const localSnapshot = extractStoreSnapshot(stateRef.current);
    const cloudResult = await pullAllStoresFromCloud(user.id);

    if (!cloudResult.ok) {
      busyRef.current = false;
      setSyncStatus("error");
      setSyncError(cloudResult.error);
      return cloudResult;
    }

    if (cloudResult.totalRecords === 0 && localSnapshot.totalRecords === 0) {
      lastSyncedDigestRef.current = computeSnapshotDigest(localSnapshot);
      busyRef.current = false;
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus("synced");
      return { ok: true, totalRecords: 0 };
    }

    // Cloud has data & local empty → pull cleanly
    if (cloudResult.totalRecords > 0 && localSnapshot.totalRecords === 0) {
      await importBackupAtomic(cloudResult.data, "replace");
      await refreshAll();
      lastSyncedDigestRef.current = JSON.stringify(cloudResult.data);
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
      lastSyncedDigestRef.current = computeSnapshotDigest(localSnapshot);
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus("synced");
      return { ok: true, totalRecords: localSnapshot.totalRecords, direction: "pushed" };
    }

    // Both sides have records → merge keeping newer updatedAt
    const merged = mergeStoresByTimestamp(localSnapshot.data, cloudResult.data);
    await importBackupAtomic(merged.data, "replace");
    await refreshAll();
    const pushRes = await pushAllStoresToCloud(user.id, merged.data);
    busyRef.current = false;
    if (!pushRes.ok) {
      setSyncStatus("error");
      setSyncError(pushRes.error);
      return pushRes;
    }
    lastSyncedDigestRef.current = JSON.stringify(merged.data);
    setLastSyncedAt(new Date().toISOString());
    setSyncStatus("synced");
    return { ok: true, totalRecords: merged.totalRecords, direction: "merged" };
  }, [user, isSupabaseConfigured, isPro, refreshAll, setSyncStatus, setSyncError, setLastSyncedAt]);

  useEffect(() => {
    registerSyncHandlers({ syncNow, pushToCloud, pullFromCloud });
  }, [registerSyncHandlers, syncNow, pushToCloud, pullFromCloud]);

  // Run initial smart merge sync once per signed-in Pro session after IndexedDB is ready
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) {
      if (!user) initialSyncUserRef.current = null;
      return;
    }
    if (initialSyncUserRef.current === user.id) return;
    initialSyncUserRef.current = user.id;
    syncNow();
  }, [dbReady, user, isSupabaseConfigured, isPro, syncNow]);

  // Debounced auto-push on subsequent local mutations (Pro only)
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
      pushToCloud();
    }, 2500);

    return () => clearTimeout(debounceTimerRef.current);
  }, [state, dbReady, user, isSupabaseConfigured, pushToCloud]);

  return null;
}
