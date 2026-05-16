// Minimal dev-admin dashboard. Reads /api/admin/dashboard for counts.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { adminApi, type AdminDashboard } from "../services/adminApi";

export function DevAdminHome() {
  const [stats, setStats] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await adminApi.dashboard();
        if (!cancelled) setStats(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load dashboard");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Admin · Dev Dashboard</h1>
        <p className="text-sm text-slate-600">
          Temporary internal tool. Uses the real <code>/api/admin/*</code> endpoints
          (JWT-protected, role=admin).
        </p>
      </header>

      {error ? (
        <div className="mb-4 rounded border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Patients" value={stats?.users.patients ?? "—"} />
        <StatCard label="Dentists" value={stats?.users.dentists ?? "—"} />
        <StatCard label="Admins" value={stats?.users.admins ?? "—"} />
        <StatCard label="Clinics" value={stats?.clinics ?? "—"} />
        <StatCard label="Appointments today" value={stats?.appointments_today ?? "—"} />
        <StatCard label="Pending reviews" value={stats?.pending_reviews ?? "—"} />
        <StatCard label="Open message reports" value={stats?.open_message_reports ?? "—"} />
      </div>

      <section className="mt-8 rounded border border-slate-200 bg-white p-4">
        <p className="text-sm font-semibold">Shortcuts</p>
        <ul className="mt-2 grid grid-cols-1 gap-2 text-sm md:grid-cols-3">
          <li>
            <Link to="/admin/users" className="text-sky-700 hover:underline">
              Create / manage users →
            </Link>
          </li>
          <li>
            <Link to="/admin/clinics" className="text-sky-700 hover:underline">
              Create / edit clinics →
            </Link>
          </li>
          <li>
            <Link to="/admin/schedules" className="text-sky-700 hover:underline">
              Manage dentist schedules →
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded border border-slate-200 bg-white p-3">
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}
