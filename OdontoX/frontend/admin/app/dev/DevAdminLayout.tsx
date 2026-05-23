// TEMPORARY development admin dashboard layout.
// Kept inside /dev/ so the whole folder can be deleted once a production
// admin UI ships. Pages: /admin (home), /admin/users, /admin/clinics, /admin/schedules.
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { useEffect, useState } from "react";
import {
  Building2,
  CalendarClock,
  Stethoscope,
  MessageSquareText,
  LayoutDashboard,
  LogOut,
  Users,
} from "lucide-react";
import {
  clearStoredToken,
  getStoredToken,
  getStoredUser,
  setStoredUser,
} from "../lib/auth";
import { ApiError, apiRequest } from "../../../app/lib/api";
import { validatePhoneValue } from "../../../app/lib/countryCodes";
import { CountryPhoneInput } from "../../../app/components/CountryPhoneInput";
import { adminApi } from "../services/adminApi";

type SidebarItem = { to: string; label: string; icon: React.ReactNode };
const items: SidebarItem[] = [
  { to: "/admin", label: "Dashboard", icon: <LayoutDashboard size={16} /> },
  { to: "/admin/users", label: "Users", icon: <Users size={16} /> },
  { to: "/admin/clinics", label: "Clinics", icon: <Building2 size={16} /> },
  { to: "/admin/schedules", label: "Schedules", icon: <CalendarClock size={16} /> },
  { to: "/admin/doctor-control", label: "Doctor Control", icon: <Stethoscope size={16} /> },
  { to: "/admin/customer-care-feedback", label: "Users Feedback", icon: <MessageSquareText size={16} /> },
  { to: "/admin/doctor-ai-feedback", label: "AI Feedback", icon: <MessageSquareText size={16} /> },
];

function PhoneSetupBanner({
  user,
  onSaved,
}: {
  user: { id: number; full_name: string; email: string };
  onSaved: (phone: string) => void;
}) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="font-semibold">
        Phone number required for clinic management.
      </p>
      <p className="mt-1 text-amber-800">
        The backend gates <code>/api/clinics/*</code> behind{" "}
        <code>requirePhoneMiddleware</code>. Set a phone on your admin profile
        to unlock clinic CRUD.
      </p>
      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const phoneValidation = validatePhoneValue(phone, { required: true });
          if (!phoneValidation.valid) {
            setError(phoneValidation.message);
            return;
          }
          setBusy(true);
          setError("");
          try {
            const [first, ...rest] = (user.full_name || "Admin User").split(" ");
            await adminApi.setMyProfilePhone({
              first_name: first || "Admin",
              last_name: rest.join(" ") || "User",
              email: user.email,
              phone: phoneValidation.value,
            });
            onSaved(phoneValidation.value);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to save phone");
          } finally {
            setBusy(false);
          }
        }}
      >
        <CountryPhoneInput
          label="Phone"
          value={phone}
          onChange={setPhone}
          required
          disabled={busy}
          tone="light"
          className="flex-1"
        />
        <button
          type="submit"
          disabled={busy || !validatePhoneValue(phone, { required: true }).valid}
          className="rounded bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save phone"}
        </button>
      </form>
      {error ? <p className="mt-2 text-rose-700">{error}</p> : null}
    </div>
  );
}

export function DevAdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = getStoredToken();
  const storedUser = getStoredUser();
  const [me, setMe] = useState<{
    id: number;
    full_name: string;
    email: string;
    phone: string | null;
    role: string;
  } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Hydrate the real profile from the API once. We need .phone to decide
  // whether to show the phone-setup banner. apiRequest envelope: {data: {...}}.
  useEffect(() => {
    if (!token || storedUser?.role !== "admin") {
      clearStoredToken();
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<{ data: typeof me }>("/profile", { token });
        const profile = (res as any).data;
        if (!cancelled) {
          if (profile?.role !== "admin") {
            clearStoredToken();
            navigate("/admin/login", { replace: true });
            return;
          }
          setMe(profile);
          setAuthChecked(true);
        }
      } catch (requestError) {
        if (!cancelled) {
          if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
            clearStoredToken();
            navigate("/admin/login", { replace: true });
            return;
          }
          setAuthChecked(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate, storedUser?.role, token]);

  if (!authChecked) {
    return <div className="min-h-screen bg-slate-50" />;
  }

  if (!token || storedUser?.role !== "admin") {
    return <Navigate to="/admin/login" replace />;
  }

  const isActive = (to: string) =>
    to === "/admin"
      ? location.pathname === "/admin"
      : location.pathname === to || location.pathname.startsWith(to + "/");

  const handleLogout = () => {
    clearStoredToken();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-4">
          <p className="text-sm font-bold tracking-wide text-slate-900">
            OdontoX · Admin
          </p>
          <p className="text-[11px] text-slate-500">temporary dev dashboard</p>
        </div>
        <nav className="flex-1 space-y-1 px-2 py-3">
          {items.map((it) => (
            <Link
              key={it.to}
              to={it.to}
              className={`flex items-center gap-2 rounded px-3 py-2 text-sm transition ${
                isActive(it.to)
                  ? "bg-slate-900 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span>{it.icon}</span>
              <span>{it.label}</span>
            </Link>
          ))}
        </nav>
        <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <p className="truncate font-semibold text-slate-800">
            {storedUser.full_name || storedUser.email}
          </p>
          <p className="truncate">{storedUser.email}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex items-center gap-1.5 text-slate-600 hover:text-rose-600"
          >
            <LogOut size={14} /> Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-6">
        {me && !me.phone ? (
          <PhoneSetupBanner
            user={{ id: me.id, full_name: me.full_name, email: me.email }}
            onSaved={(phone) => {
              setMe({ ...me, phone });
              setStoredUser({ ...storedUser, phone });
            }}
          />
        ) : null}
        <Outlet />
      </main>
    </div>
  );
}
