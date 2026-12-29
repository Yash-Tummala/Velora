import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isSupabaseConfigured, supabase } from "../services/supabaseClient";

const LOCAL_MODE_KEY = "velora-local-mode";

const AuthContext = createContext(null);

function readInitialLocalMode() {
  try {
    return localStorage.getItem(LOCAL_MODE_KEY) === "true";
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => isSupabaseConfigured);
  const [localMode, setLocalMode] = useState(() => readInitialLocalMode());

  // Live cloud sync status managed by CloudSyncBridge
  const [syncStatus, setSyncStatus] = useState(() =>
    isSupabaseConfigured ? "idle" : "local-only"
  );
  const [syncError, setSyncError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [pendingChangesCount, setPendingChangesCount] = useState(0);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const syncHandlersRef = useRef({
    syncNow: async () => ({ ok: false, error: "Sync bridge not ready." }),
    pushToCloud: async () => ({ ok: false, error: "Sync bridge not ready." }),
    pullFromCloud: async () => ({ ok: false, error: "Sync bridge not ready." })
  });

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      setSyncStatus("local-only");
      return undefined;
    }

    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (!error) {
        setSession(data?.session || null);
        if (data?.session) {
          setLocalMode(false);
          try {
            localStorage.removeItem(LOCAL_MODE_KEY);
          } catch {
            // ignore storage errors
          }
        }
      }
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession || null);
      if (nextSession) {
        setLocalMode(false);
        try {
          localStorage.removeItem(LOCAL_MODE_KEY);
        } catch {
          // ignore
        }
      } else {
        setSyncStatus("idle");
        setSyncError("");
      }
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe?.();
    };
  }, []);

  const enterLocalMode = useCallback(() => {
    setLocalMode(true);
    setSyncStatus("local-only");
    setSyncError("");
    try {
      localStorage.setItem(LOCAL_MODE_KEY, "true");
    } catch {
      // ignore
    }
  }, []);

  const leaveLocalMode = useCallback(() => {
    setLocalMode(false);
    try {
      localStorage.removeItem(LOCAL_MODE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const signInWithEmail = useCallback(async (email, password) => {
    if (!supabase) {
      return { ok: false, error: "Supabase is not configured yet. Add keys in .env or continue in Local Mode." };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email || "").trim(),
      password: String(password || "")
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, user: data?.user || null };
  }, []);

  const signUpWithEmail = useCallback(async (email, password, fullName = "") => {
    if (!supabase) {
      return { ok: false, error: "Supabase is not configured yet. Add keys in .env or continue in Local Mode." };
    }
    const { data, error } = await supabase.auth.signUp({
      email: String(email || "").trim(),
      password: String(password || ""),
      options: {
        data: fullName.trim() ? { full_name: fullName.trim() } : undefined,
        emailRedirectTo: window.location.origin
      }
    });
    if (error) return { ok: false, error: error.message };
    return {
      ok: true,
      user: data?.user || null,
      needsEmailConfirmation: !data?.session
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      return { ok: false, error: "Supabase is not configured yet. Add keys in .env or continue in Local Mode." };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin
      }
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }, []);

  const signOut = useCallback(async () => {
    setLocalMode(false);
    setSyncStatus(isSupabaseConfigured ? "idle" : "local-only");
    setSyncError("");
    setLastSyncedAt(null);
    try {
      localStorage.removeItem(LOCAL_MODE_KEY);
    } catch {
      // ignore
    }
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) return { ok: false, error: error.message };
    }
    setSession(null);
    return { ok: true };
  }, []);

  const registerSyncHandlers = useCallback((handlers) => {
    syncHandlersRef.current = handlers;
  }, []);

  const syncNow = useCallback(() => syncHandlersRef.current.syncNow(), []);
  const pushToCloud = useCallback(() => syncHandlersRef.current.pushToCloud(), []);
  const pullFromCloud = useCallback(() => syncHandlersRef.current.pullFromCloud(), []);

  const user = session?.user || null;

  const value = useMemo(
    () => ({
      session,
      user,
      authLoading,
      localMode,
      isSupabaseConfigured,
      isAuthenticated: Boolean(user),
      canAccessApp: Boolean(user) || localMode,
      syncStatus,
      syncError,
      lastSyncedAt,
      pendingChangesCount,
      realtimeConnected,
      setSyncStatus,
      setSyncError,
      setLastSyncedAt,
      setPendingChangesCount,
      setRealtimeConnected,
      registerSyncHandlers,
      syncNow,
      pushToCloud,
      pullFromCloud,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOut,
      enterLocalMode,
      leaveLocalMode
    }),
    [
      session,
      user,
      authLoading,
      localMode,
      syncStatus,
      syncError,
      lastSyncedAt,
      pendingChangesCount,
      realtimeConnected,
      registerSyncHandlers,
      syncNow,
      pushToCloud,
      pullFromCloud,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signOut,
      enterLocalMode,
      leaveLocalMode
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const FALLBACK_AUTH = {
  session: null,
  user: null,
  authLoading: false,
  localMode: true,
  isSupabaseConfigured: false,
  isAuthenticated: false,
  canAccessApp: true,
  syncStatus: "local-only",
  syncError: "",
  lastSyncedAt: null,
  pendingChangesCount: 0,
  realtimeConnected: false,
  setSyncStatus: () => {},
  setSyncError: () => {},
  setLastSyncedAt: () => {},
  setPendingChangesCount: () => {},
  setRealtimeConnected: () => {},
  registerSyncHandlers: () => {},
  syncNow: async () => ({ ok: false }),
  pushToCloud: async () => ({ ok: false }),
  pullFromCloud: async () => ({ ok: false }),
  signInWithEmail: async () => ({ ok: false }),
  signUpWithEmail: async () => ({ ok: false }),
  signInWithGoogle: async () => ({ ok: false }),
  signOut: async () => ({ ok: true }),
  enterLocalMode: () => {},
  leaveLocalMode: () => {}
};

export function useAuth() {
  return useContext(AuthContext) || FALLBACK_AUTH;
}
