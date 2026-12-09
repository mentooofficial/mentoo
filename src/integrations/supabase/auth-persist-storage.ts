/**
 * Lazy localStorage adapter for Supabase Auth.
 * Safe when the module first loads during SSR (no window yet): reads/writes
 * only happen later in the browser, so the session survives refresh.
 */
export type AuthPersistStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function browserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    const storage = window.localStorage;
    storage.getItem("__mentoo_auth_probe__");
    return storage;
  } catch {
    return null;
  }
}

export function mentooAuthPersistStorage(): AuthPersistStorage {
  return {
    getItem(key) {
      return browserStorage()?.getItem(key) ?? null;
    },
    setItem(key, value) {
      browserStorage()?.setItem(key, value);
    },
    removeItem(key) {
      browserStorage()?.removeItem(key);
    },
  };
}
