import { ReactNode, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  ClipboardList,
  Home,
  LogOut,
  MessageCircle,
  MessageSquare,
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

type Chat = {
  id: number;
  title: string;
};

type Appointment = {
  id: number;
  clinic_id?: number | null;
  clinic_name?: string | null;
  dentist_name?: string | null;
  slot_date?: string | null;
  start_time?: string | null;
  created_at?: string | null;
  status?: string | null;
};

type ClinicSummary = {
  id: number;
  name: string;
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

function SidebarLink({
  active = false,
  children,
  icon,
  to,
}: {
  active?: boolean;
  children: string;
  icon: ReactNode;
  to: string;
}) {
  return (
    <Link
      to={to}
      className={`relative flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] transition hover:bg-white/10 hover:text-white ${
        active ? "bg-white/6 text-white" : "text-white/82"
      }`}
    >
      {active ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" /> : null}
      <span className="text-white/75">{icon}</span>
      <span>{children}</span>
    </Link>
  );
}

function formatAppointmentDate(appointment: Appointment) {
  if (!appointment.slot_date) {
    return "Date pending";
  }

  const date = new Date(`${appointment.slot_date}T00:00:00`);
  const day = date.toLocaleDateString(undefined, { weekday: "long" });
  const datePart = date.toLocaleDateString(undefined, { day: "2-digit", month: "2-digit", year: "numeric" });
  const timePart = appointment.start_time ? ` at ${String(appointment.start_time).slice(0, 5)}` : "";
  return `${day}, ${datePart}${timePart}`;
}

function formatReservedOn(value?: string | null) {
  if (!value) {
    return "Unknown";
  }
  return new Date(value).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function UserAppointmentsPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clinicsById, setClinicsById] = useState<Record<number, string>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadPage() {
      try {
        const [profileResponse, chatsResponse, appointmentsResponse, clinicsResponse] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
          apiRequest<ApiEnvelope<Appointment[]>>("/appointments", { token }),
          apiRequest<ApiEnvelope<ClinicSummary[]>>("/clinics", { token }).catch(
            () => ({ success: true, data: [] as ClinicSummary[] }),
          ),
        ]);

        setProfile(profileResponse.data);
        setChats(chatsResponse.data);
        setAppointments(appointmentsResponse.data);

        const clinicMap: Record<number, string> = {};
        for (const clinic of clinicsResponse.data) {
          clinicMap[Number(clinic.id)] = clinic.name;
        }
        setClinicsById(clinicMap);
      } catch (requestError) {
        if (requestError instanceof ApiError && requestError.status === 401) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }

        setError(requestError instanceof Error ? requestError.message : "Failed to load appointments.");
      }
    }

    void loadPage();
  }, [navigate, token]);

  const sortedAppointments = useMemo(() => {
    return [...appointments].sort((a, b) => {
      const ad = a.slot_date ? new Date(`${a.slot_date}T00:00:00`).getTime() : 0;
      const bd = b.slot_date ? new Date(`${b.slot_date}T00:00:00`).getTime() : 0;
      return bd - ad;
    });
  }, [appointments]);

  async function createNewChat() {
    if (!token) {
      return;
    }

    const response = await apiRequest<ApiEnvelope<Chat>>("/chats", {
      method: "POST",
      token,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New chat" }),
    });

    navigate("/chat", { state: { chatId: response.data.id } });
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  return (
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/45 bg-[#464646]">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[11px] text-white/78">
            {profile?.phone ? "Clinic connected" : "No clinic"}
          </div>

          <div className="mt-14 border-b border-white/12">
            <SidebarLink to="/home" icon={<Home size={14} strokeWidth={1.8} />}>
              Home page
            </SidebarLink>
            <SidebarLink to="/messages" icon={<MessageCircle size={15} strokeWidth={1.8} />}>
              Messages
            </SidebarLink>
            <SidebarLink active to="/appointments" icon={<CalendarCheck2 size={15} strokeWidth={1.8} />}>
              View Appointments
            </SidebarLink>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <button
              type="button"
              onClick={createNewChat}
              className="flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] font-bold text-white transition hover:bg-white/10"
            >
              <PlusSquare size={15} strokeWidth={1.8} />
              New chat
            </button>
            <SidebarLink to="/treatment-plan" icon={<ClipboardList size={15} strokeWidth={1.8} />}>
              Treatment Plan
            </SidebarLink>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <p className="px-6 py-2 text-[11px] text-white/85">Your chats</p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pr-1">
              {chats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => navigate("/chat", { state: { chatId: chat.id } })}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[12px] text-white/65 transition hover:bg-white/10 hover:text-white"
                >
                  <MessageSquare size={13} strokeWidth={1.8} />
                  <span className="truncate">{chat.title}</span>
                </button>
              ))}
            </div>
          </div>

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

        <main className="h-[calc(100vh-12px)] overflow-y-auto rounded-tl-[24px] border border-white/55 bg-[#454545] px-10 py-8">
          <div className="mx-auto max-w-[980px]">
            <div className="border-b border-white/45 pb-6">
              <h1 className="text-[24px] font-extrabold">My Appointments</h1>
              <p className="mt-2 text-[12px] text-white/55">
                View your booked appointments with clinic, doctor, and reserved date.
              </p>
            </div>

            {error ? (
              <div className="mt-6 rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}

            <div className="mt-6 space-y-4">
              {sortedAppointments.length === 0 ? (
                <div className="rounded-xl border border-white/30 bg-white/5 px-6 py-8 text-center text-[13px] text-white/70">
                  You do not have any reserved appointments yet.
                </div>
              ) : (
                sortedAppointments.map((appointment) => {
                  const clinicLabel =
                    appointment.clinic_name ||
                    (appointment.clinic_id ? clinicsById[Number(appointment.clinic_id)] : "") ||
                    (appointment.clinic_id ? `Clinic #${appointment.clinic_id}` : "Clinic not assigned");

                  return (
                    <article
                      key={appointment.id}
                      className="rounded-xl border border-white/35 bg-white/8 px-6 py-5"
                    >
                      <div className="grid gap-4 md:grid-cols-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/55">Clinic</p>
                          <p className="mt-1 text-[13px] font-bold text-white">{clinicLabel}</p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/55">Doctor</p>
                          <p className="mt-1 text-[13px] font-bold text-white">
                            {appointment.dentist_name || "Dentist"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/55">Appointment Date</p>
                          <p className="mt-1 text-[13px] font-bold text-white">
                            {formatAppointmentDate(appointment)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wide text-white/55">Reserved On</p>
                          <p className="mt-1 text-[13px] font-bold text-white">
                            {formatReservedOn(appointment.created_at)}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
