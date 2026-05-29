// Temporary /admin/clinics page: list / create / edit / delete clinics +
// reassign a dentist to a clinic via /api/admin/dentists/:id/clinic.
import { useEffect, useMemo, useState } from "react";
import {
  adminApi,
  type AdminDentist,
  type Clinic,
} from "../services/adminApi";
import { validatePhoneValue } from "../../../app/lib/countryCodes";
import { CountryPhoneInput } from "../../../app/components/CountryPhoneInput";
import {
  emptyLocationValue,
  LocationFields,
  type LocationValue,
  toLocationPayload,
  validateLocationValue,
} from "../components/LocationFields";

export function DevClinicsPage() {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [dentists, setDentists] = useState<AdminDentist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const [c, d] = await Promise.all([
        adminApi.clinics(),
        adminApi.dentists().catch(() => [] as AdminDentist[]),
      ]);
      setClinics(c);
      setDentists(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load clinics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <div>
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Clinics</h1>
          <p className="text-sm text-slate-600">
            <code>/api/clinics</code> CRUD ·{" "}
            <code>/api/admin/dentists/:id/clinic</code> assignment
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

      <CreateClinicForm onCreated={() => void refresh()} />

      <section className="mb-6 rounded border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Phone</th>
              <th className="px-3 py-2">Address</th>
              <th className="px-3 py-2">Rating</th>
              <th className="px-3 py-2">Dentists</th>
              <th className="px-3 py-2">Patients</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  Loading…
                </td>
              </tr>
            ) : clinics.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  No clinics yet.
                </td>
              </tr>
            ) : (
              clinics.map((c) => (
                <ClinicRow key={c.id} clinic={c} onChanged={() => void refresh()} />
              ))
            )}
          </tbody>
        </table>
      </section>

      <AssignDentistPanel
        clinics={clinics}
        dentists={dentists}
        onAssigned={() => void refresh()}
      />
    </div>
  );
}

function ClinicRow({ clinic, onChanged }: { clinic: Clinic; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(clinic.name);
  const [busy, setBusy] = useState(false);
  const [location, setLocation] = useState<LocationValue>({
    addressLabel: clinic.addressLabel || "",
    latitude: clinic.latitude == null ? "" : String(clinic.latitude),
    longitude: clinic.longitude == null ? "" : String(clinic.longitude),
    googlePlaceId: clinic.googlePlaceId || "",
  });
  const [locationError, setLocationError] = useState("");

  const save = async () => {
    const nextLocationError = validateLocationValue(location);
    setLocationError(nextLocationError);
    if (nextLocationError) return;
    setBusy(true);
    try {
      const locationPayload = toLocationPayload(location);
      await adminApi.updateClinic(clinic.id, {
        name: name.trim(),
        address_label: locationPayload.address_label,
        latitude: locationPayload.latitude,
        longitude: locationPayload.longitude,
        ...(location.googlePlaceId.trim() ? { google_place_id: locationPayload.google_place_id } : {}),
      });
      setEditing(false);
      onChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update clinic");
    } finally {
      setBusy(false);
    }
  };

  const del = async () => {
    if (!confirm(`Delete clinic #${clinic.id} "${clinic.name}"? This is permanent.`)) return;
    setBusy(true);
    try {
      await adminApi.deleteClinic(clinic.id);
      onChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete clinic");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <tr className="border-t border-slate-100 align-top">
      <td className="px-3 py-2 tabular-nums text-slate-500">{clinic.id}</td>
      <td className="px-3 py-2">
        {editing ? (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
          />
        ) : (
          clinic.name
        )}
      </td>
      <td className="px-3 py-2 text-slate-600">{clinic.phone || "—"}</td>
      <td className="max-w-[240px] px-3 py-2 text-slate-600">{clinic.addressLabel || "Not listed"}</td>
      <td className="px-3 py-2 whitespace-nowrap text-slate-600">
        {clinic.ratingAverage != null && Number(clinic.ratingCount || 0) > 0
          ? `${clinic.ratingAverage.toFixed(1)} / 5 (${clinic.ratingCount})`
          : "No ratings"}
      </td>
      <td className="px-3 py-2 tabular-nums">{clinic.doctorCount}</td>
      <td className="px-3 py-2 tabular-nums">{clinic.patientCount}</td>
      <td className="px-3 py-2 text-right">
        {editing ? (
          <>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="mr-2 rounded border border-emerald-300 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setName(clinic.name);
                setLocation({
                  addressLabel: clinic.addressLabel || "",
                  latitude: clinic.latitude == null ? "" : String(clinic.latitude),
                  longitude: clinic.longitude == null ? "" : String(clinic.longitude),
                  googlePlaceId: clinic.googlePlaceId || "",
                });
                setLocationError("");
              }}
              className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mr-2 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={del}
              disabled={busy}
              className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              Delete
            </button>
          </>
        )}
      </td>
    </tr>
    {editing ? (
      <tr className="border-t border-slate-100 bg-slate-50/70">
        <td colSpan={8} className="px-3 py-3">
          <LocationFields
            value={location}
            onChange={setLocation}
            disabled={busy}
            error={locationError}
            tone="light"
          />
        </td>
      </tr>
    ) : null}
    </>
  );
}

function CreateClinicForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [location, setLocation] = useState<LocationValue>(emptyLocationValue);
  const [locationError, setLocationError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setOkMsg("");
    if (!name.trim()) {
      setError("Clinic name is required");
      return;
    }
    const phoneValidation = validatePhoneValue(phone);
    if (!phoneValidation.valid) {
      setError(phoneValidation.message);
      return;
    }
    const nextLocationError = validateLocationValue(location);
    setLocationError(nextLocationError);
    if (nextLocationError) return;
    setBusy(true);
    try {
      await adminApi.createClinic({
        name: name.trim(),
        phone: phoneValidation.value,
        ...toLocationPayload(location),
      });
      setOkMsg(`Clinic created: ${name.trim()}`);
      setName("");
      setPhone("");
      setLocation(emptyLocationValue());
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create clinic");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 rounded border border-slate-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold">Create clinic</p>
      <form className="grid grid-cols-1 gap-3 md:grid-cols-3" onSubmit={submit}>
        <label className="text-xs text-slate-600 md:col-span-2">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="OdontoX Test Clinic"
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <CountryPhoneInput
          label="Phone (optional)"
          value={phone}
          onChange={setPhone}
          disabled={busy}
          tone="light"
        />
        <div className="md:col-span-3">
          <LocationFields
            value={location}
            onChange={setLocation}
            disabled={busy}
            error={locationError}
            tone="light"
          />
        </div>
        <div className="md:col-span-3 flex items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-[#2C5EAD] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#245093] disabled:opacity-50"
          >
            {busy ? "Creating…" : "Create clinic"}
          </button>
          {okMsg ? <p className="text-xs text-emerald-700">{okMsg}</p> : null}
          {error ? <p className="text-xs text-rose-700">{error}</p> : null}
        </div>
      </form>
    </section>
  );
}

function AssignDentistPanel({
  clinics,
  dentists,
  onAssigned,
}: {
  clinics: Clinic[];
  dentists: AdminDentist[];
  onAssigned: () => void;
}) {
  const [dentistId, setDentistId] = useState("");
  const [clinicId, setClinicId] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (!dentistId || !clinicId) {
      setMsg("Select both a dentist and a clinic");
      return;
    }
    setBusy(true);
    try {
      await adminApi.assignDentistClinic(dentistId, clinicId);
      setMsg("Assignment saved.");
      onAssigned();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to assign");
    } finally {
      setBusy(false);
    }
  };

  const dentistOptions = useMemo(
    () =>
      dentists
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((d) => ({ value: d.id, label: `${d.name} (${d.email})` })),
    [dentists],
  );

  return (
    <section className="rounded border border-slate-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold">Assign dentist → clinic</p>
      <form className="grid grid-cols-1 gap-3 md:grid-cols-3" onSubmit={submit}>
        <label className="text-xs text-slate-600">
          Dentist
          <select
            value={dentistId}
            onChange={(e) => setDentistId(e.target.value)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            <option value="">— select —</option>
            {dentistOptions.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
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
        <div className="flex items-end gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-[#2C5EAD] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#245093] disabled:opacity-50"
          >
            {busy ? "Assigning…" : "Assign"}
          </button>
          {msg ? <p className="text-xs text-slate-700">{msg}</p> : null}
        </div>
      </form>
    </section>
  );
}
