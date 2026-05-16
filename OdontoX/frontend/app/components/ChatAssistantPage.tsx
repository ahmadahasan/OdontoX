import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Calendar,
  ClipboardList,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquare,
  Paperclip,
  PlusSquare,
  Send,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { XrayViewerModal } from "./XrayViewerModal";
import { isProductionDetection } from "../lib/detection-constants";

type Chat = {
  id: number;
  title: string;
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

type MessageContent =
  | { type: "text"; text: string; report_id?: number | null }
  | { type: "xray_upload"; xray_id: number; filename: string }
  | {
      type: "analysis_report";
      report_id: number;
      xray_id?: number;
      ai_run_id?: number;
      title: string;
      summary: string;
      findings: Array<{
        condition_name: string;
        confidence: number;
        // Bounding box (normalised) — metadata only. It is NOT used to
        // synthesize any rendered shape. All render paths (viewer, PDF,
        // annotated SVG) use `points` exclusively and reject anything
        // without a valid segmentation polygon.
        x?: number;
        y?: number;
        w?: number;
        h?: number;
        // Segmentation polygon (normalised [x,y] pairs in image space).
        points?: Array<[number, number]>;
        mask_source?: string;
        detected_at?: string;
      }>;
      annotated_image_url: string;
      pdf_export_url: string;
      disclaimer: string;
    }
  | {
      type: "analysis_export";
      report_id: number;
      annotated_image_url: string;
      pdf_export_url: string;
      note: string;
    }
  | {
      type: "treatment_plan";
      ai_report: {
        detected_issue: string;
        procedures: string[];
        medications: string[];
      };
      daily_schedule: Array<{ date: string; tasks: string[] }>;
    }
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

function MessageCard({
  message,
  token,
  onOpenViewer,
  onExportPdf,
  onGeneratePlan,
  generatingPlan,
  pdfExportingReportId,
}: {
  message: ChatMessage;
  token: string | null;
  onOpenViewer: (content: Extract<MessageContent, { type: "analysis_report" }>) => void;
  onExportPdf: (reportId: number) => void;
  onGeneratePlan?: (aiRunId: number) => void;
  generatingPlan?: boolean;
  pdfExportingReportId?: number | null;
}) {
  const isUser = message.sender_type === "user";
  const bubbleClass = isUser
    ? "ml-auto border-white/40 bg-white/15"
    : "mr-auto border-white/20 bg-white/10";

  if (message.content.type === "analysis_report") {
    // Defensive: use the shared `isProductionDetection` predicate so the
    // chat bubble obeys the EXACT same contract as the viewer and the PDF.
    // Anything without a valid real-segmentation polygon or with
    // sub-threshold confidence is dropped silently here.
    const strongFindings = message.content.findings.filter(isProductionDetection);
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
                      ...(message.content as Extract<MessageContent, { type: "analysis_report" }>),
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
              </div>

              <p className="mt-4 text-xs leading-5 text-white/45">{message.content.disclaimer}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (message.content.type === "analysis_export") {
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

  if (message.content.type === "xray_upload") {
    return (
      <div className={`max-w-[320px] rounded-[24px] border p-4 ${bubbleClass}`}>
        <p className="text-xs uppercase tracking-[0.22em] text-white/45">Upload</p>
        <p className="mt-2 text-sm text-white">{message.content.filename}</p>
      </div>
    );
  }

  if (message.content.type === "treatment_plan") {
    const { ai_report, daily_schedule } = message.content;
    return (
      <div className={`max-w-[720px] rounded-[28px] border p-5 ${bubbleClass}`}>
        <div className="flex items-center gap-2">
          <Stethoscope size={16} strokeWidth={1.8} className="text-emerald-400" />
          <p className="text-[15px] font-bold text-white">AI Treatment Plan Suggestion</p>
        </div>

        <p className="mt-3 text-xs uppercase tracking-wider text-white/50">Detected Issue</p>
        <p className="mt-1 text-sm text-white/90">{ai_report.detected_issue}</p>

        {ai_report.procedures.length > 0 && (
          <>
            <p className="mt-4 text-xs uppercase tracking-wider text-white/50">Procedures</p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-white/85">
              {ai_report.procedures.map((proc, i) => (
                <li key={i}>{proc}</li>
              ))}
            </ul>
          </>
        )}

        {ai_report.medications.length > 0 && (
          <>
            <p className="mt-4 text-xs uppercase tracking-wider text-white/50">Medications</p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-white/85">
              {ai_report.medications.map((med, i) => (
                <li key={i}>{med}</li>
              ))}
            </ul>
          </>
        )}

        {daily_schedule.length > 0 && (
          <>
            <p className="mt-4 text-xs uppercase tracking-wider text-white/50">Schedule</p>
            <div className="mt-2 space-y-2">
              {daily_schedule.map((day, i) => (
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

        <p className="mt-4 text-[10px] leading-4 text-white/40">
          This is an AI-generated advisory suggestion, not a medical prescription. Always consult your dentist.
        </p>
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
  workingDays: string[]; // lowercase 3-letter codes, e.g. ["mon","wed","fri"]
  workingHours?: string; // "HH:MM-HH:MM" or "varies"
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

// Strip both marker types out of the reply text in a single pass and
// return the parsed contexts. The agent is expected to emit at most one
// of each per turn; if multiple are present we keep the first occurrence.
function extractSchedulingMarkers(text: string): {
  text: string;
  card: DoctorCardContext | null;
  picker: SchedulePickerContext | null;
} {
  const cardRe = /\[\[\s*DOCTOR_CARD\s+([^\]]+?)\s*\]\]/i;
  const pickerRe = /\[\[\s*SCHEDULE_PICKER\s+([^\]]+?)\s*\]\]/i;

  let card: DoctorCardContext | null = null;
  const cardMatch = text.match(cardRe);
  if (cardMatch) {
    const attrs = _parseMarkerAttrs(cardMatch[1]);
    const doctorId = Number(attrs.doctor_id);
    if (Number.isFinite(doctorId) && doctorId > 0) {
      card = {
        doctorId,
        doctorName: attrs.doctor_name || "",
        specialty: attrs.specialty || undefined,
        clinicName: attrs.clinic_name || undefined,
        workingDays: _parseWorkingDays(attrs.working_days),
        workingHours: attrs.working_hours || undefined,
      };
    }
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

  const cleaned = text.replace(cardRe, "").replace(pickerRe, "").trim();
  return { text: cleaned, card, picker };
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
            <p className="mt-1 text-[11px] text-white/55">📍 {card.clinicName}</p>
          ) : null}
        </div>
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
      await apiRequest<ApiEnvelope<{ id: number }>>("/appointments/book", {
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
  const [sending, setSending] = useState(false);
  const [archivingChatId, setArchivingChatId] = useState<number | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [chatMode, setChatMode] = useState<ChatMode>("assistant");
  const [schedulingMessages, setSchedulingMessages] = useState<SchedulingMessage[]>([]);
  const [schedulingInput, setSchedulingInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [viewerReport, setViewerReport] =
    useState<Extract<MessageContent, { type: "analysis_report" }> | null>(null);
  const [pdfExportingReportId, setPdfExportingReportId] = useState<number | null>(null);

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
        if (requestError instanceof ApiError && requestError.status === 401) {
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

  async function archiveChat(chatId: number) {
    if (!token || archivingChatId) {
      return;
    }

    setArchivingChatId(chatId);
    setError("");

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
          await createNewChat();
        }
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to archive chat.",
      );
    } finally {
      setArchivingChatId(null);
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
          ai_report: response.data.ai_report,
          daily_schedule: response.data.daily_schedule,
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

  async function sendSchedulingMessage(rawText: string) {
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
          body: JSON.stringify({ message: userText }),
        },
      );

      const { text: cleanedText, card, picker } = extractSchedulingMarkers(response.data.reply);
      const assistantMsg: SchedulingMessage = {
        id: Date.now() + 1,
        role: "assistant",
        text: cleanedText || response.data.reply,
        card,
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
                    <span className="truncate">{chat.title}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Archive ${chat.title}`}
                    title="Archive chat"
                    disabled={archivingChatId === chat.id}
                    onClick={() => archiveChat(chat.id)}
                    className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-white/45 opacity-0 transition hover:bg-white/12 hover:text-white group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
                  >
                    <Archive size={13} strokeWidth={1.8} />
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

        <main className="relative overflow-hidden">
          <div className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/45 bg-[#454545]">
            <div className="mx-auto w-[88%] border-b border-white/45 px-12 py-10">
              <h1 className="text-[22px] font-extrabold">
                {chatMode === "scheduling" ? "Scheduling Assistant" : "OdontoX AI-Assistant"}
              </h1>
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
                          {msg.card ? (
                            <DoctorCard
                              key={`card-${msg.id}`}
                              card={msg.card}
                              onConfirm={(text) => {
                                void sendSchedulingMessage(text);
                              }}
                            />
                          ) : null}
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
                    className="mx-auto max-w-[720px] rounded-[22px] border border-white/70 bg-gradient-to-l from-[#727272] to-[#343434] px-6 py-5"
                  >
                    <div className="flex flex-col gap-4">
                      <textarea
                        value={schedulingInput}
                        onChange={(event) => setSchedulingInput(event.target.value)}
                        placeholder="Ask about clinics, doctors, or say 'I want to book' / بدي احجز موعد"
                        className="min-h-[64px] w-full resize-none bg-transparent text-[12px] text-white outline-none placeholder:text-white/45"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[9px] text-white/45">
                          <Calendar size={14} strokeWidth={1.7} className="inline mr-1" />
                          Scheduling mode
                        </span>

                        <button
                          type="submit"
                          disabled={sending || !schedulingInput.trim()}
                          aria-label="Send"
                          title="Send"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-45"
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
                          generatingPlan={generatingPlan}
                          pdfExportingReportId={pdfExportingReportId}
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
                    className="mx-auto max-w-[720px] rounded-[22px] border border-white/70 bg-gradient-to-l from-[#727272] to-[#343434] px-6 py-5"
                  >
                    <div className="flex flex-col gap-4">
                      <textarea
                        value={input}
                        onChange={(event) => setInput(event.target.value)}
                        placeholder="Ask about general Dental questions..."
                        className="min-h-[64px] w-full resize-none bg-transparent text-[12px] text-white outline-none placeholder:text-white/45"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <label className="flex cursor-pointer items-center gap-1 text-[9px] text-white/45">
                          <Paperclip size={17} strokeWidth={1.7} />
                          Attach X ray image
                          <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                          <span className="ml-2 max-w-[160px] truncate text-white/70">{selectedFile?.name || ""}</span>
                        </label>

                        <button
                          type="submit"
                          disabled={sending || (!input.trim() && !selectedFile)}
                          aria-label="Send"
                          title="Send"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-45"
                        >
                          <Send size={27} fill="currentColor" strokeWidth={1.8} />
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
