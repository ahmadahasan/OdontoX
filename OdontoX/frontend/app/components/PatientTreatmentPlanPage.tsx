import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  Home,
  LogOut,
  MessageCircle,
  MessageSquare,
  Plus,
  PlusSquare,
  Trash2,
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
  scheduleId?: number;
  name: string;
  description: string;
  days: number[];
  startDate: string;
  durationDays: number;
  timesPerDay: number;
  dosage?: string;
  colorIndex: number;
  source?: "plan" | "custom";
  overrides?: MedicationOccurrenceOverride[];
};

type MedicationOccurrenceOverride = {
  id?: number;
  schedule_id?: number;
  occurrence_date: string;
  action: "deleted" | "edited";
  override_name?: string | null;
  override_description?: string | null;
  override_color?: string | null;
};

type MedicationOccurrence = {
  id: string;
  medicine: ScheduledMedicine;
  occurrenceDate: string;
  name: string;
  description: string;
  colorIndex: number;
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

function parseDateOnly(value?: string | null) {
  const raw = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return null;
  }
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

function formatDateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function todayDateOnly() {
  const now = new Date();
  return formatDateOnly(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function formatShortDate(dateString?: string | null) {
  const date = parseDateOnly(dateString);
  if (!date) {
    return "Date pending";
  }
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

function formatLongDate(dateString?: string | null) {
  const date = parseDateOnly(dateString);
  if (!date) {
    return "Date pending";
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function formatWeekRange(start: Date) {
  const end = addDays(start, 6);
  return `${start.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })} - ${end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
}

function formatAppointmentDate(appointment: Appointment | TimeSlot) {
  if (!appointment.slot_date) {
    return "date pending";
  }

  const date = parseDateOnly(appointment.slot_date);
  if (!date) {
    return "date pending";
  }
  const day = date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
  const shortDate = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const time = appointment.start_time ? ` at ${String(appointment.start_time).slice(0, 5)}` : "";
  return `${day}, ${shortDate}${time}`;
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

function appointmentTimestamp(appointment: Appointment | TimeSlot) {
  return `${appointment.slot_date || "9999-12-31"}T${appointment.start_time || "99:99:99"}`;
}

function validateMedicineForm(form: {
  name: string;
  days: number[];
  startDate: string;
  durationDays: number;
}) {
  if (!form.name.trim()) {
    return "Medication schedule name is required.";
  }
  if (!Array.isArray(form.days) || form.days.length === 0) {
    return "Select at least one weekday.";
  }
  if (form.days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
    return "Selected weekdays must be valid days.";
  }
  const start = parseDateOnly(form.startDate);
  if (!start) {
    return "Starting date must be a valid date.";
  }
  if (!Number.isInteger(form.durationDays) || form.durationDays <= 0) {
    return "Duration must be a positive number of days.";
  }
  for (let offset = 0; offset < form.durationDays; offset += 1) {
    if (form.days.includes(addDays(start, offset).getUTCDay())) {
      return "";
    }
  }
  return "Selected weekdays do not occur inside the selected duration.";
}

function expandMedicationOccurrences(medicines: ScheduledMedicine[]) {
  const occurrences: MedicationOccurrence[] = [];

  for (const medicine of medicines) {
    const start = parseDateOnly(medicine.startDate);
    const durationDays = Number(medicine.durationDays || 0);
    if (!start || !Number.isInteger(durationDays) || durationDays <= 0 || medicine.days.length === 0) {
      continue;
    }

    const overrideMap = new Map((medicine.overrides || []).map((override) => [override.occurrence_date, override]));
    for (let offset = 0; offset < durationDays; offset += 1) {
      const date = addDays(start, offset);
      const dateString = formatDateOnly(date);
      if (!medicine.days.includes(date.getUTCDay())) {
        continue;
      }

      const override = overrideMap.get(dateString);
      if (override?.action === "deleted") {
        continue;
      }

      occurrences.push({
        id: `${medicine.id}-${dateString}`,
        medicine,
        occurrenceDate: dateString,
        name: override?.action === "edited" && override.override_name ? override.override_name : medicine.name,
        description:
          override?.action === "edited" && override.override_description !== null && override.override_description !== undefined
            ? override.override_description
            : medicine.description,
        colorIndex:
          override?.action === "edited" && override.override_color
            ? colorIndexFromValue(override.override_color)
            : medicine.colorIndex,
      });
    }
  }

  return occurrences.sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate) || a.name.localeCompare(b.name));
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
        <section className="relative rounded-[26px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] px-8 py-9 shadow-2xl backdrop-blur-[15px]">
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
  const [selectedOccurrence, setSelectedOccurrence] = useState<MedicationOccurrence | null>(null);
  const [showAddMedicine, setShowAddMedicine] = useState(false);
  const [currentWeekIndex, setCurrentWeekIndex] = useState(0);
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
  const [occurrenceForm, setOccurrenceForm] = useState({
    name: "",
    description: "",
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
                overrides?: MedicationOccurrenceOverride[];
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
              scheduleId: medicine.id,
              name: medicine.name,
              description: medicine.description || "",
              days: medicine.days,
              startDate: medicine.start_date || "",
              durationDays: medicine.duration_days || 30,
              timesPerDay: 1,
              colorIndex: colorIndexFromValue(medicine.color),
              source: "custom",
              overrides: medicine.overrides || [],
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
        overrides: [],
      })),
    [currentPlan],
  );
  const allMedicines = [...planMedicines, ...customMedicines];
  const medicationOccurrences = useMemo(() => expandMedicationOccurrences(allMedicines), [allMedicines]);
  const sortedAppointments = useMemo(
    () => [...appointments].sort((a, b) => appointmentTimestamp(a).localeCompare(appointmentTimestamp(b))),
    [appointments],
  );
  const calendarAnchor = useMemo(() => {
    const dateCandidates = [
      ...medicationOccurrences.map((occurrence) => occurrence.occurrenceDate),
      ...sortedAppointments.map((appointment) => appointment.slot_date || "").filter(Boolean),
    ].sort();
    return parseDateOnly(dateCandidates[0]) || parseDateOnly(todayDateOnly())!;
  }, [medicationOccurrences, sortedAppointments]);
  const maxWeekIndex = useMemo(() => {
    const dateCandidates = [
      ...medicationOccurrences.map((occurrence) => occurrence.occurrenceDate),
      ...sortedAppointments.map((appointment) => appointment.slot_date || "").filter(Boolean),
    ].sort();
    const maxDate = parseDateOnly(dateCandidates[dateCandidates.length - 1]);
    if (!maxDate) {
      return 0;
    }
    return Math.max(0, Math.floor((maxDate.getTime() - calendarAnchor.getTime()) / (7 * 24 * 60 * 60 * 1000)));
  }, [calendarAnchor, medicationOccurrences, sortedAppointments]);
  const visibleWeekStart = addDays(calendarAnchor, currentWeekIndex * 7);
  const visibleWeekEnd = addDays(visibleWeekStart, 6);
  const visibleWeekDays = Array.from({ length: 7 }, (_, index) => addDays(visibleWeekStart, index));
  const visibleOccurrences = medicationOccurrences.filter((occurrence) => {
    const occurrenceDate = parseDateOnly(occurrence.occurrenceDate);
    return occurrenceDate && occurrenceDate >= visibleWeekStart && occurrenceDate <= visibleWeekEnd;
  });
  const weekSchedule = visibleWeekDays.map((date) =>
    visibleOccurrences.filter((occurrence) => occurrence.occurrenceDate === formatDateOnly(date)),
  );
  const planSummary = useMemo(() => {
    if (medicationOccurrences.length === 0) {
      return null;
    }
    const dates = medicationOccurrences.map((occurrence) => occurrence.occurrenceDate).sort();
    const nextOccurrence =
      medicationOccurrences.find((occurrence) => occurrence.occurrenceDate >= todayDateOnly()) || medicationOccurrences[0];
    return {
      activeCount: allMedicines.length,
      start: dates[0],
      end: dates[dates.length - 1],
      next: nextOccurrence,
    };
  }, [allMedicines.length, medicationOccurrences]);
  const nextAppointment = sortedAppointments.find((appointment) => (appointment.slot_date || "") >= todayDateOnly()) || null;
  const availableDates = Array.from(new Set(slots.map((slot) => slot.slot_date).filter(Boolean))).sort() as string[];
  const availableDentists = Array.from(
    new Map(
      slots
        .filter((slot) => !selectedDate || slot.slot_date === selectedDate)
        .map((slot) => [String(slot.dentist_id || ""), slot]),
    ).values(),
  ).filter((slot) => slot.dentist_id);
  const availableSlots = slots
    .filter(
      (slot) =>
        (!selectedDate || slot.slot_date === selectedDate) &&
        (!selectedDentistId || String(slot.dentist_id) === selectedDentistId),
    )
    .sort((a, b) => appointmentTimestamp(a).localeCompare(appointmentTimestamp(b)));
  const selectedSlot = slots.find((slot) => String(slot.id) === selectedSlotId) || null;

  useEffect(() => {
    setCurrentWeekIndex((current) => Math.min(current, maxWeekIndex));
  }, [maxWeekIndex]);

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
    const validationError = validateMedicineForm(medicineForm);
    if (validationError) {
      setError(validationError);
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
                overrides?: MedicationOccurrenceOverride[];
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
          scheduleId: response.data.id,
          name: response.data.name,
          description: response.data.description || "",
          days: response.data.days,
          startDate: response.data.start_date || "",
          durationDays: response.data.duration_days || 30,
          timesPerDay: 1,
          colorIndex: colorIndexFromValue(response.data.color),
          source: "custom",
          overrides: response.data.overrides || [],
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

  function openOccurrence(occurrence: MedicationOccurrence) {
    setSelectedOccurrence(occurrence);
    setOccurrenceForm({
      name: occurrence.name,
      description: occurrence.description,
      colorIndex: occurrence.colorIndex,
    });
  }

  async function deleteSelectedOccurrence() {
    if (!token || !selectedOccurrence?.medicine.scheduleId) {
      setError("Only patient-created medication occurrences can be deleted here.");
      return;
    }

    try {
      await apiRequest<ApiEnvelope<MedicationOccurrenceOverride>>(
        `/patients/me/medication-schedules/${selectedOccurrence.medicine.scheduleId}/occurrences/${selectedOccurrence.occurrenceDate}`,
        {
          method: "DELETE",
          token,
        },
      );
      setCustomMedicines((current) =>
        current.map((medicine) =>
          medicine.scheduleId === selectedOccurrence.medicine.scheduleId
            ? {
                ...medicine,
                overrides: [
                  ...(medicine.overrides || []).filter(
                    (override) => override.occurrence_date !== selectedOccurrence.occurrenceDate,
                  ),
                  {
                    schedule_id: selectedOccurrence.medicine.scheduleId,
                    occurrence_date: selectedOccurrence.occurrenceDate,
                    action: "deleted",
                  },
                ],
              }
            : medicine,
        ),
      );
      setSelectedOccurrence(null);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to delete this occurrence.");
    }
  }

  async function saveSelectedOccurrenceEdit() {
    if (!token || !selectedOccurrence?.medicine.scheduleId) {
      setError("Only patient-created medication occurrences can be edited here.");
      return;
    }

    const name = occurrenceForm.name.trim();
    if (!name) {
      setError("Occurrence name is required.");
      return;
    }

    try {
      const response = await apiRequest<ApiEnvelope<MedicationOccurrenceOverride>>(
        `/patients/me/medication-schedules/${selectedOccurrence.medicine.scheduleId}/occurrences/${selectedOccurrence.occurrenceDate}`,
        {
          method: "PUT",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description: occurrenceForm.description.trim(),
            color: colorValues[occurrenceForm.colorIndex],
          }),
        },
      );
      setCustomMedicines((current) =>
        current.map((medicine) =>
          medicine.scheduleId === selectedOccurrence.medicine.scheduleId
            ? {
                ...medicine,
                overrides: [
                  ...(medicine.overrides || []).filter(
                    (override) => override.occurrence_date !== selectedOccurrence.occurrenceDate,
                  ),
                  response.data,
                ],
              }
            : medicine,
        ),
      );
      setSelectedOccurrence(null);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to edit this occurrence.");
    }
  }

  return (
    <div className="min-h-screen bg-[image:var(--odontox-page-bg)] p-[6px] text-[var(--odontox-text)]">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] backdrop-blur-[15px]">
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

        <main className="h-[calc(100vh-12px)] overflow-y-auto rounded-tl-[24px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] px-8 py-6 backdrop-blur-[15px]">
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
                {planSummary ? "Medication plan summary" : "No medication schedules yet"}
              </h2>
              <div className="min-h-[205px] border-l border-white/50 pl-5">
                {planSummary ? (
                  <div className="max-w-[390px] space-y-3 text-[12px] leading-5 text-white/90">
                    <p className="font-bold">{planSummary.activeCount} active schedules</p>
                    <p>
                      Coverage: {formatLongDate(planSummary.start)} - {formatLongDate(planSummary.end)}
                    </p>
                    <p>Next dose: {formatShortDate(planSummary.next.occurrenceDate)}</p>
                    {currentPlan ? (
                      <p className="pt-2 text-white/58">Latest dentist plan: {formatPlanDate(currentPlan.created_at)}</p>
                    ) : null}
                  </div>
                ) : (
                  <div className="max-w-[390px] space-y-3 text-[12px] leading-5 text-white/90">
                    <p className="font-bold">Add a medication schedule to start planning.</p>
                    {currentPlan?.diagnosis_summary ? <p className="text-white/58">{currentPlan.diagnosis_summary}</p> : null}
                  </div>
                )}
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
                  className="flex h-4 w-4 items-center justify-center rounded bg-[var(--odontox-primary)] text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white"
                >
                  <Plus size={12} strokeWidth={3} />
                </button>
              </div>
              <div className="min-h-[205px] border-l border-white/50 pl-5">
                <div className="space-y-3 pt-5">
                  {sortedAppointments.length > 0 ? (
                    <>
                      <p className="text-[11px] text-white/65">
                        {sortedAppointments.length} reserved appointment{sortedAppointments.length === 1 ? "" : "s"}
                        {nextAppointment ? ` - next: ${formatAppointmentDate(nextAppointment)}` : ""}
                      </p>
                      {sortedAppointments.slice(0, 3).map((appointment) => (
                      <div
                        key={appointment.id}
                        className="mx-auto max-w-[310px] rounded-[11px] border border-white/75 px-5 py-2 text-center text-[12px] font-bold text-white/88"
                      >
                        {appointment.dentist_name || "Dentist"} - {formatAppointmentDate(appointment)}
                      </div>
                      ))}
                    </>
                  ) : (
                    <div className="mx-auto max-w-[310px] rounded-[11px] border border-white/75 px-5 py-2 text-center text-[12px] font-bold text-white/88">
                      No reserved appointments yet
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div className="mt-3 flex items-center gap-3 border-t border-white/55 pt-2">
            <button
              type="button"
              disabled={currentWeekIndex === 0}
              onClick={() => setCurrentWeekIndex((current) => Math.max(0, current - 1))}
              aria-label="Previous week"
              title="Previous week"
              className="flex h-7 w-7 items-center justify-center rounded border border-white/45 text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft size={16} />
            </button>
            <p className="text-[12px] font-bold text-white/80">
              Week {currentWeekIndex + 1}: {formatWeekRange(visibleWeekStart)}
            </p>
            <button
              type="button"
              disabled={currentWeekIndex >= maxWeekIndex}
              onClick={() => setCurrentWeekIndex((current) => Math.min(maxWeekIndex, current + 1))}
              aria-label="Next week"
              title="Next week"
              className="flex h-7 w-7 items-center justify-center rounded border border-white/45 text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight size={16} />
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={openAddMedicine}
              aria-label="Add medicine"
              title="Add medicine"
              className="flex h-4 w-4 items-center justify-center rounded bg-[var(--odontox-primary)] text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white"
            >
              <Plus size={12} strokeWidth={3} />
            </button>
          </div>

          <section className="grid flex-1 grid-cols-7 gap-5 pt-4">
            {visibleWeekDays.map((date, dayIndex) => (
              <div key={formatDateOnly(date)} className="min-w-0">
                <h3 className="mb-4 text-center text-[13px] font-normal text-white/48">
                  {date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })}
                  <span className="block text-[10px]">{formatShortDate(formatDateOnly(date)).replace(/^...,\s*/, "")}</span>
                </h3>
                <div className="space-y-3">
                  {weekSchedule[dayIndex].map((occurrence) => (
                    <button
                      key={occurrence.id}
                      type="button"
                      onClick={() => openOccurrence(occurrence)}
                      className={`min-h-[58px] w-full cursor-pointer rounded-[11px] border px-2 py-2 text-left text-[11px] font-extrabold text-white/90 transition hover:-translate-y-0.5 hover:bg-white/12 ${
                        selectedOccurrence?.id === occurrence.id ? "ring-2 ring-white/85" : ""
                      } ${medicineStyles[occurrence.colorIndex]}`}
                    >
                      <span className="line-clamp-1">{occurrence.name}</span>
                      <span className="mt-1 block text-[10px] font-bold text-white/70">{formatShortDate(occurrence.occurrenceDate)}</span>
                      {occurrence.description ? (
                        <span className="mt-1 line-clamp-1 text-[10px] font-normal text-white/62">{occurrence.description}</span>
                      ) : null}
                    </button>
                  ))}
                  {weekSchedule[dayIndex].length === 0 ? (
                    <div className="min-h-[58px] rounded-[11px] border border-white/15 px-2 py-2 text-center text-[10px] text-white/35">
                      No dose
                    </div>
                  ) : null}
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
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={medicineForm.durationDays}
                  onChange={(event) =>
                    setMedicineForm((current) => ({ ...current, durationDays: Number(event.target.value) }))
                  }
                  className={fieldClass("w-[110px]")}
                />
                days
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

      {selectedOccurrence ? (
        <ModalShell title="medication occurrence" onClose={() => setSelectedOccurrence(null)}>
          <div className="grid gap-8 md:grid-cols-[1fr_1px_1fr]">
            <div className="space-y-5 px-6">
              <h2 className="text-[13px] font-extrabold">Details:</h2>
              <p className="text-[13px] font-extrabold">Name: {selectedOccurrence.name}</p>
              <p className="text-[13px] font-extrabold">Date: {formatShortDate(selectedOccurrence.occurrenceDate)}</p>
              <p className="text-[13px] font-extrabold">
                Description: {selectedOccurrence.description || "No description"}
              </p>
              {selectedOccurrence.medicine.source !== "custom" ? (
                <p className="rounded-md border border-white/25 bg-white/10 px-3 py-2 text-[11px] text-white/70">
                  This occurrence comes from a dentist treatment plan. Patient editing is available for patient-created
                  schedules only.
                </p>
              ) : null}
            </div>
            <div className="bg-white/35" />
            <div className="space-y-4">
              <h2 className="text-[14px] font-extrabold">Edit this occurrence:</h2>
              <label className="grid grid-cols-[82px_1fr] items-center gap-2 text-[11px] text-white/75">
                Name:
                <input
                  value={occurrenceForm.name}
                  onChange={(event) => setOccurrenceForm((current) => ({ ...current, name: event.target.value }))}
                  disabled={selectedOccurrence.medicine.source !== "custom"}
                  className={fieldClass()}
                />
              </label>
              <label className="grid grid-cols-[82px_1fr] items-center gap-2 text-[11px] text-white/75">
                Description:
                <input
                  value={occurrenceForm.description}
                  onChange={(event) =>
                    setOccurrenceForm((current) => ({ ...current, description: event.target.value }))
                  }
                  disabled={selectedOccurrence.medicine.source !== "custom"}
                  className={fieldClass()}
                />
              </label>
              <div className="flex items-center gap-2 text-[11px] text-white/75">
                Color:
                <div className="flex gap-2">
                  {colorDots.map((color, index) => (
                    <button
                      key={color}
                      type="button"
                      disabled={selectedOccurrence.medicine.source !== "custom"}
                      onClick={() => setOccurrenceForm((current) => ({ ...current, colorIndex: index }))}
                      className={`h-3 w-3 rounded-full ${color} ${
                        occurrenceForm.colorIndex === index ? "ring-2 ring-white" : ""
                      } disabled:opacity-45`}
                      aria-label={`Color ${index + 1}`}
                    />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-3 pt-4">
                {selectedOccurrence.medicine.source === "custom" ? (
                  <>
                    <button
                      type="button"
                      onClick={deleteSelectedOccurrence}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/60 px-4 py-2 text-[12px] font-bold text-white transition hover:bg-white/10"
                    >
                      <Trash2 size={14} />
                      Delete date
                    </button>
                    <button
                      type="button"
                      onClick={saveSelectedOccurrenceEdit}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/60 px-4 py-2 text-[12px] font-bold text-white transition hover:bg-white/10"
                    >
                      <Edit3 size={14} />
                      Save edit
                    </button>
                  </>
                ) : null}
                  <button
                    type="button"
                    onClick={() => setSelectedOccurrence(null)}
                    className="rounded-lg bg-white px-5 py-2 text-[12px] font-bold text-[#333]"
                  >
                    Close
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
