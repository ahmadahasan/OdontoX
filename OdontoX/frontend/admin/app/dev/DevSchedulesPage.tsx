// Temporary /admin/schedules page: list / create / delete dentist schedules.
import { useEffect, useMemo, useState } from "react";
import {
  adminApi,
  type AdminDentist,
  type AdminSchedule,
  type Clinic,
  type ScheduleDayOfWeek,
} from "../services/adminApi";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

// UI exposes full day names but the DB column is a 3-letter ENUM
// ('mon','tue','wed','thu','fri','sat','sun'). Use `code` whenever we talk
// to the backend; `label` is purely for display.
const DAYS: { code: ScheduleDayOfWeek; label: string }[] = [
  { code: "mon", label: "Monday" },
  { code: "tue", label: "Tuesday" },
  { code: "wed", label: "Wednesday" },
  { code: "thu", label: "Thursday" },
  { code: "fri", label: "Friday" },
  { code: "sat", label: "Saturday" },
  { code: "sun", label: "Sunday" },
];

const DAY_LABEL: Record<string, string> = DAYS.reduce(
  (acc, d) => ({ ...acc, [d.code]: d.label }),
  {} as Record<string, string>,
);

const JS_DAY_TO_CODE: ScheduleDayOfWeek[] = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
];

// Convert "HH:MM" or "HH:MM:SS" → minutes since midnight. Returns NaN for
// malformed input so callers can early-out cleanly.
const toMinutes = (hhmm: string): number => {
  if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return NaN;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const toHHMM = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const dayFromIsoDate = (isoDate: string): ScheduleDayOfWeek | null => {
  if (!isoDate) return null;
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return JS_DAY_TO_CODE[d.getDay()] || null;
};

const buildSlotWindows = ({
  start,
  end,
  slotMinutes,
  breakStart,
  breakEnd,
}: {
  start: string;
  end: string;
  slotMinutes: number;
  breakStart: string;
  breakEnd: string;
}): Array<{ start: string; end: string }> => {
  const s = toMinutes(start);
  const e = toMinutes(end);
  const bs = breakStart ? toMinutes(breakStart) : NaN;
  const be = breakEnd ? toMinutes(breakEnd) : NaN;
  const hasBreak = !Number.isNaN(bs) && !Number.isNaN(be);

  if (Number.isNaN(s) || Number.isNaN(e) || Number.isNaN(slotMinutes) || slotMinutes <= 0) {
    return [];
  }

  const windows: Array<{ start: string; end: string }> = [];
  let cursor = s;
  while (cursor + slotMinutes <= e) {
    const next = cursor + slotMinutes;
    const overlapsBreak =
      hasBreak && cursor < (be as number) && next > (bs as number);
    if (!overlapsBreak) {
      windows.push({ start: toHHMM(cursor), end: toHHMM(next) });
    }
    cursor = next;
  }
  return windows;
};

export function DevSchedulesPage() {
  const [schedules, setSchedules] = useState<AdminSchedule[]>([]);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [dentists, setDentists] = useState<AdminDentist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scheduleToDelete, setScheduleToDelete] = useState<AdminSchedule | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const [s, c, d] = await Promise.all([
        adminApi.allSchedules(),
        adminApi.clinics().catch(() => [] as Clinic[]),
        adminApi.dentists().catch(() => [] as AdminDentist[]),
      ]);
      setSchedules(s);
      setClinics(c);
      setDentists(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load schedules");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const clinicNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of clinics) m.set(c.id, c.name);
    return m;
  }, [clinics]);

  const deleteSchedule = async () => {
    if (!scheduleToDelete) return;
    setDeleteBusy(true);
    try {
      await adminApi.deleteSchedule(scheduleToDelete.id);
      setScheduleToDelete(null);
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Schedules</h1>
          <p className="text-sm text-slate-600">
            <code>GET/POST/PUT/DELETE /api/admin/schedules</code>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          Refresh
        </button>
      </header>

      {error ? (
        <div className="mb-4 rounded border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <CreateScheduleForm
        clinics={clinics}
        dentists={dentists}
        onCreated={() => void refresh()}
      />

      <section className="rounded border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Clinic</th>
              <th className="px-3 py-2">Dentist</th>
              <th className="px-3 py-2">Day</th>
              <th className="px-3 py-2">Start</th>
              <th className="px-3 py-2">End</th>
              <th className="px-3 py-2">Slot</th>
              <th className="px-3 py-2">Break</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                  Loading…
                </td>
              </tr>
            ) : schedules.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                  No schedules yet.
                </td>
              </tr>
            ) : (
              schedules.map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="px-3 py-2 tabular-nums text-slate-500">{s.id}</td>
                  <td className="px-3 py-2 text-slate-700">
                    {clinicNameById.get(s.clinicId) || s.clinicId}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{s.dentistName}</td>
                  <td className="px-3 py-2">
                    {DAY_LABEL[s.dayOfWeek] || s.dayOfWeek}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{s.startTime}</td>
                  <td className="px-3 py-2 tabular-nums">{s.endTime}</td>
                  <td className="px-3 py-2 tabular-nums">{s.slotDuration} min</td>
                  <td className="px-3 py-2 tabular-nums text-slate-700">
                    {s.breakStartTime && s.breakEndTime
                      ? `${s.breakStartTime}–${s.breakEndTime}`
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setScheduleToDelete(s)}
                      className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      <ConfirmActionDialog
        open={Boolean(scheduleToDelete)}
        title="Delete schedule?"
        body={`Are you sure you want to delete schedule #${scheduleToDelete?.id || ""}?`}
        busy={deleteBusy}
        onCancel={() => setScheduleToDelete(null)}
        onConfirm={() => void deleteSchedule()}
      />
    </div>
  );
}

function CreateScheduleForm({
  clinics,
  dentists,
  onCreated,
}: {
  clinics: Clinic[];
  dentists: AdminDentist[];
  onCreated: () => void;
}) {
  const [clinicId, setClinicId] = useState("");
  const [dentistId, setDentistId] = useState("");
  const [slotDate, setSlotDate] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [slot, setSlot] = useState(30);
  const [breakStart, setBreakStart] = useState("");
  const [breakEnd, setBreakEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Reset dentist selection whenever clinic changes — the previously selected
  // dentist may not belong to the new clinic.
  useEffect(() => {
    setDentistId("");
  }, [clinicId]);

  // Dentists belonging to the selected clinic. When no clinic is selected we
  // intentionally yield an empty list so the dropdown stays disabled.
  const dentistsForClinic = useMemo(() => {
    if (!clinicId) return [];
    return dentists.filter((d) => d.clinicId === clinicId);
  }, [dentists, clinicId]);

  const expectedDay = useMemo(() => dayFromIsoDate(slotDate), [slotDate]);

  // Centralized validation so both submit-time guard and inline UI feedback
  // share the same rules.
  const validationError = useMemo(() => {
    if (!clinicId || !dentistId) return "";
    if (!slotDate) return "Date is required";
    if (!expectedDay) return "Invalid date";
    const s = toMinutes(start);
    const e = toMinutes(end);
    if (Number.isNaN(s) || Number.isNaN(e)) return "";
    if (e <= s) return "end_time must be after start_time";

    // Break is optional, but if either side is provided BOTH must be set.
    if (breakStart || breakEnd) {
      if (!breakStart || !breakEnd) {
        return "break_start_time and break_end_time must be provided together";
      }
      const bs = toMinutes(breakStart);
      const be = toMinutes(breakEnd);
      if (Number.isNaN(bs) || Number.isNaN(be)) return "";
      if (be <= bs) return "break_end_time must be after break_start_time";
      if (bs < s || be > e) {
        return "break window must lie inside working hours";
      }
    }
    return "";
  }, [clinicId, dentistId, slotDate, expectedDay, start, end, breakStart, breakEnd]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setOkMsg("");
    if (!clinicId || !dentistId || !slotDate) {
      setError("Clinic, dentist, and date are required");
      return;
    }
    if (!expectedDay) {
      setError("Invalid date");
      return;
    }
    if (validationError) {
      setError(validationError);
      return;
    }

    setConfirmOpen(true);
  };

  const createSchedule = async () => {
    setBusy(true);
    try {
      await adminApi.createSchedule({
        clinic_id: clinicId,
        dentist_id: dentistId,
        // day_of_week is derived from the selected date to avoid mismatch.
        day_of_week: expectedDay,
        start_time: start.length === 5 ? `${start}:00` : start,
        end_time: end.length === 5 ? `${end}:00` : end,
        slot_duration: Number(slot),
        // Empty strings → null so the backend sees an absent break window
        // instead of an invalid empty time string.
        break_start_time: breakStart
          ? breakStart.length === 5
            ? `${breakStart}:00`
            : breakStart
          : null,
        break_end_time: breakEnd
          ? breakEnd.length === 5
            ? `${breakEnd}:00`
            : breakEnd
          : null,
      });

      // Ensure dated appointments exist in time_slots as well.
      const windows = buildSlotWindows({
        start,
        end,
        slotMinutes: Number(slot),
        breakStart,
        breakEnd,
      });

      const existing = await adminApi.timeSlots({
        clinic_id: clinicId,
        dentist_id: dentistId,
        date: slotDate,
      });
      const existingIntervals = new Set(
        existing.map((row) => `${row.startTime}-${row.endTime}`),
      );

      const missing = windows.filter(
        (window) => !existingIntervals.has(`${window.start}-${window.end}`),
      );

      await Promise.all(
        missing.map((window) =>
          adminApi.createTimeSlot({
            clinic_id: clinicId,
            dentist_id: dentistId,
            slot_date: slotDate,
            start_time: window.start.length === 5 ? `${window.start}:00` : window.start,
            end_time: window.end.length === 5 ? `${window.end}:00` : window.end,
            status: "available",
          }),
        ),
      );

      setOkMsg(
        `Schedule saved. ${missing.length} dated slot(s) added for ${slotDate}.`,
      );
      // Clear break inputs so the form is ready for the next entry; keep
      // clinic/dentist so adding adjacent dates is fast.
      setBreakStart("");
      setBreakEnd("");
      setSlotDate("");
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create schedule");
    } finally {
      setBusy(false);
    }
  };

  const dentistDropdownDisabled = !clinicId;
  const submitDisabled =
    busy || !clinicId || !dentistId || Boolean(validationError);

  return (
    <section className="mb-6 rounded border border-slate-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold">Create schedule</p>
      <form
        className="grid grid-cols-1 gap-3 md:grid-cols-4"
        onSubmit={submit}
      >
        <label className="text-xs text-slate-600 md:col-span-2">
          Clinic
          <select
            value={clinicId}
            onChange={(e) => setClinicId(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            <option value="">— select —</option>
            {clinics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600 md:col-span-2">
          Dentist
          <select
            value={dentistId}
            onChange={(e) => setDentistId(e.target.value)}
            disabled={dentistDropdownDisabled}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
          >
            <option value="">
              {dentistDropdownDisabled
                ? "Select a clinic first"
                : dentistsForClinic.length === 0
                  ? "No dentists in this clinic"
                  : "— select —"}
            </option>
            {dentistsForClinic.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.email})
              </option>
            ))}
          </select>
          {dentistDropdownDisabled ? (
            <p className="mt-1 text-[11px] text-amber-700">
              Select a clinic first.
            </p>
          ) : null}
        </label>
        <label className="text-xs text-slate-600">
          Date
          <input
            type="date"
            value={slotDate}
            onChange={(e) => setSlotDate(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs text-slate-600">
          Start
          <input
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs text-slate-600">
          End
          <input
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs text-slate-600">
          Slot (min)
          <input
            type="number"
            min={5}
            value={slot}
            onChange={(e) => setSlot(Number(e.target.value))}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs text-slate-600">
          Break start
          <input
            type="time"
            value={breakStart}
            onChange={(e) => setBreakStart(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs text-slate-600">
          Break end
          <input
            type="time"
            value={breakEnd}
            onChange={(e) => setBreakEnd(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <p className="text-[11px] text-slate-500 md:col-span-2">
          Date now drives the weekday automatically. The selected date is
          stored in <code>time_slots.slot_date</code> and its weekday is saved
          to <code>schedules.day_of_week</code>.
        </p>
        <p className="text-[11px] text-slate-500 md:col-span-2">
          Break is optional. If set, both fields are required and the window
          must lie inside working hours.
        </p>
        {validationError ? (
          <div className="md:col-span-4 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
            {validationError}
          </div>
        ) : null}
        <div className="md:col-span-4 flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
          {okMsg ? <p className="mr-auto text-xs text-emerald-700">{okMsg}</p> : null}
          {error ? <p className="mr-auto text-xs text-rose-700">{error}</p> : null}
          <button
            type="submit"
            disabled={submitDisabled}
            className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {busy ? "Creating..." : "Create schedule"}
          </button>
        </div>
      </form>
      <ConfirmActionDialog
        open={confirmOpen}
        title="Create schedule?"
        body="Are you sure you want to create this schedule and add the missing dated slots for the selected date?"
        busy={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void createSchedule();
        }}
      />
    </section>
  );
}
