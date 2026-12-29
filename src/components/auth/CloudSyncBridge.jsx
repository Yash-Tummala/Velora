import { useCallback, useEffect, useRef } from "react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useSubscription } from "../../context/SubscriptionContext";
import { importBackupAtomic } from "../../database/db";
import {
  applyRemoteDelta,
  computeLocalDelta,
  extractStoreSnapshot,
  mergeStoresByTimestamp,
  pullAllStoresFromCloud,
  pullDeltaFromCloud,
  pushAllStoresToCloud,
  pushDeltaToCloud
} from "../../services/cloudSyncService";
import {
  getLastSyncCursor,
  setLastOwnerUserId,
  setLastSyncCursor
} from "../../services/storageService";
import { supabase } from "../../services/supabaseClient";

function computeSnapshotDigest(snapshot) {
  return JSON.stringify(snapshot.data);
}

/**
 * Headless component mounted inside AuthProvider, SubscriptionProvider, and AppProvider.
 *
 * Sync v2:
 * - Initial sync on a device runs a safe full pull + timestamp merge and stores a cursor.
 * - Subsequent mutations push ONLY changed records and soft-delete tombstones (delta sync).
 * - Focus / online / Realtime events pull ONLY rows modified since the last cursor.
 * - Reports pending local changes and Realtime status to AuthContext for the Header popover.
 */
export default function CloudSyncBridge() {
  const { state, dbReady, refreshAll } = useApp();
  const {
    user,
    isSupabaseConfigured,
    setSyncStatus,
    setSyncError,
    setLastSyncedAt,
    setPendingChangesCount,
    setRealtimeConnected,
    registerSyncHandlers
  } = useAuth();
  const { isPro } = useSubscription();

  const stateRef = useRef(state);
  const initialSyncUserRef = useRef(null);
  const lastSyncedDataRef = useRef(null);
  const lastSyncedDigestRef = useRef("");
  const debounceTimerRef = useRef(null);
  const realtimeTimerRef = useRef(null);
  const busyRef = useRef(false);
  const pendingResyncRef = useRef(false);

  stateRef.current = state;

  const commitSyncedSnapshot = useCallback(
    (userId, data, cursorIso) => {
      const nextCursor = cursorIso || new Date().toISOString();
      lastSyncedDataRef.current = data;
      lastSyncedDigestRef.current = JSON.stringify(data);
      setLastOwnerUserId(userId);
      setLastSyncCursor(userId, nextCursor);
      setLastSyncedAt(nextCursor);
      setPendingChangesCount(0);
    },
    [setLastSyncedAt, setPendingChangesCount]
  );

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

    commitSyncedSnapshot(user.id, snapshot.data);
    setSyncStatus("synced");
    return result;
  }, [user, isSupabaseConfigured, isPro, setSyncStatus, setSyncError, commitSyncedSnapshot]);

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

    commitSyncedSnapshot(user.id, result.data, result.maxUpdatedAt || new Date().toISOString());
    busyRef.current = false;
    setSyncStatus("synced");
    return { ok: true, totalRecords: result.totalRecords };
  }, [user, isSupabaseConfigured, isPro, refreshAll, setSyncStatus, setSyncError, commitSyncedSnapshot]);

  const syncDelta = useCallback(async () => {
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

    const cursor = getLastSyncCursor(user.id);
    const localSnapshot = extractStoreSnapshot(stateRef.current);

    // If this browser has never synced this user before, perform a safe full merge once
    if (!cursor || !lastSyncedDataRef.current) {
      busyRef.current = true;
      setSyncStatus("syncing");
      setSyncError("");

      const cloudResult = await pullAllStoresFromCloud(user.id);
      if (!cloudResult.ok) {
        busyRef.current = false;
        setSyncStatus("error");
        setSyncError(cloudResult.error);
        return cloudResult;
      }

      const localDigest = computeSnapshotDigest(localSnapshot);
      const cloudDigest = JSON.stringify(cloudResult.data);

      if (cloudResult.totalRecords === 0 && localSnapshot.totalRecords === 0) {
        commitSyncedSnapshot(user.id, localSnapshot.data);
        busyRef.current = false;
        setSyncStatus("synced");
        return { ok: true, totalRecords: 0, direction: "unchanged" };
      }

      if (cloudDigest === localDigest) {
        commitSyncedSnapshot(user.id, localSnapshot.data, cloudResult.maxUpdatedAt || new Date().toISOString());
        busyRef.current = false;
        setSyncStatus("synced");
        return { ok: true, totalRecords: localSnapshot.totalRecords, direction: "unchanged" };
      }

      if (cloudResult.totalRecords > 0 && localSnapshot.totalRecords === 0) {
        await importBackupAtomic(cloudResult.data, "replace");
        await refreshAll();
        commitSyncedSnapshot(user.id, cloudResult.data, cloudResult.maxUpdatedAt || new Date().toISOString());
        busyRef.current = false;
        setSyncStatus("synced");
        return { ok: true, totalRecords: cloudResult.totalRecords, direction: "pulled" };
      }

      if (localSnapshot.totalRecords > 0 && cloudResult.totalRecords === 0) {
        const pushRes = await pushAllStoresToCloud(user.id, localSnapshot.data);
        busyRef.current = false;
        if (!pushRes.ok) {
          setSyncStatus("error");
          setSyncError(pushRes.error);
          return pushRes;
        }
        commitSyncedSnapshot(user.id, localSnapshot.data);
        setSyncStatus("synced");
        return { ok: true, totalRecords: localSnapshot.totalRecords, direction: "pushed" };
      }

      const merged = mergeStoresByTimestamp(localSnapshot.data, cloudResult.data);
      const mergedDigest = JSON.stringify(merged.data);

      if (mergedDigest !== localDigest) {
        await importBackupAtomic(merged.data, "replace");
        await refreshAll();
      }
      if (mergedDigest !== cloudDigest) {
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

      commitSyncedSnapshot(user.id, merged.data);
      setSyncStatus("synced");
      return { ok: true, totalRecords: merged.totalRecords, direction: "merged" };
    }

    // True delta path: pull changes since cursor, apply them, and push local diff (with tombstones)
    busyRef.current = true;
    setSyncStatus("syncing");
    setSyncError("");

    const localDelta = computeLocalDelta(lastSyncedDataRef.current, localSnapshot.data);
    const remoteRes = await pullDeltaFromCloud(user.id, cursor);

    if (!remoteRes.ok) {
      busyRef.current = false;
      setSyncStatus("error");
      setSyncError(remoteRes.error);
      return remoteRes;
    }

    const remoteApplied = applyRemoteDelta(localSnapshot.data, remoteRes.rows);
    const nextLocalData = remoteApplied.data;

    if (remoteApplied.changedCount > 0 || remoteApplied.deletedCount > 0) {
      await importBackupAtomic(nextLocalData, "replace");
      await refreshAll();
    }

    let finalCursor = remoteApplied.maxUpdatedAt || new Date().toISOString();

    if (localDelta.upserts.length > 0 || localDelta.deletes.length > 0) {
      const pushRes = await pushDeltaToCloud(user.id, localDelta.upserts, localDelta.deletes);
      if (!pushRes.ok) {
        busyRef.current = false;
        setSyncStatus("error");
        setSyncError(pushRes.error);
        return pushRes;
      }
      finalCursor = pushRes.syncedAt || finalCursor;
    }

    commitSyncedSnapshot(user.id, nextLocalData, finalCursor);
    busyRef.current = false;
    setSyncStatus("synced");
    return {
      ok: true,
      pushedCount: localDelta.upserts.length,
      deletedCount: localDelta.deletes.length,
      pulledCount: remoteApplied.changedCount + remoteApplied.deletedCount,
      direction: "delta"
    };
  }, [user, isSupabaseConfigured, isPro, refreshAll, setSyncStatus, setSyncError, commitSyncedSnapshot]);

  useEffect(() => {
    registerSyncHandlers({
      syncNow: syncDelta,
      pushToCloud,
      pullFromCloud
    });
  }, [registerSyncHandlers, syncDelta, pushToCloud, pullFromCloud]);

  // Initial sync once per signed-in Pro session after IndexedDB is ready
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) {
      if (!user) {
        initialSyncUserRef.current = null;
        lastSyncedDataRef.current = null;
        lastSyncedDigestRef.current = "";
        setPendingChangesCount(0);
        setRealtimeConnected(false);
      }
      return;
    }
    if (initialSyncUserRef.current === user.id) return;
    initialSyncUserRef.current = user.id;
    syncDelta();
  }, [dbReady, user, isSupabaseConfigured, isPro, syncDelta, setPendingChangesCount, setRealtimeConnected]);

  // Auto-pull delta on tab focus, visibility restore, or reconnect
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) return undefined;

    function handleWakeSync() {
      if (document.visibilityState === "hidden") return;
      if (!navigator.onLine) {
        setSyncStatus("offline");
        return;
      }
      syncDelta();
    }

    window.addEventListener("focus", handleWakeSync);
    window.addEventListener("online", handleWakeSync);
    document.addEventListener("visibilitychange", handleWakeSync);

    return () => {
      window.removeEventListener("focus", handleWakeSync);
      window.removeEventListener("online", handleWakeSync);
      document.removeEventListener("visibilitychange", handleWakeSync);
    };
  }, [dbReady, user, isSupabaseConfigured, isPro, syncDelta, setSyncStatus]);

  // Supabase Realtime channel for near-instant phone <-> laptop delta updates
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro || !supabase?.channel) {
      setRealtimeConnected(false);
      return undefined;
    }

    const channel = supabase
      .channel(`velora-sync-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "velora_records",
          filter: `user_id=eq.${user.id}`
        },
        () => {
          clearTimeout(realtimeTimerRef.current);
          realtimeTimerRef.current = setTimeout(() => {
            if (typeof navigator !== "undefined" && navigator.onLine) {
              syncDelta();
            }
          }, 400);
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      clearTimeout(realtimeTimerRef.current);
      setRealtimeConnected(false);
      supabase.removeChannel?.(channel);
    };
  }, [dbReady, user, isSupabaseConfigured, isPro, syncDelta, setRealtimeConnected]);

  // Track pending local changes and schedule debounced delta sync
  useEffect(() => {
    if (!dbReady || !user || !isSupabaseConfigured || !isPro) return undefined;
    if (initialSyncUserRef.current !== user.id) return undefined;
    if (!lastSyncedDataRef.current || busyRef.current) return undefined;

    const currentSnapshot = extractStoreSnapshot(state);
    const currentDigest = computeSnapshotDigest(currentSnapshot);
    if (currentDigest === lastSyncedDigestRef.current) {
      setPendingChangesCount(0);
      return undefined;
    }

    const delta = computeLocalDelta(lastSyncedDataRef.current, currentSnapshot.data);
    const count = delta.upserts.length + delta.deletes.length;
    setPendingChangesCount(count);

    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      syncDelta();
    }, 1500);

    return () => clearTimeout(debounceTimerRef.current);
  }, [state, dbReady, user, isSupabaseConfigured, isPro, syncDelta, setPendingChangesCount]);

  // Flush any queued resync that arrived while another sync was running
  useEffect(() => {
    if (!busyRef.current && pendingResyncRef.current && dbReady && user && isPro) {
      pendingResyncRef.current = false;
      syncDelta();
    }
  });

  return null;
}
