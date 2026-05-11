import { ApiError, apiRequest } from "./api";
import { setStoredToken, setStoredUser, StoredUser } from "./auth";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
  }
}

type GoogleAuthPayload = {
  token: string;
  user: StoredUser;
};

type GoogleAuthResponse =
  | GoogleAuthPayload
  | {
      success: boolean;
      data: GoogleAuthPayload;
    };

const GOOGLE_SCRIPT_ID = "google-identity-services";
const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client";

export function getGoogleClientId() {
  return (
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
      ?.VITE_GOOGLE_CLIENT_ID || ""
  );
}

function loadGoogleScript() {
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }

  const existingScript = document.getElementById(GOOGLE_SCRIPT_ID);
  if (existingScript) {
    return new Promise<void>((resolve, reject) => {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener("error", () => reject(new Error("Google sign-in failed to load.")), {
        once: true,
      });
    });
  }

  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.id = GOOGLE_SCRIPT_ID;
    script.src = GOOGLE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google sign-in failed to load."));
    document.head.appendChild(script);
  });
}

function authRedirectPath(user: StoredUser) {
  if (user.requires_phone_setup || !user.phone) {
    return "/complete-profile";
  }

  if (user.role === "admin") {
    return "/admin";
  }

  if (user.role === "dentist") {
    return "/dentist";
  }

  return "/home";
}

export async function signInWithGoogle() {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new ApiError(
      500,
      "Google sign-in needs VITE_GOOGLE_CLIENT_ID in frontend/.env and GOOGLE_CLIENT_ID in backend/.env.",
    );
  }

  await loadGoogleScript();

  if (!window.google?.accounts?.id) {
    throw new Error("Google sign-in is unavailable in this browser.");
  }

  const credential = await new Promise<string>((resolve, reject) => {
    window.google!.accounts!.id!.initialize({
      client_id: clientId,
      callback: (response) => {
        if (!response.credential) {
          reject(new Error("Google did not return an ID token."));
          return;
        }

        resolve(response.credential);
      },
    });

    window.google!.accounts!.id!.prompt();
  });

  const response = await apiRequest<GoogleAuthResponse>("/auth/google", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: credential }),
  });

  const data = "data" in response ? response.data : response;
  setStoredToken(data.token);
  setStoredUser(data.user);

  return authRedirectPath(data.user);
}
