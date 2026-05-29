import { useEffect, useState } from "react";
import {
  ClipboardList,
  Home,
  LogOut,
  PlusSquare,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { PatientSidebar } from "./PatientSidebar";
import { OdontoXBrand } from "./OdontoXBrand";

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

function LogoMark() {
  return (
    <OdontoXBrand to="/home" className="px-4 py-5" logoClassName="size-9" textClassName="text-[22px]" />
  );
}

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
    <div className="min-h-screen bg-transparent p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[210px_1fr] gap-8">
        <PatientSidebar
          profile={profile}
          chats={[]}
          clinicLabel={profile?.phone ? "Clinic connected" : "No clinic"}
          onCreateChat={() => navigate("/chat")}
          onLogout={handleLogout}
        />

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/30 bg-white/10 backdrop-blur-2xl">
          <div className="mx-auto w-[88%] border-b border-white/25 px-12 py-10">
            <h1 className="text-[22px] font-extrabold">Welcome {profile?.first_name || "user"}</h1>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center pb-24 text-center">
            <p className="text-[16px] font-extrabold text-white/72">
              Finish up your profile to unlock more features
            </p>
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="mt-10 rounded-lg border border-white/20 bg-white/18 px-4 py-3 text-[12px] font-bold text-white transition hover:bg-white/25"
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
