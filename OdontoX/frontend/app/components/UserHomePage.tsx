import { useEffect, useMemo, useState } from "react";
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
import { getDailyDentalTip } from "../data/dentalTips";

type Profile = {
  first_name: string;
  full_name: string;
  phone?: string | null;
  date_of_birth?: string | null;
  profile_picture_url?: string | null;
};

type Chat = {
  id: number;
  title: string;
};

type Notification = {
  id: number;
  type: string;
  title?: string;
  body?: string;
  is_read?: boolean;
};

type Appointment = {
  id: number;
  dentist_name?: string | null;
  slot_date?: string | null;
  start_time?: string | null;
  status?: string | null;
};

type MedicationSchedule = {
  id: number;
  name: string;
  dosage?: string | null;
  instructions?: string | null;
  days: number[];
  start_date?: string | null;
  duration_days?: number;
};

type TodayScheduleItem = {
  id: string;
  kind: "medicine" | "appointment";
  label: string;
  detail: string;
  sortKey: number;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

function parseDateOnly(value?: string | null) {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isMedicationScheduledToday(schedule: MedicationSchedule, today: Date) {
  const start = parseDateOnly(schedule.start_date);
  if (!start) return false;

  const duration = Number(schedule.duration_days || 0);
  if (!Number.isFinite(duration) || duration <= 0) return false;

  const end = new Date(start);
  end.setDate(start.getDate() + duration - 1);

  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  if (todayStart < start || todayStart > end) return false;

  if (!Array.isArray(schedule.days) || schedule.days.length === 0) return false;
  return schedule.days.includes(todayStart.getDay());
}

function formatDateLabel(today: Date) {
  return today.toLocaleDateString(undefined, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
}

function toTimeSortKey(startTime?: string | null) {
  if (!startTime) return 9999;
  const [hRaw, mRaw] = String(startTime).split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9999;
  return h * 60 + m;
}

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

export function UserHomePage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [clinicInvites, setClinicInvites] = useState<Notification[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [medicationSchedules, setMedicationSchedules] = useState<MedicationSchedule[]>([]);
  const [acceptingInviteId, setAcceptingInviteId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [scheduleLoaded, setScheduleLoaded] = useState(false);

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadHome() {
      try {
        const [
          profileResponse,
          chatsResponse,
          notificationsResponse,
          appointmentsResponse,
          medicationSchedulesResponse,
        ] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
          apiRequest<ApiEnvelope<Notification[]>>("/notifications", { token }),
          apiRequest<ApiEnvelope<Appointment[]>>("/appointments", { token }).catch(
            () => ({ success: true, data: [] as Appointment[] }),
          ),
          apiRequest<ApiEnvelope<MedicationSchedule[]>>("/patients/me/medication-schedules", {
            token,
          }).catch(() => ({ success: true, data: [] as MedicationSchedule[] })),
        ]);
        setProfile(profileResponse.data);
        setChats(chatsResponse.data);
        setAppointments(appointmentsResponse.data || []);
        setMedicationSchedules(medicationSchedulesResponse.data || []);
        setClinicInvites(
          notificationsResponse.data.filter(
            (notification) => notification.type === "clinic_invite" && !notification.is_read,
          ),
        );
      } catch (requestError) {
        if (requestError instanceof ApiError && requestError.status === 401) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }

        setError(requestError instanceof Error ? requestError.message : "Failed to load home.");
      } finally {
        setScheduleLoaded(true);
      }
    }

    void loadHome();
  }, [navigate, token]);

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

    navigate(`/chat`, { state: { chatId: response.data.id } });
  }

  async function acceptClinicInvite(notificationId: number) {
    if (!token) {
      return;
    }

    setAcceptingInviteId(notificationId);
    setError("");

    try {
      await apiRequest<ApiEnvelope<unknown>>(`/patients/clinic-invites/${notificationId}/accept`, {
        method: "POST",
        token,
      });
      setClinicInvites((current) => current.filter((invite) => invite.id !== notificationId));
      const profileResponse = await apiRequest<ApiEnvelope<Profile>>("/profile", { token });
      setProfile(profileResponse.data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to accept clinic invite.");
    } finally {
      setAcceptingInviteId(null);
    }
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  const todayScheduleItems = useMemo(() => {
    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const dayLabel = formatDateLabel(today);

    const medicineItems: TodayScheduleItem[] = medicationSchedules
      .filter((schedule) => isMedicationScheduledToday(schedule, today))
      .map((schedule, idx) => ({
        id: `medicine-${schedule.id}`,
        kind: "medicine",
        label: schedule.name || "Medicine",
        detail:
          (schedule.dosage || schedule.instructions || `Scheduled for ${dayLabel}`).trim(),
        // Medicine has no precise hour in current schema; keep deterministic order.
        sortKey: 4000 + idx,
      }));

    const appointmentItems: TodayScheduleItem[] = appointments
      .filter(
        (appointment) =>
          appointment.slot_date === todayIso &&
          String(appointment.status || "").toLowerCase() !== "cancelled",
      )
      .map((appointment) => ({
        id: `appointment-${appointment.id}`,
        kind: "appointment",
        label: `Clinic Visit - Dr. ${appointment.dentist_name || "Dentist"}`,
        detail: appointment.start_time
          ? `Today at ${String(appointment.start_time).slice(0, 5)}`
          : `Today (${dayLabel})`,
        sortKey: toTimeSortKey(appointment.start_time),
      }));

    return [...appointmentItems, ...medicineItems].sort((a, b) => a.sortKey - b.sortKey);
  }, [appointments, medicationSchedules]);

  return (
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/45 bg-[#464646]">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[11px] text-white/78">
            {profile?.phone ? "Clinic connected" : "No clinic"}
          </div>

          <div className="mt-14 border-b border-white/12">
            <Link to="/home" className="relative flex h-9 items-center gap-2 border-t border-white/12 bg-white/6 px-4 text-[13px] text-white">
              <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" />
              <Home size={14} strokeWidth={1.8} />
              Home page
            </Link>
            <Link to="/messages" className="flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] text-white/82 transition hover:bg-white/10 hover:text-white">
              <MessageCircle size={15} strokeWidth={1.8} />
              Messages
            </Link>
            <Link to="/appointments" className="flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] text-white/82 transition hover:bg-white/10 hover:text-white">
              <CalendarCheck2 size={15} strokeWidth={1.8} />
              View Appointments
            </Link>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <button
              type="button"
              onClick={createNewChat}
              className="flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] font-bold text-white transition hover:bg-white/10"
            >
              <PlusSquare size={15} strokeWidth={1.8} />
              New chat
            </button>
            <Link
              to="/treatment-plan"
              className="flex h-9 items-center gap-2 px-5 text-[13px] font-bold text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <ClipboardList size={15} strokeWidth={1.8} />
              Treatment Plan
            </Link>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <p className="px-6 py-2 text-[11px] text-white/85">Your chats</p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pr-1">
              {chats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => navigate("/chat")}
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

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/45 bg-[#454545]">
          <div className="mx-auto w-[88%] border-b border-white/45 px-12 py-10">
            <h1 className="text-[22px] font-extrabold">Welcome {profile?.first_name || "user"}</h1>
          </div>

          <div className="mx-auto grid w-[72%] flex-1 content-center gap-8 lg:grid-cols-[1fr_1fr]">
            <div className="space-y-5">
              {clinicInvites.map((invite) => (
                <section key={invite.id} className="rounded-md border border-emerald-200/70 bg-emerald-400/10 px-6 py-5">
                  <h2 className="text-[13px] font-bold text-white">{invite.title || "Clinic invitation"}</h2>
                  <p className="mt-3 text-[12px] leading-4 text-white/70">
                    {invite.body || "A dentist invited you to join their clinic."}
                  </p>
                  <button
                    type="button"
                    onClick={() => acceptClinicInvite(invite.id)}
                    disabled={acceptingInviteId === invite.id}
                    className="mt-4 rounded-md bg-white px-4 py-2 text-[12px] font-bold text-black transition hover:bg-white/90 disabled:opacity-50"
                  >
                    {acceptingInviteId === invite.id ? "Accepting..." : "Accept invite"}
                  </button>
                </section>
              ))}

              <section className="rounded-md border border-white/50 px-6 py-5">
                <h2 className="text-[13px] font-bold text-white/75">Todays Doctor tip</h2>
                <p className="mx-auto mt-5 max-w-[260px] text-[12px] leading-4 text-white/45">
                  {getDailyDentalTip(profile?.date_of_birth)}
                </p>
              </section>

              <button
                type="button"
                onClick={() => navigate("/chat")}
                className="w-full rounded-md border border-white/50 px-6 py-4 text-[13px] font-bold text-white/68 transition hover:bg-white/10 hover:text-white"
              >
                Ask your AI-Assistant any Question!
              </button>

            <button
              type="button"
              onClick={() => navigate("/messages")}
              className="w-full rounded-md border border-white/50 px-6 py-4 text-[13px] font-bold text-white/68"
            >
              Contact your Doctor
              </button>
            </div>

            <section className="flex min-h-[250px] flex-col rounded-md border border-white/50 px-7 py-5">
              <h2 className="text-[13px] font-bold text-white/75">What&apos;s on your schedule Today?</h2>
              <div className="flex flex-1 items-center justify-center text-center text-[11px] leading-4 text-white/42">
                {!scheduleLoaded ? (
                  "Loading your schedule..."
                ) : todayScheduleItems.length > 0 ? (
                  <div className="space-y-3">
                    {todayScheduleItems.slice(0, 5).map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-lg px-8 py-4 font-bold text-white/80 ${
                          item.kind === "appointment"
                            ? "border border-violet-300/70"
                            : "border border-white/50"
                        }`}
                      >
                        <p>{item.label}</p>
                        <p className="mt-1 text-[10px] font-medium text-white/60">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  "No schedule items for today."
                )}
              </div>
            </section>

            {error ? (
              <div className="lg:col-span-2 rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
