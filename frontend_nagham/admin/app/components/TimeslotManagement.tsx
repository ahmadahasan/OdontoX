import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { ArrowLeft, Clock, Save } from 'lucide-react';
import { adminApi, AdminDentist, AdminSchedule } from '../services/adminApi';

const days = [
  { label: 'Monday', value: 'mon' },
  { label: 'Tuesday', value: 'tue' },
  { label: 'Wednesday', value: 'wed' },
  { label: 'Thursday', value: 'thu' },
  { label: 'Friday', value: 'fri' },
  { label: 'Saturday', value: 'sat' },
  { label: 'Sunday', value: 'sun' },
];

export function TimeslotManagement() {
  const { clinicId } = useParams();
  const navigate = useNavigate();

  const [clinicName, setClinicName] = useState('Clinic');
  const [dentists, setDentists] = useState<AdminDentist[]>([]);
  const [schedules, setSchedules] = useState<AdminSchedule[]>([]);
  const [selectedDentistId, setSelectedDentistId] = useState('');
  const [selectedDay, setSelectedDay] = useState('mon');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [slotDuration, setSlotDuration] = useState(30);
  const [breakDuration, setBreakDuration] = useState(5);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!clinicId) return;

    Promise.all([
      adminApi.clinic(clinicId),
      adminApi.clinicDentists(clinicId),
      adminApi.schedules(clinicId),
    ])
      .then(([clinic, dentistRows, scheduleRows]) => {
        setClinicName(clinic.name || 'Clinic');
        setDentists(dentistRows);
        setSchedules(scheduleRows);
        setSelectedDentistId(dentistRows[0]?.id || '');
      })
      .catch((err) => setError(err.message || 'Failed to load schedule data'));
  }, [clinicId]);

  const selectedSchedule = useMemo(
    () =>
      schedules.find(
        (schedule) =>
          schedule.dentistId === selectedDentistId && schedule.dayOfWeek === selectedDay,
      ),
    [schedules, selectedDay, selectedDentistId],
  );

  useEffect(() => {
    if (!selectedSchedule) {
      setStartTime('09:00');
      setEndTime('17:00');
      setSlotDuration(30);
      setBreakDuration(5);
      return;
    }

    setStartTime(selectedSchedule.startTime);
    setEndTime(selectedSchedule.endTime);
    setSlotDuration(selectedSchedule.slotDuration);
    setBreakDuration(selectedSchedule.breakDuration);
  }, [selectedSchedule?.id]);

  const generatedPreview = useMemo(() => {
    const toMinutes = (time: string) => {
      const [hours, minutes] = time.split(':').map(Number);
      return hours * 60 + minutes;
    };

    const toTime = (minutes: number) => {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    };

    const slots: string[] = [];
    let cursor = toMinutes(startTime);
    const end = toMinutes(endTime);
    const step = slotDuration + breakDuration;

    while (cursor + slotDuration <= end && slots.length < 80) {
      slots.push(`${toTime(cursor)} - ${toTime(cursor + slotDuration)}`);
      cursor += step;
    }

    return slots;
  }, [breakDuration, endTime, slotDuration, startTime]);

  const handleSave = async () => {
    if (!clinicId || !selectedDentistId) {
      setError('Select a dentist before saving a schedule.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    const payload = {
      clinic_id: clinicId,
      dentist_id: selectedDentistId,
      day_of_week: selectedDay,
      start_time: startTime,
      end_time: endTime,
      slot_duration: slotDuration,
      break_duration: breakDuration,
    };

    try {
      if (selectedSchedule) {
        await adminApi.updateSchedule(selectedSchedule.id, payload);
      } else {
        await adminApi.createSchedule(payload);
      }
      setSchedules(await adminApi.schedules(clinicId));
      setSuccess('Schedule saved to the database.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-12">
      <button
        onClick={() => navigate(`/admin/clinics/${clinicId}`)}
        className="flex items-center gap-2 mb-6 text-white hover:text-[rgba(255,255,255,0.7)] transition-colors"
      >
        <ArrowLeft size={20} />
        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
          Back to Clinic
        </span>
      </button>

      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px]">
            Schedule Management
          </h1>
          <p className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.7)]">
            {clinicName}
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving || !selectedDentistId}
          className="bg-white px-6 py-3 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] hover:bg-[rgba(255,255,255,0.9)] disabled:opacity-50 transition-colors flex items-center gap-2"
        >
          <Save size={20} />
          {saving ? 'Saving...' : 'Save Schedule'}
        </button>
      </div>

      <div className="h-[1px] bg-white w-full mb-8" />

      {error ? <div className="mb-6 rounded-lg border border-red-300/50 bg-red-500/20 p-4 text-white">{error}</div> : null}
      {success ? <div className="mb-6 rounded-lg border border-green-300/50 bg-green-500/20 p-4 text-white">{success}</div> : null}

      {dentists.length === 0 ? (
        <div className="rounded-[20px] border border-white bg-[rgba(217,217,217,0.25)] p-8 text-white/75">
          Add a dentist to this clinic before creating schedules.
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
          <section className="rounded-[20px] border border-white bg-[rgba(217,217,217,0.25)] p-6">
            <h2 className="mb-5 font-['Inter:Bold',sans-serif] text-[22px] font-bold text-white">
              Schedule fields
            </h2>

            <label className="mb-5 block">
              <span className="mb-2 block text-[14px] text-white/75">Dentist</span>
              <select
                value={selectedDentistId}
                onChange={(event) => setSelectedDentistId(event.target.value)}
                className="w-full rounded-[12px] border border-white bg-[#11151f] px-4 py-3 text-white"
              >
                {dentists.map((dentist) => (
                  <option key={dentist.id} value={dentist.id}>
                    {dentist.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="mb-5 block">
              <span className="mb-2 block text-[14px] text-white/75">Day</span>
              <select
                value={selectedDay}
                onChange={(event) => setSelectedDay(event.target.value)}
                className="w-full rounded-[12px] border border-white bg-[#11151f] px-4 py-3 text-white"
              >
                {days.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-2 block text-[14px] text-white/75">Start</span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                  className="w-full rounded-[12px] border border-white bg-[#11151f] px-4 py-3 text-white"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] text-white/75">End</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                  className="w-full rounded-[12px] border border-white bg-[#11151f] px-4 py-3 text-white"
                />
              </label>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-2 block text-[14px] text-white/75">Slot minutes</span>
                <input
                  type="number"
                  min={5}
                  value={slotDuration}
                  onChange={(event) => setSlotDuration(Number(event.target.value))}
                  className="w-full rounded-[12px] border border-white bg-[#11151f] px-4 py-3 text-white"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-[14px] text-white/75">Break minutes</span>
                <input
                  type="number"
                  min={0}
                  value={breakDuration}
                  onChange={(event) => setBreakDuration(Number(event.target.value))}
                  className="w-full rounded-[12px] border border-white bg-[#11151f] px-4 py-3 text-white"
                />
              </label>
            </div>
          </section>

          <section className="rounded-[20px] border border-white bg-[rgba(217,217,217,0.25)] p-6">
            <div className="mb-5 flex items-center gap-3">
              <Clock size={24} color="white" />
              <h2 className="font-['Inter:Bold',sans-serif] text-[22px] font-bold text-white">
                Appointment preview
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {generatedPreview.map((slot) => (
                <div key={slot} className="rounded-[12px] border border-green-400 bg-green-500 px-4 py-3 text-center text-white">
                  {slot}
                </div>
              ))}
            </div>
            {generatedPreview.length === 0 ? (
              <p className="py-10 text-center text-white/60">No slots fit inside these working hours.</p>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
