import { useEffect, useState } from 'react';
import { Calendar, Clock, User } from 'lucide-react';
import { mockApi, Appointment } from '../services/mockApi';

const statusLabel = (status: Appointment['status']) => {
  if (status === 'confirmed') return 'Confirmed';
  if (status === 'completed') return 'Completed';
  if (status === 'cancelled') return 'Cancelled';
  return status;
};

export function Appointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming'>('all');

  useEffect(() => {
    mockApi.getAppointments().then((data) => {
      setAppointments(data);
      setLoading(false);
    });
  }, []);

  const handleStatusChange = async (appointmentId: string, status: Appointment['status']) => {
    try {
      const updated = await mockApi.updateAppointmentStatus(appointmentId, status);
      setAppointments(appointments.map(a => a.id === appointmentId ? updated : a));
    } catch (error) {
      console.error('Failed to update appointment status:', error);
    }
  };

  const filteredAppointments = appointments.filter((appointment) => {
    if (filter === 'today') {
      return appointment.date === '2026-05-03';
    }
    if (filter === 'upcoming') {
      return new Date(appointment.date) >= new Date('2026-05-03');
    }
    return true;
  });

  const sortedAppointments = [...filteredAppointments].sort((a, b) => {
    const dateA = new Date(`${a.date}T${a.time}`);
    const dateB = new Date(`${b.date}T${b.time}`);
    return dateA.getTime() - dateB.getTime();
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white mb-6">Appointments</h1>

      <div className="flex gap-3 mb-6">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            filter === 'all' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          All
        </button>
        <button
          onClick={() => setFilter('today')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            filter === 'today' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          Today
        </button>
        <button
          onClick={() => setFilter('upcoming')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            filter === 'upcoming' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          Upcoming
        </button>
      </div>

      <div className="space-y-4">
        {sortedAppointments.map((appointment) => (
          <div key={appointment.id} className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-3">
                  <User className="text-white" size={20} />
                  <h3 className="font-['Inter:Bold',sans-serif] text-white text-[20px]">{appointment.patientName}</h3>
                </div>

                <div className="space-y-2 text-white/70 text-[14px]">
                  <div className="flex items-center gap-2">
                    <Calendar size={16} />
                    <span>{appointment.date}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock size={16} />
                    <span>{appointment.time}</span>
                  </div>
                  <p>Type: {appointment.type}</p>
                  {appointment.notes && <p>Notes: {appointment.notes}</p>}
                </div>
              </div>

              <div className="flex flex-col gap-2 items-end">
                <span className={`px-3 py-1 rounded text-sm font-['Inter:Medium',sans-serif] ${
                  appointment.status === 'confirmed' ? 'bg-green-500/20 text-green-300' :
                  appointment.status === 'completed' ? 'bg-purple-500/20 text-purple-300' :
                  appointment.status === 'cancelled' ? 'bg-red-500/20 text-red-300' :
                  'bg-yellow-500/20 text-yellow-300'
                }`}>
                  {statusLabel(appointment.status)}
                </span>

                <select
                  value={appointment.status}
                  onChange={(e) => handleStatusChange(appointment.id, e.target.value as Appointment['status'])}
                  className="bg-white/10 border border-white/50 rounded-lg px-3 py-1 text-white text-sm cursor-pointer hover:bg-white/20 transition-colors"
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      {sortedAppointments.length === 0 && (
        <div className="text-center text-white/70 py-12">
          <Calendar className="mx-auto mb-4" size={48} />
          <p>No appointments found.</p>
        </div>
      )}
    </div>
  );
}
