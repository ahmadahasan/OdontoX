import { useEffect, useMemo, useState } from "react";
import {
  adminApi,
  type AdminDentist,
  type AdminSchedule,
  type AdminUser,
  type Clinic,
  type DoctorSlotGenerationResult,
  type ScheduleDayOfWeek,
} from "../services/adminApi";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

const DAYS: { code: ScheduleDayOfWeek; label: string; short: string }[] = [
  { code: "mon", label: "Monday", short: "Mon" },
  { code: "tue", label: "Tuesday", short: "Tue" },
  { code: "wed", label: "Wednesday", short: "Wed" },
  { code: "thu", label: "Thursday", short: "Thu" },
  { code: "fri", label: "Friday", short: "Fri" },
  { code: "sat", label: "Saturday", short: "Sat" },
  { code: "sun", label: "Sunday", short: "Sun" },
];

const DAY_LABEL = DAYS.reduce(
  (acc, day) => ({ ...acc, [day.code]: day.label }),
  {} as Record<string, string>,
);

type DayScheduleState = {
  enabled: boolean;
  scheduleId: string | null;
  startTime: string;
  endTime: string;
  slotDuration: number;
  breakDuration: number;
  duplicateCount: number;
};

const defaultDayState = (): DayScheduleState => ({
  enabled: false,
  scheduleId: null,
  startTime: "09:00",
  endTime: "17:00",
  slotDuration: 30,
  breakDuration: 0,
  duplicateCount: 0,
});

const toActiveBoolean = (value: unknown) =>
  value === true || value === 1 || value === "1" || value === "true";

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const timeForInput = (value: string | null | undefined) =>
  String(value || "").slice(0, 5) || "09:00";

const timeForApi = (value: string) => (value.length === 5 ? `${value}:00` : value);

const toMinutes = (value: string) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(value || "");
  if (!match) return Number.NaN;
  return Number(match[1]) * 60 + Number(match[2]);
};

const buildScheduleState = (doctorId: string, schedules: AdminSchedule[]) => {
  const grouped = new Map<string, AdminSchedule[]>();
  for (const schedule of schedules.filter((item) => item.dentistId === doctorId)) {
    const current = grouped.get(schedule.dayOfWeek) || [];
    current.push(schedule);
    grouped.set(schedule.dayOfWeek, current);
  }

  const result: Record<ScheduleDayOfWeek, DayScheduleState> = {} as Record<
    ScheduleDayOfWeek,
    DayScheduleState
  >;

  for (const day of DAYS) {
    const rows = grouped.get(day.code) || [];
    const primary = rows[0];
    result[day.code] = primary
      ? {
          enabled: true,
          scheduleId: primary.id,
          startTime: timeForInput(primary.startTime),
          endTime: timeForInput(primary.endTime),
          slotDuration: Number(primary.slotDuration || 30),
          breakDuration: Number(primary.breakDuration || 0),
          duplicateCount: rows.length,
        }
      : defaultDayState();
  }

  return result;
};

const summarizeDoctorSchedule = (doctorId: string, schedules: AdminSchedule[]) => {
  const rows = schedules.filter((schedule) => schedule.dentistId === doctorId);
  const byDay = new Map<string, AdminSchedule[]>();
  for (const row of rows) {
    const current = byDay.get(row.dayOfWeek) || [];
    current.push(row);
    byDay.set(row.dayOfWeek, current);
  }

  const workingDays = DAYS.filter((day) => byDay.has(day.code));
  const offDays = DAYS.filter((day) => !byDay.has(day.code));
  const duplicateDays = DAYS.filter((day) => (byDay.get(day.code)?.length || 0) > 1);
  const shiftParts = workingDays.map((day) => {
    const dayRows = byDay.get(day.code) || [];
    const primary = dayRows[0];
    if (!primary) return "";
    const suffix = dayRows.length > 1 ? ` (${dayRows.length} rows)` : "";
    return `${day.short} ${primary.startTime}-${primary.endTime}${suffix}`;
  });

  return {
    workingDays: workingDays.map((day) => day.short),
    offDays: offDays.map((day) => day.short),
    duplicateDays: duplicateDays.map((day) => day.label),
    shiftSummary: shiftParts.filter(Boolean).join(", ") || "No weekly schedule",
  };
};

export function DevDoctorControlPage() {
  const [dentists, setDentists] = useState<AdminDentist[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [schedules, setSchedules] = useState<AdminSchedule[]>([]);
  const [selectedDentistId, setSelectedDentistId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const [dentistRows, userRows, clinicRows, scheduleRows] = await Promise.all([
        adminApi.dentists(),
        adminApi.users(),
        adminApi.clinics().catch(() => [] as Clinic[]),
        adminApi.allSchedules(),
      ]);
      setDentists(dentistRows);
      setUsers(userRows);
      setClinics(clinicRows);
      setSchedules(scheduleRows);
      setSelectedDentistId((current) => {
        if (current && dentistRows.some((dentist) => dentist.id === current)) {
          return current;
        }
        return dentistRows[0]?.id || "";
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load doctor control data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const clinicNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const clinic of clinics) {
      map.set(clinic.id, clinic.name);
    }
    return map;
  }, [clinics]);

  const userById = useMemo(() => {
    const map = new Map<string, AdminUser>();
    for (const user of users) {
      map.set(String(user.id), user);
    }
    return map;
  }, [users]);

  const selectedDentist = dentists.find((dentist) => dentist.id === selectedDentistId) || null;

  return (
    <div>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Doctor Control</h1>
          <p className="text-sm text-slate-600">
            Centralized doctor profiles, clinic assignment, status, and weekly recurring schedules.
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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(440px,0.85fr)]">
        <DoctorList
          dentists={dentists}
          users={userById}
          schedules={schedules}
          clinicNameById={clinicNameById}
          loading={loading}
          selectedDentistId={selectedDentistId}
          onSelect={setSelectedDentistId}
        />

        <DoctorDetailPanel
          dentist={selectedDentist}
          user={selectedDentist ? userById.get(selectedDentist.id) || null : null}
          clinics={clinics}
          schedules={schedules}
          onSaved={() => void refresh()}
        />
      </div>
    </div>
  );
}

function DoctorList({
  dentists,
  users,
  schedules,
  clinicNameById,
  loading,
  selectedDentistId,
  onSelect,
}: {
  dentists: AdminDentist[];
  users: Map<string, AdminUser>;
  schedules: AdminSchedule[];
  clinicNameById: Map<string, string>;
  loading: boolean;
  selectedDentistId: string;
  onSelect: (dentistId: string) => void;
}) {
  return (
    <section className="overflow-hidden rounded border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <p className="text-sm font-semibold text-slate-900">Doctors</p>
        <p className="text-xs text-slate-500">
          Working days and off days are computed from recurring schedule rows only.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2">Doctor</th>
              <th className="px-3 py-2">Contact</th>
              <th className="px-3 py-2">Specialization</th>
              <th className="px-3 py-2">Clinic</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Working Days</th>
              <th className="px-3 py-2">Off Days</th>
              <th className="px-3 py-2">Shift Hours</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                  Loading doctors...
                </td>
              </tr>
            ) : dentists.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                  No doctors found.
                </td>
              </tr>
            ) : (
              dentists.map((doctor) => {
                const user = users.get(doctor.id);
                const summary = summarizeDoctorSchedule(doctor.id, schedules);
                const active = user ? toActiveBoolean(user.is_active) : true;
                const selected = selectedDentistId === doctor.id;

                return (
                  <tr
                    key={doctor.id}
                    onClick={() => onSelect(doctor.id)}
                    className={`cursor-pointer border-t border-slate-100 hover:bg-slate-50 ${
                      selected ? "bg-slate-100" : ""
                    }`}
                  >
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">{doctor.name}</p>
                      <p className="text-xs text-slate-500">ID {doctor.id}</p>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      <p>{doctor.email || "-"}</p>
                      <p className="text-xs">{doctor.phone || "-"}</p>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{doctor.specialty || "-"}</td>
                    <td className="px-3 py-3 text-slate-700">
                      {doctor.clinicId ? clinicNameById.get(doctor.clinicId) || doctor.clinicId : "Unassigned"}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {active ? "active" : "inactive"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {summary.workingDays.length ? summary.workingDays.join(", ") : "-"}
                      {summary.duplicateDays.length ? (
                        <p className="mt-1 text-[11px] text-amber-700">Duplicates: {summary.duplicateDays.join(", ")}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {summary.offDays.length ? summary.offDays.join(", ") : "-"}
                    </td>
                    <td className="max-w-[280px] px-3 py-3 text-xs leading-5 text-slate-600">
                      {summary.shiftSummary}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DoctorDetailPanel({
  dentist,
  user,
  clinics,
  schedules,
  onSaved,
}: {
  dentist: AdminDentist | null;
  user: AdminUser | null;
  clinics: Clinic[];
  schedules: AdminSchedule[];
  onSaved: () => void;
}) {
  const [specialization, setSpecialization] = useState("");
  const [clinicId, setClinicId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [dayState, setDayState] = useState<Record<ScheduleDayOfWeek, DayScheduleState>>(
    {} as Record<ScheduleDayOfWeek, DayScheduleState>,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMessage, setOkMessage] = useState("");
  const [dateFrom, setDateFrom] = useState(() => todayIso());
  const [dateTo, setDateTo] = useState(() => todayIso());
  const [slotPreview, setSlotPreview] = useState<DoctorSlotGenerationResult | null>(null);
  const [slotBusy, setSlotBusy] = useState<"preview" | "generate" | null>(null);
  const [slotError, setSlotError] = useState("");
  const [slotMessage, setSlotMessage] = useState("");
  const [confirmAction, setConfirmAction] = useState<null | {
    title: string;
    body: string;
    confirmLabel?: string;
    run: () => Promise<void>;
  }>(null);

  useEffect(() => {
    if (!dentist) return;
    setSpecialization(dentist.specialty || "");
    setClinicId(dentist.clinicId || "");
    setIsActive(user ? toActiveBoolean(user.is_active) : true);
    setDayState(buildScheduleState(dentist.id, schedules));
    setError("");
    setOkMessage("");
    setSlotPreview(null);
    setSlotError("");
    setSlotMessage("");
  }, [dentist?.id, schedules, user?.is_active]);

  const duplicateDays = useMemo(
    () => DAYS.filter((day) => (dayState[day.code]?.duplicateCount || 0) > 1),
    [dayState],
  );
  const invalidDateRange = !dateFrom || !dateTo || dateFrom > dateTo || dateFrom < todayIso();
  const canGenerateSlots =
    Boolean(dentist?.clinicId) &&
    !invalidDateRange &&
    duplicateDays.length === 0 &&
    (slotPreview?.duplicate_schedule_warnings.length || 0) === 0 &&
    !slotBusy &&
    Boolean(slotPreview);

  const updateDay = (day: ScheduleDayOfWeek, patch: Partial<DayScheduleState>) => {
    setDayState((current) => ({
      ...current,
      [day]: {
        ...(current[day] || defaultDayState()),
        ...patch,
      },
    }));
  };

  const validateDoctorChanges = () => {
    if (!dentist) return "Select a doctor first.";
      for (const day of DAYS) {
        const state = dayState[day.code] || defaultDayState();
        if (!state.enabled || state.duplicateCount > 1) {
          continue;
        }
        const start = toMinutes(state.startTime);
        const end = toMinutes(state.endTime);
        if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
          return `${day.label}: end time must be after start time.`;
        }
        if (Number(state.slotDuration) < 5) {
          return `${day.label}: slot duration must be at least 5 minutes.`;
        }
        if (Number(state.breakDuration) < 0) {
          return `${day.label}: break duration cannot be negative.`;
        }
        if (state.enabled && !clinicId) {
          return "Assign the doctor to a clinic before enabling weekly schedules.";
        }
      }
      return "";
  };

  const requestSave = () => {
    const validationMessage = validateDoctorChanges();
    setError(validationMessage);
    setOkMessage("");
    if (validationMessage) return;

    setConfirmAction({
      title: "Save doctor changes?",
      body: "Are you sure you want to save this doctor's clinic assignment, active status, specialization, and weekly recurring schedule changes?",
      confirmLabel: "Confirm",
      run: save,
    });
  };

  const save = async () => {
    if (!dentist) return;
    const validationMessage = validateDoctorChanges();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    setSaving(true);
    setError("");
    setOkMessage("");

    try {

      if (specialization.trim() !== (dentist.specialty || "")) {
        await adminApi.updateDentist(dentist.id, {
          specialization: specialization.trim() || null,
        });
      }

      if (clinicId && clinicId !== dentist.clinicId) {
        await adminApi.assignDentistClinic(dentist.id, clinicId);
      }

      if (user && isActive !== toActiveBoolean(user.is_active)) {
        await adminApi.setUserActive(dentist.id, isActive);
      }

      for (const day of DAYS) {
        const state = dayState[day.code] || defaultDayState();
        if (state.duplicateCount > 1) {
          continue;
        }

        if (state.enabled) {
          const payload = {
            clinic_id: clinicId,
            dentist_id: dentist.id,
            day_of_week: day.code,
            start_time: timeForApi(state.startTime),
            end_time: timeForApi(state.endTime),
            slot_duration: Number(state.slotDuration || 30),
            break_duration: Number(state.breakDuration || 0),
          };
          if (state.scheduleId) {
            await adminApi.updateSchedule(state.scheduleId, payload);
          } else {
            await adminApi.createSchedule(payload);
          }
        } else if (state.scheduleId) {
          await adminApi.deleteSchedule(state.scheduleId);
        }
      }

      setOkMessage("Doctor control settings saved. Dated slots were not generated.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save doctor control settings");
    } finally {
      setSaving(false);
    }
  };

  const previewSlots = async () => {
    if (!dentist) return;
    setSlotBusy("preview");
    setSlotError("");
    setSlotMessage("");
    setSlotPreview(null);
    try {
      const result = await adminApi.previewDoctorSlots(dentist.id, {
        date_from: dateFrom,
        date_to: dateTo,
      });
      setSlotPreview(result);
      setSlotMessage("Preview ready. No slots were inserted.");
    } catch (err) {
      setSlotError(err instanceof Error ? err.message : "Failed to preview slots");
    } finally {
      setSlotBusy(null);
    }
  };

  const requestGenerateSlots = () => {
    setConfirmAction({
      title: "Generate appointment slots?",
      body: "Are you sure you want to generate dated appointment slots for this doctor and date range?",
      confirmLabel: "Confirm",
      run: generateSlots,
    });
  };

  const generateSlots = async () => {
    if (!dentist || !slotPreview) return;
    setSlotBusy("generate");
    setSlotError("");
    setSlotMessage("");
    try {
      const result = await adminApi.generateDoctorSlots(dentist.id, {
        date_from: dateFrom,
        date_to: dateTo,
      });
      setSlotPreview(result);
      setSlotMessage(`${result.inserted_slot_count || 0} appointment slot(s) generated.`);
    } catch (err) {
      setSlotError(err instanceof Error ? err.message : "Failed to generate slots");
    } finally {
      setSlotBusy(null);
    }
  };

  if (!dentist) {
    return (
      <section className="rounded border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Select a doctor to manage their profile and recurring weekly schedule.
      </section>
    );
  }

  return (
    <section className="rounded border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <p className="text-sm font-semibold text-slate-900">{dentist.name}</p>
        <p className="text-xs text-slate-500">
          Weekly schedules define recurring availability only. Dated slots are managed separately.
        </p>
      </div>

      <div className="space-y-5 p-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs text-slate-600">
            Specialization
            <input
              value={specialization}
              onChange={(event) => setSpecialization(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
              placeholder="General Dentistry"
            />
          </label>

          <label className="text-xs text-slate-600">
            Clinic assignment
            <select
              value={clinicId}
              onChange={(event) => setClinicId(event.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="">Unassigned</option>
              {clinics.map((clinic) => (
                <option key={clinic.id} value={clinic.id}>
                  {clinic.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
          Active doctor account
        </label>

        {duplicateDays.length ? (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Duplicate recurring schedule rows exist for {duplicateDays.map((day) => day.label).join(", ")}.
            Doctor Control will show the first row but will not auto-delete duplicates. Resolve them manually before editing those days here.
          </div>
        ) : null}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">Weekly recurring schedules</p>
            <p className="text-xs text-slate-500">Off day = no schedule row</p>
          </div>

          <div className="space-y-2">
            {DAYS.map((day) => {
              const state = dayState[day.code] || defaultDayState();
              const locked = state.duplicateCount > 1;

              return (
                <div
                  key={day.code}
                  className={`rounded border px-3 py-3 ${
                    locked ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={state.enabled}
                        disabled={locked}
                        onChange={(event) => updateDay(day.code, { enabled: event.target.checked })}
                      />
                      {day.label}
                    </label>
                    <span className="text-xs text-slate-500">
                      {locked ? `${state.duplicateCount} duplicate rows` : state.enabled ? "Working day" : "Off day"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <label className="text-xs text-slate-600">
                      Start
                      <input
                        type="time"
                        value={state.startTime}
                        disabled={!state.enabled || locked}
                        onChange={(event) => updateDay(day.code, { startTime: event.target.value })}
                        className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-100"
                      />
                    </label>
                    <label className="text-xs text-slate-600">
                      End
                      <input
                        type="time"
                        value={state.endTime}
                        disabled={!state.enabled || locked}
                        onChange={(event) => updateDay(day.code, { endTime: event.target.value })}
                        className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-100"
                      />
                    </label>
                    <label className="text-xs text-slate-600">
                      Slot min
                      <input
                        type="number"
                        min={5}
                        value={state.slotDuration}
                        disabled={!state.enabled || locked}
                        onChange={(event) => updateDay(day.code, { slotDuration: Number(event.target.value) })}
                        className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-100"
                      />
                    </label>
                    <label className="text-xs text-slate-600">
                      Break min
                      <input
                        type="number"
                        min={0}
                        value={state.breakDuration}
                        disabled={!state.enabled || locked}
                        onChange={(event) => updateDay(day.code, { breakDuration: Number(event.target.value) })}
                        className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-100"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">
          Saving weekly schedules updates recurring availability only. This page does not generate or modify dated
          appointment slots in <code>time_slots</code>.
        </div>

        <section className="rounded border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-3 py-2">
            <p className="text-sm font-semibold text-slate-900">Generate dated appointment slots</p>
            <p className="text-xs text-slate-500">
              Explicitly creates missing <code>time_slots</code> from this doctor's weekly schedules.
            </p>
          </div>
          <div className="space-y-3 p-3">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs text-slate-600">
                Date from
                <input
                  type="date"
                  min={todayIso()}
                  value={dateFrom}
                  onChange={(event) => {
                    setDateFrom(event.target.value);
                    setSlotPreview(null);
                  }}
                  className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-slate-600">
                Date to
                <input
                  type="date"
                  min={dateFrom || todayIso()}
                  value={dateTo}
                  onChange={(event) => {
                    setDateTo(event.target.value);
                    setSlotPreview(null);
                  }}
                  className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
                />
              </label>
            </div>

            {!dentist.clinicId ? (
              <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Assign this doctor to a clinic before generating dated slots.
              </div>
            ) : null}
            {invalidDateRange ? (
              <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Select a valid future date range.
              </div>
            ) : null}
            {duplicateDays.length ? (
              <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Resolve duplicate weekly schedule rows before generating slots.
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void previewSlots()}
                disabled={slotBusy !== null || invalidDateRange || !dentist.clinicId}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {slotBusy === "preview" ? "Previewing..." : "Preview Slots"}
              </button>
              <button
                type="button"
                onClick={requestGenerateSlots}
                disabled={!canGenerateSlots}
                className="rounded bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
              >
                {slotBusy === "generate" ? "Generating..." : "Generate slots"}
              </button>
            </div>

            {slotPreview ? <SlotGenerationSummary result={slotPreview} /> : null}
            {slotError ? (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {slotError}
              </div>
            ) : null}
            {slotMessage ? (
              <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {slotMessage}
              </div>
            ) : null}
          </div>
        </section>

        {error ? (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </div>
        ) : null}
        {okMessage ? (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {okMessage}
          </div>
        ) : null}

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={requestSave}
            disabled={saving}
            className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save doctor changes"}
          </button>
        </div>
      </div>
      <ConfirmActionDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || "Confirm action"}
        body={confirmAction?.body || "Are you sure you want to continue?"}
        confirmLabel={confirmAction?.confirmLabel}
        busy={saving || slotBusy !== null}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          void action?.run();
        }}
      />
    </section>
  );
}

function SlotGenerationSummary({ result }: { result: DoctorSlotGenerationResult }) {
  const stats = [
    ["Working dates", result.working_dates_count],
    ["Slots to create", result.generated_slot_count],
    ["Off-day skips", result.skipped_off_day_count],
    ["Duplicate skips", result.skipped_duplicate_count],
    ["Booked/blocked conflicts", result.skipped_booked_blocked_conflicts],
    ["Inserted", result.inserted_slot_count ?? "-"],
  ];

  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded border border-slate-200 bg-white px-3 py-2">
            <p className="text-[11px] text-slate-500">{label}</p>
            <p className="text-lg font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      {result.duplicate_schedule_warnings.length ? (
        <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Duplicate weekly schedules:{" "}
          {result.duplicate_schedule_warnings
            .map((warning) => `${DAY_LABEL[warning.day_of_week] || warning.day_of_week} (${warning.count})`)
            .join(", ")}
        </div>
      ) : null}

      {result.skipped_details?.length ? (
        <details className="mt-3 text-xs text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">Skipped interval details</summary>
          <div className="mt-2 max-h-36 overflow-auto rounded border border-slate-200 bg-white">
            {result.skipped_details.slice(0, 20).map((item, index) => (
              <div key={`${item.slot_date}-${item.start_time}-${index}`} className="border-b border-slate-100 px-3 py-1.5 last:border-0">
                {item.slot_date} {item.start_time.slice(0, 5)}-{item.end_time.slice(0, 5)}: {item.reason}
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
