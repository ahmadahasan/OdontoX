import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Calendar, Users, FileText, Clock } from 'lucide-react';
import { mockApi, DashboardData } from '../services/mockApi';
import { getStoredUser } from '../lib/auth';

function formatDoctorName(name?: string | null) {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return 'Doctor';
  }
  return /^dr\.?\s*/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const doctorName = formatDoctorName(getStoredUser()?.full_name);

  useEffect(() => {
    mockApi.getDashboard().then((dashboardData) => {
      setData(dashboardData);
      setLoading(false);
    });
  }, []);

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  const visibleRecentActivity = showAllActivity
    ? data.recentActivity
    : data.recentActivity.slice(0, 5);

  return (
    <div className="p-8">
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white mb-8">Welcome back, {doctorName}</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
          <div className="flex items-center gap-3 mb-2">
            <Calendar className="text-white" size={24} />
            <span className="font-['Inter:Medium',sans-serif] text-white/70 text-[14px]">Today's Appointments</span>
          </div>
          <p className="font-['Inter:Bold',sans-serif] text-[36px] text-white">{data.todayAppointments}</p>
        </div>

        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
          <div className="flex items-center gap-3 mb-2">
            <FileText className="text-white" size={24} />
            <span className="font-['Inter:Medium',sans-serif] text-white/70 text-[14px]">Pending Reviews</span>
          </div>
          <p className="font-['Inter:Bold',sans-serif] text-[36px] text-white">{data.pendingReviews}</p>
        </div>

        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
          <div className="flex items-center gap-3 mb-2">
            <Users className="text-white" size={24} />
            <span className="font-['Inter:Medium',sans-serif] text-white/70 text-[14px]">Active Patients</span>
          </div>
          <p className="font-['Inter:Bold',sans-serif] text-[36px] text-white">{data.activePatients}</p>
        </div>

        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
          <div className="flex items-center gap-3 mb-2">
            <Clock className="text-white" size={24} />
            <span className="font-['Inter:Medium',sans-serif] text-white/70 text-[14px]">Quick Actions</span>
          </div>
          <Link to="/dentist/appointments" className="text-white hover:underline text-[14px]">
            View Schedule
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
          <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[24px] text-white mb-4">Upcoming Appointments</h2>
          <div className="space-y-3">
            {data.upcomingAppointments.map((appointment) => (
              <div key={appointment.id} className="bg-white/10 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <p className="font-['Inter:Bold',sans-serif] text-white">{appointment.patientName}</p>
                  <span className="text-white/70 text-[14px]">{appointment.time}</span>
                </div>
                <p className="text-white/70 text-[14px]">{appointment.type}</p>
                <p className="text-white/50 text-[12px] mt-1">{appointment.date}</p>
              </div>
            ))}
            <Link to="/dentist/appointments" className="block text-center text-white hover:underline mt-4">
              View All Appointments
            </Link>
          </div>
        </div>

        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
          <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[24px] text-white mb-4">Recent Activity</h2>
          <div className="space-y-3">
            {data.recentActivity.length === 0 ? (
              <div className="bg-white/10 rounded-lg p-4">
                <p className="text-white/70 text-[14px]">No recent activity yet.</p>
              </div>
            ) : (
              visibleRecentActivity.map((activity) => (
                <div key={activity.id} className="bg-white/10 rounded-lg p-4">
                  <p className="text-white text-[14px]">{activity.message}</p>
                  <p className="text-white/50 text-[12px] mt-1">
                    {new Date(activity.timestamp).toLocaleString()}
                  </p>
                </div>
              ))
            )}
            {data.recentActivity.length > 5 ? (
              <button
                type="button"
                onClick={() => setShowAllActivity((current) => !current)}
                className="block w-full text-center text-white hover:underline mt-4"
              >
                {showAllActivity ? 'Show Less' : 'View All'}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
