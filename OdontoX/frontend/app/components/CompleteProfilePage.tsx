import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, apiRequest } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { PatientSidebar } from "./PatientSidebar";

type Profile = {
  first_name: string;
  full_name: string;
  phone?: string | null;
  profile_picture_url?: string | null;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

export function CompleteProfilePage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadProfile() {
      try {
        const response = await apiRequest<ApiEnvelope<Profile>>("/profile", { token });
        setProfile(response.data);
      } catch (requestError) {
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }

        setError(requestError instanceof Error ? requestError.message : "Failed to load profile.");
      }
    }

    void loadProfile();
  }, [navigate, token]);

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  return (
    <div className="min-h-screen bg-[image:var(--odontox-page-bg)] p-[6px] text-[var(--odontox-text)]">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[210px_1fr] gap-8">
        <PatientSidebar
          profile={profile}
          chats={[]}
          clinicLabel={profile?.phone ? "Clinic connected" : "No clinic"}
          onCreateChat={() => navigate("/chat")}
          onLogout={handleLogout}
          hiddenNavItems={["messages", "appointments"]}
          disabledNavItems={["treatment-plan"]}
          disableNewChat
        />

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] backdrop-blur-[15px]">
          <div className="mx-auto w-[88%] border-b border-[var(--odontox-border)] px-12 py-10">
            <h1 className="text-[22px] font-extrabold">Welcome {profile?.first_name || "user"}</h1>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center pb-24 text-center">
            <p className="text-[16px] font-extrabold text-white/48">
              Finish up your profile to unlock more features
            </p>
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="mt-10 rounded-lg bg-[var(--odontox-primary)] px-4 py-3 text-[12px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white"
            >
              Finish my profile
            </button>
            {error ? (
              <div className="mt-8 rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
