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
    <div className="mb-5 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-700 shadow-[0_8px_28px_rgba(15,23,42,0.05)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">Phone number required for clinic management.</p>
          <p className="mt-1 max-w-3xl text-slate-500">
            The backend gates <code>/api/clinics/*</code> behind <code>requirePhoneMiddleware</code>. Set a phone on your admin profile to unlock clinic CRUD.
          </p>
        </div>
      </div>
      <form
        className="mt-4 flex flex-col gap-3 md:flex-row md:items-end"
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
          className="flex-1"
        />
        <button
          type="submit"
          disabled={busy || !validatePhoneValue(phone, { required: true }).valid}
          className="inline-flex items-center justify-center rounded-full bg-[#2C5EAD] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245093] disabled:opacity-50"
        >
          {busy ? "Saving..." : "Save phone"}
        </button>
      </form>
      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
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
    return <div className="min-h-screen bg-[#eef2f7]" />;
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
    <div className="min-h-screen bg-[#eef2f7] p-4 text-slate-900">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[1920px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_18px_60px_rgba(15,23,42,0.08)]">
        <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-[#fafbfc]">
          <div className="border-b border-slate-200 px-5 py-5">
            <p className="text-lg font-bold tracking-tight text-slate-900">OdontoX · Admin</p>
            <p className="mt-1 text-xs text-slate-500">admin dashboard</p>
          </div>

          <nav className="flex-1 px-3 py-4">
            <div className="space-y-1">
              {items.map((it) => (
                <Link
                  key={it.to}
                  to={it.to}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    isActive(it.to)
                      ? "bg-[#2C5EAD] text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span className="shrink-0">{it.icon}</span>
                  <span className="font-medium">{it.label}</span>
                </Link>
              ))}
            </div>
          </nav>

          <div className="border-t border-slate-200 px-5 py-4 text-sm text-slate-600">
            <p className="truncate font-semibold text-slate-900">
              {storedUser.full_name || storedUser.email}
            </p>
            <p className="truncate text-xs text-slate-500">{storedUser.email}</p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-white hover:text-slate-900"
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </aside>

        <main className="flex-1 overflow-auto bg-[#eef2f7] p-6">
          <div className="mx-auto max-w-7xl">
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
          </div>
        </main>
      </div>
    </div>
  );
}
