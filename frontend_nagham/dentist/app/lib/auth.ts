const TOKEN_KEY = "odontox_dentist_token";
const USER_KEY = "odontox_dentist_user";
const LEGACY_TOKEN_KEY = "odontox_token";
const LEGACY_USER_KEY = "odontox_user";

export type StoredUser = {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  role?: "patient" | "dentist" | "admin" | string;
  requires_phone_setup?: boolean;
};

function parseUser(raw: string | null): StoredUser | null {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as StoredUser;
  } catch (_error) {
    return null;
  }
}

function migrateLegacyDentistSession() {
  const existingToken = window.localStorage.getItem(TOKEN_KEY);
  const existingUser = parseUser(window.localStorage.getItem(USER_KEY));
  if (existingToken && existingUser) {
    return;
  }

  const legacyUser = parseUser(window.localStorage.getItem(LEGACY_USER_KEY));
  const legacyToken = window.localStorage.getItem(LEGACY_TOKEN_KEY);
  if (!legacyUser || !legacyToken) {
    return;
  }

  if (String(legacyUser.role || "").toLowerCase() !== "dentist") {
    return;
  }

  window.localStorage.setItem(TOKEN_KEY, legacyToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(legacyUser));
}

export function getStoredToken() {
  migrateLegacyDentistSession();
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function getStoredUser(): StoredUser | null {
  migrateLegacyDentistSession();
  const raw = window.localStorage.getItem(USER_KEY);
  const parsed = parseUser(raw);
  if (parsed) {
    return parsed;
  }
  if (raw) {
    window.localStorage.removeItem(USER_KEY);
  }
  return null;
}

export function setStoredUser(user: StoredUser) {
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredToken() {
  const legacyUser = parseUser(window.localStorage.getItem(LEGACY_USER_KEY));
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);

  if (String(legacyUser?.role || "").toLowerCase() === "dentist") {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_USER_KEY);
  }
}
