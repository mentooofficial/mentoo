// The admin portal is only for one account. The database enforces the same rule
// (sql/admin_set_boss_gmail.sql); this file is the browser side of it.
export const ADMIN_EMAIL = "boss@gmail.com";

export function isAdminEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === ADMIN_EMAIL;
}

// Every visit to the admin portal starts with a fresh admin sign-in. The marker
// lives in sessionStorage, so it disappears when the tab is closed, and it is
// cleared when the admin leaves the portal (Halaman Utama / Keluar).
const KEY = "mentoo-admin-login";

export function markAdminLogin(userId: string): void {
  try {
    window.sessionStorage.setItem(KEY, userId);
  } catch {
    // Storage blocked: the admin portal then simply keeps asking for sign-in.
  }
}

export function clearAdminLogin(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export function hasAdminLogin(userId: string): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === userId;
  } catch {
    return false;
  }
}
