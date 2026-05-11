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
    <Link to="/home" className="flex items-center gap-2 px-4 py-5 text-[22px] font-extrabold text-white">
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/45 bg-white/15 shadow-[0_0_10px_rgba(255,255,255,0.5)]">
        <span className="h-5 w-5 rounded-full border-4 border-white/45 bg-white/15" />
      </span>
      <span>dontoX</span>
    </Link>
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
        if (requestError instanceof ApiError && requestError.status === 401) {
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
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[210px_1fr] gap-8">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/45 bg-[#464646]">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[11px] text-white/78">
            {profile?.phone ? "Clinic connected" : "No clinic"}
          </div>

          <div className="mt-10 border-b border-white/12">
            <Link to="/home" className="relative flex h-9 items-center gap-2 border-t border-white/12 bg-white/6 px-4 text-[13px] text-white">
              <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" />
              <Home size={14} strokeWidth={1.8} />
              Home page
            </Link>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <button
              type="button"
              onClick={() => navigate("/chat")}
              className="flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] font-bold text-white/35"
            >
              <PlusSquare size={15} strokeWidth={1.8} />
              New chat
            </button>
            <div className="flex h-9 items-center gap-2 px-5 text-[13px] font-bold text-white/35">
              <ClipboardList size={15} strokeWidth={1.8} />
              Treatment Plan
            </div>
          </div>

          <div className="flex-1 px-6 py-2 text-[11px] text-white/85">Your chats</div>

          <div className="mx-3 border-t border-white/18 px-2 py-4">
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="flex w-full items-center gap-2 rounded-md text-left transition hover:bg-white/10"
            >
              {profile?.profile_picture_url ? (
                <img
                  src={toApiUrl(profile.profile_picture_url)}
                  alt={profile.full_name || "User"}
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#b8afa2] text-sm font-bold text-[#423b33]">
                  {(profile?.first_name || "U").charAt(0).toUpperCase()}
                </div>
              )}
              <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
                {profile?.full_name || "User"}
              </p>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-white transition hover:text-white/80"
            >
              Logout
              <LogOut size={16} strokeWidth={2.2} />
            </button>
          </div>
        </aside>

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/45 bg-[#454545]">
          <div className="mx-auto w-[88%] border-b border-white/45 px-12 py-10">
            <h1 className="text-[22px] font-extrabold">Welcome {profile?.first_name || "user"}</h1>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center pb-24 text-center">
            <p className="text-[16px] font-extrabold text-white/48">
              Finish up your profile to unlock more features
            </p>
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="mt-10 rounded-lg bg-white px-4 py-3 text-[12px] font-bold text-[#202020] transition hover:bg-white/85"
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
