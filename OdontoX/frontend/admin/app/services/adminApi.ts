import { apiRequest } from "../../../app/lib/api";
import { getStoredToken } from "../lib/auth";

type Envelope<T> = { success: boolean; data: T };
const token = () => getStoredToken();
const unwrap = async <T>(promise: Promise<Envelope<T>>) => (await promise).data;

export type AdminDashboard = {
  users: { patients: number; dentists: number; admins: number };
  clinics: number;
  appointments_today: number;
  pending_reviews: number;
  open_message_reports: number;
};

export type Clinic = {
  id: string;
  name: string;
  phone: string;
  linkedinUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  doctorCount: number;
  patientCount: number;
};

export type AdminPatient = {
  id: string;
  name: string;
  phone: string;
  email: string;
  clinic: string;
  doctor: string;
  registeredDate: string;
};

export type AdminSchedule = {
  id: string;
  clinicId: string;
  dentistId: string;
  dentistName: string;
  // 3-letter lowercase code matching the MySQL ENUM
  // ('mon','tue','wed','thu','fri','sat','sun').
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  slotDuration: number;
  breakDuration: number;
  breakStartTime: string | null;
  breakEndTime: string | null;
};

export type AdminTimeSlot = {
  id: string;
  clinicId: string;
  dentistId: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  status: "available" | "booked" | "blocked" | string;
  patientId: string | null;
  note: string | null;
};

export type AdminDentist = {
  id: string;
  // Clinic this dentist is currently linked to (empty string when unassigned).
  // Used by the admin schedule UI to filter dentists by selected clinic.
  clinicId: string;
  name: string;
  specialty?: string;
  phone?: string;
  email: string;
  patientCount: number;
  licenseNumber: string;
  profileComplete: boolean;
  invitationSentAt?: string | null;
  linkedinUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
};

// Canonical 3-letter ENUM matching the MySQL schedules.day_of_week column.
// Frontend must NEVER send "monday", "tuesday", etc.
export type ScheduleDayOfWeek =
  | "mon"
  | "tue"
  | "wed"
  | "thu"
  | "fri"
  | "sat"
  | "sun";

const SCHEDULE_DAY_CODES: readonly ScheduleDayOfWeek[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

// Map full names ("monday") or codes ("mon") to the canonical ENUM code.
// Anything that doesn't resolve throws — this is intentional so a typo in
// the UI fails loudly instead of corrupting the DB write.
export const toScheduleDayCode = (value: string): ScheduleDayOfWeek => {
  const raw = String(value || "").trim().toLowerCase();
  const code = raw.slice(0, 3) as ScheduleDayOfWeek;
  if (!SCHEDULE_DAY_CODES.includes(code)) {
    throw new Error(`Invalid day_of_week: "${value}"`);
  }
  return code;
};

// Shape returned by GET /api/admin/users (matches admin.service.listUsers).
export type AdminUser = {
  id: number;
  role_id: number;
  role_name: "patient" | "dentist" | "admin" | string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: number | boolean;
  created_at: string | null;
};

export const adminApi = {
  dashboard: () => unwrap<AdminDashboard>(apiRequest("/admin/dashboard", { token: token() })),

  // ── Users (temporary dev dashboard endpoints) ────────────────────────
  users: () => unwrap<AdminUser[]>(apiRequest("/admin/users", { token: token() })),

  createUser: (payload: {
    role: "admin" | "dentist" | "patient";
    full_name: string;
    email: string;
    password?: string;
    phone?: string;
    license_number?: string;
    clinic_id?: number | string;
  }) =>
    unwrap<any>(
      apiRequest("/admin/users", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    ),

  setUserActive: (userId: number | string, isActive: boolean) =>
    unwrap<any>(
      apiRequest(`/admin/users/${userId}/status`, {
        method: "PATCH",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: isActive }),
      }),
    ),

  // ── Clinics ──────────────────────────────────────────────────────────
  updateClinic: (
    clinicId: number | string,
    payload: { name?: string; linkedin_url?: string | null; facebook_url?: string | null; instagram_url?: string | null },
  ) =>
    unwrap<any>(
      apiRequest(`/clinics/${clinicId}`, {
        method: "PUT",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    ),

  deleteClinic: (clinicId: number | string) =>
    unwrap<any>(
      apiRequest(`/clinics/${clinicId}`, {
        method: "DELETE",
        token: token(),
      }),
    ),

  // ── Dentist → clinic assignment ──────────────────────────────────────
  assignDentistClinic: (dentistUserId: number | string, clinicId: number | string) =>
    unwrap<any>(
      apiRequest(`/admin/dentists/${dentistUserId}/clinic`, {
        method: "PUT",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clinic_id: clinicId }),
      }),
    ),

  // ── Schedules: list-all (no clinic filter) + delete ──────────────────
  allSchedules: (): Promise<AdminSchedule[]> =>
    unwrap<any[]>(apiRequest("/admin/schedules", { token: token() })).then((rows) =>
      rows.map((row) => ({
        id: String(row.id),
        clinicId: String(row.clinic_id || ""),
        dentistId: String(row.dentist_id || ""),
        dentistName: row.dentist_name || "Doctor",
        dayOfWeek: row.day_of_week,
        startTime: String(row.start_time || "").slice(0, 5),
        endTime: String(row.end_time || "").slice(0, 5),
        slotDuration: Number(row.slot_duration || 30),
        breakDuration: Number(row.break_duration || 0),
        breakStartTime: row.break_start_time ? String(row.break_start_time).slice(0, 5) : null,
        breakEndTime: row.break_end_time ? String(row.break_end_time).slice(0, 5) : null,
      })),
    ),

  deleteSchedule: (scheduleId: number | string) =>
    unwrap<any>(
      apiRequest(`/admin/schedules/${scheduleId}`, {
        method: "DELETE",
        token: token(),
      }),
    ),

  // ── Profile helper: temporary admin needs a phone for /api/clinics/* ─
  setMyProfilePhone: (payload: { first_name: string; last_name: string; email: string; phone: string }) => {
    const fd = new FormData();
    fd.append("first_name", payload.first_name);
    fd.append("last_name", payload.last_name);
    fd.append("email", payload.email);
    fd.append("phone", payload.phone);
    return unwrap<any>(
      apiRequest("/profile", {
        method: "PUT",
        token: token(),
        body: fd,
      }),
    );
  },

  async clinics(): Promise<Clinic[]> {
    const clinics = await unwrap<any[]>(apiRequest("/clinics", { token: token() }));

    return Promise.all(
      clinics.map(async (clinic) => {
        const [dentists, patients] = await Promise.all([
          unwrap<any[]>(apiRequest(`/clinics/${clinic.id}/dentists`, { token: token() })).catch(() => []),
          unwrap<any[]>(apiRequest(`/clinics/${clinic.id}/patients`, { token: token() })).catch(() => []),
        ]);

        return {
          id: String(clinic.id),
          name: clinic.name,
          phone: clinic.phones?.[0]?.phone || "",
          linkedinUrl: clinic.linkedin_url || "",
          facebookUrl: clinic.facebook_url || "",
          instagramUrl: clinic.instagram_url || "",
          doctorCount: dentists.length,
          patientCount: patients.length,
        };
      }),
    );
  },

  createClinic: (clinic: { name: string; phone: string; linkedinUrl?: string; facebookUrl?: string; instagramUrl?: string }) =>
    unwrap<any>(
      apiRequest("/clinics", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: clinic.name,
          phones: clinic.phone ? [clinic.phone] : [],
          linkedin_url: clinic.linkedinUrl || null,
          facebook_url: clinic.facebookUrl || null,
          instagram_url: clinic.instagramUrl || null,
        }),
      }),
    ),

  clinic: (clinicId: string) => unwrap<any>(apiRequest(`/clinics/${clinicId}`, { token: token() })),

  clinicDentists: (clinicId: string): Promise<AdminDentist[]> =>
    unwrap<any[]>(apiRequest(`/clinics/${clinicId}/dentists`, { token: token() })).then((rows) =>
      rows.map((row) => ({
        id: String(row.user_id),
        clinicId: row.clinic_id != null ? String(row.clinic_id) : String(clinicId),
        name: row.full_name || "Doctor",
        specialty: row.specialization,
        phone: row.phone,
        email: row.email || "",
        patientCount: 0,
        licenseNumber: row.license_number || "",
        profileComplete: Boolean(row.onboarding_completed_at || (row.phone && row.specialization)),
        invitationSentAt: row.invitation_sent_at || null,
        linkedinUrl: row.linkedin_url || "",
        facebookUrl: row.facebook_url || "",
        instagramUrl: row.instagram_url || "",
      })),
    ),

  dentists: (): Promise<AdminDentist[]> =>
    unwrap<any[]>(apiRequest("/admin/dentists", { token: token() })).then((rows) =>
      rows.map((row) => ({
        id: String(row.user_id),
        clinicId: row.clinic_id != null ? String(row.clinic_id) : "",
        name: row.full_name || "Doctor",
        specialty: row.specialization,
        phone: row.phone,
        email: row.email || "",
        patientCount: 0,
        licenseNumber: row.license_number || "",
        profileComplete: Boolean(row.onboarding_completed_at || (row.phone && row.specialization)),
        invitationSentAt: row.invitation_sent_at || null,
        linkedinUrl: row.linkedin_url || "",
        facebookUrl: row.facebook_url || "",
        instagramUrl: row.instagram_url || "",
      })),
    ),

  clinicPatients: (clinicId: string): Promise<AdminPatient[]> =>
    unwrap<any[]>(apiRequest(`/clinics/${clinicId}/patients`, { token: token() })).then((rows) =>
      rows.map((row) => ({
        id: String(row.user_id),
        name: row.full_name || "Patient",
        phone: row.phone || "",
        email: row.email || "",
        clinic: row.clinic_name || "",
        doctor: "",
        registeredDate: row.assigned_at ? String(row.assigned_at).slice(0, 10) : "",
      })),
    ),

  createDoctor: (doctor: {
    full_name: string;
    email: string;
    clinic_id: string;
    license_number: string;
    linkedin_url?: string;
    facebook_url?: string;
    instagram_url?: string;
  }) =>
    unwrap<any>(
      apiRequest("/admin/users", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...doctor, role: "dentist" }),
      }),
    ),

  patients: (): Promise<AdminPatient[]> =>
    unwrap<any[]>(apiRequest("/admin/patients", { token: token() })).then((rows) =>
      rows.map((row) => ({
        id: String(row.user_id),
        name: row.full_name || "Patient",
        phone: row.phone || "",
        email: row.email || "",
        clinic: row.clinic_name || String(row.clinic_id || ""),
        doctor: "",
        registeredDate: row.assigned_at ? String(row.assigned_at).slice(0, 10) : "",
      })),
    ),

  schedules: (clinicId: string): Promise<AdminSchedule[]> =>
    unwrap<any[]>(apiRequest(`/admin/schedules?clinic_id=${encodeURIComponent(clinicId)}`, { token: token() })).then((rows) =>
      rows.map((row) => ({
        id: String(row.id),
        clinicId: String(row.clinic_id || ""),
        dentistId: String(row.dentist_id || ""),
        dentistName: row.dentist_name || "Doctor",
        dayOfWeek: row.day_of_week,
        startTime: String(row.start_time || "").slice(0, 5),
        endTime: String(row.end_time || "").slice(0, 5),
        slotDuration: Number(row.slot_duration || 30),
        breakDuration: Number(row.break_duration || 0),
        breakStartTime: row.break_start_time ? String(row.break_start_time).slice(0, 5) : null,
        breakEndTime: row.break_end_time ? String(row.break_end_time).slice(0, 5) : null,
      })),
    ),

  timeSlots: (query: {
    clinic_id?: string;
    dentist_id?: string;
    date?: string;
    status?: string;
  }): Promise<AdminTimeSlot[]> => {
    const params = new URLSearchParams();
    if (query.clinic_id) params.set("clinic_id", query.clinic_id);
    if (query.dentist_id) params.set("dentist_id", query.dentist_id);
    if (query.date) params.set("date", query.date);
    if (query.status) params.set("status", query.status);

    const suffix = params.toString();
    return unwrap<any[]>(
      apiRequest(`/slots${suffix ? `?${suffix}` : ""}`, { token: token() }),
    ).then((rows) =>
      rows.map((row) => ({
        id: String(row.id),
        clinicId: String(row.clinic_id || ""),
        dentistId: String(row.dentist_id || ""),
        slotDate: String(row.slot_date || ""),
        startTime: String(row.start_time || "").slice(0, 5),
        endTime: String(row.end_time || "").slice(0, 5),
        status: row.status || "available",
        patientId: row.patient_id != null ? String(row.patient_id) : null,
        note: row.note || null,
      })),
    );
  },

  createTimeSlot: (slot: {
    clinic_id: string;
    dentist_id: string;
    slot_date: string;
    start_time: string;
    end_time: string;
    status?: "available" | "booked" | "blocked";
    patient_id?: string | number | null;
    note?: string | null;
  }) =>
    unwrap<any>(
      apiRequest("/slots", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(slot),
      }),
    ),

  // Callers may pass either the canonical ENUM ("mon") or a full name
  // ("monday") — both are normalized to the 3-letter ENUM by
  // `toScheduleDayCode()` before reaching the server. The backend strictly
  // rejects anything that's not mon/tue/wed/thu/fri/sat/sun.
  createSchedule: (schedule: {
    clinic_id: string;
    dentist_id: string;
    day_of_week: ScheduleDayOfWeek | string;
    start_time: string;
    end_time: string;
    slot_duration: number;
    // `break_duration` is no longer the source of truth — it's derived on the
    // server from the explicit window. Keep optional for backward compat.
    break_duration?: number;
    break_start_time?: string | null;
    break_end_time?: string | null;
  }) =>
    unwrap<any>(
      apiRequest("/admin/schedules", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...schedule,
          day_of_week: toScheduleDayCode(schedule.day_of_week),
          break_start_time: schedule.break_start_time || null,
          break_end_time: schedule.break_end_time || null,
        }),
      }),
    ),

  updateSchedule: (
    scheduleId: string,
    schedule: {
      clinic_id: string;
      dentist_id: string;
      day_of_week: ScheduleDayOfWeek | string;
      start_time: string;
      end_time: string;
      slot_duration: number;
      break_duration?: number;
      break_start_time?: string | null;
      break_end_time?: string | null;
    },
  ) =>
    unwrap<any>(
      apiRequest(`/admin/schedules/${scheduleId}`, {
        method: "PUT",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...schedule,
          day_of_week: toScheduleDayCode(schedule.day_of_week),
          break_start_time: schedule.break_start_time || null,
          break_end_time: schedule.break_end_time || null,
        }),
      }),
    ),
};
