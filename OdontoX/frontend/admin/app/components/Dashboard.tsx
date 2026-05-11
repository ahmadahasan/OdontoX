import { Link } from 'react-router';
import { Building2, Users, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi, AdminDashboard } from '../services/adminApi';

export function Dashboard() {
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.dashboard().then(setDashboard).catch((err) => setError(err.message || 'Failed to load dashboard'));
  }, []);

  const stats = [
    { label: 'Total Clinics', value: String(dashboard?.clinics ?? '...'), icon: Building2, link: '/admin/clinics' },
    { label: 'Total Doctors', value: String(dashboard?.users.dentists ?? '...'), icon: UserPlus, link: '/admin/clinics' },
    { label: 'Total Patients', value: String(dashboard?.users.patients ?? '...'), icon: Users, link: '/admin/patients' },
  ];

  return (
    <div className="p-12">
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px] mb-2">
        Admin Dashboard
      </h1>
      <div className="h-[1px] bg-white w-full mb-12" />
      {error ? <div className="mb-6 rounded-lg border border-red-300/50 bg-red-500/20 p-4 text-white">{error}</div> : null}

      <div className="grid grid-cols-3 gap-8 mb-12">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            to={stat.link}
            className="bg-[rgba(217,217,217,0.25)] border border-white rounded-[24px] p-8 hover:bg-[rgba(217,217,217,0.35)] transition-colors"
          >
            <div className="flex items-center justify-between mb-4">
              <stat.icon size={40} color="white" opacity={0.8} />
            </div>
            <div className="font-['Inter:Bold',sans-serif] font-bold text-[48px] text-white mb-2">
              {stat.value}
            </div>
            <div className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.7)]">
              {stat.label}
            </div>
          </Link>
        ))}
      </div>

      <div className="bg-[rgba(217,217,217,0.25)] border border-white rounded-[24px] p-8">
        <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[24px] text-white mb-6">
          Quick Actions
        </h2>
        <div className="flex gap-4">
          <Link
            to="/admin/clinics?action=add"
            className="bg-white px-6 py-3 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] hover:bg-[rgba(255,255,255,0.9)] transition-colors"
          >
            Add New Clinic
          </Link>
        </div>
      </div>
    </div>
  );
}
