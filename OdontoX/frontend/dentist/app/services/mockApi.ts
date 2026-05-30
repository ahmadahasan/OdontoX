import { apiRequest, toApiUrl } from "../../../app/lib/api";
import { getStoredToken, getStoredUser } from "../lib/auth";

type Envelope<T> = { success: boolean; data: T };
type SearchEnvelope<T> = Envelope<T> & {
  message?: string;
  meta?: {
    search_unavailable_reason?: string;
  };
};

const token = () => getStoredToken();
const unwrap = async <T>(promise: Promise<Envelope<T>>) => (await promise).data;

export interface Patient {
  id: string;
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  medicalConditions?: string | null;
  currentMedications?: string | null;
  lastVisit: string;
  nextAppointment?: string;
  status: "active" | "inactive";
}

export interface PatientSearchResult {
  userId: string;
  name: string;
  email: string;
  phone: string;
  clinicName?: string;
  isInMyClinic: boolean;
  hasPendingInvite: boolean;
}

export interface Specialist {
  dentistId: string;
  fullName: string;
  specialization?: string | null;
  email?: string | null;
}

export interface Conversation {
  id: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  lastMessage: string;
  lastMessageAt: string;
}

export interface ConversationMessage {
  id: string;
  senderId?: string;
  receiverId?: string;
  senderName: string;
  text: string;
  createdAt: string;
  isFromDentist: boolean;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  time: string;
  type: string;
  status: "scheduled" | "confirmed" | "completed" | "cancelled" | "no-show";
  notes?: string;
}

export interface Schedule {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface Slot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  isBooked: boolean;
  appointmentId?: string;
}

export interface XRay {
  id: string;
  reviewId?: string;
  reportId?: string;
  patientId: string;
  patientName: string;
  date: string;
  type: string;
  imageUrl: string;
  status: "pending" | "reviewed" | "referred";
  notes?: string;
}

export interface AiResult {
  id: string;
  xrayId: string;
  filename: string;
  originalImageUrl: string;
  processedImageUrl: string;
  status: string;
  modelVersion: string;
  processingTimeMs?: number;
  createdAt: string;
  detections: Array<{ conditionName: string; confidence: number | null }>;
}

export interface Review {
  id: string;
  xrayId: string;
  diagnosis: string;
  findings: string;
  recommendations: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Prescription {
  id: string;
  patientId: string;
  medication: string;
  dosage: string;
  frequency: string;
  duration: string;
  date: string;
  notes?: string;
}

export interface TreatmentPlan {
  id: string;
  patientId: string;
  title: string;
  description: string;
  procedures: string[];
  estimatedCost: number;
  status: "draft" | "proposed" | "approved" | "in-progress" | "completed";
  createdAt: string;
  updatedAt?: string;
  medications?: TreatmentPlanMedication[];
}

export interface TreatmentPlanMedication {
  id?: string;
  name: string;
  dosage?: string;
  instructions?: string;
  daysPerWeek: number;
  timesPerDay: number;
  durationDays: number;
  startDate?: string;
  color: string;
}

export interface DashboardData {
  todayAppointments: number;
  pendingReviews: number;
  activePatients: number;
  upcomingAppointments: Appointment[];
  recentActivity: Array<{ id: string; type: string; message: string; timestamp: string }>;
}

export interface DentistProfile {
  id: string;
  name: string;
  email: string;
  specialty: string;
  licenseNumber: string;
  phone: string;
  profilePictureUrl?: string | null;
  clinicName?: string;
  bio?: string;
  linkedinUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
}

export interface DoctorAiAnalysis {
  id: string;
  aiRunId?: string | null;
  originalFilename?: string | null;
  createdAt: string;
  imageUrl: string;
  annotatedImageUrl?: string | null;
  pdfUrl: string;
  reportPayload: {
    title?: string;
    summary?: string;
    model_version?: string;
    findings?: Array<{
      condition_name?: string;
      confidence?: number | string | null;
      x?: number | string | null;
      y?: number | string | null;
      w?: number | string | null;
      h?: number | string | null;
      points?: Array<[number, number] | number[]>;
      mask_source?: string | null;
      detected_at?: string;
    }>;
  };
}

export interface DoctorAiChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  type?: "text" | "doctor_ai_analysis";
  createdAt?: string;
  analysisId?: string | null;
  aiRunId?: string | null;
  originalFilename?: string | null;
}

export interface DoctorAiChatResponse {
  reply: string;
  analysisId: string;
  aiRunId?: string | null;
  userMessage?: DoctorAiChatMessage;
  assistantMessage?: DoctorAiChatMessage;
  chat?: DoctorAiChat;
}

export interface DoctorAiChat {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  status: "active" | "closed";
  isEmpty: boolean;
  isPinned: boolean;
  messageCount?: number;
  analysisId?: string | null;
  aiRunId?: string | null;
}

const dayFromApi: Record<string, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

const dayToApi: Record<string, string> = {
  Monday: "mon",
  Tuesday: "tue",
  Wednesday: "wed",
  Thursday: "thu",
  Friday: "fri",
  Saturday: "sat",
  Sunday: "sun",
};

const mapAppointment = (row: any): Appointment => ({
  id: String(row.id),
  patientId: String(row.patient_id || ""),
  patientName: row.patient_name || "Patient",
  date: row.slot_date || "",
  time: row.start_time || "",
  type: row.note || "Appointment",
  status: row.status === "scheduled" || row.status === "no-show" ? "confirmed" : row.status,
  notes: row.note,
});

const mapPatient = (row: any): Patient => ({
  id: String(row.user_id),
  name: row.full_name || "Patient",
  email: row.email || "",
  phone: row.phone || "",
  dateOfBirth: row.date_of_birth || "",
  medicalConditions: row.medical_conditions || null,
  currentMedications: row.current_medications || null,
  lastVisit: row.assigned_at ? String(row.assigned_at).slice(0, 10) : "",
  status: "active",
});

const mapPatientSearchResult = (row: any): PatientSearchResult => ({
  userId: String(row.user_id),
  name: row.full_name || "Patient",
  email: row.email || "",
  phone: row.phone || "",
  clinicName: row.clinic_name || undefined,
  isInMyClinic: Boolean(row.is_in_my_clinic),
  hasPendingInvite: Boolean(row.has_pending_invite),
});

const mapSpecialist = (row: any): Specialist => ({
  dentistId: String(row.dentist_id),
  fullName: row.full_name || "Dentist",
  specialization: row.specialization || null,
  email: row.email || null,
});

const mapConversation = (row: any): Conversation => ({
  id: String(row.id),
  patientId: String(row.patient_id || ""),
  patientName: row.patient_name || "Patient",
  patientEmail: row.patient_email || "",
  patientPhone: row.patient_phone || "",
  lastMessage: row.last_message || "",
  lastMessageAt: row.last_message_at || row.created_at || "",
});

const textFromMessage = (row: any) => {
  const content = row.content || row.body || {};
  if (typeof content === "string") {
    return content;
  }
  return content.text || content.raw || "";
};

const mapConversationMessage = (row: any): ConversationMessage => {
  const senderId = row.sender_id ? String(row.sender_id) : undefined;
  const storedUser = getStoredUser();

  return {
    id: String(row.id),
    senderId,
    receiverId: row.receiver_id ? String(row.receiver_id) : undefined,
    senderName: senderId && Number(senderId) === Number(storedUser?.id)
      ? storedUser?.full_name || "You"
      : row.sender?.full_name || "Patient",
    text: textFromMessage(row),
    createdAt: row.created_at || "",
    isFromDentist: senderId ? Number(senderId) === Number(storedUser?.id) : false,
  };
};

const mapSchedule = (row: any): Schedule => ({
  id: String(row.id),
  dayOfWeek: dayFromApi[row.day_of_week] || row.day_of_week || "Monday",
  startTime: row.start_time || "",
  endTime: row.end_time || "",
  isActive: true,
});

const mapSlot = (row: any): Slot => ({
  id: String(row.id),
  date: row.slot_date || "",
  startTime: row.start_time || "",
  endTime: row.end_time || "",
  isBooked: row.status === "booked",
  appointmentId: row.appointment_id ? String(row.appointment_id) : undefined,
});

const mapXray = (row: any): XRay => ({
  id: String(row.id),
  reviewId: row.review_id ? String(row.review_id) : undefined,
  reportId: row.report_id ? String(row.report_id) : undefined,
  patientId: String(row.patient_id || ""),
  patientName: row.patient_name || "Patient",
  date: row.created_at ? String(row.created_at).slice(0, 10) : "",
  type: row.original_filename || "Dental X-ray",
  imageUrl: `/xrays/${row.id}/file`,
  status: row.review_status === "reviewed" ? "reviewed" : "pending",
  notes: row.review_notes,
});

const mapDoctorAiAnalysis = (row: any): DoctorAiAnalysis => ({
  id: String(row.id),
  aiRunId: row.ai_run_id == null ? null : String(row.ai_run_id),
  originalFilename: row.original_filename || null,
  createdAt: row.created_at || "",
  imageUrl: row.image_url || `/dentists/me/ai/analyses/${row.id}/image`,
  annotatedImageUrl: row.annotated_image_url || null,
  pdfUrl: row.pdf_url || `/dentists/me/ai/analyses/${row.id}/pdf`,
  reportPayload: row.report_payload || {},
});

const mapDoctorAiChat = (row: any): DoctorAiChat => ({
  id: String(row.id),
  title: row.title || `Chat ${row.id}`,
  createdAt: row.created_at || "",
  updatedAt: row.updated_at || row.created_at || "",
  status: row.status === "closed" ? "closed" : "active",
  isEmpty: Boolean(row.is_empty),
  isPinned: Boolean(row.is_pinned),
  messageCount: row.message_count == null ? undefined : Number(row.message_count),
  analysisId: row.analysis_id == null ? null : String(row.analysis_id),
  aiRunId: row.ai_run_id == null ? null : String(row.ai_run_id),
});

const mapDoctorAiChatMessage = (row: any): DoctorAiChatMessage => ({
  id: row.id == null ? undefined : String(row.id),
  role: row.role === "assistant" ? "assistant" : "user",
  content: row.content || "",
  type: row.type === "doctor_ai_analysis" ? "doctor_ai_analysis" : "text",
  createdAt: row.created_at || "",
  analysisId: row.analysis_id == null ? null : String(row.analysis_id),
  aiRunId: row.ai_run_id == null ? null : String(row.ai_run_id),
  originalFilename: row.original_filename || null,
});

export const mockApi = {
  async getDashboard(): Promise<DashboardData> {
    const data = await unwrap<any>(
      apiRequest("/dentists/me/dashboard", { token: token() }),
    );
    const appointments = await this.getAppointments();

    return {
      todayAppointments: data.appointments_today || 0,
      pendingReviews: data.pending_reviews || 0,
      activePatients: data.active_patients || 0,
      upcomingAppointments: appointments.slice(0, 3),
      recentActivity: (data.recent_activity || []).map((item: any) => ({
        id: String(item.id),
        type: item.type || item.action || "activity",
        message: item.message || item.action || "Activity recorded",
        timestamp: item.created_at || new Date().toISOString(),
      })),
    };
  },

  getPatients: () =>
    unwrap<any[]>(apiRequest("/dentists/me/patients", { token: token() })).then((rows) =>
      rows.map(mapPatient),
    ),

  searchPatients: (query: string) =>
    apiRequest<SearchEnvelope<any[]>>(
      `/dentists/me/patient-search?q=${encodeURIComponent(query)}`,
      { token: token() },
    ).then((response) => ({
      rows: (response.data || []).map(mapPatientSearchResult),
      unavailableReason: response.meta?.search_unavailable_reason,
      message: response.message,
    })),

  invitePatient: (patientId: string) =>
    unwrap<any>(
      apiRequest("/dentists/me/patient-invites", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patient_id: patientId }),
      }),
    ),

  getSpecialists: (query = "") =>
    apiRequest<SearchEnvelope<any[]>>(
      `/dentists/me/specialists${query ? `?q=${encodeURIComponent(query)}` : ""}`,
      {
        token: token(),
      },
    ).then((response) => {
      if (response.meta?.search_unavailable_reason === "clinic_unassigned") {
        throw new Error(response.message || "Specialist referrals are available after your dentist account is assigned to a clinic.");
      }
      return (response.data || []).map(mapSpecialist);
    }),

  getConversations: (query = "") =>
    unwrap<any[]>(
      apiRequest(`/dentists/me/conversations${query ? `?q=${encodeURIComponent(query)}` : ""}`, {
        token: token(),
      }),
    ).then((rows) => rows.map(mapConversation)),

  getConversationMessages: (conversationId: string) =>
    unwrap<any[]>(
      apiRequest(`/dentists/me/conversations/${conversationId}/messages`, { token: token() }),
    ).then((rows) => rows.map(mapConversationMessage)),

  sendConversationMessage: (conversationId: string, body: string) =>
    unwrap<any>(
      apiRequest(`/dentists/me/conversations/${conversationId}/messages`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      }),
    ).then(mapConversationMessage),

  getPatient: (patientId: string) =>
    unwrap<any>(apiRequest(`/dentists/me/patients/${patientId}`, { token: token() })).then(
      (row) => mapPatient(row),
    ),

  getAppointments: () =>
    unwrap<any[]>(apiRequest("/dentists/me/appointments", { token: token() })).then((rows) =>
      rows.map(mapAppointment),
    ),

  updateAppointmentStatus: (appointmentId: string, status: Appointment["status"]) =>
    unwrap<any>(
      apiRequest(`/dentists/me/appointments/${appointmentId}/status`, {
        method: "PATCH",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: status === "scheduled" || status === "no-show" ? "confirmed" : status }),
      }),
    ).then(mapAppointment),

  getSchedules: () =>
    unwrap<any[]>(apiRequest("/dentists/me/schedules", { token: token() })).then((rows) =>
      rows.map(mapSchedule),
    ),

  createSchedule: (schedule: Omit<Schedule, "id">) =>
    unwrap<any>(
      apiRequest("/dentists/me/schedules", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day_of_week: dayToApi[schedule.dayOfWeek] || "mon",
          start_time: schedule.startTime,
          end_time: schedule.endTime,
          slot_duration: 30,
          break_duration: 0,
        }),
      }),
    ).then(mapSchedule),

  updateSchedule: (scheduleId: string, schedule: Partial<Schedule>) =>
    unwrap<any>(
      apiRequest(`/dentists/me/schedules/${scheduleId}`, {
        method: "PUT",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day_of_week: schedule.dayOfWeek ? dayToApi[schedule.dayOfWeek] : undefined,
          start_time: schedule.startTime,
          end_time: schedule.endTime,
        }),
      }),
    ).then(mapSchedule),

  deleteSchedule: (scheduleId: string) =>
    unwrap<void>(
      apiRequest(`/dentists/me/schedules/${scheduleId}`, {
        method: "DELETE",
        token: token(),
      }),
    ),

  getSlots: () =>
    unwrap<any[]>(apiRequest("/dentists/me/slots", { token: token() })).then((rows) =>
      rows.map(mapSlot),
    ),

  createSlot: (slot: Omit<Slot, "id">) =>
    unwrap<any>(
      apiRequest("/dentists/me/slots", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot_date: slot.date,
          start_time: slot.startTime,
          end_time: slot.endTime,
          status: "available",
        }),
      }),
    ).then(mapSlot),

  updateSlot: (slotId: string, slot: Partial<Slot>) =>
    unwrap<any>(
      apiRequest(`/dentists/me/slots/${slotId}`, {
        method: "PUT",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot_date: slot.date,
          start_time: slot.startTime,
          end_time: slot.endTime,
          status: slot.isBooked ? "booked" : "available",
        }),
      }),
    ).then(mapSlot),

  getReviewQueue: () =>
    unwrap<any[]>(apiRequest("/dentists/me/review-queue?status=pending", { token: token() })).then(
      (rows) => rows.map(mapXray),
    ),

  saveXRayReview: (
    xrayId: string,
    review: Omit<Review, "id" | "xrayId" | "createdAt">,
    reviewId?: string,
  ) => {
    const notes = [review.diagnosis, review.findings, review.recommendations].filter(Boolean).join("\n\n");
    return unwrap<any>(
      apiRequest(reviewId ? `/dentists/me/reviews/${reviewId}` : `/dentists/me/xrays/${xrayId}/reviews`, {
        method: reviewId ? "PATCH" : "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes,
          status: "reviewed",
        }),
      }),
    );
  },

  createXRayReview: (xrayId: string, review: Omit<Review, "id" | "xrayId" | "createdAt">) =>
    unwrap<any>(
      apiRequest(`/dentists/me/xrays/${xrayId}/reviews`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: [review.diagnosis, review.findings, review.recommendations].filter(Boolean).join("\n\n"),
          status: "reviewed",
        }),
      }),
    ),

  updateReview: (reviewId: string, review: Partial<Review>) =>
    unwrap<any>(
      apiRequest(`/dentists/me/reviews/${reviewId}`, {
        method: "PATCH",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: review.findings || review.diagnosis, status: "reviewed" }),
      }),
    ),

  downloadReportPdf: async (reportId: string) => {
    const response = await fetch(toApiUrl(`/reports/${reportId}/pdf`), {
      headers: { Authorization: `Bearer ${token()}` },
    });

    if (!response.ok) {
      let detail = "";
      try {
        const payload = await response.json();
        detail = payload?.message || "";
      } catch (_error) {
        detail = await response.text();
      }
      throw new Error(detail || "Failed to download AI report PDF");
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `odontox-report-${reportId}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  },

  createDoctorAiAnalysis: (file: File) => {
    const formData = new FormData();
    formData.append("image", file);
    return unwrap<any>(
      apiRequest("/dentists/me/ai/analyses", {
        method: "POST",
        token: token(),
        body: formData,
      }),
    ).then(mapDoctorAiAnalysis);
  },

  downloadDoctorAiAnalysisPdf: async (analysisId: string) => {
    const response = await fetch(toApiUrl(`/dentists/me/ai/analyses/${analysisId}/pdf`), {
      headers: { Authorization: `Bearer ${token()}` },
    });

    if (!response.ok) {
      let detail = "";
      try {
        const payload = await response.json();
        detail = payload?.message || "";
      } catch (_error) {
        detail = await response.text();
      }
      throw new Error(detail || "Failed to download doctor AI analysis PDF");
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `odontox-doctor-ai-analysis-${analysisId}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  },

  submitDoctorAiFeedback: (
    analysisId: string,
    payload: { feedbackText: string; rating?: number | null },
  ) =>
    unwrap<any>(
      apiRequest(`/dentists/me/ai/analyses/${analysisId}/feedback`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          feedback_text: payload.feedbackText,
          rating: payload.rating || null,
        }),
      }),
    ),

  sendDoctorAiChatMessage: ({
    question,
    analysisId,
    chatHistory = [],
  }: {
    question: string;
    analysisId?: string | null;
    chatHistory?: DoctorAiChatMessage[];
  }) =>
    unwrap<any>(
      apiRequest("/dentists/me/ai/chat", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          analysis_id: analysisId || undefined,
          chat_history: chatHistory.slice(-16),
        }),
      }),
    ).then((row): DoctorAiChatResponse => ({
      reply: row.reply || "",
      analysisId: String(row.analysis_id || analysisId || ""),
      aiRunId: row.ai_run_id == null ? null : String(row.ai_run_id),
    })),

  listDoctorAiChats: () =>
    unwrap<any[]>(apiRequest("/dentists/me/ai/chats", { token: token() })).then((rows) =>
      rows.map(mapDoctorAiChat),
    ),

  createDoctorAiChat: (payload: { title?: string; analysisId?: string | null } = {}) =>
    unwrap<any>(
      apiRequest("/dentists/me/ai/chats", {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: payload.title,
          analysis_id: payload.analysisId || undefined,
        }),
      }),
    ).then(mapDoctorAiChat),

  getDoctorAiChatMessages: (chatId: string) =>
    unwrap<any[]>(
      apiRequest(`/dentists/me/ai/chats/${chatId}/messages`, { token: token() }),
    ).then((rows) => rows.map(mapDoctorAiChatMessage)),

  sendDoctorAiPersistedChatMessage: ({
    chatId,
    question,
    analysisId,
  }: {
    chatId: string;
    question: string;
    analysisId?: string | null;
  }) =>
    unwrap<any>(
      apiRequest(`/dentists/me/ai/chats/${chatId}/messages`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          analysis_id: analysisId || undefined,
        }),
      }),
    ).then((row): DoctorAiChatResponse => ({
      reply: row.reply || "",
      analysisId: String(row.analysis_id || analysisId || ""),
      aiRunId: row.ai_run_id == null ? null : String(row.ai_run_id),
      userMessage: row.user_message ? mapDoctorAiChatMessage(row.user_message) : undefined,
      assistantMessage: row.assistant_message ? mapDoctorAiChatMessage(row.assistant_message) : undefined,
      chat: row.chat ? mapDoctorAiChat(row.chat) : undefined,
    })),

  archiveDoctorAiChat: (chatId: string) =>
    unwrap<any>(
      apiRequest(`/dentists/me/ai/chats/${chatId}/archive`, {
        method: "PATCH",
        token: token(),
      }),
    ).then(mapDoctorAiChat),

  renameDoctorAiChat: (chatId: string, title: string) =>
    unwrap<any>(
      apiRequest(`/dentists/me/ai/chats/${chatId}`, {
        method: "PATCH",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      }),
    ).then(mapDoctorAiChat),

  setDoctorAiChatPinned: (chatId: string, isPinned: boolean) =>
    unwrap<any>(
      apiRequest(`/dentists/me/ai/chats/${chatId}/pin`, {
        method: "PATCH",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_pinned: isPinned }),
      }),
    ).then(mapDoctorAiChat),

  deleteDoctorAiChat: (chatId: string) =>
    unwrap<any>(
      apiRequest(`/dentists/me/ai/chats/${chatId}`, {
        method: "DELETE",
        token: token(),
      }),
    ).then(mapDoctorAiChat),

  getPatientXRays: (patientId: string) =>
    unwrap<any[]>(apiRequest(`/dentists/me/patients/${patientId}/xrays`, { token: token() })).then(
      (rows) => rows.map(mapXray),
    ),

  getPatientAiResults: (patientId: string) =>
    unwrap<any[]>(
      apiRequest(`/dentists/me/patients/${patientId}/ai-results`, { token: token() }),
    ).then((rows) =>
      rows.map((row) => ({
        id: String(row.id),
        xrayId: String(row.xray_id || ""),
        filename: row.original_filename || "Dental X-ray",
        originalImageUrl: row.xray_id ? `/xrays/${row.xray_id}/file` : "",
        processedImageUrl: "",
        status: row.status || "",
        modelVersion: row.model_version || "",
        processingTimeMs: row.processing_time_ms,
        createdAt: row.created_at || "",
        detections: (row.detections || []).map((detection: any) => ({
          conditionName: detection.condition_name || "Finding",
          confidence: detection.confidence,
        })),
      })),
    ),

  getPatientPrescriptions: (patientId: string) =>
    unwrap<any[]>(
      apiRequest(`/dentists/me/patients/${patientId}/prescriptions`, { token: token() }),
    ).then((rows) =>
      rows.map((row) => ({
        id: String(row.id),
        patientId: String(row.patient_id),
        medication: row.title || "Prescription",
        dosage: "",
        frequency: "",
        duration: row.expires_at || "",
        date: row.created_at ? String(row.created_at).slice(0, 10) : "",
        notes: row.description,
      })),
    ),

  createPrescription: (patientId: string, prescription: Omit<Prescription, "id" | "patientId" | "date">) =>
    unwrap<any>(
      apiRequest(`/dentists/me/patients/${patientId}/prescriptions`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: prescription.medication,
          description: [prescription.dosage, prescription.frequency, prescription.notes].filter(Boolean).join(" - "),
          expires_at: prescription.duration || undefined,
          items: [],
        }),
      }),
    ),

  getPatientTreatmentPlans: (patientId: string) =>
    unwrap<any[]>(
      apiRequest(`/dentists/me/patients/${patientId}/treatment-plans`, { token: token() }),
    ).then((rows) =>
      rows.map((row) => ({
        id: String(row.id),
        patientId: String(row.patient_id),
        title: row.diagnosis_summary || "Treatment plan",
        description: row.plan_text || "",
        procedures: [],
        estimatedCost: 0,
        status: "approved",
        createdAt: row.created_at,
        medications: (row.medications || []).map((medicine: any) => ({
          id: String(medicine.id),
          name: medicine.med_name || "Medicine",
          dosage: medicine.dosage || "",
          instructions: medicine.instructions || "",
          daysPerWeek: Number(medicine.days_per_week || 7),
          timesPerDay: Number(medicine.times_per_day || 1),
          durationDays: Number(medicine.duration_days || 30),
          startDate: medicine.start_date || "",
          color: medicine.color || "#ffffff",
        })),
      })),
    ),

  createTreatmentPlan: (patientId: string, plan: Omit<TreatmentPlan, "id" | "patientId" | "createdAt">) =>
    unwrap<any>(
      apiRequest(`/dentists/me/patients/${patientId}/treatment-plans`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagnosis_summary: plan.title,
          plan_text: plan.description,
          medications: (plan.medications || []).map((medicine) => ({
            med_name: medicine.name,
            dosage: medicine.dosage || "",
            instructions: medicine.instructions || "",
            days_per_week: medicine.daysPerWeek,
            times_per_day: medicine.timesPerDay,
            duration_days: medicine.durationDays,
            start_date: medicine.startDate || undefined,
            color: medicine.color,
          })),
        }),
      }),
    ),

  createReferral: (
    xrayId: string,
    referral: { specialist: string; specialistDentistId?: string; reason: string; notes?: string },
  ) =>
    unwrap<void>(
      apiRequest(`/dentists/me/xrays/${xrayId}/referrals`, {
        method: "POST",
        token: token(),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to_dentist_id: referral.specialistDentistId,
          to_specialist_email: referral.specialist,
          note: [referral.reason, referral.notes].filter(Boolean).join("\n\n"),
        }),
      }),
    ),

  getProfile: async (): Promise<DentistProfile> => {
    const [me, userProfile, dentists] = await Promise.all([
      unwrap<any>(apiRequest("/auth/me", { token: token() })),
      unwrap<any>(apiRequest("/profile", { token: token() })),
      unwrap<any[]>(apiRequest("/dentists", { token: token() })).catch(() => []),
    ]);
    const profile = dentists.find((dentist) => Number(dentist.user_id) === Number(me.id)) || {};

    return {
      id: String(me.id),
      name: me.full_name,
      email: me.email,
      specialty: profile.specialization || "",
      licenseNumber: profile.license_number || "",
      phone: me.phone || "",
      profilePictureUrl: userProfile.profile_picture_url || null,
      clinicName: profile.clinic_name,
      bio: profile.bio,
      linkedinUrl: profile.linkedin_url || "",
      facebookUrl: profile.facebook_url || "",
      instagramUrl: profile.instagram_url || "",
    };
  },

  updateProfile: (profile: Partial<DentistProfile>) =>
    mockApi.getProfile().then((current) => {
      const [firstName = "", ...lastParts] = (profile.name || current.name).trim().split(/\s+/);
      return unwrap<any>(
        apiRequest("/profile", {
          method: "PUT",
          token: token(),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastParts.join(" ") || firstName,
            email: profile.email || current.email,
            phone: profile.phone || current.phone,
          }),
        }),
      )
        .then(() =>
          unwrap<any>(
            apiRequest("/dentists/me/profile", {
              method: "PUT",
              token: token(),
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                full_name: profile.name || current.name,
                phone: profile.phone || current.phone,
                specialization: profile.specialty || current.specialty,
                bio: profile.bio || current.bio || null,
                linkedin_url: profile.linkedinUrl || null,
                facebook_url: profile.facebookUrl || null,
                instagram_url: profile.instagramUrl || null,
              }),
            }),
          ),
        )
        .then(() => mockApi.getProfile());
    }),

  uploadProfilePicture: (file: File) => {
    const formData = new FormData();
    formData.append("profile_picture", file);
    return mockApi.getProfile().then((current) => {
      const [firstName = "", ...lastParts] = current.name.trim().split(/\s+/);
      formData.append("first_name", firstName);
      formData.append("last_name", lastParts.join(" ") || firstName);
      formData.append("email", current.email);
      if (current.phone) {
        formData.append("phone", current.phone);
      }

      return unwrap<any>(
        apiRequest("/profile", {
          method: "PUT",
          token: token(),
          body: formData,
        }),
      ).then(() => mockApi.getProfile());
    });
  },

  deleteProfilePicture: () =>
    unwrap<any>(
      apiRequest("/profile/picture", {
        method: "DELETE",
        token: token(),
      }),
    ).then(() => mockApi.getProfile()),
};
