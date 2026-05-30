import { ReactNode, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  ClipboardList,
  Home,
  LoaderCircle,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquare,
  PlusSquare,
  Star,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { OdontoXBrand } from "./OdontoXBrand";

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
  dentist_id?: number | null;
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
  rating_average?: number | null;
  rating_count?: number | null;
  address_label?: string | null;
};

type DentistSummary = {
  id?: number;
  user_id: number;
  full_name?: string | null;
  rating_average?: number | null;
  rating_count?: number | null;
  address_label?: string | null;
};

type RatingKind = "doctor" | "clinic";

type SavedRating = {
  rating: number;
  comment: string;
  state: "created" | "updated";
};

type RatingDraft = {
  rating: number;
  comment: string;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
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

function Stars({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: number;
  onChange?: (value: number) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role={onChange ? "radiogroup" : undefined} aria-label={label} className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) =>
        onChange ? (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            disabled={disabled}
            onClick={() => onChange(star)}
            className="rounded p-1 text-amber-300 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Star size={19} fill={star <= value ? "currentColor" : "transparent"} />
          </button>
        ) : (
          <Star key={star} size={13} className="text-amber-300" fill={star <= value ? "currentColor" : "transparent"} />
        ),
      )}
    </div>
  );
}

function PublicRatingLine({
  entity,
  average,
  count,
  addressLabel,
}: {
  entity: "Doctor" | "Clinic";
  average?: number | null;
  count?: number | null;
  addressLabel?: string | null;
}) {
  const ratingCount = Number(count || 0);
  const safeAverage = average == null ? null : Number(average);

  return (
    <div className="rounded-lg border border-white/18 bg-black/18 px-3 py-2 text-[12px] text-white/72">
      <p className="mb-1 font-bold text-white/88">{entity}</p>
      {safeAverage != null && ratingCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Stars value={Math.round(safeAverage)} label={`${entity} average rating`} />
          <span>{safeAverage.toFixed(1)} / 5</span>
          <span>({ratingCount} review{ratingCount === 1 ? "" : "s"})</span>
        </div>
      ) : (
        <p>No ratings yet</p>
      )}
      <p className="mt-1 flex items-start gap-1.5 text-white/58">
        <MapPin size={13} className="mt-0.5 shrink-0" />
        <span>{addressLabel || "Location not listed"}</span>
      </p>
    </div>
  );
}

function keyForRating(kind: RatingKind, id: number) {
  return `${kind}:${id}`;
}

function indexDentistsByUserId(dentists: DentistSummary[]) {
  return Object.fromEntries(
    dentists
      .map((dentist) => {
        const userId = Number(dentist.user_id ?? dentist.id);
        return Number.isSafeInteger(userId) ? [userId, { ...dentist, user_id: userId }] : null;
      })
      .filter((entry): entry is [number, DentistSummary] => Boolean(entry)),
  );
}

export function UserAppointmentsPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clinicsById, setClinicsById] = useState<Record<number, string>>({});
  const [clinicDetailsById, setClinicDetailsById] = useState<Record<number, ClinicSummary>>({});
  const [dentistsById, setDentistsById] = useState<Record<number, DentistSummary>>({});
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, RatingDraft>>({});
  const [savedRatings, setSavedRatings] = useState<Record<string, SavedRating>>({});
  const [openRatingKey, setOpenRatingKey] = useState("");
  const [savingRatingKey, setSavingRatingKey] = useState("");
  const [toast, setToast] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadPage() {
      try {
        const [profileResponse, chatsResponse, appointmentsResponse, clinicsResponse, dentistsResponse] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
          apiRequest<ApiEnvelope<Appointment[]>>("/appointments", { token }),
          apiRequest<ApiEnvelope<ClinicSummary[]>>("/clinics", { token }).catch(
            () => ({ success: true, data: [] as ClinicSummary[] }),
          ),
          apiRequest<ApiEnvelope<DentistSummary[]>>("/dentists", { token }).catch(
            () => ({ success: true, data: [] as DentistSummary[] }),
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
        setClinicDetailsById(Object.fromEntries(clinicsResponse.data.map((clinic) => [Number(clinic.id), clinic])));
        setDentistsById(indexDentistsByUserId(dentistsResponse.data));
      } catch (requestError) {
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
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

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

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

  function openRating(kind: RatingKind, targetId: number) {
    const ratingKey = keyForRating(kind, targetId);
    const saved = savedRatings[ratingKey];
    setRatingDrafts((current) => ({
      ...current,
      [ratingKey]: current[ratingKey] || {
        rating: saved?.rating || 0,
        comment: saved?.comment || "",
      },
    }));
    setOpenRatingKey(ratingKey);
  }

  function updateDraft(ratingKey: string, patch: Partial<RatingDraft>) {
    setRatingDrafts((current) => ({
      ...current,
      [ratingKey]: { rating: 0, comment: "", ...current[ratingKey], ...patch },
    }));
  }

  async function saveRating(kind: RatingKind, targetId: number) {
    if (!token) return;
    const ratingKey = keyForRating(kind, targetId);
    const draft = ratingDrafts[ratingKey] || { rating: 0, comment: "" };
    if (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5 || savingRatingKey) {
      setToast({ tone: "error", message: "Select a rating from 1 to 5 stars." });
      return;
    }

    try {
      setSavingRatingKey(ratingKey);
      const response = await apiRequest<ApiEnvelope<{ state: "created" | "updated" }>>(
        `/patients/me/${kind === "doctor" ? "doctor-ratings" : "clinic-ratings"}/${targetId}`,
        {
          method: "PUT",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating: draft.rating, comment: draft.comment.trim() || null }),
        },
      );
      setSavedRatings((current) => ({
        ...current,
        [ratingKey]: { ...draft, comment: draft.comment.trim(), state: response.data.state },
      }));
      await refreshRatingAggregate(kind, targetId);
      setOpenRatingKey("");
      setToast({
        tone: "success",
        message: `${kind === "doctor" ? "Doctor" : "Clinic"} rating ${response.data.state === "updated" ? "updated" : "saved"}.`,
      });
    } catch (requestError) {
      setToast({
        tone: "error",
        message: requestError instanceof Error ? requestError.message : "Failed to save rating.",
      });
    } finally {
      setSavingRatingKey("");
    }
  }

  async function refreshRatingAggregate(kind: RatingKind, targetId: number) {
    if (!token) return;

    if (kind === "doctor") {
      const response = await apiRequest<ApiEnvelope<DentistSummary>>(`/dentists/${targetId}`, { token });
      const dentist = response.data;
      const userId = Number(dentist.user_id ?? dentist.id ?? targetId);
      if (Number.isSafeInteger(userId)) {
        setDentistsById((current) => ({
          ...current,
          [userId]: { ...dentist, user_id: userId },
        }));
      }
      return;
    }

    const response = await apiRequest<ApiEnvelope<ClinicSummary>>(`/clinics/${targetId}`, { token });
    const clinic = response.data;
    setClinicDetailsById((current) => ({
      ...current,
      [Number(clinic.id)]: clinic,
    }));
  }

  function ratingAction(kind: RatingKind, targetId?: number | null) {
    if (!targetId) return null;
    const ratingKey = keyForRating(kind, Number(targetId));
    const saved = savedRatings[ratingKey];
    const draft = ratingDrafts[ratingKey] || { rating: saved?.rating || 0, comment: saved?.comment || "" };
    const title = kind === "doctor" ? "Doctor" : "Clinic";
    const open = openRatingKey === ratingKey;

    return (
      <div className="rounded-lg border border-white/22 bg-black/18 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[12px] font-bold text-white">{title} rating</p>
            <p className="text-[11px] text-white/58">
              {saved ? `${saved.rating}/5 saved. Saving again updates it.` : `Create or update your ${title.toLowerCase()} rating.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (open ? setOpenRatingKey("") : openRating(kind, Number(targetId)))}
            className="rounded-md border border-white/35 px-3 py-2 text-[12px] font-bold text-white transition hover:bg-white/12"
          >
            {saved ? `Edit ${title} Rating` : `Rate/Edit ${title}`}
          </button>
        </div>
        {open ? (
          <div className="mt-3 grid gap-3">
            <Stars
              value={draft.rating}
              onChange={(rating) => updateDraft(ratingKey, { rating })}
              disabled={savingRatingKey === ratingKey}
              label={`Rate ${title}`}
            />
            <textarea
              value={draft.comment}
              onChange={(event) => updateDraft(ratingKey, { comment: event.target.value })}
              disabled={savingRatingKey === ratingKey}
              rows={2}
              placeholder="Optional comment"
              className="min-h-[72px] w-full resize-y rounded-md border border-white/30 bg-black/25 px-3 py-2 text-[13px] text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/35"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setOpenRatingKey("")} className="rounded-md px-3 py-2 text-[12px] text-white/75 hover:bg-white/10">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveRating(kind, Number(targetId))}
                disabled={savingRatingKey === ratingKey}
                className="flex min-w-[92px] items-center justify-center gap-2 rounded-md bg-white px-3 py-2 text-[12px] font-bold text-[#1e1e1e] disabled:cursor-wait disabled:opacity-65"
              >
                {savingRatingKey === ratingKey ? <LoaderCircle size={14} className="animate-spin" /> : null}
                Save
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[image:var(--odontox-page-bg)] p-[6px] text-[var(--odontox-text)]">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        {toast ? (
          <div
            role="status"
            className={`fixed right-4 top-4 z-50 max-w-sm rounded-lg border px-4 py-3 text-[13px] shadow-xl ${
              toast.tone === "success"
                ? "border-emerald-200/45 bg-emerald-950/95 text-emerald-50"
                : "border-rose-200/45 bg-rose-950/95 text-rose-50"
            }`}
          >
            {toast.message}
          </div>
        ) : null}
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

        <main className="h-[calc(100vh-12px)] overflow-y-auto rounded-tl-[24px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] px-10 py-8 backdrop-blur-[15px]">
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
                      <div className="mt-4 grid gap-3 lg:grid-cols-2">
                        <PublicRatingLine
                          entity="Doctor"
                          average={appointment.dentist_id ? dentistsById[Number(appointment.dentist_id)]?.rating_average : null}
                          count={appointment.dentist_id ? dentistsById[Number(appointment.dentist_id)]?.rating_count : 0}
                          addressLabel={appointment.dentist_id ? dentistsById[Number(appointment.dentist_id)]?.address_label : null}
                        />
                        <PublicRatingLine
                          entity="Clinic"
                          average={appointment.clinic_id ? clinicDetailsById[Number(appointment.clinic_id)]?.rating_average : null}
                          count={appointment.clinic_id ? clinicDetailsById[Number(appointment.clinic_id)]?.rating_count : 0}
                          addressLabel={appointment.clinic_id ? clinicDetailsById[Number(appointment.clinic_id)]?.address_label : null}
                        />
                      </div>
                      {String(appointment.status || "").toLowerCase() === "completed" ? (
                        <div className="mt-4 grid gap-3 lg:grid-cols-2">
                          {ratingAction("doctor", appointment.dentist_id) || (
                            <p className="rounded-lg border border-white/15 bg-black/15 px-3 py-2 text-[12px] text-white/58">
                              Doctor rating is unavailable because this appointment has no doctor id.
                            </p>
                          )}
                          {ratingAction("clinic", appointment.clinic_id) || (
                            <p className="rounded-lg border border-white/15 bg-black/15 px-3 py-2 text-[12px] text-white/58">
                              Clinic rating is unavailable because this appointment has no clinic id.
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-4 rounded-lg border border-white/15 bg-black/15 px-3 py-2 text-[12px] text-white/58">
                          Rating becomes available after completed appointment.
                        </p>
                      )}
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
