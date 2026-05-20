import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  ClipboardList,
  Home,
  LogOut,
  MessageCircle,
  MessageSquare,
  Plus,
  PlusSquare,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { OdontoXBrand } from "./OdontoXBrand";

type Medication = {
  id: number;
  med_name: string;
  dosage?: string | null;
  instructions?: string | null;
  days_per_week?: number | null;
  times_per_day?: number | null;
  duration_days?: number | null;
  start_date?: string | null;
  color?: string | null;
};

type TreatmentPlan = {
  id: number;
  diagnosis_summary: string;
  plan_text: string;
  dentist_name: string;
  created_at: string;
  medications?: Medication[];
};

type Appointment = {
  id: number;
  dentist_name?: string | null;
  slot_date?: string | null;
  start_time?: string | null;
};

type TimeSlot = {
  id: number;
  dentist_id?: number | null;
  clinic_id?: number | null;
  dentist_name?: string | null;
  clinic_name?: string | null;
  slot_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  status?: string | null;
};

type ScheduledMedicine = {
  id: string;
  name: string;
  description: string;
  days: number[];
  startDate: string;
  durationDays: number;
  timesPerDay: number;
  dosage?: string;
  colorIndex: number;
  source?: "plan" | "custom";
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type BookingOtpResponse = {
  delivery_channel?: "email" | "sms";
  masked_phone: string;
  masked_email?: string | null;
  expires_in_seconds: number;
  resend_cooldown_seconds: number;
};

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

const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const durationOptions = [7, 14, 30, 60, 90, 120];
const medicineStyles = [
  "border-white/75 bg-white/5",
  "border-rose-300/70 bg-rose-500/10",
  "border-lime-300/70 bg-lime-500/10",
  "border-violet-300/70 bg-violet-500/10",
];
const colorDots = ["bg-white", "bg-[#ff6f75]", "bg-[#99c36a]", "bg-[#a48bf0]"];
const colorValues = ["#ffffff", "#ff6f75", "#99c36a", "#a48bf0"];

function formatPlanDate(value?: string) {
  if (!value) {
    return "Not prescribed yet";
  }

  return new Date(value).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
  });
}

function formatAppointmentDate(appointment: Appointment | TimeSlot) {
  if (!appointment.slot_date) {
    return "date pending";
  }

  const date = new Date(`${appointment.slot_date}T00:00:00`);
  const day = date.toLocaleDateString(undefined, { weekday: "long" });
  const shortDate = date.toLocaleDateString(undefined, { day: "2-digit", month: "2-digit" });
  const time = appointment.start_time ? ` at ${String(appointment.start_time).slice(0, 5)}` : "";
  return `${day} ${shortDate}${time}`;
}

function colorIndexFromValue(value?: string | null) {
  const index = colorValues.findIndex((color) => color.toLowerCase() === String(value || "").toLowerCase());
  return index >= 0 ? index : 1;
}

function daysFromDaysPerWeek(daysPerWeek: number, offset: number) {
  const count = Math.max(1, Math.min(7, Math.round(daysPerWeek || 1)));
  if (count === 7) {
    return [0, 1, 2, 3, 4, 5, 6];
  }

  const days = new Set<number>();
  for (let index = 0; index < count; index += 1) {
    days.add((offset + Math.round((index * 7) / count)) % 7);
  }
  return Array.from(days).sort((a, b) => a - b);
}

function fieldClass(extra = "") {
  return `h-7 rounded border border-white/70 bg-white/5 px-2 text-[11px] text-white outline-none focus:ring-1 focus:ring-white/70 ${extra}`;
}

function ModalShell({
  children,
  title,
  onClose,
  wide = false,
}: {
  children: React.ReactNode;
  title: string;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-10 text-white">
      <div className={wide ? "w-full max-w-[820px]" : "w-full max-w-[650px]"}>
        <p className="mb-2 text-[16px] font-bold text-white/35">{title}</p>
        <section className="relative rounded-[26px] border border-white/75 bg-[#777] px-8 py-9 shadow-2xl">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="absolute right-4 top-4 text-white transition hover:text-white/75"
          >
            <X size={23} strokeWidth={3} />
          </button>
          {children}
        </section>
      </div>
    </div>
  );
}

function LogoMark() {
  return (
    <OdontoXBrand to="/home" className="px-4 py-5" logoClassName="size-9" textClassName="text-[22px]" />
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
  icon: React.ReactNode;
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

export function PatientTreatmentPlanPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [plans, setPlans] = useState<TreatmentPlan[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [customMedicines, setCustomMedicines] = useState<ScheduledMedicine[]>([]);
  const [selectedMedicine, setSelectedMedicine] = useState<ScheduledMedicine | null>(null);
  const [showAddMedicine, setShowAddMedicine] = useState(false);
  const [appointmentStep, setAppointmentStep] = useState<"select" | "confirm" | "note" | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedDentistId, setSelectedDentistId] = useState("");
  const [confirmCode, setConfirmCode] = useState("");
  const [booking, setBooking] = useState(false);
  const [otpRequesting, setOtpRequesting] = useState(false);
  const [otpInfo, setOtpInfo] = useState<BookingOtpResponse | null>(null);
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [error, setError] = useState("");
  const [medicineForm, setMedicineForm] = useState({
    name: "",
    description: "",
    days: [2, 4] as number[],
    startDate: "",
    durationDays: 30,
    colorIndex: 1,
  });

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadPlans() {
      try {
        const [
          profileResponse,
          chatsResponse,
          planResponse,
          appointmentResponse,
          slotResponse,
          scheduleResponse,
        ] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
          apiRequest<ApiEnvelope<TreatmentPlan[]>>("/treatment-plans", { token }),
          apiRequest<ApiEnvelope<Appointment[]>>("/appointments", { token }),
          apiRequest<ApiEnvelope<TimeSlot[]>>("/slots", { token }),
          apiRequest<
            ApiEnvelope<
              Array<{
                id: number;
                name: string;
                description?: string;
                days: number[];
                start_date?: string;
                duration_days?: number;
                color?: string;
                source?: string;
              }>
            >
          >("/patients/me/medication-schedules", { token }),
        ]);
        setProfile(profileResponse.data);
        setChats(chatsResponse.data);
        setPlans(planResponse.data);
        setAppointments(appointmentResponse.data);
        setSlots(slotResponse.data.filter((slot) => slot.status === "available"));
        setCustomMedicines(
          scheduleResponse.data
            .filter((medicine) => medicine.source === "patient")
            .map((medicine) => ({
              id: `schedule-${medicine.id}`,
              name: medicine.name,
              description: medicine.description || "",
              days: medicine.days,
              startDate: medicine.start_date || "",
              durationDays: medicine.duration_days || 30,
              timesPerDay: 1,
              colorIndex: colorIndexFromValue(medicine.color),
              source: "custom",
            })),
        );
      } catch (requestError) {
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }
        setError(requestError instanceof Error ? requestError.message : "Failed to load treatment plan.");
      }
    }

    void loadPlans();
  }, [navigate, token]);

  useEffect(() => {
    if (!resendAvailableAt) {
      setCooldownRemaining(0);
      return;
    }

    function tickCooldown() {
      setCooldownRemaining(Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000)));
    }

    tickCooldown();
    const intervalId = window.setInterval(tickCooldown, 1000);
    return () => window.clearInterval(intervalId);
  }, [resendAvailableAt]);

  const currentPlan = plans[0] || null;
  const planMedicines = useMemo<ScheduledMedicine[]>(
    () =>
      (currentPlan?.medications || []).map((medicine, index) => ({
        id: `plan-${medicine.id}`,
        name: medicine.med_name,
        description: [medicine.dosage, medicine.instructions].filter(Boolean).join(" - "),
        days: daysFromDaysPerWeek(Number(medicine.days_per_week || 7), index),
        startDate: medicine.start_date || (currentPlan?.created_at ? String(currentPlan.created_at).slice(0, 10) : ""),
        durationDays: Number(medicine.duration_days || 120),
        timesPerDay: Number(medicine.times_per_day || 1),
        dosage: medicine.dosage || "",
        colorIndex: colorIndexFromValue(medicine.color),
        source: "plan",
      })),
    [currentPlan],
  );
  const allMedicines = [...planMedicines, ...customMedicines];
  const weekSchedule = weekDays.map((_, dayIndex) => allMedicines.filter((medicine) => medicine.days.includes(dayIndex)));
  const availableDates = Array.from(new Set(slots.map((slot) => slot.slot_date).filter(Boolean))) as string[];
  const availableDentists = Array.from(
    new Map(
      slots
        .filter((slot) => !selectedDate || slot.slot_date === selectedDate)
        .map((slot) => [String(slot.dentist_id || ""), slot]),
    ).values(),
  ).filter((slot) => slot.dentist_id);
  const availableSlots = slots.filter(
    (slot) =>
      (!selectedDate || slot.slot_date === selectedDate) &&
      (!selectedDentistId || String(slot.dentist_id) === selectedDentistId),
  );
  const selectedSlot = slots.find((slot) => String(slot.id) === selectedSlotId) || null;

  function resetMedicineForm() {
    setMedicineForm({
      name: "",
      description: "",
      days: [2, 4],
      startDate: new Date().toISOString().slice(0, 10),
      durationDays: 30,
      colorIndex: 1,
    });
  }

  function openAddMedicine() {
    resetMedicineForm();
    setShowAddMedicine(true);
  }

  function toggleDay(dayIndex: number) {
    setMedicineForm((current) => ({
      ...current,
      days: current.days.includes(dayIndex)
        ? current.days.filter((day) => day !== dayIndex)
        : [...current.days, dayIndex].sort(),
    }));
  }

  async function saveMedicine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      return;
    }
    if (!medicineForm.name.trim() || medicineForm.days.length === 0) {
      setError("Medicine name and at least one day are required.");
      return;
    }

    try {
      const response = await apiRequest<
        ApiEnvelope<{
          id: number;
          name: string;
          description?: string;
          days: number[];
          start_date?: string;
          duration_days?: number;
          color?: string;
          source?: string;
        }>
      >("/patients/me/medication-schedules", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: medicineForm.name.trim(),
          description: medicineForm.description.trim(),
          days: medicineForm.days,
          start_date: medicineForm.startDate,
          duration_days: medicineForm.durationDays,
          color: colorValues[medicineForm.colorIndex],
        }),
      });

      setCustomMedicines((current) => [
        ...current,
        {
          id: `schedule-${response.data.id}`,
          name: response.data.name,
          description: response.data.description || "",
          days: response.data.days,
          startDate: response.data.start_date || "",
          durationDays: response.data.duration_days || 30,
          timesPerDay: 1,
          colorIndex: colorIndexFromValue(response.data.color),
          source: "custom",
        },
      ]);
      setError("");
      setShowAddMedicine(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to add medicine.");
    }
  }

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

  function openReserveAppointment() {
    setSelectedDate("");
    setSelectedDentistId("");
    setSelectedSlotId("");
    setConfirmCode("");
    setOtpInfo(null);
    setResendAvailableAt(0);
    setAppointmentStep("select");
  }

  async function requestAppointmentOtp() {
    if (!token || !selectedSlot) {
      setError("Select an appointment before requesting a verification code.");
      return;
    }

    setOtpRequesting(true);
    setError("");

    try {
      const response = await apiRequest<ApiEnvelope<BookingOtpResponse>>("/appointments/book/otp", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot_id: selectedSlot.id }),
      });
      setOtpInfo(response.data);
      setConfirmCode("");
      setResendAvailableAt(Date.now() + response.data.resend_cooldown_seconds * 1000);
      setAppointmentStep("confirm");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to send verification code.");
    } finally {
      setOtpRequesting(false);
    }
  }

  async function bookAppointment() {
    if (!token || !selectedSlot || confirmCode.trim().length !== 6) {
      setError("Select an appointment and enter the 6-digit verification code.");
      return;
    }

    setBooking(true);
    setError("");

    try {
      const response = await apiRequest<ApiEnvelope<Appointment>>("/appointments/book", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot_id: selectedSlot.id,
          dentist_id: selectedSlot.dentist_id || undefined,
          otp_code: confirmCode,
        }),
      });
      setAppointments((current) => [response.data, ...current]);
      setSlots((current) => current.filter((slot) => slot.id !== selectedSlot.id));
      setAppointmentStep("note");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to reserve appointment.");
    } finally {
      setBooking(false);
    }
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
            <SidebarLink to="/appointments" icon={<CalendarCheck2 size={15} strokeWidth={1.8} />}>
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
            <SidebarLink active to="/treatment-plan" icon={<ClipboardList size={15} strokeWidth={1.8} />}>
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
            <LogoutConfirmDialog onConfirm={handleLogout}>
              <button
                type="button"
                className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-white transition hover:text-white/80"
              >
                Logout
                <LogOut size={16} strokeWidth={2.2} />
              </button>
            </LogoutConfirmDialog>
          </div>
        </aside>

        <main className="h-[calc(100vh-12px)] overflow-y-auto rounded-tl-[24px] border border-white/55 bg-[#454545] px-8 py-6">
          <div className="mx-auto flex min-h-full max-w-[1060px] flex-col">
            <div className="border-b border-white/55 pb-1">
              <h1 className="px-3 text-[20px] font-extrabold leading-8">Treatment Planning</h1>
            </div>

          {error ? (
            <div className="mt-5 rounded-md border border-rose-300/45 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-100">
              {error}
            </div>
          ) : null}

          <section className="grid min-h-[250px] gap-9 px-4 pt-8 md:grid-cols-[1fr_1fr]">
            <div>
              <h2 className="mb-3 text-[14px] font-extrabold">
                {currentPlan ? `Prescribed on ${formatPlanDate(currentPlan.created_at)}` : "No prescription yet"}
              </h2>
              <div className="min-h-[205px] border-l border-white/50 pl-5">
                <p className="max-w-[390px] text-[12px] font-bold leading-5 text-white/90">
                  {currentPlan?.plan_text || "This is a full 4 months prescription."}
                </p>
                {currentPlan?.diagnosis_summary ? (
                  <p className="mt-5 max-w-[390px] text-[12px] leading-5 text-white/58">
                    {currentPlan.diagnosis_summary}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-[14px] font-extrabold">reserved appointments</h2>
                <button
                  type="button"
                  onClick={openReserveAppointment}
                  aria-label="Reserve appointment"
                  title="Reserve appointment"
                  className="flex h-4 w-4 items-center justify-center rounded bg-white text-[#454545] transition hover:bg-white/85"
                >
                  <Plus size={12} strokeWidth={3} />
                </button>
              </div>
              <div className="min-h-[205px] border-l border-white/50 pl-5">
                <div className="space-y-3 pt-7">
                  {appointments.length > 0 ? (
                    appointments.slice(0, 3).map((appointment) => (
                      <div
                        key={appointment.id}
                        className="mx-auto max-w-[270px] rounded-[11px] border border-white/75 px-5 py-2 text-center text-[12px] font-bold text-white/88"
                      >
                        {appointment.dentist_name || "Dentist"}-{formatAppointmentDate(appointment)}
                      </div>
                    ))
                  ) : (
                    <div className="mx-auto max-w-[270px] rounded-[11px] border border-white/75 px-5 py-2 text-center text-[12px] font-bold text-white/88">
                      {"{dentist_name}-{day of week}-{dd/mm}"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div className="mt-3 flex items-center gap-3 border-t border-white/55 pt-2">
            <div className="flex-1" />
            <button
              type="button"
              onClick={openAddMedicine}
              aria-label="Add medicine"
              title="Add medicine"
              className="flex h-4 w-4 items-center justify-center rounded bg-white text-[#454545] transition hover:bg-white/85"
            >
              <Plus size={12} strokeWidth={3} />
            </button>
          </div>

          <section className="grid flex-1 grid-cols-7 gap-5 pt-4">
            {weekDays.map((day, dayIndex) => (
              <div key={day} className="min-w-0">
                <h3 className="mb-4 text-center text-[14px] font-normal text-white/48">{day}</h3>
                <div className="space-y-3">
                  {weekSchedule[dayIndex].map((medicine) => (
                    <button
                      key={`${day}-${medicine.id}`}
                      type="button"
                      onClick={() => setSelectedMedicine(medicine)}
                      className={`h-[50px] w-full rounded-[11px] border px-2 text-[12px] font-extrabold text-white/90 transition hover:bg-white/12 ${
                        medicineStyles[medicine.colorIndex]
                      }`}
                    >
                      <span className="line-clamp-2">
                        {medicine.name}
                        {medicine.timesPerDay > 1 ? ` ${medicine.timesPerDay}x/day` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
          </div>
        </main>
      </div>

      {showAddMedicine ? (
        <ModalShell title="add medicine" onClose={() => setShowAddMedicine(false)} wide>
          <form onSubmit={saveMedicine} className="grid gap-8 md:grid-cols-[1fr_1px_1fr]">
            <div className="flex flex-col justify-center gap-6 px-8">
              <label className="grid grid-cols-[80px_1fr] items-center gap-2 text-[13px] font-extrabold">
                Name:
                <input
                  value={medicineForm.name}
                  onChange={(event) => setMedicineForm((current) => ({ ...current, name: event.target.value }))}
                  className={fieldClass()}
                  required
                />
              </label>
              <label className="grid grid-cols-[80px_1fr] items-center gap-2 text-[13px] font-extrabold">
                Description:
                <input
                  value={medicineForm.description}
                  onChange={(event) => setMedicineForm((current) => ({ ...current, description: event.target.value }))}
                  className={fieldClass()}
                />
              </label>
            </div>

            <div className="bg-white/35" />

            <div className="space-y-4 pr-8">
              <h2 className="text-[14px] font-extrabold">Details:</h2>
              <div>
                <p className="mb-2 text-[11px] text-white/75">days of the week:</p>
                <div className="flex flex-wrap gap-1">
                  {weekDays.map((day, index) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(index)}
                      className={`rounded-md border border-white/70 px-2 py-1 text-[9px] font-bold ${
                        medicineForm.days.includes(index) ? "bg-white text-[#555]" : "bg-white/10 text-white"
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-white/75">
                starting date:
                <input
                  type="date"
                  value={medicineForm.startDate}
                  onChange={(event) => setMedicineForm((current) => ({ ...current, startDate: event.target.value }))}
                  className={fieldClass("w-[128px]")}
                  required
                />
              </label>
              <label className="flex items-center gap-2 text-[11px] text-white/75">
                duration:
                <select
                  value={medicineForm.durationDays}
                  onChange={(event) =>
                    setMedicineForm((current) => ({ ...current, durationDays: Number(event.target.value) }))
                  }
                  className={fieldClass("w-[110px]")}
                >
                  {durationOptions.map((days) => (
                    <option key={days} value={days}>
                      {days} days
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2 text-[11px] text-white/75">
                Color:
                <div className="flex gap-2">
                  {colorDots.map((color, index) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setMedicineForm((current) => ({ ...current, colorIndex: index }))}
                      className={`h-3 w-3 rounded-full ${color} ${
                        medicineForm.colorIndex === index ? "ring-2 ring-white" : ""
                      }`}
                      aria-label={`Color ${index + 1}`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end pt-4">
                <button type="submit" className="rounded-lg bg-white px-5 py-2 text-[12px] font-bold text-[#333]">
                  Confirm
                </button>
              </div>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {selectedMedicine ? (
        <ModalShell title="view medicine" onClose={() => setSelectedMedicine(null)}>
          <div className="grid gap-8 md:grid-cols-[1fr_1px_1fr]">
            <div className="space-y-8 px-6">
              <h2 className="text-[13px] font-extrabold">Details:</h2>
              <p className="text-[13px] font-extrabold">Name: {selectedMedicine.name}</p>
              <p className="text-[13px] font-extrabold">Description: {selectedMedicine.description || "No description"}</p>
            </div>
            <div className="bg-white/35" />
            <div className="space-y-4">
              <h2 className="text-[14px] font-extrabold">Details:</h2>
              <p className="text-[11px] text-white/75">days of the week:</p>
              <div className="flex flex-wrap gap-1">
                {weekDays.map((day, index) => (
                  <span
                    key={day}
                    className={`rounded-md border border-white/70 px-2 py-1 text-[9px] font-bold ${
                      selectedMedicine.days.includes(index) ? "bg-white text-[#555]" : "bg-white/10 text-white"
                    }`}
                  >
                    {day}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-white/75">starting date: {selectedMedicine.startDate || "DD/MM/YYYY"}</p>
              <p className="text-[11px] text-white/75">duration: {selectedMedicine.durationDays} days</p>
              <p className="text-[11px] text-white/75">times a day: {selectedMedicine.timesPerDay}</p>
              {selectedMedicine.dosage ? <p className="text-[11px] text-white/75">dosage: {selectedMedicine.dosage}</p> : null}
              <div className="flex items-center gap-2 text-[11px] text-white/75">
                Color: <span className={`h-3 w-3 rounded-full ${colorDots[selectedMedicine.colorIndex]}`} />
              </div>
              <div className="flex justify-end pt-4">
                {selectedMedicine.source === "custom" ? (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!token) {
                        return;
                      }
                      try {
                        const scheduleId = selectedMedicine.id.replace("schedule-", "");
                        await apiRequest<ApiEnvelope<{ deleted: boolean }>>(`/patients/me/medication-schedules/${scheduleId}`, {
                          method: "DELETE",
                          token,
                        });
                        setCustomMedicines((current) => current.filter((medicine) => medicine.id !== selectedMedicine.id));
                        setSelectedMedicine(null);
                      } catch (requestError) {
                        setError(requestError instanceof Error ? requestError.message : "Failed to delete medicine.");
                      }
                    }}
                    className="mr-3 rounded-lg border border-white/60 px-5 py-2 text-[12px] font-bold text-white"
                  >
                    Delete
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setSelectedMedicine(null)}
                  className="rounded-lg bg-white px-5 py-2 text-[12px] font-bold text-[#333]"
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {appointmentStep === "select" ? (
        <ModalShell title="reserve appointment" onClose={() => setAppointmentStep(null)}>
          <div className="space-y-8 px-4">
            <p className="text-[11px] text-white">Clinic_name</p>
            {error ? (
              <p className="rounded-md border border-rose-300/45 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-100">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold">
              Date
              <select
                value={selectedDate}
                onChange={(event) => {
                  setSelectedDate(event.target.value);
                  setSelectedSlotId("");
                }}
                className={fieldClass("w-[130px]")}
              >
                <option value="">Any date</option>
                {availableDates.map((date) => (
                  <option key={date} value={date}>
                    {date}
                  </option>
                ))}
              </select>
              Dentist name
              <select
                value={selectedDentistId}
                onChange={(event) => {
                  setSelectedDentistId(event.target.value);
                  setSelectedSlotId("");
                }}
                className={fieldClass("w-[150px]")}
              >
                <option value="">Any dentist</option>
                {availableDentists.map((slot) => (
                  <option key={slot.dentist_id} value={String(slot.dentist_id)}>
                    {slot.dentist_name || `Dentist ${slot.dentist_id}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="mx-auto h-px max-w-[420px] bg-white/35" />
            <div className="flex items-center justify-center gap-3 text-[11px] font-bold">
              Available appointments:
              <select
                value={selectedSlotId}
                onChange={(event) => setSelectedSlotId(event.target.value)}
                className={fieldClass("w-[230px]")}
              >
                <option value="">Select</option>
                {availableSlots.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {slot.dentist_name || "Dentist"} - {formatAppointmentDate(slot)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!selectedSlotId || otpRequesting}
                onClick={requestAppointmentOtp}
                className="rounded-lg bg-white px-5 py-2 text-[12px] font-bold text-[#333] disabled:opacity-50"
              >
                {otpRequesting ? "Sending..." : "Next"}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {appointmentStep === "confirm" && selectedSlot ? (
        <ModalShell title="reserve appointment/confirm" onClose={() => setAppointmentStep(null)}>
          <div className="space-y-6 px-4 text-center">
            <p className="text-left text-[11px] text-white">Clinic_name</p>
            {error ? (
              <p className="rounded-md border border-rose-300/45 bg-rose-500/10 px-3 py-2 text-left text-[11px] text-rose-100">
                {error}
              </p>
            ) : null}
            <h2 className="text-[11px] font-extrabold">Appointment Details:</h2>
            <p className="mx-auto max-w-[420px] text-[11px] font-bold leading-4">
              your appointment will be set {formatAppointmentDate(selectedSlot)} with doctor{" "}
              {selectedSlot.dentist_name || "dentist_name"} at {selectedSlot.clinic_name || "clinic_name"}
            </p>
            <div className="space-y-2 text-[10px]">
              <p>
                A 6-digit code was sent to {otpInfo?.masked_email || otpInfo?.masked_phone || "your email"}. Enter it here to confirm your
                appointment.
              </p>
              <input
                value={confirmCode}
                onChange={(event) => setConfirmCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                placeholder="000000"
                className={fieldClass("mx-auto w-[120px] text-center")}
              />
              <button
                type="button"
                disabled={otpRequesting || cooldownRemaining > 0}
                onClick={requestAppointmentOtp}
                className="block w-full text-[10px] text-sky-300 disabled:text-white/45"
              >
                {cooldownRemaining > 0 ? `resend in ${cooldownRemaining}s` : "resend the code"}
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={booking || confirmCode.length !== 6}
                onClick={bookAppointment}
                className="rounded-lg bg-white px-5 py-2 text-[12px] font-bold text-[#333] disabled:opacity-50"
              >
                {booking ? "Booking..." : "Next"}
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {appointmentStep === "note" ? (
        <ModalShell title="reserve appointment/note" onClose={() => setAppointmentStep(null)}>
          <div className="flex min-h-[210px] flex-col text-center">
            <p className="text-left text-[11px] text-white">Clinic_name</p>
            <div className="flex flex-1 items-center justify-center">
              <p className="max-w-[430px] text-[10px] font-bold leading-4">
                Thank you for Trusting {selectedSlot?.clinic_name || "clinic_name"}, you will be sent a confirmation Email
                ONE day before your appointment.
              </p>
            </div>
            <p className="text-[9px] text-white/75">
              NOTE: you can cancel your appointment any time beforehand, not showing up will cause a penalty.
            </p>
          </div>
        </ModalShell>
      ) : null}
    </div>
  );
}
