const SETTINGS_KEY = "velora-local-settings";
const LAST_OWNER_KEY = "velora-last-owner-id";
const SYNC_CURSOR_PREFIX = "velora-last-sync-";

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
