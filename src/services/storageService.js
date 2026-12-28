const SETTINGS_KEY = "velora-local-settings";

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
