import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CalendarCheck2,
  ClipboardList,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquare,
  Paperclip,
  Pin,
  PinOff,
  PlusSquare,
  Send,
  Sparkles,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { submitChatTextareaOnEnter } from "../lib/chatInput";
import { XrayViewerModal, type ViewerDetection } from "./XrayViewerModal";
import { isProductionDetection } from "../lib/detection-constants";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { OdontoXBrand } from "./OdontoXBrand";

type Chat = {
  id: number;
  title: string;
  is_pinned?: boolean;
  is_empty?: boolean;
};

type Profile = {
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone?: string | null;
  profile_picture_url?: string | null;
};

type TextContent = { type: "text"; text: string; report_id?: number | null };

type XrayUploadContent = { type: "xray_upload"; xray_id: number; filename: string };

type AnalysisReportContent = {
  type: "analysis_report";
  report_id: number;
  xray_id?: number;
  ai_run_id?: number;
  title: string;
  summary: string;
  findings: ViewerDetection[];
  annotated_image_url: string;
  pdf_export_url: string;
  disclaimer: string;
};

type TreatmentPlanContent = Omit<TreatmentPlanData, "status"> & {
  type: "treatment_plan";
  status?: string;
};

type XrayRecommendationsContent = {
  type: "xray_recommendations";
  report_id: number;
  xray_id: number;
  language: "en" | "ar" | string;
  sections: Array<{
    title: string;
    items: string[];
  }>;
  disclaimer: string;
};

type AnalysisExportContent = {
  type: "analysis_export";
  report_id: number;
  annotated_image_url: string;
  pdf_export_url: string;
  note: string;
};

type MessageContent =
  | TextContent
  | XrayUploadContent
  | AnalysisReportContent
  | AnalysisExportContent
  | TreatmentPlanContent
  | XrayRecommendationsContent
  | {
      type: string;
      [key: string]: unknown;
    };

type ChatMessage = {
  id: number;
  sender_type: string;
  content: MessageContent;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type TreatmentPlanData = {
  status: string;
  ai_report: {
    detected_issue: string;
    procedures: string[];
    medications: string[];
  };
  daily_schedule: Array<{ date: string; tasks: string[] }>;
  estimated_sessions?: number;
  treatment_phases?: string[];
  session_plan?: Array<{
    session_number: number;
    phase: string;
    target_condition: string;
    target_severity: string;
    target_count: number;
    title: string;
    steps: string[];
    estimated_minutes: number;
    suggested_date: string;
    reasoning: string;
  }>;
  estimated_duration?: string;
  priority_order?: string[];
  follow_up_requirements?: string[];
  follow_up_notes?: string[];
  clinical_reasoning?: string;
  disclaimer?: string;
  translations?: {
    ar?: Omit<TreatmentPlanData, "translations">;
  };
};

function isAnalysisReportContent(content: MessageContent): content is AnalysisReportContent {
  return content.type === "analysis_report";
}

function isAnalysisExportContent(content: MessageContent): content is AnalysisExportContent {
  return content.type === "analysis_export";
}

function isTreatmentPlanContent(content: MessageContent): content is TreatmentPlanContent {
  return content.type === "treatment_plan";
}

function isXrayRecommendationsContent(content: MessageContent): content is XrayRecommendationsContent {
  return content.type === "xray_recommendations";
}

function isXrayUploadContent(content: MessageContent): content is XrayUploadContent {
  return content.type === "xray_upload";
}

function isTextContent(content: MessageContent): content is TextContent {
  return content.type === "text";
}

type ClinicChatOption = {
  clinic_id: number | null;
  clinic_name: string;
  dentist_id: number | null;
  dentist_name: string;
  dentist_email?: string | null;
  dentist_phone?: string | null;
  latest_slot_date?: string | null;
  dentist_specialization?: string | null;
  appointment_date?: string | null;
  appointment_start_time?: string | null;
  appointment_end_time?: string | null;
  appointment_status?: string | null;
  appointment_context?: "upcoming" | "latest" | string | null;
};

type ReviewRequestStatus = {
  review_id: number | null;
  xray_id: number;
  status: "not_requested" | "pending" | "reviewed" | "rejected";
  notes: string | null;
  dentist_name: string | null;
};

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

function SidebarAction({
  children,
  icon,
  muted = false,
  onClick,
}: {
  children: string;
  icon: ReactNode;
  muted?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] transition hover:bg-white/10 hover:text-white ${
        muted ? "text-white/35" : "text-white/75"
      }`}
    >
      <span>{icon}</span>
      <span>{children}</span>
    </button>
  );
}

const formatTime = (value?: string | null) => {
  if (!value) return "";
  return String(value).slice(0, 5);
};

const formatAppointmentLabel = (option: ClinicChatOption) => {
  const date = option.appointment_date || option.latest_slot_date;
  if (!date) return "";
  const start = formatTime(option.appointment_start_time);
  const end = formatTime(option.appointment_end_time);
  const time = start && end ? ` · ${start}-${end}` : start ? ` · ${start}` : "";
  const context = option.appointment_context === "upcoming" ? "Upcoming appointment" : "Latest appointment";
  return `${context}: ${date}${time}`;
};

function DoctorOptionCard({
  option,
  selected,
  onSelect,
}: {
  option: ClinicChatOption;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-[18px] border px-4 py-3 text-left transition ${
        selected
          ? "border-sky-300 bg-sky-400/15 text-white"
          : "border-white/18 bg-white/8 text-white/86 hover:border-white/35 hover:bg-white/12"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{option.dentist_name || "Your dentist"}</p>
          {option.dentist_specialization ? (
            <p className="mt-1 truncate text-xs text-white/65">{option.dentist_specialization}</p>
          ) : null}
        </div>
        <span
          className={`mt-0.5 h-3 w-3 shrink-0 rounded-full border ${
            selected ? "border-sky-200 bg-sky-200" : "border-white/40"
          }`}
          aria-hidden="true"
        />
      </div>
      <p className="mt-2 text-xs text-white/70">{option.clinic_name || "Your clinic"}</p>
      {formatAppointmentLabel(option) ? (
        <p className="mt-2 text-xs leading-5 text-white/58">{formatAppointmentLabel(option)}</p>
      ) : null}
    </button>
  );
}

function ReviewRequestModal({
  options,
  selectedDentistId,
  submitting,
  onSelect,
  onClose,
  onConfirm,
}: {
  options: ClinicChatOption[];
  selectedDentistId: number | null;
  submitting: boolean;
  onSelect: (dentistId: number) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const selectedOption = options.find((option) => option.dentist_id === selectedDentistId) || options[0];
  const oneOption = options.length === 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-[520px] rounded-[24px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-5 text-white shadow-2xl backdrop-blur-[15px]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Request Doctor Review</h2>
            <p className="mt-1 text-sm leading-6 text-white/68">
              {oneOption
                ? "Confirm the dentist who will receive this X-ray report."
                : "Choose which dentist should receive this X-ray report."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-full px-2 text-xl leading-none text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            aria-label="Close review request dialog"
          >
            x
          </button>
        </div>

        <div className="mt-5 max-h-[360px] space-y-3 overflow-y-auto pr-1">
          {options.map((option) =>
            option.dentist_id ? (
              <DoctorOptionCard
                key={`${option.clinic_id || "clinic"}-${option.dentist_id}`}
                option={option}
                selected={option.dentist_id === selectedDentistId}
                onSelect={() => onSelect(option.dentist_id as number)}
              />
            ) : null,
          )}
        </div>

        <div className="mt-5 rounded-2xl border border-sky-300/20 bg-sky-400/10 px-4 py-3 text-xs leading-5 text-sky-100">
          This sends only the selected X-ray/report for review. Your dentist can access it because you are explicitly requesting review.
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-full border border-white/25 px-4 py-2 text-sm text-white/80 transition hover:bg-white/10 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting || !selectedOption?.dentist_id}
            className="rounded-full border border-sky-300/40 bg-sky-400/15 px-4 py-2 text-sm font-bold text-sky-100 transition hover:bg-sky-400/25 disabled:opacity-45"
          >
            {submitting ? "Sending..." : "Send Review Request"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Authenticated image loader: the report/annotated-image endpoints sit
// behind JWT auth, and a bare <img src> can't carry the Authorization
// header. We fetch the bytes ourselves and render via an Object URL.
function AuthedImage({
  url,
  token,
  alt,
  className,
}: {
  url: string;
  token: string | null;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (!url || !token) {
      setBlobUrl("");
      return;
    }
    let cancelled = false;
    let created = "";
    setBlobUrl("");
    setError("");
    (async () => {
      try {
        const res = await fetch(toApiUrl(url), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        created = URL.createObjectURL(blob);
        if (!cancelled) setBlobUrl(created);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "load failed");
        }
      }
    })();
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [url, token]);

  if (error) {
    return (
      <div className={`${className || ""} flex items-center justify-center text-[10px] text-rose-300`}>
        Preview unavailable
      </div>
    );
  }
  if (!blobUrl) {
    return (
      <div className={`${className || ""} animate-pulse bg-white/5`} aria-label={`Loading ${alt}`} />
    );
  }
  return (
    <img
      src={blobUrl}
      alt={alt}
      className={className}
      // Static preview only: no interaction (per UX spec). Interaction is
      // limited to the explicit "View output" modal.
      style={{ pointerEvents: "none", userSelect: "none" }}
      draggable={false}
    />
  );
}

// Authed PDF download — fetch with Authorization, then trigger a browser
// download via a Blob URL. Avoids leaking the token into the URL.
async function downloadAuthedPdf({
  url,
  token,
  filename,
}: {
  url: string;
  token: string;
  filename: string;
}) {
  const res = await fetch(toApiUrl(url), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    let detail = "";
    try {
      const j = await res.json();
      detail = j?.message || j?.detail || "";
    } catch {
      detail = await res.text();
    }
    throw new Error(detail || `Failed to export PDF (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Give the browser a tick to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

type DoctorReviewSection = {
  title: "Diagnosis" | "Findings" | "Recommendations";
  body: string;
};

const DOCTOR_REVIEW_TITLES: DoctorReviewSection["title"][] = [
  "Diagnosis",
  "Findings",
  "Recommendations",
];

function parseDoctorReviewNotes(notes?: string | null): DoctorReviewSection[] {
  const normalized = String(notes || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const labeled: Record<DoctorReviewSection["title"], string[]> = {
    Diagnosis: [],
    Findings: [],
    Recommendations: [],
  };
  let current: DoctorReviewSection["title"] | null = null;
  let sawLabel = false;

  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.trimEnd();
    const match = line.match(/^(diagnosis|findings|recommendations)\s*:?\s*(.*)$/i);
    if (match) {
      sawLabel = true;
      const key = match[1].toLowerCase();
      current =
        key === "diagnosis"
          ? "Diagnosis"
          : key === "findings"
            ? "Findings"
            : "Recommendations";
      if (match[2].trim()) {
        labeled[current].push(match[2].trim());
      }
      continue;
    }

    if (current) {
      labeled[current].push(line);
    }
  }

  if (sawLabel) {
    return DOCTOR_REVIEW_TITLES.map((title) => ({
      title,
      body: labeled[title].join("\n").trim(),
    })).filter((section) => section.body);
  }

  const chunks = normalized
    .split(/\n\s*\n/g)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  if (chunks.length >= 2) {
    return [
      { title: "Diagnosis", body: chunks[0] || "" },
      { title: "Findings", body: chunks[1] || "" },
      { title: "Recommendations", body: chunks.slice(2).join("\n\n") },
    ].filter((section) => section.body) as DoctorReviewSection[];
  }

  return [{ title: "Findings", body: normalized }];
}

function DoctorReviewPanel({
  dentistName,
  notes,
  status,
}: {
  dentistName?: string | null;
  notes?: string | null;
  status: "reviewed" | "rejected";
}) {
  const sections = parseDoctorReviewNotes(notes);
  const isReviewed = status === "reviewed";
  const title = isReviewed ? "Doctor Review" : "Doctor review closed";
  const emptyText = isReviewed
    ? "The doctor marked this review as complete."
    : "The doctor could not complete this review.";

  return (
    <section
      className={`mt-4 rounded-[24px] border px-4 py-4 shadow-lg sm:px-5 ${
        isReviewed
          ? "border-emerald-300/30 bg-emerald-400/10 shadow-emerald-950/20"
          : "border-amber-300/30 bg-amber-400/10 shadow-amber-950/20"
      }`}
    >
      <div className="flex flex-col gap-1 border-b border-white/12 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className={`text-[11px] font-bold ${isReviewed ? "text-emerald-100/75" : "text-amber-100/75"}`}>
            Clinical response
          </p>
          <h3 className="mt-1 text-base font-extrabold text-white">
            {title}
            {dentistName ? ` by ${dentistName}` : ""}
          </h3>
        </div>
      </div>

      {sections.length > 0 ? (
        <div className="mt-4 grid gap-3">
          {sections.map((section) => (
            <div
              key={section.title}
              className="rounded-[18px] border border-white/14 bg-black/15 px-4 py-3"
            >
              <p className="text-[12px] font-extrabold text-white">{section.title}</p>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-white/82">
                {section.body}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-white/70">{emptyText}</p>
      )}
    </section>
  );
}

function MessageCard({
  message,
  token,
  onOpenViewer,
  onExportPdf,
  onGeneratePlan,
  onGenerateRecommendations,
  onRequestDoctorReview,
  generatingPlan,
  generatingRecommendationsReportId,
  pdfExportingReportId,
  requestingReviewXrayId,
  reviewStatusByXrayId,
  hasRecommendations,
}: {
  message: ChatMessage;
  token: string | null;
  onOpenViewer: (content: AnalysisReportContent) => void;
  onExportPdf: (reportId: number) => void;
  onGeneratePlan?: (aiRunId: number) => void;
  onGenerateRecommendations?: (report: AnalysisReportContent) => void;
  onRequestDoctorReview?: (content: AnalysisReportContent) => void;
  generatingPlan?: boolean;
  generatingRecommendationsReportId?: number | null;
  pdfExportingReportId?: number | null;
  requestingReviewXrayId?: number | null;
  reviewStatusByXrayId?: Record<number, ReviewRequestStatus>;
  hasRecommendations?: boolean;
}) {
  const isUser = message.sender_type === "user";
  const bubbleClass = isUser
    ? "ml-auto border-white/40 bg-white/15"
    : "mr-auto border-white/20 bg-white/10";

  if (isAnalysisReportContent(message.content)) {
    // Defensive: use the shared `isProductionDetection` predicate so the
    // chat bubble obeys the EXACT same contract as the viewer and the PDF.
    // Anything without a valid real-segmentation polygon or with
    // sub-threshold confidence is dropped silently here.
    const strongFindings = message.content.findings.filter(isProductionDetection);
    const reviewStatus = message.content.xray_id
      ? reviewStatusByXrayId?.[message.content.xray_id]
      : undefined;
    const isReviewRequested = reviewStatus?.status === "pending";
    const isReviewed = reviewStatus?.status === "reviewed";
    const isRejected = reviewStatus?.status === "rejected";
    const canRequestReview = !reviewStatus || reviewStatus.status === "not_requested";
    const isGeneratingRecommendations =
      generatingRecommendationsReportId === message.content.report_id;
    return (
      <div className={`max-w-[820px] rounded-[28px] border p-5 ${bubbleClass}`}>
        <div className="space-y-4">
          <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
            {/* Static thumbnail — pointer-events disabled inside AuthedImage. */}
            <div
              className="h-[220px] w-full overflow-hidden rounded-[24px] border border-white/15 bg-black/25"
              aria-hidden="true"
            >
              <AuthedImage
                url={message.content.annotated_image_url}
                token={token}
                alt="Annotated X-ray preview"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-[28px] font-bold text-white">{message.content.title}</p>
              <p className="mt-3 text-sm leading-6 text-white/75">{message.content.summary}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {strongFindings.map((finding, index) => (
                  <span
                    key={`${finding.condition_name}-${index}`}
                    className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/85"
                  >
                    {finding.condition_name} ({Math.round(finding.confidence * 100)}%)
                  </span>
                ))}
                {strongFindings.length === 0 ? (
                  <span className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/55">
                    No high-confidence findings
                  </span>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={strongFindings.length === 0}
                  onClick={() =>
                    onOpenViewer({
                      ...message.content,
                      findings: strongFindings,
                    })
                  }
                  className="rounded-full border border-white/35 px-4 py-2 text-sm text-white transition hover:bg-white/10 disabled:opacity-40"
                >
                  View output
                </button>
                <button
                  type="button"
                  disabled={pdfExportingReportId === message.content.report_id}
                  onClick={() => onExportPdf(message.content.report_id)}
                  className="rounded-full border border-white/35 px-4 py-2 text-sm text-white transition hover:bg-white/10 disabled:opacity-50"
                >
                  {pdfExportingReportId === message.content.report_id
                    ? "Exporting…"
                    : "Export PDF"}
                </button>
                {onGeneratePlan && "ai_run_id" in message.content && (
                  <button
                    type="button"
                    disabled={generatingPlan}
                    onClick={() => onGeneratePlan(message.content.ai_run_id as number)}
                    className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-300 transition hover:bg-emerald-400/20 disabled:opacity-50"
                  >
                    {generatingPlan ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Stethoscope size={14} strokeWidth={1.8} />
                    )}
                    {generatingPlan ? "Generating..." : "Treatment Plan"}
                  </button>
                )}
                {onGenerateRecommendations ? (
                  <button
                    type="button"
                    disabled={isGeneratingRecommendations || hasRecommendations}
                    onClick={() =>
                      onGenerateRecommendations(message.content)
                    }
                    className="flex items-center gap-1.5 rounded-full border border-violet-300/40 bg-violet-400/10 px-4 py-2 text-sm text-violet-100 transition hover:bg-violet-400/20 disabled:opacity-50"
                  >
                    {isGeneratingRecommendations ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} strokeWidth={1.8} />
                    )}
                    {isGeneratingRecommendations
                      ? "Generating..."
                      : hasRecommendations
                        ? "Recommendations Added"
                        : "Recommendations"}
                  </button>
                ) : null}
                {onRequestDoctorReview && message.content.xray_id ? (
                  <button
                    type="button"
                    disabled={
                      requestingReviewXrayId === message.content.xray_id ||
                      !canRequestReview
                    }
                    onClick={() =>
                      onRequestDoctorReview(message.content)
                    }
                    className="flex items-center gap-1.5 rounded-full border border-sky-300/40 bg-sky-400/10 px-4 py-2 text-sm text-sky-200 transition hover:bg-sky-400/20 disabled:opacity-50"
                  >
                    {requestingReviewXrayId === message.content.xray_id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <MessageSquare size={14} strokeWidth={1.8} />
                    )}
                    {requestingReviewXrayId === message.content.xray_id
                      ? "Sending..."
                      : isReviewed
                        ? "Reviewed"
                        : isRejected
                          ? "Review Closed"
                          : isReviewRequested
                        ? "Review Requested"
                        : "Request Doctor Review"}
                  </button>
                ) : null}
              </div>

              {isReviewRequested ? (
                <div className="mt-4 rounded-2xl border border-sky-300/25 bg-sky-400/10 px-4 py-3 text-sm text-sky-100">
                  Doctor review is pending.
                </div>
              ) : null}

              {isReviewed ? (
                <DoctorReviewPanel
                  status="reviewed"
                  dentistName={reviewStatus.dentist_name}
                  notes={reviewStatus.notes}
                />
              ) : null}

              {isRejected ? (
                <DoctorReviewPanel
                  status="rejected"
                  dentistName={reviewStatus.dentist_name}
                  notes={reviewStatus.notes}
                />
              ) : null}

              <p className="mt-4 text-xs leading-5 text-white/45">{message.content.disclaimer}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isAnalysisExportContent(message.content)) {
    return (
      <div className={`max-w-[420px] rounded-[24px] border p-4 ${bubbleClass}`}>
        <p className="text-sm leading-6 text-white/80">{message.content.note}</p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            disabled={pdfExportingReportId === message.content.report_id}
            onClick={() => onExportPdf(message.content.report_id)}
            className="rounded-full border border-white/35 px-4 py-2 text-sm text-white transition hover:bg-white/10 disabled:opacity-50"
          >
            {pdfExportingReportId === message.content.report_id ? "Exporting…" : "Export PDF"}
          </button>
        </div>
      </div>
    );
  }

  if (isXrayUploadContent(message.content)) {
    return (
      <div className={`max-w-[320px] rounded-[24px] border p-4 ${bubbleClass}`}>
        <p className="text-xs uppercase tracking-[0.22em] text-white/45">Upload</p>
        <p className="mt-2 text-sm text-white">{message.content.filename}</p>
      </div>
    );
  }

  if (isTreatmentPlanContent(message.content)) {
    return <TreatmentPlanMessageCard content={message.content} bubbleClass={bubbleClass} />;
  }

  if (isXrayRecommendationsContent(message.content)) {
    const isArabic = message.content.language === "ar";
    return (
      <div
        className={`max-w-[720px] rounded-[28px] border p-5 ${bubbleClass}`}
        dir={isArabic ? "rtl" : "ltr"}
      >
        <div className="flex items-center gap-2">
          <Sparkles size={16} strokeWidth={1.8} className="text-violet-300" />
          <p className="text-[15px] font-bold text-white">
            {isArabic ? "توصيات بعد تحليل الأشعة" : "X-ray Recommendations"}
          </p>
        </div>

        <div className="mt-4 space-y-4">
          {message.content.sections.map((section, index) => (
            <section
              key={`${section.title}-${index}`}
              className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
            >
              <p className="text-sm font-semibold text-white">{section.title}</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-6 text-white/78">
                {section.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <p className="mt-4 text-xs leading-5 text-white/45">{message.content.disclaimer}</p>
      </div>
    );
  }

  return (
    <div className={`max-w-[640px] rounded-[24px] border px-5 py-4 ${bubbleClass}`}>
      <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">
        {"text" in message.content ? String(message.content.text ?? "") : ""}
      </p>
    </div>
  );
}

function TreatmentPlanMessageCard({
  content,
  bubbleClass,
}: {
  content: TreatmentPlanContent;
  bubbleClass: string;
}) {
  const [language, setLanguage] = useState<"en" | "ar">("en");
  const translated = content.translations?.ar;
  const active = language === "ar" && translated ? translated : content;
  const isArabic = language === "ar" && Boolean(translated);
  const aiReport = active.ai_report;
  const dailySchedule = active.daily_schedule || [];
  const sessionPlan = active.session_plan || [];
  const followUpNotes = active.follow_up_notes || active.follow_up_requirements || [];

  return (
    <div className={`max-w-[760px] rounded-[28px] border p-5 ${bubbleClass}`} dir={isArabic ? "rtl" : "ltr"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Stethoscope size={16} strokeWidth={1.8} className="text-emerald-400" />
          <p className="text-[15px] font-bold text-white">
            {isArabic ? "اقتراح خطة علاج بالذكاء الاصطناعي" : "AI Treatment Plan Suggestion"}
          </p>
        </div>
        {translated ? (
          <button
            type="button"
            onClick={() => setLanguage((current) => (current === "en" ? "ar" : "en"))}
            className="rounded-full border border-white/30 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
          >
            {isArabic ? "English" : "العربية"}
          </button>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs text-white/65">
        {active.estimated_sessions ? (
          <span className="rounded-full border border-white/15 px-3 py-1">
            {isArabic ? "الجلسات" : "Sessions"}: {active.estimated_sessions}
          </span>
        ) : null}
        {active.estimated_duration ? (
          <span className="rounded-full border border-white/15 px-3 py-1">
            {isArabic ? "المدة" : "Duration"}: {active.estimated_duration}
          </span>
        ) : null}
      </div>

      <p className="mt-4 text-xs uppercase tracking-wider text-white/50">
        {isArabic ? "الملاحظة الأساسية" : "Detected Issue"}
      </p>
      <p className="mt-1 text-sm text-white/90">{aiReport.detected_issue}</p>

      {sessionPlan.length > 0 ? (
        <>
          <p className="mt-4 text-xs uppercase tracking-wider text-white/50">
            {isArabic ? "الجلسات المقترحة" : "Suggested Sessions"}
          </p>
          <div className="mt-2 space-y-3">
            {sessionPlan.map((session) => (
              <div key={session.session_number} className="rounded-xl border border-white/10 bg-white/5 px-3 py-3">
                <p className="text-sm font-semibold text-white/85">
                  {isArabic ? "الجلسة" : "Session"} {session.session_number}: {session.title}
                </p>
                <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-5 text-white/75">
                  {session.steps.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      ) : aiReport.procedures.length > 0 ? (
        <>
          <p className="mt-4 text-xs uppercase tracking-wider text-white/50">
            {isArabic ? "الإجراءات" : "Procedures"}
          </p>
          <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-white/85">
            {aiReport.procedures.map((proc, i) => (
              <li key={i}>{proc}</li>
            ))}
          </ul>
        </>
      ) : null}

      {dailySchedule.length > 0 && (
        <>
          <p className="mt-4 text-xs uppercase tracking-wider text-white/50">
            {isArabic ? "الجدول" : "Schedule"}
          </p>
          <div className="mt-2 space-y-2">
            {dailySchedule.map((day, i) => (
              <div key={i} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                <p className="text-xs font-semibold text-white/70">{day.date}</p>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-white/75">
                  {day.tasks.map((task, j) => (
                    <li key={j}>{task}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}

      {followUpNotes.length > 0 ? (
        <>
          <p className="mt-4 text-xs uppercase tracking-wider text-white/50">
            {isArabic ? "ملاحظات المتابعة" : "Follow-up Notes"}
          </p>
          <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-white/85">
            {followUpNotes.map((note, index) => (
              <li key={index}>{note}</li>
            ))}
          </ul>
        </>
      ) : null}

      <p className="mt-4 text-[10px] leading-4 text-white/40">
        {active.disclaimer ||
          (isArabic
            ? "هذه الخطة إرشادية ويجب تأكيدها عند طبيب الأسنان."
            : "This AI-generated treatment plan is supportive information only. A qualified dentist must confirm the findings and treatment decisions.")}
      </p>
    </div>
  );
}

type ChatMode = "assistant" | "scheduling";

// Day-of-week ENUM matching MySQL `schedules.day_of_week`. Used to gate
// calendar cells AND to render readable labels in the doctor card.
const SCHEDULE_DOW_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const DOW_LABEL_EN: Record<string, string> = {
  sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed",
  thu: "Thu", fri: "Fri", sat: "Sat",
};

// The two structured markers the agent can emit. They drive the inline UI
// surfaces (doctor confirmation card, calendar + slot grid) while keeping
// the visible chat text short.
type DoctorCardContext = {
  doctorId: number;
  doctorName: string;
  specialty?: string;
  clinicName?: string;
  doctorRatingAverage?: number | null;
  doctorRatingCount?: number | null;
  clinicRatingAverage?: number | null;
  clinicRatingCount?: number | null;
  addressLabel?: string;
  distanceKm?: number | null;
  workingDays: string[]; // lowercase 3-letter codes, e.g. ["mon","wed","fri"]
  workingHours?: string; // "HH:MM-HH:MM" or "varies"
};

type ClinicCardContext = {
  clinicId: number;
  clinicName: string;
  clinicRatingAverage?: number | null;
  clinicRatingCount?: number | null;
  addressLabel?: string;
  distanceKm?: number | null;
  doctorsCount?: number | null;
};

type LocationRequestContext = {
  entity?: "doctor" | "clinic";
  message?: string;
};

type PatientLocation = {
  latitude: number;
  longitude: number;
};

type SchedulePickerContext = {
  doctorId: number;
  doctorName: string;
  workingDays: string[]; // same shape as above
};

type SchedulingMessage = {
  id: number;
  role: "user" | "assistant" | "system";
  text: string;
  card?: DoctorCardContext | null;
  cards?: DoctorCardContext[];
  clinicCards?: ClinicCardContext[];
  locationRequest?: LocationRequestContext | null;
  picker?: SchedulePickerContext | null;
};

type SchedulingTimeSlot = {
  id: number;
  dentist_id?: number | null;
  clinic_id?: number | null;
  clinic_name?: string | null;
  slot_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  status?: string | null;
  type?: string | null;
};

// Permissive key=value parser used by both marker types. Tolerates quoted
// values (single + double) and bare tokens. Unknown keys are kept so we
// can pass them through unchanged for forward compatibility.
function _parseMarkerAttrs(inner: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const kvRe = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;
  let m: RegExpExecArray | null;
  while ((m = kvRe.exec(inner)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return attrs;
}

function _parseWorkingDays(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => (SCHEDULE_DOW_CODES as readonly string[]).includes(s));
}

function _parseOptionalNumber(raw: string | undefined): number | null {
  if (typeof raw === "undefined" || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

// Strip both marker types out of the reply text in a single pass and
// return the parsed contexts. The agent is expected to emit at most one
// of each per turn; if multiple are present we keep the first occurrence.
function extractSchedulingMarkers(text: string): {
  text: string;
  card: DoctorCardContext | null;
  cards: DoctorCardContext[];
  clinicCards: ClinicCardContext[];
  locationRequest: LocationRequestContext | null;
  picker: SchedulePickerContext | null;
} {
  const cardRe = /\[\[\s*DOCTOR_CARD\s+([^\]]+?)\s*\]\]/gi;
  const clinicCardRe = /\[\[\s*CLINIC_CARD\s+([^\]]+?)\s*\]\]/gi;
  const locationRequestRe = /\[\[\s*LOCATION_REQUEST\s+([^\]]+?)\s*\]\]/i;
  const pickerRe = /\[\[\s*SCHEDULE_PICKER\s+([^\]]+?)\s*\]\]/i;

  const cards: DoctorCardContext[] = [];
  for (const cardMatch of text.matchAll(cardRe)) {
    const attrs = _parseMarkerAttrs(cardMatch[1]);
    const doctorId = Number(attrs.doctor_id);
    if (Number.isFinite(doctorId) && doctorId > 0) {
      cards.push({
        doctorId,
        doctorName: attrs.doctor_name || "",
        specialty: attrs.specialty || undefined,
        clinicName: attrs.clinic_name || undefined,
        doctorRatingAverage: _parseOptionalNumber(attrs.doctor_rating_average),
        doctorRatingCount: _parseOptionalNumber(attrs.doctor_rating_count),
        clinicRatingAverage: _parseOptionalNumber(attrs.clinic_rating_average),
        clinicRatingCount: _parseOptionalNumber(attrs.clinic_rating_count),
        addressLabel: attrs.address_label || undefined,
        distanceKm: _parseOptionalNumber(attrs.distance_km),
        workingDays: _parseWorkingDays(attrs.working_days),
        workingHours: attrs.working_hours || undefined,
      });
    }
  }

  const clinicCards: ClinicCardContext[] = [];
  for (const clinicMatch of text.matchAll(clinicCardRe)) {
    const attrs = _parseMarkerAttrs(clinicMatch[1]);
    const clinicId = Number(attrs.clinic_id);
    if (Number.isFinite(clinicId) && clinicId > 0) {
      clinicCards.push({
        clinicId,
        clinicName: attrs.clinic_name || "",
        clinicRatingAverage: _parseOptionalNumber(attrs.clinic_rating_average),
        clinicRatingCount: _parseOptionalNumber(attrs.clinic_rating_count),
        addressLabel: attrs.address_label || undefined,
        distanceKm: _parseOptionalNumber(attrs.distance_km),
        doctorsCount: _parseOptionalNumber(attrs.doctors_count),
      });
    }
  }

  let locationRequest: LocationRequestContext | null = null;
  const locationMatch = text.match(locationRequestRe);
  if (locationMatch) {
    const attrs = _parseMarkerAttrs(locationMatch[1]);
    locationRequest = {
      entity: attrs.entity === "clinic" ? "clinic" : "doctor",
      message: attrs.message || undefined,
    };
  }

  let picker: SchedulePickerContext | null = null;
  const pickerMatch = text.match(pickerRe);
  if (pickerMatch) {
    const attrs = _parseMarkerAttrs(pickerMatch[1]);
    const doctorId = Number(attrs.doctor_id);
    if (Number.isFinite(doctorId) && doctorId > 0) {
      picker = {
        doctorId,
        doctorName: attrs.doctor_name || "",
        workingDays: _parseWorkingDays(attrs.working_days),
      };
    }
  }

  const cleaned = text.replace(cardRe, "").replace(clinicCardRe, "").replace(locationRequestRe, "").replace(pickerRe, "").trim();
  return { text: cleaned, card: cards[0] || null, cards, clinicCards, locationRequest, picker };
}

// ─────────────────────────────────────────────────────────────────────────
// DoctorCard
// ─────────────────────────────────────────────────────────────────────────
// Rendered when the agent emits a [[DOCTOR_CARD ...]] marker. It shows the
// canonical doctor identity (name, specialty, clinic, working days/hours,
// avatar) and a single "Confirm Doctor" button that sends a synthetic
// confirmation message back to the agent so the SCHEDULE_PICKER step can
// open. The card refuses to render when the marker is missing the
// doctor_id so an invalid marker silently degrades to plain text.

function DoctorCard({
  card,
  onConfirm,
}: {
  card: DoctorCardContext;
  onConfirm: (text: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const avatarUrl = toApiUrl(`/profile/picture/${card.doctorId}`);
  const initials = (card.doctorName || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("") || "?";

  const dayList = card.workingDays
    .slice()
    .sort(
      (a, b) =>
        SCHEDULE_DOW_CODES.indexOf(a as (typeof SCHEDULE_DOW_CODES)[number]) -
        SCHEDULE_DOW_CODES.indexOf(b as (typeof SCHEDULE_DOW_CODES)[number]),
    )
    .map((d) => DOW_LABEL_EN[d] || d)
    .join(", ");
  const doctorRatingCount = Number(card.doctorRatingCount || 0);
  const clinicRatingCount = Number(card.clinicRatingCount || 0);
  const doctorRatingText =
    card.doctorRatingAverage != null && doctorRatingCount > 0
      ? `${card.doctorRatingAverage.toFixed(1)} / 5 (${doctorRatingCount} review${doctorRatingCount === 1 ? "" : "s"})`
      : "No ratings yet";
  const clinicRatingText =
    card.clinicRatingAverage != null && clinicRatingCount > 0
      ? `${card.clinicRatingAverage.toFixed(1)} / 5 (${clinicRatingCount} review${clinicRatingCount === 1 ? "" : "s"})`
      : "No ratings yet";
  const distanceText = card.distanceKm != null ? `${card.distanceKm.toFixed(1)} km away` : "Distance unavailable";

  return (
    <div className="w-full max-w-[640px] rounded-[24px] border border-white/25 bg-white/5 p-5">
      <div className="flex items-start gap-4">
        {imgFailed ? (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 text-[16px] font-bold text-white/90">
            {initials}
          </div>
        ) : (
          <img
            src={avatarUrl}
            alt={card.doctorName}
            onError={() => setImgFailed(true)}
            className="h-14 w-14 shrink-0 rounded-full bg-white/10 object-cover"
          />
        )}
        <div className="flex-1">
          <p className="text-[15px] font-semibold text-white/95">
            Dr. {card.doctorName || `#${card.doctorId}`}
          </p>
          {card.specialty ? (
            <p className="mt-0.5 text-[12px] text-white/70">{card.specialty}</p>
          ) : null}
          {card.clinicName ? (
            <p className="mt-1 text-[11px] text-white/55">{card.clinicName}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid gap-2 text-[11px] text-white/65 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/12 bg-black/15 px-3 py-2">
          <p className="text-white/45">Doctor rating</p>
          <p className="mt-1 font-semibold text-white/88">★ {doctorRatingText}</p>
        </div>
        <div className="rounded-2xl border border-white/12 bg-black/15 px-3 py-2">
          <p className="text-white/45">Clinic rating</p>
          <p className="mt-1 font-semibold text-white/88">★ {clinicRatingText}</p>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-white/12 bg-black/15 px-3 py-2 text-[11px] text-white/65">
        <p className="text-white/45">Location</p>
        <p className="mt-1 text-white/85">{card.addressLabel || "Location not listed"}</p>
        <p className="mt-1 text-white/70">{distanceText}</p>
      </div>

      {(dayList || card.workingHours) ? (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-white/65">
          {dayList ? (
            <>
              <dt className="text-white/45">Working days</dt>
              <dd className="text-right text-white/85">{dayList}</dd>
            </>
          ) : null}
          {card.workingHours ? (
            <>
              <dt className="text-white/45">Working hours</dt>
              <dd className="text-right tabular-nums text-white/85">
                {card.workingHours}
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={confirmed}
          onClick={() => {
            setConfirmed(true);
            // Echo a deterministic phrase the agent prompt is trained to
            // recognize as "doctor confirmed", so the next reply emits the
            // SCHEDULE_PICKER marker. The phrase is intentionally bilingual
            // so the model picks up the cue regardless of UI language.
            const phrase = `Confirmed Dr. ${card.doctorName} (id=${card.doctorId}) — أكدت الدكتور ${card.doctorName}.`;
            onConfirm(phrase);
          }}
          className="rounded-full border border-white/40 bg-white px-5 py-2 text-[13px] font-semibold text-black transition hover:bg-white/85 disabled:opacity-45"
        >
          {confirmed ? "Confirming…" : "Confirm Doctor"}
        </button>
      </div>
    </div>
  );
}

function ClinicCard({ card }: { card: ClinicCardContext }) {
  const ratingCount = Number(card.clinicRatingCount || 0);
  const ratingText =
    card.clinicRatingAverage != null && ratingCount > 0
      ? `${card.clinicRatingAverage.toFixed(1)} / 5 (${ratingCount} review${ratingCount === 1 ? "" : "s"})`
      : "No ratings yet";
  const distanceText = card.distanceKm != null ? `${card.distanceKm.toFixed(1)} km away` : "Distance unavailable";

  return (
    <div className="w-full max-w-[640px] rounded-[24px] border border-white/25 bg-white/5 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[15px] font-semibold text-white/95">{card.clinicName || `Clinic #${card.clinicId}`}</p>
          <p className="mt-1 text-[11px] text-white/60">{card.addressLabel || "Location not listed"}</p>
        </div>
        <p className="shrink-0 rounded-full border border-white/15 bg-black/20 px-3 py-1 text-[11px] text-white/75">
          {distanceText}
        </p>
      </div>
      <div className="mt-4 grid gap-2 text-[11px] text-white/65 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/12 bg-black/15 px-3 py-2">
          <p className="text-white/45">Clinic rating</p>
          <p className="mt-1 font-semibold text-white/88">★ {ratingText}</p>
        </div>
        <div className="rounded-2xl border border-white/12 bg-black/15 px-3 py-2">
          <p className="text-white/45">Available doctors</p>
          <p className="mt-1 font-semibold text-white/88">
            {card.doctorsCount != null ? card.doctorsCount : "Unavailable"}
          </p>
        </div>
      </div>
    </div>
  );
}

function LocationRequestCard({
  request,
  onUseCurrentLocation,
  onManualSubmit,
  locating,
  manualError,
}: {
  request: LocationRequestContext;
  onUseCurrentLocation: () => void;
  onManualSubmit: (location: PatientLocation) => void;
  locating: boolean;
  manualError?: string;
}) {
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [localError, setLocalError] = useState("");
  const submitManual = () => {
    const latitude = Number(manualLat);
    const longitude = Number(manualLng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setLocalError("Enter valid latitude and longitude values.");
      return;
    }
    setLocalError("");
    onManualSubmit({ latitude, longitude });
  };
  const submitAddress = () => {
    const address = manualAddress.trim();
    const googleRuntime = (window as unknown as { google?: { maps?: { Geocoder?: new () => { geocode: Function } } } }).google;
    if (!address) {
      setLocalError("Enter an address or use coordinates.");
      return;
    }
    if (!googleRuntime?.maps?.Geocoder) {
      setLocalError("Address lookup requires Google Maps geocoding. Enter latitude and longitude manually.");
      return;
    }
    const geocoder = new googleRuntime.maps.Geocoder();
    geocoder.geocode({ address }, (results: unknown, status: string) => {
      const first = Array.isArray(results) ? results[0] : null;
      const location = first?.geometry?.location;
      if (status !== "OK" || !location) {
        setLocalError("Address was not found. Enter latitude and longitude manually.");
        return;
      }
      onManualSubmit({ latitude: location.lat(), longitude: location.lng() });
    });
  };

  return (
    <div className="w-full max-w-[640px] rounded-[24px] border border-emerald-200/30 bg-emerald-500/10 p-5">
      <p className="text-sm font-semibold text-white/95">
        {request.message || "To find nearby options, please share your location or enter it manually."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onUseCurrentLocation}
          disabled={locating}
          className="rounded-full bg-white px-4 py-2 text-[12px] font-bold text-black transition hover:bg-white/85 disabled:cursor-wait disabled:opacity-60"
        >
          {locating ? "Requesting..." : "Use my current location"}
        </button>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input
          value={manualLat}
          onChange={(event) => setManualLat(event.target.value)}
          placeholder="Latitude"
          className="rounded-xl border border-white/25 bg-black/20 px-3 py-2 text-[12px] text-white outline-none placeholder:text-white/40"
        />
        <input
          value={manualLng}
          onChange={(event) => setManualLng(event.target.value)}
          placeholder="Longitude"
          className="rounded-xl border border-white/25 bg-black/20 px-3 py-2 text-[12px] text-white outline-none placeholder:text-white/40"
        />
        <button
          type="button"
          onClick={submitManual}
          className="rounded-xl border border-white/35 px-4 py-2 text-[12px] font-bold text-white transition hover:bg-white/10"
        >
          Use coordinates
        </button>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
        <input
          value={manualAddress}
          onChange={(event) => setManualAddress(event.target.value)}
          placeholder="Address, if Google Maps is available"
          className="rounded-xl border border-white/25 bg-black/20 px-3 py-2 text-[12px] text-white outline-none placeholder:text-white/40"
        />
        <button
          type="button"
          onClick={submitAddress}
          className="rounded-xl border border-white/35 px-4 py-2 text-[12px] font-bold text-white transition hover:bg-white/10"
        >
          Use address
        </button>
      </div>
      <p className="mt-2 text-[11px] text-white/55">
        Location is used only for this scheduling interaction and is not stored.
      </p>
      {manualError || localError ? <p className="mt-2 text-[11px] text-rose-100">{manualError || localError}</p> : null}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// CalendarPicker
// ─────────────────────────────────────────────────────────────────────────
// Self-contained month-grid date picker. Disables past dates and (when a
// non-empty `workingDayCodes` set is provided) dates the doctor doesn't
// work on, based on the same 3-letter ENUM the backend stores. Empty
// workingDayCodes means "no constraint" — every future date is selectable.

function CalendarPicker({
  value,
  onChange,
  workingDayCodes,
  minDate,
}: {
  value: string | null;
  onChange: (iso: string) => void;
  workingDayCodes: Set<string>;
  minDate: string;
}) {
  const initialMonth = useMemo(() => {
    const ref = value ? new Date(value) : new Date(minDate);
    return new Date(ref.getFullYear(), ref.getMonth(), 1);
  }, [value, minDate]);

  const [viewMonth, setViewMonth] = useState<Date>(initialMonth);

  const minDateObj = useMemo(() => {
    const d = new Date(minDate);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [minDate]);

  // Build a fixed 6×7 grid starting from the Sunday on or before the 1st
  // of the displayed month. Keeps each row vertically aligned regardless
  // of how the month wraps.
  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
    const startOffset = firstOfMonth.getDay(); // 0 (Sun) .. 6 (Sat)
    const gridStart = new Date(firstOfMonth);
    gridStart.setDate(1 - startOffset);

    const result: Array<{
      iso: string;
      day: number;
      inMonth: boolean;
      disabled: boolean;
      selected: boolean;
      isToday: boolean;
    }> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const inMonth = d.getMonth() === viewMonth.getMonth();
      const dayCode = SCHEDULE_DOW_CODES[d.getDay()];
      const isPast = d < minDateObj;
      const isWorking = workingDayCodes.size === 0 || workingDayCodes.has(dayCode);
      const disabled = isPast || !isWorking || !inMonth;
      result.push({
        iso,
        day: d.getDate(),
        inMonth,
        disabled,
        selected: iso === value,
        isToday: d.getTime() === today.getTime(),
      });
    }
    return result;
  }, [viewMonth, value, workingDayCodes, minDateObj]);

  const monthLabel = viewMonth.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="rounded-[16px] border border-white/20 bg-white/[0.03] p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() =>
            setViewMonth(
              new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1),
            )
          }
          className="rounded-md px-2 py-1 text-[13px] text-white/75 hover:bg-white/10"
        >
          ‹
        </button>
        <p className="text-[13px] font-semibold text-white/90">{monthLabel}</p>
        <button
          type="button"
          aria-label="Next month"
          onClick={() =>
            setViewMonth(
              new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1),
            )
          }
          className="rounded-md px-2 py-1 text-[13px] text-white/75 hover:bg-white/10"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wide text-white/45">
        {SCHEDULE_DOW_CODES.map((d) => (
          <div key={d}>{DOW_LABEL_EN[d]}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          const base =
            "h-9 rounded-[8px] text-[12px] tabular-nums transition focus:outline-none focus:ring-1 focus:ring-white/40";
          let cls = base;
          if (!cell.inMonth) {
            cls += " text-white/15";
          } else if (cell.selected) {
            cls += " bg-white text-black font-semibold";
          } else if (cell.disabled) {
            cls += " cursor-not-allowed text-white/25 line-through";
          } else {
            cls += " bg-white/5 text-white/85 hover:bg-white/15";
            if (cell.isToday) cls += " ring-1 ring-emerald-300/60";
          }
          return (
            <button
              key={idx}
              type="button"
              disabled={cell.disabled}
              aria-label={cell.iso}
              onClick={() => !cell.disabled && onChange(cell.iso)}
              className={cls}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// SchedulePickerCard
// ─────────────────────────────────────────────────────────────────────────
// Renders the inline calendar + slot grid + Save button. Uses ONLY real
// availability from `/api/slots`. Sends `dentist_id` along with `slot_id`
// on book so the backend can defend against tampered slot ids.

function SchedulePickerCard({
  token,
  picker,
  onBooked,
}: {
  token: string;
  picker: SchedulePickerContext;
  onBooked: (summary: string) => void;
}) {
  const todayIso = useMemo(() => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }, []);
  const workingDayCodes = useMemo(
    () => new Set(picker.workingDays),
    [picker.workingDays],
  );

  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<SchedulingTimeSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!date) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    setSelectedSlotId(null);

    apiRequest<ApiEnvelope<SchedulingTimeSlot[]>>(
      `/slots?dentist_id=${encodeURIComponent(String(picker.doctorId))}&date=${encodeURIComponent(date)}`,
      { token },
    )
      .then((resp) => {
        if (cancelled) return;
        const sorted = [...resp.data].sort((a, b) =>
          String(a.start_time || "").localeCompare(String(b.start_time || "")),
        );
        setSlots(sorted);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load slots.");
        setSlots([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [date, picker.doctorId, token]);

  const isAvailable = (slot: SchedulingTimeSlot) =>
    (slot.status || "").toLowerCase() === "available" &&
    (slot.type || "appointment").toLowerCase() === "appointment";

  async function confirmBooking() {
    if (!selectedSlotId || booking || !date) return;
    setBooking(true);
    setBookError("");
    try {
      await apiRequest<ApiEnvelope<{ id: number }>>("/ai/scheduling-book", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        // dentist_id is sent so the backend can reject a tampered slot_id
        // that belongs to a different doctor. See appointment-booking
        // service's preflight check.
        body: JSON.stringify({
          slot_id: selectedSlotId,
          dentist_id: picker.doctorId,
        }),
      });
      const slot = slots.find((s) => s.id === selectedSlotId);
      const startTime = (slot?.start_time || "").slice(0, 5);
      const summary = `تم حجز موعدك عند الدكتور ${picker.doctorName} بتاريخ ${date} الساعة ${startTime}.`;
      setDone(true);
      onBooked(summary);
    } catch (err) {
      setBookError(err instanceof Error ? err.message : "Failed to book the slot.");
    } finally {
      setBooking(false);
    }
  }

  if (done) return null;

  return (
    <div className="w-full max-w-[640px] rounded-[24px] border border-white/25 bg-white/5 p-5">
      <p className="text-[13px] font-semibold text-white/85">
        Schedule with Dr. {picker.doctorName || `#${picker.doctorId}`}
      </p>
      <p className="mt-1 text-[11px] text-white/55">
        Pick a date below, then choose an available (green) slot. Red slots
        are already booked or blocked.
      </p>

      <div className="mt-4">
        <CalendarPicker
          value={date}
          onChange={setDate}
          workingDayCodes={workingDayCodes}
          minDate={todayIso}
        />
      </div>

      <div className="mt-4 min-h-[48px]">
        {!date ? (
          <p className="text-[12px] text-white/55">
            Pick a date to see available slots.
          </p>
        ) : loading ? (
          <p className="text-[12px] text-white/55">Loading slots…</p>
        ) : loadError ? (
          <p className="text-[12px] text-rose-300">{loadError}</p>
        ) : slots.length === 0 ? (
          <p className="text-[12px] text-white/55">
            No slots configured for this date.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((slot) => {
              const available = isAvailable(slot);
              const selected = slot.id === selectedSlotId;
              const cls = available
                ? selected
                  ? "border-emerald-300 bg-emerald-500 text-white"
                  : "border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"
                : "cursor-not-allowed border-rose-400/40 bg-rose-500/15 text-rose-200/80";
              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={!available}
                  onClick={() => available && setSelectedSlotId(slot.id)}
                  title={
                    available
                      ? "Available"
                      : `Unavailable (${slot.status || slot.type || "blocked"})`
                  }
                  className={`rounded-[10px] border px-2 py-2 text-center text-[12px] tabular-nums transition ${cls}`}
                >
                  {(slot.start_time || "").slice(0, 5) || "--:--"}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {bookError ? (
        <p className="mt-3 text-[12px] text-rose-300">{bookError}</p>
      ) : null}

      <div className="mt-4 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={confirmBooking}
          disabled={!selectedSlotId || booking}
          className="rounded-full border border-white/40 bg-white px-5 py-2 text-[13px] font-semibold text-black transition hover:bg-white/85 disabled:opacity-45"
        >
          {booking ? "Booking…" : "Save / Confirm"}
        </button>
      </div>
    </div>
  );
}

export function ChatAssistantPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [clearNotice, setClearNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [archivingChatId, setArchivingChatId] = useState<number | null>(null);
  const [pinningChatId, setPinningChatId] = useState<number | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [generatingRecommendationsReportId, setGeneratingRecommendationsReportId] = useState<number | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [chatMode, setChatMode] = useState<ChatMode>("assistant");
  const [schedulingMessages, setSchedulingMessages] = useState<SchedulingMessage[]>([]);
  const [schedulingInput, setSchedulingInput] = useState("");
  const [schedulingLocation, setSchedulingLocation] = useState<PatientLocation | null>(null);
  const [locationPermissionState, setLocationPermissionState] = useState<"granted" | "denied" | "manual" | "unknown">("unknown");
  const [pendingLocationQuery, setPendingLocationQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [viewerReport, setViewerReport] =
    useState<AnalysisReportContent | null>(null);
  const [pdfExportingReportId, setPdfExportingReportId] = useState<number | null>(null);
  const [requestingReviewXrayId, setRequestingReviewXrayId] = useState<number | null>(null);
  const [reviewStatusByXrayId, setReviewStatusByXrayId] = useState<Record<number, ReviewRequestStatus>>({});
  const [reviewRequestDialog, setReviewRequestDialog] = useState<{
    report: AnalysisReportContent;
    options: ClinicChatOption[];
    selectedDentistId: number | null;
  } | null>(null);
  const [submittingReviewRequest, setSubmittingReviewRequest] = useState(false);

  async function loadReviewRequestStatuses(messagesToInspect: ChatMessage[]) {
    if (!token) {
      return;
    }

    const xrayIds = Array.from(
      new Set(
        messagesToInspect
          .map((message) =>
            isAnalysisReportContent(message.content) && message.content.xray_id
              ? message.content.xray_id
              : null,
          )
          .filter((xrayId): xrayId is number => typeof xrayId === "number"),
      ),
    );

    if (xrayIds.length === 0) {
      setReviewStatusByXrayId({});
      return;
    }

    const entries = await Promise.all(
      xrayIds.map(async (xrayId) => {
        const response = await apiRequest<ApiEnvelope<ReviewRequestStatus>>(
          `/patients/me/xrays/${xrayId}/review-request`,
          { token },
        );
        return [xrayId, response.data] as const;
      }),
    );

    setReviewStatusByXrayId(Object.fromEntries(entries) as Record<number, ReviewRequestStatus>);
  }

  async function refreshChats(nextActiveChatId?: number | null) {
    if (!token) {
      return;
    }

    const response = await apiRequest<ApiEnvelope<Chat[]>>("/chats", { token });
    setChats(response.data);

    if (typeof nextActiveChatId === "number") {
      const matchingChat = response.data.find((chat) => chat.id === nextActiveChatId);
      if (matchingChat) {
        setActiveChatId(matchingChat.id);
      }
    }
  }

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
    }
  }, [navigate, token]);

  useEffect(() => {
    if (!token) {
      return;
    }

    async function bootstrap() {
      try {
        const [profileResponse, chatsResponse] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
        ]);

        setProfile(profileResponse.data);
        if (chatsResponse.data.length > 0) {
          setChats(chatsResponse.data);
          setActiveChatId(chatsResponse.data[0].id);
          return;
        }

        const createdChat = await apiRequest<ApiEnvelope<Chat>>("/chats", {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "New chat" }),
        });

        setChats([createdChat.data]);
        setActiveChatId(createdChat.data.id);
      } catch (requestError) {
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : "Failed to load your workspace.",
        );
      }
    }

    void bootstrap();
  }, [navigate, token]);

  useEffect(() => {
    if (!token || !activeChatId) {
      return;
    }

    async function loadMessages() {
      try {
        const response = await apiRequest<ApiEnvelope<ChatMessage[]>>(
          `/chats/${activeChatId}/messages`,
          { token },
        );
        setMessages(response.data);
        await loadReviewRequestStatuses(response.data);
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Failed to load messages.",
        );
      }
    }

    void loadMessages();
  }, [activeChatId, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  async function createNewChat() {
    if (!token) {
      return null;
    }

    try {
      const response = await apiRequest<ApiEnvelope<Chat>>("/chats", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New chat" }),
      });

      await refreshChats(response.data.id);
      setActiveChatId(response.data.id);
      setMessages([]);
      setReviewStatusByXrayId({});
      setInput("");
      setSelectedFile(null);
      return response.data;
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to create a chat.",
      );
      return null;
    }
  }

  async function archiveChat(chatId: number, shouldConfirm = false) {
    if (!token || archivingChatId) {
      return false;
    }

    if (shouldConfirm) {
      const chat = chats.find((item) => item.id === chatId);
      const confirmed = window.confirm(
        `Delete this AI chat?\n\n${chat?.title || "This chat"} will be archived and removed from your active chat list. Messages are not permanently deleted.`,
      );
      if (!confirmed) {
        return false;
      }
    }

    setArchivingChatId(chatId);
    setError("");
    setClearNotice("");

    try {
      await apiRequest<ApiEnvelope<Chat>>(`/chats/${chatId}/archive`, {
        method: "PATCH",
        token,
      });

      const response = await apiRequest<ApiEnvelope<Chat[]>>("/chats", { token });
      setChats(response.data);

      if (activeChatId === chatId) {
        const nextChat = response.data[0];

        if (nextChat) {
          setActiveChatId(nextChat.id);
        } else {
          setActiveChatId(null);
          setMessages([]);
          setReviewStatusByXrayId({});
          await createNewChat();
        }
      }

      return true;
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to archive chat.",
      );
      return false;
    } finally {
      setArchivingChatId(null);
    }
  }

  async function setChatPinned(chat: Chat, isPinned: boolean) {
    if (!token || pinningChatId) {
      return;
    }

    setPinningChatId(chat.id);
    setError("");
    setClearNotice("");

    try {
      await apiRequest<ApiEnvelope<Chat>>(`/chats/${chat.id}/pin`, {
        method: "PATCH",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_pinned: isPinned }),
      });

      const response = await apiRequest<ApiEnvelope<Chat[]>>("/chats", { token });
      setChats(response.data);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to update chat pin state.",
      );
    } finally {
      setPinningChatId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token || !activeChatId || sending || (!input.trim() && !selectedFile)) {
      return;
    }

    setSending(true);
    setError("");

    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append("image", selectedFile);

        const analyzeResponse = await apiRequest<
          ApiEnvelope<{
            upload_message: ChatMessage;
            report_message: ChatMessage;
            export_message: ChatMessage;
          }>
        >(`/chats/${activeChatId}/analyze-xray`, {
          method: "POST",
          token,
          body: formData,
        });

        setMessages((current) => [
          ...current,
          analyzeResponse.data.upload_message,
          analyzeResponse.data.report_message,
          analyzeResponse.data.export_message,
        ]);
        if (
          isAnalysisReportContent(analyzeResponse.data.report_message.content) &&
          analyzeResponse.data.report_message.content.xray_id
        ) {
          setReviewStatusByXrayId((current) => ({
            ...current,
            [analyzeResponse.data.report_message.content.xray_id as number]: {
              review_id: null,
              xray_id: analyzeResponse.data.report_message.content.xray_id as number,
              status: "not_requested",
              notes: null,
              dentist_name: null,
            },
          }));
        }
      }

      if (input.trim()) {
        let streamed = false;
        try {
          const streamRes = await fetch(toApiUrl("/ai/chat-stream"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              question: input.trim(),
              // Tell the backend which chat session this is so it can attach
              // the latest X-ray analysis context (detections + report) from
              // the DB. Without chat_id the streaming RAG path had no access
              // to stored AI results and replied "no results found".
              chat_id: activeChatId,
              chat_history: messages
                .filter((m) => m.sender_type === "user" || m.sender_type === "assistant")
                .slice(-16)
                .map((m) => ({
                  role: m.sender_type === "user" ? "user" : "assistant",
                  content: typeof m.content === "string" ? m.content : (m.content as { type: string; text?: string }).text || "",
                })),
            }),
          });

          if (streamRes.ok && streamRes.headers.get("content-type")?.includes("text/event-stream")) {
            streamed = true;
            setMessages((current) => [
              ...current,
              { id: Date.now(), sender_type: "user", content: { type: "text", text: input.trim() } },
            ]);
            setStreamingText("");

            const reader = streamRes.body!.getReader();
            const decoder = new TextDecoder();
            let fullText = "";
            let buffer = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });

              const lines = buffer.split("\n");
              buffer = lines.pop() || "";

              for (const line of lines) {
                if (line.startsWith("data: ")) {
                  const data = line.slice(6);
                  if (data === "[DONE]") continue;
                  fullText += data.replace(/\\n/g, "\n");
                  setStreamingText(fullText);
                }
              }
            }

            setStreamingText("");
            setMessages((current) => [
              ...current,
              { id: Date.now() + 1, sender_type: "assistant", content: { type: "text", text: fullText } },
            ]);
          }
        } catch {
          // Streaming failed — fall through to non-streaming path
        }

        if (!streamed) {
          const assistantResponse = await apiRequest<
            ApiEnvelope<{
              user_message: ChatMessage;
              assistant_message: ChatMessage;
            }>
          >(`/chats/${activeChatId}/assistant-message`, {
            method: "POST",
            token,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: input.trim() }),
          });

          setMessages((current) => [
            ...current,
            assistantResponse.data.user_message,
            assistantResponse.data.assistant_message,
          ]);
        }
      }

      await refreshChats(activeChatId);

      setInput("");
      setSelectedFile(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to send message.",
      );
    } finally {
      setSending(false);
    }
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  async function clearCurrentAssistantChat() {
    if (!activeChatId || archivingChatId) {
      return;
    }

    const confirmed = window.confirm(
      "Clear this AI chat?\n\nThis will archive the current persisted AI chat and open a fresh chat. Messages are not permanently deleted.",
    );

    if (!confirmed) {
      return;
    }

    setInput("");
    setSelectedFile(null);
    setStreamingText("");
    const archived = await archiveChat(activeChatId);
    if (archived) {
      setClearNotice("Current AI chat was archived and a fresh chat was opened.");
    }
  }

  function clearSchedulingMessages() {
    if (schedulingMessages.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      "Clear scheduling messages?\n\nThis scheduling conversation is local to this screen. Clearing it will remove the visible scheduling messages from this session only.",
    );

    if (!confirmed) {
      return;
    }

    setSchedulingMessages([]);
    setSchedulingInput("");
    setError("");
    setClearNotice("Scheduling messages were cleared from this session.");
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.target.files?.[0] || null);
  }

  async function handleExportPdf(reportId: number) {
    if (!token || pdfExportingReportId !== null) return;
    setPdfExportingReportId(reportId);
    setError("");
    try {
      await downloadAuthedPdf({
        url: `/reports/${reportId}/pdf`,
        token,
        filename: `odontox-report-${reportId}.pdf`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF export failed");
    } finally {
      setPdfExportingReportId(null);
    }
  }

  async function handleGenerateTreatmentPlan(aiRunId: number) {
    if (!token || generatingPlan) {
      return;
    }

    setGeneratingPlan(true);
    setError("");

    try {
      const response = await apiRequest<ApiEnvelope<TreatmentPlanData>>(
        "/ai/treatment-plan",
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ai_run_id: aiRunId }),
        },
      );

      const planMessage: ChatMessage = {
        id: Date.now(),
        sender_type: "assistant",
        content: {
          type: "treatment_plan",
          ...response.data,
        },
      };

      setMessages((current) => [...current, planMessage]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to generate treatment plan.",
      );
    } finally {
      setGeneratingPlan(false);
    }
  }

  function detectRecommendationLanguage(report: AnalysisReportContent): "en" | "ar" {
    const recentUserText = [...messages]
      .reverse()
      .find((message) => message.sender_type === "user" && isTextContent(message.content));
    const sourceText =
      recentUserText && isTextContent(recentUserText.content)
        ? recentUserText.content.text
        : `${report.summary || ""} ${navigator.language || ""}`;
    const arabicChars = (sourceText.match(/[\u0600-\u06FF]/g) || []).length;
    return arabicChars > 0 || navigator.language.toLowerCase().startsWith("ar") ? "ar" : "en";
  }

  async function handleGenerateRecommendations(report: AnalysisReportContent) {
    if (!token || !activeChatId || generatingRecommendationsReportId !== null) {
      return;
    }

    const existing = messages.find(
      (message) =>
        isXrayRecommendationsContent(message.content) &&
        Number(message.content.report_id) === Number(report.report_id),
    );

    if (existing) {
      setClearNotice("Recommendations are already saved in this chat.");
      return;
    }

    setGeneratingRecommendationsReportId(report.report_id);
    setError("");
    setClearNotice("");

    try {
      const response = await apiRequest<ApiEnvelope<ChatMessage>>(
        `/chats/${activeChatId}/xray-recommendations`,
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            report_id: report.report_id,
            language: detectRecommendationLanguage(report),
          }),
        },
      );

      setMessages((current) => {
        const alreadyPresent = current.some(
          (message) => Number(message.id) === Number(response.data.id),
        );
        const sameReportRecommendation = current.some(
          (message) =>
            isXrayRecommendationsContent(message.content) &&
            Number(message.content.report_id) === Number(report.report_id),
        );
        return alreadyPresent || sameReportRecommendation ? current : [...current, response.data];
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to generate recommendations.",
      );
    } finally {
      setGeneratingRecommendationsReportId(null);
    }
  }

  async function handleRequestDoctorReview(report: AnalysisReportContent) {
    if (!token || !report.xray_id || requestingReviewXrayId !== null) {
      return;
    }

    setRequestingReviewXrayId(report.xray_id);
    setError("");
    setClearNotice("");

    try {
      const optionsResponse = await apiRequest<ApiEnvelope<ClinicChatOption[]>>(
        "/patients/me/clinic-chat-options",
        { token },
      );
      const options = (optionsResponse.data || []).filter((option) => option.dentist_id);

      if (options.length === 0) {
        setError("No eligible doctor found. Book an appointment before requesting doctor review.");
        return;
      }

      setReviewRequestDialog({
        report,
        options,
        selectedDentistId: options[0].dentist_id || null,
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to request doctor review.",
      );
    } finally {
      setRequestingReviewXrayId(null);
    }
  }

  async function submitDoctorReviewRequest() {
    if (!token || !reviewRequestDialog || submittingReviewRequest) {
      return;
    }

    const { report, options, selectedDentistId } = reviewRequestDialog;
    const selected = options.find((option) => option.dentist_id === selectedDentistId);
    if (!report.xray_id || !selected?.dentist_id) {
      setError("Choose a doctor before sending the review request.");
      return;
    }

    setSubmittingReviewRequest(true);
    setRequestingReviewXrayId(report.xray_id);
    setError("");
    setClearNotice("");

    try {
      const response = await apiRequest<ApiEnvelope<{ state: string }>>(
        `/patients/me/xrays/${report.xray_id}/review-requests`,
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dentist_id: selected.dentist_id,
            note: "Patient requested doctor review from the AI Assistant.",
          }),
        },
      );

      setClearNotice(
        response.data.state === "already_requested"
          ? "Doctor review was already requested for this X-ray."
          : "Doctor review request sent.",
      );
      setReviewStatusByXrayId((current) => ({
        ...current,
        [report.xray_id as number]: {
          review_id: null,
          xray_id: report.xray_id as number,
          status: "pending",
          notes: null,
          dentist_name: selected.dentist_name || null,
        },
      }));
      setReviewRequestDialog(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to request doctor review.",
      );
    } finally {
      setSubmittingReviewRequest(false);
      setRequestingReviewXrayId(null);
    }
  }

  async function sendSchedulingMessage(rawText: string, locationOverride?: PatientLocation | null, permissionOverride?: "granted" | "denied" | "manual" | "unknown") {
    if (!token || sending || !rawText.trim()) {
      return;
    }

    const userText = rawText.trim();
    setSending(true);
    setError("");

    const userMsg: SchedulingMessage = { id: Date.now(), role: "user", text: userText };
    setSchedulingMessages((current) => [...current, userMsg]);

    try {
      const response = await apiRequest<ApiEnvelope<{ reply: string }>>(
        "/ai/scheduling-chat",
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: userText,
            patient_location: locationOverride ?? schedulingLocation ?? undefined,
            location_permission_state: permissionOverride || locationPermissionState,
          }),
        },
      );

      const { text: cleanedText, card, cards, clinicCards, locationRequest, picker } = extractSchedulingMarkers(response.data.reply);
      if (locationRequest) {
        setPendingLocationQuery(userText);
      }
      const assistantMsg: SchedulingMessage = {
        id: Date.now() + 1,
        role: "assistant",
        text: cleanedText || response.data.reply,
        card,
        cards,
        clinicCards,
        locationRequest,
        picker,
      };
      setSchedulingMessages((current) => [...current, assistantMsg]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to get scheduling response.",
      );
    } finally {
      setSending(false);
    }
  }

  async function handleSchedulingSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!schedulingInput.trim()) {
      return;
    }
    const userText = schedulingInput.trim();
    setSchedulingInput("");
    await sendSchedulingMessage(userText);
  }

  async function submitLocationForPendingQuery(location: PatientLocation, permissionState: "granted" | "manual") {
    setSchedulingLocation(location);
    setLocationPermissionState(permissionState);
    setLocationError("");
    const query = pendingLocationQuery || schedulingInput.trim();
    if (query) {
      await sendSchedulingMessage(query, location, permissionState);
    }
  }

  function requestBrowserLocation() {
    if (!navigator.geolocation) {
      setLocationPermissionState("denied");
      setLocationError("Browser location is unavailable. Enter latitude and longitude manually.");
      return;
    }

    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        void submitLocationForPendingQuery(
          {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
          "granted",
        );
      },
      () => {
        setLocating(false);
        setLocationPermissionState("denied");
        setLocationError("Location permission was denied. Enter latitude and longitude manually.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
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
            <SidebarLink to="/appointments" icon={<CalendarCheck2 size={15} strokeWidth={1.7} />}>
              View Appointments
            </SidebarLink>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <SidebarAction icon={<PlusSquare size={15} strokeWidth={1.7} />} onClick={createNewChat}>
              New chat
            </SidebarAction>
            <SidebarLink to="/treatment-plan" icon={<ClipboardList size={15} strokeWidth={1.7} />}>
              Treatment Plan
            </SidebarLink>
            <SidebarAction
              icon={<Calendar size={15} strokeWidth={1.7} />}
              onClick={() => setChatMode(chatMode === "scheduling" ? "assistant" : "scheduling")}
            >
              {chatMode === "scheduling" ? "Back to Chat" : "Scheduling"}
            </SidebarAction>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <p className="px-6 py-2 text-[11px] text-white/85">Your chats</p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4 pr-1">
              {chats.map((chat) => (
                <div
                  key={chat.id}
                  className={`group flex items-center gap-1 rounded-md transition ${
                    activeChatId === chat.id
                      ? "bg-white/15 text-white"
                      : "text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveChatId(chat.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-[12px]"
                  >
                    <MessageSquare size={13} strokeWidth={1.8} />
                    <span className="truncate">
                      {chat.is_pinned ? "Pinned · " : ""}
                      {chat.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`${chat.is_pinned ? "Unpin" : "Pin"} ${chat.title}`}
                    title={chat.is_pinned ? "Unpin chat" : "Pin chat"}
                    disabled={pinningChatId === chat.id}
                    onClick={() => setChatPinned(chat, !chat.is_pinned)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-white/45 opacity-0 transition hover:bg-white/12 hover:text-white group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
                  >
                    {chat.is_pinned ? (
                      <PinOff size={13} strokeWidth={1.8} />
                    ) : (
                      <Pin size={13} strokeWidth={1.8} />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${chat.title}`}
                    title="Delete chat"
                    disabled={archivingChatId === chat.id}
                    onClick={() => archiveChat(chat.id, true)}
                    className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-white/45 opacity-0 transition hover:bg-white/12 hover:text-white group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
                  >
                    <Trash2 size={13} strokeWidth={1.8} />
                  </button>
                </div>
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

        <main className="relative overflow-hidden">
          <div className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] backdrop-blur-[15px]">
            <div className="mx-auto w-[88%] border-b border-[var(--odontox-border)] px-12 py-10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-[22px] font-extrabold">
                  {chatMode === "scheduling" ? "Scheduling Assistant" : "OdontoX AI-Assistant"}
                </h1>
                <button
                  type="button"
                  onClick={chatMode === "scheduling" ? clearSchedulingMessages : clearCurrentAssistantChat}
                  disabled={
                    chatMode === "scheduling"
                      ? schedulingMessages.length === 0
                      : !activeChatId || archivingChatId === activeChatId
                  }
                  className="rounded-xl border border-white/35 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Clear messages
                </button>
              </div>
              {clearNotice ? <p className="mt-3 text-xs text-emerald-100">{clearNotice}</p> : null}
            </div>

            {chatMode === "scheduling" ? (
              <>
                <div className="flex-1 overflow-y-auto px-10 py-8">
                  {schedulingMessages.length === 0 ? (
                    <div className="mx-auto flex min-h-full max-w-[960px] flex-col justify-center pb-12">
                      <h2 className="text-center text-[38px] font-extrabold text-white">
                        Schedule an Appointment
                      </h2>
                      <div className="mt-12 grid gap-10 text-left md:grid-cols-3">
                        <section className="flex gap-2">
                          <Calendar className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Find a Doctor</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Ask about available dentists, their specialties, and clinic locations.
                            </p>
                          </div>
                        </section>
                        <section className="flex gap-2">
                          <Calendar className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Check Availability</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Ask for available time slots for a specific doctor on a specific date.
                            </p>
                          </div>
                        </section>
                        <section className="flex gap-2">
                          <Calendar className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">View Appointments</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Check your existing booked appointments and their details.
                            </p>
                          </div>
                        </section>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto flex max-w-[920px] flex-col gap-4">
                      {schedulingMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex flex-col gap-3 ${
                            msg.role === "user" ? "items-end" : "items-start"
                          }`}
                        >
                          {msg.text ? (
                            <div
                              className={`max-w-[640px] rounded-[24px] border px-5 py-4 ${
                                msg.role === "user"
                                  ? "border-white/40 bg-white/15"
                                  : msg.role === "system"
                                    ? "border-emerald-300/40 bg-emerald-500/10"
                                    : "border-white/20 bg-white/10"
                              }`}
                            >
                              <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">{msg.text}</p>
                            </div>
                          ) : null}
                          {msg.locationRequest ? (
                            <LocationRequestCard
                              request={msg.locationRequest}
                              locating={locating}
                              manualError={locationError}
                              onUseCurrentLocation={requestBrowserLocation}
                              onManualSubmit={(location) => {
                                void submitLocationForPendingQuery(location, "manual");
                              }}
                            />
                          ) : null}
                          {(msg.cards && msg.cards.length > 0 ? msg.cards : msg.card ? [msg.card] : []).map((card, index) => (
                            <DoctorCard
                              key={`card-${msg.id}-${card.doctorId}-${index}`}
                              card={card}
                              onConfirm={(text) => {
                                void sendSchedulingMessage(text);
                              }}
                            />
                          ))}
                          {(msg.clinicCards || []).map((card, index) => (
                            <ClinicCard key={`clinic-card-${msg.id}-${card.clinicId}-${index}`} card={card} />
                          ))}
                          {msg.picker && token ? (
                            <SchedulePickerCard
                              key={`picker-${msg.id}`}
                              token={token}
                              picker={msg.picker}
                              onBooked={(summary) => {
                                setSchedulingMessages((current) => [
                                  ...current,
                                  {
                                    id: Date.now(),
                                    role: "system",
                                    text: summary,
                                  },
                                ]);
                              }}
                            />
                          ) : null}
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>

                <div className="px-10 pb-8">
                  <form
                    onSubmit={handleSchedulingSend}
                    className="mx-auto max-w-[720px] rounded-[22px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] px-6 py-5 shadow-[0_18px_50px_rgba(2,6,23,0.28)] backdrop-blur-[15px]"
                  >
                    <div className="flex flex-col gap-4">
                      <textarea
                        value={schedulingInput}
                        onChange={(event) => setSchedulingInput(event.target.value)}
                        onKeyDown={(event) => {
                          submitChatTextareaOnEnter(event, Boolean(schedulingInput.trim() && !sending));
                        }}
                        placeholder="Ask about clinics, doctors, or say 'I want to book' / بدي احجز موعد"
                        className="min-h-[64px] w-full resize-none rounded-[16px] border border-[var(--odontox-border)] bg-[var(--odontox-input-bg)] px-4 py-3 text-[12px] text-[var(--odontox-text)] outline-none transition placeholder:text-[rgba(203,213,225,0.62)] focus:border-sky-300/45 focus:ring-2 focus:ring-sky-400/20"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[9px] text-[var(--odontox-text-muted)]">
                          <Calendar size={14} strokeWidth={1.7} className="inline mr-1" />
                          Scheduling mode
                        </span>

                        <button
                          type="submit"
                          disabled={sending || !schedulingInput.trim()}
                          aria-label="Send"
                          title="Send"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sky-300/35 bg-[var(--odontox-primary)] text-slate-950 shadow-lg shadow-sky-950/25 transition hover:bg-[var(--odontox-primary-hover)] disabled:border-white/10 disabled:bg-[var(--odontox-surface-strong)] disabled:text-[var(--odontox-text-soft)] disabled:opacity-70"
                        >
                          {sending ? (
                            <Loader2 size={22} className="animate-spin" />
                          ) : (
                            <Send size={27} fill="currentColor" strokeWidth={1.8} />
                          )}
                        </button>
                      </div>

                      {error ? (
                        <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                          {error}
                        </div>
                      ) : null}
                    </div>
                  </form>

                  <p className="mt-5 text-center text-[10px] text-white/45">
                    Once you confirm a doctor, an inline calendar will open for you to pick a date and slot.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-10 py-8">
                  {messages.length === 0 ? (
                    <div className="mx-auto flex min-h-full max-w-[960px] flex-col justify-center pb-12">
                      <h2 className="text-center text-[38px] font-extrabold text-white">
                        How can I Help you today?
                      </h2>

                      <div className="mt-12 grid gap-10 text-left md:grid-cols-3">
                        <section className="flex gap-2">
                          <Sparkles className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Use AI X-ray Analysis</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Upload a panoramic dental X-ray to receive AI-assisted visual analysis that highlights areas of interest and is designed to support professional dental review.
                            </p>
                          </div>
                        </section>

                        <section className="flex gap-2">
                          <Sparkles className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Ask a Dental Question</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Ask general questions about dental health, symptoms, oral care, or dental imaging such as discomfort, sensitivity, or brushing-related pain and receive AI-assisted informational responses.
                            </p>
                          </div>
                        </section>

                        <section className="flex gap-2">
                          <Sparkles className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Get Clear Explanations</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Receive clear, structured explanations of dental X-ray results, highlighted regions, confidence scores, and how AI-assisted analysis works within its intended scope.
                            </p>
                          </div>
                        </section>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto flex max-w-[920px] flex-col gap-4">
                      {messages.map((message) => (
                        <MessageCard
                          key={`${message.id}-${message.sender_type}`}
                          message={message}
                          token={token}
                          onOpenViewer={setViewerReport}
                          onExportPdf={handleExportPdf}
                          onGeneratePlan={handleGenerateTreatmentPlan}
                          onGenerateRecommendations={handleGenerateRecommendations}
                          onRequestDoctorReview={handleRequestDoctorReview}
                          generatingPlan={generatingPlan}
                          generatingRecommendationsReportId={generatingRecommendationsReportId}
                          pdfExportingReportId={pdfExportingReportId}
                          requestingReviewXrayId={requestingReviewXrayId}
                          reviewStatusByXrayId={reviewStatusByXrayId}
                          hasRecommendations={
                            isAnalysisReportContent(message.content) &&
                            messages.some(
                              (candidate) =>
                                isXrayRecommendationsContent(candidate.content) &&
                                Number(candidate.content.report_id) === Number(message.content.report_id),
                            )
                          }
                        />
                      ))}
                      {streamingText && (
                        <div className="mr-auto max-w-[640px] rounded-[24px] border border-white/20 bg-white/10 px-5 py-4">
                          <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">{streamingText}</p>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>

                <div className="px-10 pb-8">
                  <form
                    onSubmit={handleSubmit}
                    className="mx-auto max-w-[720px] rounded-[22px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] px-6 py-5 shadow-[0_18px_50px_rgba(2,6,23,0.28)] backdrop-blur-[15px]"
                  >
                    <div className="flex flex-col gap-4">
                      <textarea
                        value={input}
                        onChange={(event) => setInput(event.target.value)}
                        onKeyDown={(event) => {
                          submitChatTextareaOnEnter(event, Boolean(input.trim() && !sending));
                        }}
                        placeholder="Ask about general Dental questions..."
                        className="min-h-[64px] w-full resize-none rounded-[16px] border border-[var(--odontox-border)] bg-[var(--odontox-input-bg)] px-4 py-3 text-[12px] text-[var(--odontox-text)] outline-none transition placeholder:text-[rgba(203,213,225,0.62)] focus:border-sky-300/45 focus:ring-2 focus:ring-sky-400/20"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <label className="flex cursor-pointer items-center gap-1 text-[9px] text-[var(--odontox-text-muted)] transition hover:text-[var(--odontox-text)]">
                          <Paperclip size={17} strokeWidth={1.7} />
                          Attach X ray image
                          <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                          <span className="ml-2 max-w-[160px] truncate text-[var(--odontox-text)]">{selectedFile?.name || ""}</span>
                        </label>

                        <button
                          type="submit"
                          disabled={sending || (!input.trim() && !selectedFile)}
                          aria-label="Send"
                          title="Send"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sky-300/35 bg-[var(--odontox-primary)] text-slate-950 shadow-lg shadow-sky-950/25 transition hover:bg-[var(--odontox-primary-hover)] disabled:border-white/10 disabled:bg-[var(--odontox-surface-strong)] disabled:text-[var(--odontox-text-soft)] disabled:opacity-70"
                        >
                          {sending ? (
                            <Loader2 size={22} className="animate-spin" />
                          ) : (
                            <Send size={27} fill="currentColor" strokeWidth={1.8} />
                          )}
                        </button>
                      </div>

                      {error ? (
                        <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                          {error}
                        </div>
                      ) : null}
                    </div>
                  </form>

                  <p className="mt-5 text-center text-[10px] text-white/45">
                    OdontoX AI assistant is still in its demo state so it still can make mistakes
                  </p>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {reviewRequestDialog ? (
        <ReviewRequestModal
          options={reviewRequestDialog.options}
          selectedDentistId={reviewRequestDialog.selectedDentistId}
          submitting={submittingReviewRequest}
          onSelect={(dentistId) =>
            setReviewRequestDialog((current) =>
              current ? { ...current, selectedDentistId: dentistId } : current,
            )
          }
          onClose={() => {
            if (!submittingReviewRequest) {
              setReviewRequestDialog(null);
            }
          }}
          onConfirm={submitDoctorReviewRequest}
        />
      ) : null}

      {/* Interactive X-ray viewer (modal) — opened by "View output" in MessageCard.
          Prefer the raw X-ray as the background so the modal renders dynamic
          segmentation polygons on top with full hover/click interactivity.
          Falls back to the pre-baked annotated SVG when no xray_id is present. */}
      {viewerReport && token ? (
        <XrayViewerModal
          open={true}
          onClose={() => setViewerReport(null)}
          token={token}
          imageUrl={
            viewerReport.xray_id
              ? `/xrays/${viewerReport.xray_id}/file`
              : viewerReport.annotated_image_url
          }
          detections={viewerReport.findings}
          title={viewerReport.title}
          summary={viewerReport.summary}
          reportId={viewerReport.report_id}
        />
      ) : null}
    </div>
  );
}
