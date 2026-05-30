import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router';
import { ArrowLeft, User, Pill, FileText, Image, Brain, History } from 'lucide-react';
import { mockApi, Patient, XRay, Prescription, TreatmentPlan, AiResult, Appointment } from '../services/mockApi';
import { toApiUrl } from '../../../app/lib/api';
import { getStoredToken } from '../lib/auth';

const medicineColors = ['#ffffff', '#ff6f75', '#99c36a', '#a48bf0'];

function AuthenticatedImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState('');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const token = getStoredToken();
    if (!src || !token) {
      setBlobUrl('');
      setLoadState('error');
      return;
    }

    let cancelled = false;
    let createdUrl = '';
    setBlobUrl('');
    setLoadState('loading');

    (async () => {
      try {
        const response = await fetch(toApiUrl(src), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        createdUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setBlobUrl(createdUrl);
          setLoadState('ready');
        }
      } catch (_error) {
        if (!cancelled) {
          setLoadState('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src]);

  if (loadState === 'ready' && blobUrl) {
    return <img src={blobUrl} alt={alt} className={className} />;
  }

  return (
    <div className={`${className || ''} flex items-center justify-center bg-black/25 text-center text-[12px] text-white/55`}>
      {loadState === 'loading' ? 'Loading image...' : 'Image unavailable'}
    </div>
  );
}

export function PatientDetail() {
  const { patientId } = useParams<{ patientId: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [xrays, setXrays] = useState<XRay[]>([]);
  const [aiResults, setAiResults] = useState<AiResult[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [treatmentPlans, setTreatmentPlans] = useState<TreatmentPlan[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [activeTab, setActiveTab] = useState<'history' | 'xrays' | 'ai' | 'prescriptions' | 'treatments'>('history');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showPrescriptionForm, setShowPrescriptionForm] = useState(false);
  const [showTreatmentForm, setShowTreatmentForm] = useState(false);

  useEffect(() => {
    if (!patientId) return;

    let active = true;

    Promise.all([
      mockApi.getPatient(patientId),
      mockApi.getPatientXRays(patientId),
      mockApi.getPatientAiResults(patientId),
      mockApi.getPatientPrescriptions(patientId),
      mockApi.getPatientTreatmentPlans(patientId),
      mockApi.getAppointments(),
    ])
      .then(([patientData, xrayData, aiResultData, prescriptionData, treatmentData, appointmentData]) => {
        if (!active) return;
        setPatient(patientData);
        setXrays(xrayData);
        setAiResults(aiResultData);
        setPrescriptions(prescriptionData);
        setTreatmentPlans(treatmentData);
        setAppointments(appointmentData.filter((appointment) => appointment.patientId === patientId));
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load patient profile.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [patientId]);

  const handleCreatePrescription = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const prescription = await mockApi.createPrescription(patientId!, {
      medication: formData.get('medication') as string,
      dosage: formData.get('dosage') as string,
      frequency: formData.get('frequency') as string,
      duration: formData.get('duration') as string,
      notes: formData.get('notes') as string,
    });
    setPrescriptions([...prescriptions, prescription]);
    setShowPrescriptionForm(false);
    e.currentTarget.reset();
  };

  const handleCreateTreatmentPlan = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const procedures = (formData.get('procedures') as string).split(',').map(p => p.trim());
    const medications = [0, 1, 2, 3]
      .map((index) => ({
        name: String(formData.get(`medicine_${index}_name`) || '').trim(),
        dosage: String(formData.get(`medicine_${index}_dosage`) || '').trim(),
        instructions: String(formData.get(`medicine_${index}_instructions`) || '').trim(),
        daysPerWeek: Number(formData.get(`medicine_${index}_days_per_week`) || 0),
        timesPerDay: Number(formData.get(`medicine_${index}_times_per_day`) || 0),
        durationDays: Number(formData.get(`medicine_${index}_duration_days`) || 0),
        startDate: String(formData.get(`medicine_${index}_start_date`) || ''),
        color: String(formData.get(`medicine_${index}_color`) || medicineColors[index % medicineColors.length]),
      }))
      .filter((medicine) => medicine.name && medicine.daysPerWeek > 0 && medicine.timesPerDay > 0);
    const plan = await mockApi.createTreatmentPlan(patientId!, {
      title: formData.get('title') as string,
      description: formData.get('description') as string,
      procedures,
      estimatedCost: Number(formData.get('estimatedCost')),
      status: 'draft',
      medications,
    });
    setTreatmentPlans([...treatmentPlans, plan]);
    setShowTreatmentForm(false);
    e.currentTarget.reset();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="p-8 text-white">
        <Link to="/dentist/patients" className="mb-6 flex items-center gap-2 hover:underline">
          <ArrowLeft size={20} />
          Back to Patients
        </Link>
        <div className="rounded-[18px] border border-rose-300/40 bg-rose-500/15 px-5 py-4 text-rose-100">
          {error || 'Patient profile could not be loaded.'}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full px-8 py-7 text-white">
      <div className="mx-auto max-w-[980px]">
        <Link to="/dentist/patients" className="mb-5 flex items-center gap-2 text-[14px] text-white hover:underline">
          <ArrowLeft size={18} />
          Back to Patients
        </Link>

        <div className="mb-5 rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-5 backdrop-blur-[15px]">
          <div className="flex items-start gap-4">
            <div className="flex size-[53px] items-center justify-center rounded-full bg-white/18">
              <User className="text-white" size={30} />
            </div>
            <div>
              <h1 className="mb-1 font-['Inter:Bold',sans-serif] text-[25px] font-bold text-white">{patient.name}</h1>
              <p className="text-[14px] text-white/65">{patient.email}</p>
              <p className="text-[14px] text-white/65">{patient.phone}</p>
              <p className="mt-3 text-[13px] text-white/48">DOB: {patient.dateOfBirth || 'Not provided'}</p>
            </div>
          </div>
        </div>

      <div className="flex flex-wrap gap-2 mb-5">
        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'history' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          History
        </button>
        <button
          onClick={() => setActiveTab('xrays')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'xrays' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          X-Rays ({xrays.length})
        </button>
        <button
          onClick={() => setActiveTab('ai')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'ai' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          AI Results ({aiResults.length})
        </button>
        <button
          onClick={() => setActiveTab('prescriptions')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'prescriptions' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          Prescriptions ({prescriptions.length})
        </button>
        <button
          onClick={() => setActiveTab('treatments')}
          className={`px-4 py-2 rounded-lg font-['Inter:Medium',sans-serif] transition-colors ${
            activeTab === 'treatments' ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          Treatment Plans ({treatmentPlans.length})
        </button>
      </div>

        {activeTab === 'history' && (
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <section className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-5 backdrop-blur-[15px]">
            <h2 className="mb-4 font-['Inter:Bold',sans-serif] text-[20px] text-white">Patient History</h2>
            <div className="space-y-3 text-white">
              <div>
                <span className="text-white/70">Status:</span>{' '}
                <span className={`px-2 py-1 rounded text-sm ${patient.status === 'active' ? 'bg-green-500/20 text-green-300' : 'bg-[var(--odontox-surface-strong)] text-[var(--odontox-text-muted)]'}`}>
                  {patient.status}
                </span>
              </div>
              <div>
                <span className="text-white/70">Last Visit:</span> {patient.lastVisit || 'No visit recorded'}
              </div>
              {patient.nextAppointment && (
                <div>
                  <span className="text-white/70">Next Appointment:</span> {patient.nextAppointment}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-5 backdrop-blur-[15px]">
            <h2 className="mb-4 font-['Inter:Bold',sans-serif] text-[20px] text-white">Medical history</h2>
            <div className="space-y-4 text-[14px]">
              <div>
                <p className="font-['Inter:Bold',sans-serif] text-white">Conditions</p>
                <p className="mt-2 whitespace-pre-wrap break-words leading-6 text-white/70">
                  {patient.medicalConditions || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="font-['Inter:Bold',sans-serif] text-white">Current medications</p>
                <p className="mt-2 whitespace-pre-wrap break-words leading-6 text-white/70">
                  {patient.currentMedications || 'Not provided'}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-5 backdrop-blur-[15px]">
            <h2 className="mb-4 font-['Inter:Bold',sans-serif] text-[20px] text-white">Appointments</h2>
            {appointments.length === 0 ? (
              <div className="flex items-center gap-3 text-white/65">
                <History size={20} />
                <span>No appointment history yet.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {appointments.map((appointment) => (
                  <div key={appointment.id} className="rounded-lg border border-white/25 bg-white/8 px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-['Inter:Bold',sans-serif] text-white">{appointment.type}</p>
                      <span className="rounded bg-white/15 px-2 py-1 text-[12px] text-white/75">{appointment.status}</span>
                    </div>
                    <p className="mt-2 text-[13px] text-white/65">{appointment.date} at {appointment.time}</p>
                    {appointment.notes ? <p className="mt-2 text-[13px] text-white/55">{appointment.notes}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        )}

      {activeTab === 'xrays' && (
        <div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {xrays.map((xray) => (
              <div key={xray.id} className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-4 backdrop-blur-[15px]">
                <AuthenticatedImage
                  src={xray.imageUrl}
                  alt={xray.type}
                  className="w-full h-48 object-cover rounded-lg mb-3"
                />
                <h3 className="font-['Inter:Bold',sans-serif] text-white mb-2">{xray.type}</h3>
                <p className="text-white/70 text-[14px] mb-2">Date: {xray.date}</p>
                <span className={`px-2 py-1 rounded text-sm ${
                  xray.status === 'pending' ? 'bg-yellow-500/20 text-yellow-300' :
                  xray.status === 'reviewed' ? 'bg-green-500/20 text-green-300' :
                  'bg-blue-500/20 text-blue-300'
                }`}>
                  {xray.status}
                </span>
              </div>
            ))}
          </div>
          {xrays.length === 0 && (
            <div className="text-center text-white/70 py-12">
              <Image className="mx-auto mb-4" size={48} />
              <p>No X-rays on file for this patient.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'ai' && (
        <div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {aiResults.map((result) => (
              <div key={result.id} className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-5 backdrop-blur-[15px]">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-['Inter:Bold',sans-serif] text-[18px] text-white">{result.filename}</h3>
                    <p className="mt-1 text-[12px] text-white/55">
                      {result.createdAt ? new Date(result.createdAt).toLocaleString() : 'No date'} · {result.status}
                    </p>
                  </div>
                  <Brain className="shrink-0 text-white/70" size={22} />
                </div>

                {result.processedImageUrl || result.originalImageUrl ? (
                  <AuthenticatedImage
                    src={result.processedImageUrl || result.originalImageUrl}
                    alt={result.filename}
                    className="mb-4 h-56 w-full rounded-lg border border-white/20 bg-black/20 object-cover"
                  />
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {result.detections.length === 0 ? (
                    <span className="text-[13px] text-white/60">No detections stored for this run.</span>
                  ) : (
                    result.detections.map((detection, index) => (
                      <span key={`${result.id}-${index}`} className="rounded-full border border-white/25 px-3 py-1 text-[12px] text-white/80">
                        {detection.conditionName}
                        {typeof detection.confidence === 'number' ? ` ${Math.round(detection.confidence * 100)}%` : ''}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
          {aiResults.length === 0 && (
            <div className="py-12 text-center text-white/70">
              <Brain className="mx-auto mb-4" size={48} />
              <p>No AI results on file for this patient.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'prescriptions' && (
        <div>
          <button
            onClick={() => setShowPrescriptionForm(!showPrescriptionForm)}
            className="mb-6 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors"
          >
            {showPrescriptionForm ? 'Cancel' : 'New Prescription'}
          </button>

          {showPrescriptionForm && (
            <form onSubmit={handleCreatePrescription} className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 mb-6 backdrop-blur-[15px]">
              <h3 className="font-['Inter:Bold',sans-serif] text-white text-[20px] mb-4">New Prescription</h3>
              <div className="grid grid-cols-2 gap-4">
                <input name="medication" placeholder="Medication" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <input name="dosage" placeholder="Dosage" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <input name="frequency" placeholder="Frequency" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <input name="duration" placeholder="Duration" required className="bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <textarea name="notes" placeholder="Notes (optional)" className="col-span-2 bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" rows={3} />
              </div>
              <button type="submit" className="mt-4 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90">
                Create Prescription
              </button>
            </form>
          )}

          <div className="space-y-4">
            {prescriptions.map((prescription) => (
              <div key={prescription.id} className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 backdrop-blur-[15px]">
                <div className="flex items-start gap-3">
                  <Pill className="text-white mt-1" size={20} />
                  <div className="flex-1">
                    <h3 className="font-['Inter:Bold',sans-serif] text-white text-[18px] mb-2">{prescription.medication}</h3>
                    <div className="space-y-1 text-white/70 text-[14px]">
                      <p>Dosage: {prescription.dosage}</p>
                      <p>Frequency: {prescription.frequency}</p>
                      <p>Duration: {prescription.duration}</p>
                      {prescription.notes && <p>Notes: {prescription.notes}</p>}
                      <p className="text-white/50 text-[12px] mt-2">Prescribed: {prescription.date}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {prescriptions.length === 0 && !showPrescriptionForm && (
            <div className="text-center text-white/70 py-12">
              <Pill className="mx-auto mb-4" size={48} />
              <p>No prescriptions on file for this patient.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'treatments' && (
        <div>
          <button
            onClick={() => setShowTreatmentForm(!showTreatmentForm)}
            className="mb-6 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors"
          >
            {showTreatmentForm ? 'Cancel' : 'New Treatment Plan'}
          </button>

          {showTreatmentForm && (
            <form onSubmit={handleCreateTreatmentPlan} className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 mb-6 backdrop-blur-[15px]">
              <h3 className="font-['Inter:Bold',sans-serif] text-white text-[20px] mb-4">New Treatment Plan</h3>
              <div className="space-y-4">
                <input name="title" placeholder="Plan Title" required className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <textarea name="description" placeholder="Description" required className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" rows={3} />
                <input name="procedures" placeholder="Procedures (comma-separated)" required className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <input name="estimatedCost" type="number" placeholder="Estimated Cost" required className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50" />
                <div className="space-y-3 rounded-lg border border-white/30 bg-white/5 p-4">
                  <p className="font-['Inter:Bold',sans-serif] text-[14px] text-white">Medicines</p>
                  {[0, 1, 2, 3].map((index) => (
                    <div key={index} className="grid gap-3 rounded-lg border border-white/15 p-3 lg:grid-cols-6">
                      <input name={`medicine_${index}_name`} placeholder="Name" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50 lg:col-span-2" />
                      <input name={`medicine_${index}_dosage`} placeholder="Dose" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50" />
                      <input name={`medicine_${index}_days_per_week`} type="number" min="1" max="7" placeholder="Days/week" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50" />
                      <input name={`medicine_${index}_times_per_day`} type="number" min="1" max="8" placeholder="Times/day" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50" />
                      <input name={`medicine_${index}_duration_days`} type="number" min="1" placeholder="Duration days" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50" />
                      <input name={`medicine_${index}_start_date`} type="date" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50 lg:col-span-2" />
                      <select name={`medicine_${index}_color`} defaultValue={medicineColors[index % medicineColors.length]} className="bg-[rgba(2,6,23,0.62)] border border-[var(--odontox-border-strong)] rounded-lg px-3 py-2 text-white">
                        <option value="#ffffff">White</option>
                        <option value="#ff6f75">Red</option>
                        <option value="#99c36a">Green</option>
                        <option value="#a48bf0">Purple</option>
                      </select>
                      <input name={`medicine_${index}_instructions`} placeholder="Instructions" className="bg-white/10 border border-white/40 rounded-lg px-3 py-2 text-white placeholder:text-white/50 lg:col-span-3" />
                    </div>
                  ))}
                </div>
              </div>
              <button type="submit" className="mt-4 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90">
                Create Treatment Plan
              </button>
            </form>
          )}

          <div className="space-y-4">
            {treatmentPlans.map((plan) => (
              <div key={plan.id} className="rounded-[15px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 backdrop-blur-[15px]">
                <div className="flex items-start gap-3">
                  <FileText className="text-white mt-1" size={20} />
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-3">
                      <h3 className="font-['Inter:Bold',sans-serif] text-white text-[18px]">{plan.title}</h3>
                      <span className={`px-2 py-1 rounded text-sm ${
                        plan.status === 'draft' ? 'bg-[var(--odontox-surface-strong)] text-[var(--odontox-text-muted)]' :
                        plan.status === 'proposed' ? 'bg-blue-500/20 text-blue-300' :
                        plan.status === 'approved' ? 'bg-green-500/20 text-green-300' :
                        plan.status === 'in-progress' ? 'bg-yellow-500/20 text-yellow-300' :
                        'bg-purple-500/20 text-purple-300'
                      }`}>
                        {plan.status}
                      </span>
                    </div>
                    <p className="text-white/70 text-[14px] mb-3">{plan.description}</p>
                    <div className="space-y-2">
                      <p className="text-white text-[14px]">Procedures:</p>
                      <ul className="list-disc list-inside text-white/70 text-[14px] space-y-1">
                        {plan.procedures.map((proc, idx) => (
                          <li key={idx}>{proc}</li>
                        ))}
                      </ul>
                      <p className="text-white/70 text-[14px] mt-3">Estimated Cost: ${plan.estimatedCost.toLocaleString()}</p>
                      <p className="text-white/50 text-[12px]">Created: {plan.createdAt}</p>
                      {plan.medications && plan.medications.length > 0 ? (
                        <div className="mt-4 space-y-2">
                          <p className="text-white text-[14px]">Medicines:</p>
                          {plan.medications.map((medicine, index) => (
                            <div key={`${plan.id}-${medicine.id || index}`} className="rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-[13px] text-white/75">
                              <span className="font-['Inter:Bold',sans-serif] text-white">{medicine.name}</span>
                              {medicine.dosage ? ` - ${medicine.dosage}` : ''} · {medicine.daysPerWeek} days/week · {medicine.timesPerDay} times/day · {medicine.durationDays} days
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {treatmentPlans.length === 0 && !showTreatmentForm && (
            <div className="text-center text-white/70 py-12">
              <FileText className="mx-auto mb-4" size={48} />
              <p>No treatment plans on file for this patient.</p>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
