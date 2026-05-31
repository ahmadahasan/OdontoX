// Temporary /admin/users page: list, create (admin/dentist/patient), activate/deactivate, delete (soft).
import { useEffect, useState } from "react";
import { adminApi, type AdminUser, type Clinic } from "../services/adminApi";
import { validatePhoneValue } from "../../../app/lib/countryCodes";
import { CountryPhoneInput } from "../../../app/components/CountryPhoneInput";
import {
  emptyLocationValue,
  LocationFields,
  type LocationValue,
  toLocationPayload,
  validateLocationValue,
} from "../components/LocationFields";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

type Role = "admin" | "dentist" | "patient";
const emailLooksValid = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const userRole = (user: AdminUser) => user.role || user.role_name || "unknown";
const locationFromDentist = (user: AdminUser): LocationValue => ({
  addressLabel: user.dentist_profile?.address_label || "",
  latitude: user.dentist_profile?.latitude == null ? "" : String(user.dentist_profile.latitude),
  longitude: user.dentist_profile?.longitude == null ? "" : String(user.dentist_profile.longitude),
  googlePlaceId: user.dentist_profile?.google_place_id || "",
});
const emptyLocationPayload = () => ({
  address_label: null,
  latitude: null,
  longitude: null,
  google_place_id: null,
});

function InheritedClinicLocation({ clinic }: { clinic: Clinic | undefined }) {
  return (
    <section className="rounded border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
      <p className="font-semibold">Inherited clinic location</p>
      <p>This doctor will use the selected clinic location.</p>
      <p className="mt-1 text-sky-800">
        {clinic?.addressLabel || "The selected clinic does not have a saved address yet."}
      </p>
      {clinic?.latitude != null && clinic?.longitude != null ? (
        <p className="text-xs text-sky-700">{clinic.latitude}, {clinic.longitude}</p>
      ) : null}
    </section>
  );
}

export function DevUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const [u, c] = await Promise.all([
        adminApi.users(),
        adminApi.clinics().catch(() => [] as Clinic[]), // safe: clinic CRUD may be 403 until phone is set
      ]);
      setUsers(u);
      setClinics(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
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
          <h1 className="text-2xl font-bold">Users</h1>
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

      <CreateUserForm clinics={clinics} onCreated={() => void refresh()} />

      <section className="rounded border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Phone</th>
              <th className="px-3 py-2">Dentist details</th>
              <th className="px-3 py-2">Status</th>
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
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  No users.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <UserRow key={u.id} user={u} clinics={clinics} onChanged={() => void refresh()} />
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function UserRow({ user, clinics, onChanged }: { user: AdminUser; clinics: Clinic[]; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmAction, setConfirmAction] = useState<null | {
    title: string;
    body: string;
    confirmLabel?: string;
    run: () => Promise<void>;
  }>(null);
  const isActive = Boolean(Number(user.is_active));
  const role = userRole(user);
  const clinic = clinics.find((item) => String(item.id) === String(user.dentist_profile?.clinic_id || ""));

  const performToggle = async () => {
    setBusy(true);
    try {
      await adminApi.setUserActive(user.id, !isActive);
      onChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update");
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    setConfirmAction({
      title: isActive ? "Deactivate account?" : "Activate account?",
      body: `Are you sure you want to ${isActive ? "deactivate" : "activate"} ${user.email}?`,
      confirmLabel: isActive ? "Deactivate" : "Activate",
      run: performToggle,
    });
  };

  // Soft-delete: no DELETE /admin/users/:id endpoint exists, so we use the
  // documented PATCH /admin/users/:id/status with is_active=false.
  const performSoftDelete = async () => {
    setBusy(true);
    try {
      await adminApi.setUserActive(user.id, false);
      onChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to deactivate");
    } finally {
      setBusy(false);
    }
  };

  const softDelete = () => {
    setConfirmAction({
      title: "Delete account?",
      body: `Are you sure you want to deactivate (soft delete) user #${user.id} ${user.email}?`,
      confirmLabel: "Confirm",
      run: performSoftDelete,
    });
  };

  return (
    <>
    <tr className="border-t border-slate-100">
      <td className="px-3 py-2 tabular-nums text-slate-500">{user.id}</td>
      <td className="px-3 py-2">{user.full_name}</td>
      <td className="px-3 py-2 text-slate-600">{user.email}</td>
      <td className="px-3 py-2">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          {role}
        </span>
      </td>
      <td className="px-3 py-2 text-slate-600">{user.phone || "—"}</td>
      <td className="px-3 py-2 text-slate-600">
        {role === "dentist" ? (
          <div className="grid gap-0.5">
            <span>{clinic?.name || "No clinic"}</span>
            <span>{user.dentist_profile?.specialization || "No specialization"}</span>
            <span>{clinic
              ? `Inherited location: ${clinic.addressLabel || "clinic address not saved"}`
              : `Custom location: ${user.dentist_profile?.address_label || "not saved"}`}</span>
            <span>
              Rating: {user.dentist_profile?.rating_count
                ? `${user.dentist_profile.rating_average ?? "—"} / 5 (${user.dentist_profile.rating_count})`
                : "No ratings"}
            </span>
          </div>
        ) : "—"}
      </td>
      <td className="px-3 py-2">
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-700"
          }`}
        >
          {isActive ? "active" : "inactive"}
        </span>
      </td>
      <td className="px-3 py-2 text-right">
        {role === "dentist" ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            disabled={busy}
            className="mr-2 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Edit
          </button>
        ) : null}
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          className="mr-2 rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {isActive ? "Deactivate" : "Activate"}
        </button>
        <button
          type="button"
          onClick={softDelete}
          disabled={busy}
          className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-50"
        >
          Delete
        </button>
      </td>
      {editing ? (
        <td className="p-0">
          <DentistEditDialog user={user} clinics={clinics} onClose={() => setEditing(false)} onSaved={onChanged} />
        </td>
      ) : null}
    </tr>
    <ConfirmActionDialog
      open={Boolean(confirmAction)}
      title={confirmAction?.title || "Confirm action"}
      body={confirmAction?.body || "Are you sure you want to continue?"}
      confirmLabel={confirmAction?.confirmLabel}
      busy={busy}
      onCancel={() => setConfirmAction(null)}
      onConfirm={() => {
        const action = confirmAction;
        setConfirmAction(null);
        void action?.run();
      }}
    />
    </>
  );
}

function DentistEditDialog({
  user,
  clinics,
  onClose,
  onSaved,
}: {
  user: AdminUser;
  clinics: Clinic[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const profile = user.dentist_profile;
  const [fullName, setFullName] = useState(user.full_name || "");
  const [email, setEmail] = useState(user.email || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [isActive, setIsActive] = useState(Boolean(Number(user.is_active)));
  const [licenseNumber, setLicenseNumber] = useState(profile?.license_number || "");
  const [specialization, setSpecialization] = useState(profile?.specialization || "");
  const [clinicId, setClinicId] = useState(profile?.clinic_id == null ? "" : String(profile.clinic_id));
  const [bio, setBio] = useState(profile?.bio || "");
  const [location, setLocation] = useState<LocationValue>(() => locationFromDentist(user));
  const [locationError, setLocationError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedClinic = clinics.find((clinic) => String(clinic.id) === clinicId);

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const nextLocationError = clinicId ? "" : validateLocationValue(location);
    setLocationError(nextLocationError);
    if (!fullName.trim()) {
      setError("Full name is required");
      return;
    }
    if (!emailLooksValid(email)) {
      setError("Enter a valid email address");
      return;
    }
    if (!licenseNumber.trim()) {
      setError("License number is required for dentists");
      return;
    }
    if (nextLocationError) {
      setError(nextLocationError);
      return;
    }
    const phoneValidation = validatePhoneValue(phone);
    if (!phoneValidation.valid) {
      setError(phoneValidation.message);
      return;
    }

    setConfirmOpen(true);
  };

  const [confirmOpen, setConfirmOpen] = useState(false);

  const performSave = async () => {
    const phoneValidation = validatePhoneValue(phone);
    setBusy(true);
    setError("");
    try {
      await adminApi.updateUser(user.id, {
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phoneValidation.value || null,
      });
      await adminApi.updateDentist(user.id, {
        clinic_id: clinicId || null,
        license_number: licenseNumber.trim(),
        specialization: specialization.trim() || null,
        bio: bio.trim() || null,
        ...(clinicId ? emptyLocationPayload() : toLocationPayload(location)),
      });
      if (isActive !== Boolean(Number(user.is_active))) {
        await adminApi.setUserActive(user.id, isActive);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update dentist");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/55 p-4" role="dialog" aria-modal="true">
      <div className="mx-auto my-6 w-full max-w-4xl rounded-lg bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Edit dentist</h2>
            <p className="text-sm text-slate-500">Password is unchanged here. Use the account recovery flow for password changes.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded border border-slate-300 px-2 py-1 text-sm">
            Close
          </button>
        </div>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={save}>
          <TextField label="Full name" value={fullName} onChange={setFullName} required disabled={busy} />
          <TextField label="Email" type="email" value={email} onChange={setEmail} required disabled={busy} />
          <CountryPhoneInput label="Phone" value={phone} onChange={setPhone} disabled={busy} tone="light" />
          <TextField label="License #" value={licenseNumber} onChange={setLicenseNumber} required disabled={busy} />
          <TextField label="Specialization" value={specialization} onChange={setSpecialization} disabled={busy} />
          <label className="text-xs text-slate-600">
            Clinic
            <select
              value={clinicId}
              onChange={(event) => setClinicId(event.target.value)}
              disabled={busy}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-2 text-sm"
            >
              <option value="">No clinic</option>
              {clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-600 md:col-span-2">
            Bio
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              disabled={busy}
              rows={3}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} disabled={busy} />
            Active account
          </label>
          <div className="md:col-span-2">
            {clinicId ? (
              <InheritedClinicLocation clinic={selectedClinic} />
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Custom doctor location</p>
                <LocationFields value={location} onChange={setLocation} disabled={busy} error={locationError} tone="light" />
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 md:col-span-2">
            <button type="submit" disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? "Saving..." : "Save dentist"}
            </button>
            {error ? <p className="text-sm text-rose-700">{error}</p> : null}
          </div>
        </form>
        <ConfirmActionDialog
          open={confirmOpen}
          title="Save dentist changes?"
          body="Are you sure you want to save these dentist account, clinic assignment, active status, and location changes?"
          busy={busy}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            void performSave();
          }}
        />
      </div>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="text-xs text-slate-600">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        disabled={disabled}
        className="mt-1 block w-full rounded border border-slate-300 px-2 py-2 text-sm"
      />
    </label>
  );
}

function CreateUserForm({
  clinics,
  onCreated,
}: {
  clinics: Clinic[];
  onCreated: () => void;
}) {
  const [role, setRole] = useState<Role>("patient");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [bio, setBio] = useState("");
  const [clinicId, setClinicId] = useState<string>("");
  const [location, setLocation] = useState<LocationValue>(emptyLocationValue);
  const [locationError, setLocationError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Every role created from this dev dashboard uses local-auth (email +
  // password). Sending `password` for the dentist branch routes
  // admin.service.createUser through the same hashPassword() path used by
  // patient/admin: password_hash is set, the invitation-token branch is
  // skipped, and oauth_provider stays NULL — so the dentist can log in
  // immediately with email/password.
  const licenseRequired = role === "dentist";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setOkMsg("");
    const nextLocationError = role === "dentist" && !clinicId ? validateLocationValue(location) : "";
    setLocationError(nextLocationError);
    if (!fullName.trim() || !email.trim()) {
      setError("Full name and email are required");
      return;
    }
    if (!emailLooksValid(email)) {
      setError("Enter a valid email address");
      return;
    }
    if (!password.trim()) {
      setError("Password is required");
      return;
    }
    if (licenseRequired && !licenseNumber.trim()) {
      setError("License number is required for dentists");
      return;
    }
    if (nextLocationError) {
      setError(nextLocationError);
      return;
    }
    const phoneValidation = validatePhoneValue(phone);
    if (!phoneValidation.valid) {
      setError(phoneValidation.message);
      return;
    }
    setConfirmOpen(true);
  };

  const createAccount = async () => {
    const phoneValidation = validatePhoneValue(phone);
    setBusy(true);
    try {
      const payload: Parameters<typeof adminApi.createUser>[0] = {
        role,
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      };
      if (phoneValidation.value) payload.phone = phoneValidation.value;
      if (licenseRequired) {
        payload.license_number = licenseNumber.trim();
        payload.specialization = specialization.trim();
        payload.bio = bio.trim() || null;
        Object.assign(payload, clinicId ? emptyLocationPayload() : toLocationPayload(location));
      }
      if (clinicId) payload.clinic_id = clinicId;

      await adminApi.createUser(payload);
      setOkMsg(`User created (${role}): ${email}`);
      setFullName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setLicenseNumber("");
      setSpecialization("");
      setBio("");
      setClinicId("");
      setLocation(emptyLocationValue());
      setLocationError("");
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mb-6 rounded border border-slate-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold">Create account</p>
      <form className="grid grid-cols-1 gap-3 md:grid-cols-3" onSubmit={submit}>
        <label className="text-xs text-slate-600">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            <option value="patient">patient</option>
            <option value="dentist">dentist</option>
            <option value="admin">admin</option>
          </select>
        </label>
        <label className="text-xs text-slate-600 md:col-span-2">
          Full name
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Jane Doe"
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="text-xs text-slate-600 md:col-span-2">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@example.com"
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
        <label className="text-xs text-slate-600">
          Password
          <input
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="min 6 chars"
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        {licenseRequired ? (
          <label className="text-xs text-slate-600">
            License #
            <input
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              placeholder="DENT-12345"
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
        ) : null}
        {licenseRequired ? (
          <label className="text-xs text-slate-600">
            Specialization <span className="text-slate-400">(optional)</span>
            <input
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              placeholder="Pediatric dentistry"
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
        ) : null}
        {licenseRequired ? (
          <label className="text-xs text-slate-600">
            Clinic <span className="text-slate-400">(optional)</span>
            <select
              value={clinicId}
              onChange={(e) => setClinicId(e.target.value)}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="">— none —</option>
              {clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {licenseRequired ? (
          <label className="text-xs text-slate-600 md:col-span-3">
            Bio <span className="text-slate-400">(optional)</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
        ) : null}
        {licenseRequired ? (
          <div className="md:col-span-3">
            {clinicId ? (
              <InheritedClinicLocation clinic={clinics.find((clinic) => String(clinic.id) === clinicId)} />
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Custom doctor location</p>
                <LocationFields value={location} onChange={setLocation} disabled={busy} error={locationError} tone="light" />
              </div>
            )}
          </div>
        ) : null}

        <div className="md:col-span-3 flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
          {okMsg ? <p className="mr-auto text-xs text-emerald-700">{okMsg}</p> : null}
          {error ? <p className="mr-auto text-xs text-rose-700">{error}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {busy ? "Creating..." : "Create account"}
          </button>
        </div>
      </form>
      <ConfirmActionDialog
        open={confirmOpen}
        title="Create account?"
        body="Are you sure you want to create this account?"
        busy={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void createAccount();
        }}
      />
    </section>
  );
}
