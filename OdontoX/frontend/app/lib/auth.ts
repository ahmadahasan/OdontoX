const TOKEN_KEY = "odontox_token";
const USER_KEY = "odontox_user";

export type StoredUser = {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  role?: "patient" | "dentist" | "admin" | string;
  requires_phone_setup?: boolean;
};

export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function getStoredUser(): StoredUser | null {
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as StoredUser;
  } catch (_error) {
    window.localStorage.removeItem(USER_KEY);
    return null;
  }
}

export function setStoredUser(user: StoredUser) {
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredToken() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}
