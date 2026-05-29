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
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Overview of users, clinics, appointments, and review queues.
        </p>
      </header>

      {error ? (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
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

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-[0_8px_28px_rgba(15,23,42,0.05)]">
        <p className="text-sm font-semibold text-slate-900">Shortcuts</p>
        <ul className="mt-3 grid grid-cols-1 gap-2 text-sm md:grid-cols-3">
          <li>
            <Link to="/admin/users" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sky-700 transition hover:border-sky-200 hover:bg-sky-50">
              Create / manage users →
            </Link>
          </li>
          <li>
            <Link to="/admin/clinics" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sky-700 transition hover:border-sky-200 hover:bg-sky-50">
              Create / edit clinics →
            </Link>
          </li>
          <li>
            <Link to="/admin/schedules" className="inline-flex rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sky-700 transition hover:border-sky-200 hover:bg-sky-50">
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
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-[0_8px_28px_rgba(15,23,42,0.05)]">
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}
