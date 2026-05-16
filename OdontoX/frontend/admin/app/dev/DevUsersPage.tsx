// Temporary /admin/users page: list, create (admin/dentist/patient), activate/deactivate, delete (soft).
import { useEffect, useMemo, useState } from "react";
import { adminApi, type AdminUser, type Clinic } from "../services/adminApi";

type Role = "admin" | "dentist" | "patient";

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
          <p className="text-sm text-slate-600">
            <code>GET /api/admin/users</code> · <code>POST /api/admin/users</code> ·{" "}
            <code>PATCH /api/admin/users/:id/status</code>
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
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  Loading…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  No users.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <UserRow key={u.id} user={u} onChanged={() => void refresh()} />
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function UserRow({ user, onChanged }: { user: AdminUser; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const isActive = Boolean(Number(user.is_active));

  const toggle = async () => {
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

  // Soft-delete: no DELETE /admin/users/:id endpoint exists, so we use the
  // documented PATCH /admin/users/:id/status with is_active=false.
  const softDelete = async () => {
    if (!confirm(`Deactivate (soft delete) user #${user.id} ${user.email}?`)) return;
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

  return (
    <tr className="border-t border-slate-100">
      <td className="px-3 py-2 tabular-nums text-slate-500">{user.id}</td>
      <td className="px-3 py-2">{user.full_name}</td>
      <td className="px-3 py-2 text-slate-600">{user.email}</td>
      <td className="px-3 py-2">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          {user.role_name}
        </span>
      </td>
      <td className="px-3 py-2 text-slate-600">{user.phone || "—"}</td>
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
    </tr>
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
  const [clinicId, setClinicId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  // Every role created from this dev dashboard uses local-auth (email +
  // password). Sending `password` for the dentist branch routes
  // admin.service.createUser through the same hashPassword() path used by
  // patient/admin: password_hash is set, the invitation-token branch is
  // skipped, and oauth_provider stays NULL — so the dentist can log in
  // immediately with email/password.
  const licenseRequired = role === "dentist";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setOkMsg("");
    if (!fullName.trim() || !email.trim()) {
      setError("Full name and email are required");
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
    setBusy(true);
    try {
      const payload: Parameters<typeof adminApi.createUser>[0] = {
        role,
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      };
      if (phone.trim()) payload.phone = phone.trim();
      if (licenseRequired) payload.license_number = licenseNumber.trim();
      if (clinicId) payload.clinic_id = clinicId;

      await adminApi.createUser(payload);
      setOkMsg(`User created (${role}): ${email}`);
      setFullName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setLicenseNumber("");
      setClinicId("");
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
        <label className="text-xs text-slate-600">
          Phone <span className="text-slate-400">(optional)</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+966500000000"
            className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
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

        <div className="md:col-span-3 flex items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Creating…" : "Create user"}
          </button>
          {okMsg ? <p className="text-xs text-emerald-700">{okMsg}</p> : null}
          {error ? <p className="text-xs text-rose-700">{error}</p> : null}
        </div>
      </form>
    </section>
  );
}
