const SETTINGS_KEY = "velora-local-settings";
const LAST_OWNER_KEY = "velora-last-owner-id";
const SYNC_CURSOR_PREFIX = "velora-last-sync-";
const RECENT_TX_DEFAULTS_KEY = "velora-recent-tx-defaults";

const defaults = {
  theme: "dark",
  currency: "INR",
  dateFormat: "dd MMM yyyy",
  numberFormat: "en-IN",
  weekStart: "sunday",
  sidebarCollapsed: false
};

export function getSettings() {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    return saved ? { ...defaults, ...JSON.parse(saved) } : { ...defaults };
  } catch {
    return { ...defaults };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors on lightweight preferences
  }
  return next;
}

export function getLastOwnerUserId() {
  try {
    return localStorage.getItem(LAST_OWNER_KEY) || "";
  } catch {
    return "";
  }
}

export function setLastOwnerUserId(userId) {
  try {
    if (userId) {
      localStorage.setItem(LAST_OWNER_KEY, String(userId));
    } else {
      localStorage.removeItem(LAST_OWNER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLastSyncCursor(userId) {
  if (!userId) return "";
  try {
    return localStorage.getItem(`${SYNC_CURSOR_PREFIX}${userId}`) || "";
  } catch {
    return "";
  }
}

export function setLastSyncCursor(userId, isoTimestamp) {
  if (!userId) return;
  try {
    if (isoTimestamp) {
      localStorage.setItem(`${SYNC_CURSOR_PREFIX}${userId}`, String(isoTimestamp));
    } else {
      localStorage.removeItem(`${SYNC_CURSOR_PREFIX}${userId}`);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getRecentTxDefaults() {
  try {
    const raw = localStorage.getItem(RECENT_TX_DEFAULTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      accountId: parsed.accountId || "",
      paymentMethod: parsed.paymentMethod || "",
      paymentDetail: parsed.paymentDetail || ""
    };
  } catch {
    return null;
  }
}

export function saveRecentTxDefaults({ accountId = "", paymentMethod = "", paymentDetail = "" } = {}) {
  try {
    const prev = getRecentTxDefaults() || {};
    const next = {
      accountId: accountId || prev.accountId || "",
      paymentMethod: paymentMethod || "",
      paymentDetail: paymentMethod ? (paymentDetail || "") : ""
    };
    localStorage.setItem(RECENT_TX_DEFAULTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
