import { useEffect, useState } from 'react';
import { Clock, Plus, Trash2, Calendar } from 'lucide-react';
import { mockApi, Schedule, Slot } from '../services/mockApi';

export function Schedules() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'schedules' | 'slots'>('schedules');
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [showSlotForm, setShowSlotForm] = useState(false);

  useEffect(() => {
    Promise.all([
      mockApi.getSchedules(),
      mockApi.getSlots(),
    ]).then(([schedulesData, slotsData]) => {
      setSchedules(schedulesData);
      setSlots(slotsData);
      setLoading(false);
    });
  }, []);

  const handleCreateSchedule = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const schedule = await mockApi.createSchedule({
      dayOfWeek: formData.get('dayOfWeek') as string,
      startTime: formData.get('startTime') as string,
      endTime: formData.get('endTime') as string,
      isActive: true,
    });
    setSchedules([...schedules, schedule]);
    setShowScheduleForm(false);
    e.currentTarget.reset();
  };

  const handleToggleSchedule = async (scheduleId: string) => {
    const schedule = schedules.find(s => s.id === scheduleId);
    if (!schedule) return;

    const updated = await mockApi.updateSchedule(scheduleId, {
      isActive: !schedule.isActive,
    });
    setSchedules(schedules.map(s => s.id === scheduleId ? updated : s));
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    if (!confirm('Are you sure you want to delete this schedule?')) return;
    await mockApi.deleteSchedule(scheduleId);
    setSchedules(schedules.filter(s => s.id !== scheduleId));
  };

  const handleCreateSlot = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const slot = await mockApi.createSlot({
      date: formData.get('date') as string,
      startTime: formData.get('startTime') as string,
      endTime: formData.get('endTime') as string,
      isBooked: false,
    });
    setSlots([...slots, slot]);
    setShowSlotForm(false);
    e.currentTarget.reset();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white mb-6">Schedule Management</h1>

      <div className="flex gap-3 mb-6">
        <button
          onClick={() => setActiveTab('schedules')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'schedules' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          Weekly Schedules
        </button>
        <button
          onClick={() => setActiveTab('slots')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'slots' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          Time Slots
        </button>
      </div>

      {activeTab === 'schedules' && (
        <div>
          <button
            onClick={() => setShowScheduleForm(!showScheduleForm)}
            className="mb-6 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors flex items-center gap-2"
          >
            <Plus size={18} />
            {showScheduleForm ? 'Cancel' : 'Add Schedule'}
          </button>

          {showScheduleForm && (
            <form onSubmit={handleCreateSchedule} className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6 mb-6">
              <h3 className="font-['Inter:Bold',sans-serif] text-white text-[20px] mb-4">New Weekly Schedule</h3>
              <div className="grid grid-cols-3 gap-4">
                <select name="dayOfWeek" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white">
                  <option value="">Select Day</option>
                  <option value="Monday">Monday</option>
                  <option value="Tuesday">Tuesday</option>
                  <option value="Wednesday">Wednesday</option>
                  <option value="Thursday">Thursday</option>
                  <option value="Friday">Friday</option>
                  <option value="Saturday">Saturday</option>
                  <option value="Sunday">Sunday</option>
                </select>
                <input name="startTime" type="time" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white" />
                <input name="endTime" type="time" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white" />
              </div>
              <button type="submit" className="mt-4 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90">
                Create Schedule
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {schedules.map((schedule) => (
              <div key={schedule.id} className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-2">
                    <Clock className="text-white" size={20} />
                    <h3 className="font-['Inter:Bold',sans-serif] text-white text-[18px]">{schedule.dayOfWeek}</h3>
                  </div>
                  <button
                    onClick={() => handleDeleteSchedule(schedule.id)}
                    className="text-red-400 hover:text-red-300 transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="space-y-2 text-white/70 text-[14px] mb-4">
                  <p>Start: {schedule.startTime}</p>
                  <p>End: {schedule.endTime}</p>
                </div>
                <button
                  onClick={() => handleToggleSchedule(schedule.id)}
                  className={`w-full px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
                    schedule.isActive
                      ? 'bg-green-500/20 text-green-300 hover:bg-green-500/30'
                      : 'bg-[var(--odontox-surface-strong)] text-[var(--odontox-text-muted)] hover:bg-white/10'
                  }`}
                >
                  {schedule.isActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'slots' && (
        <div>
          <button
            onClick={() => setShowSlotForm(!showSlotForm)}
            className="mb-6 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors flex items-center gap-2"
          >
            <Plus size={18} />
            {showSlotForm ? 'Cancel' : 'Add Time Slot'}
          </button>

          {showSlotForm && (
            <form onSubmit={handleCreateSlot} className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6 mb-6">
              <h3 className="font-['Inter:Bold',sans-serif] text-white text-[20px] mb-4">New Time Slot</h3>
              <div className="grid grid-cols-3 gap-4">
                <input name="date" type="date" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white" />
                <input name="startTime" type="time" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white" />
                <input name="endTime" type="time" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white" />
              </div>
              <button type="submit" className="mt-4 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90">
                Create Slot
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {slots.map((slot) => (
              <div key={slot.id} className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
                <div className="flex items-center gap-2 mb-3">
                  <Calendar className="text-white" size={20} />
                  <h3 className="font-['Inter:Bold',sans-serif] text-white text-[16px]">{slot.date}</h3>
                </div>
                <div className="space-y-2 text-white/70 text-[14px]">
                  <p>Time: {slot.startTime} - {slot.endTime}</p>
                  <span className={`inline-block px-3 py-1 rounded text-sm ${
                    slot.isBooked
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-green-500/20 text-green-300'
                  }`}>
                    {slot.isBooked ? 'Booked' : 'Available'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {slots.length === 0 && (
            <div className="text-center text-white/70 py-12">
              <Calendar className="mx-auto mb-4" size={48} />
              <p>No time slots created yet.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
