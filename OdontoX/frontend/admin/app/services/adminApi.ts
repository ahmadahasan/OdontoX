import { apiRequest } from "../../../app/lib/api";
import { getStoredToken } from "../../../app/lib/auth";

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
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  slotDuration: number;
  breakDuration: number;
};

export type AdminDentist = {
  id: string;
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

export const adminApi = {
  dashboard: () => unwrap<AdminDashboard>(apiRequest("/admin/dashboard", { token: token() })),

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
        breakDuration: Number(row.break_duration || 5),
      })),
    ),

  createSchedule: (schedule: {
    clinic_id: string;
    dentist_id: string;
    day_of_week: string;
    start_time: string;
    end_time: string;
    slot_duration: number;
    break_duration: number;
  }) =>
    unwrap<any>(
      apiRequest("/admin/schedules", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(schedule),
      }),
    ),

  updateSchedule: (
    scheduleId: string,
    schedule: {
      clinic_id: string;
      dentist_id: string;
      day_of_week: string;
      start_time: string;
      end_time: string;
      slot_duration: number;
      break_duration: number;
    },
  ) =>
    unwrap<any>(
      apiRequest(`/admin/schedules/${scheduleId}`, {
        method: "PUT",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(schedule),
      }),
    ),
};
