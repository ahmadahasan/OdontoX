import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router';
import { ArrowLeft, Plus, UserPlus, Users, Phone, Mail, Stethoscope, MapPin, User, Calendar, Clock, Link as LinkIcon } from 'lucide-react';
import { AddDoctorModal } from './AddDoctorModal';
import { adminApi, AdminDentist as Doctor, AdminPatient as Patient } from '../services/adminApi';
import { emptyLocationValue, LocationFields, LocationValue, toLocationPayload, validateLocationValue } from './LocationFields';

interface ClinicInfo {
  id: string;
  name: string;
  phone: string;
  email: string;
  totalDoctors: number;
  totalPatients: number;
  linkedinUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  addressLabel?: string;
  latitude?: number | null;
  longitude?: number | null;
  googlePlaceId?: string;
}

export function ClinicDetailPage() {
  const { clinicId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const showAddModal = searchParams.get('action') === 'add-doctor';

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [clinicInfo, setClinicInfo] = useState<ClinicInfo | null>(null);
  const [error, setError] = useState('');
  const [clinicLocation, setClinicLocation] = useState<LocationValue>(emptyLocationValue);
  const [doctorLocations, setDoctorLocations] = useState<Record<string, LocationValue>>({});
  const [locationError, setLocationError] = useState<Record<string, string>>({});
  const [savingLocation, setSavingLocation] = useState('');

  useEffect(() => {
    if (!clinicId) return;
    Promise.all([
      adminApi.clinic(clinicId),
      adminApi.clinicDentists(clinicId),
      adminApi.clinicPatients(clinicId),
    ]).then(([clinic, dentistRows, patientRows]) => {
      setDoctors(dentistRows);
      setPatients(patientRows);
      setClinicInfo({
        id: String(clinic.id),
        name: clinic.name,
        phone: clinic.phones?.[0]?.phone || '',
        email: clinic.email || '',
        totalDoctors: dentistRows.length,
        totalPatients: patientRows.length,
        linkedinUrl: clinic.linkedin_url || '',
        facebookUrl: clinic.facebook_url || '',
        instagramUrl: clinic.instagram_url || '',
        addressLabel: clinic.address_label || '',
        latitude: clinic.latitude == null ? null : Number(clinic.latitude),
        longitude: clinic.longitude == null ? null : Number(clinic.longitude),
        googlePlaceId: clinic.google_place_id || '',
      });
      setClinicLocation({
        addressLabel: clinic.address_label || '',
        latitude: clinic.latitude == null ? '' : String(clinic.latitude),
        longitude: clinic.longitude == null ? '' : String(clinic.longitude),
        googlePlaceId: clinic.google_place_id || '',
      });
      setDoctorLocations(Object.fromEntries(dentistRows.map((doctor) => [doctor.id, {
        addressLabel: doctor.addressLabel || '',
        latitude: doctor.latitude == null ? '' : String(doctor.latitude),
        longitude: doctor.longitude == null ? '' : String(doctor.longitude),
        googlePlaceId: doctor.googlePlaceId || '',
      }])));
    }).catch((err) => setError(err.message || 'Failed to load clinic'));
  }, [clinicId]);

  const handleAddDoctor = async (doctor: Parameters<React.ComponentProps<typeof AddDoctorModal>['onAdd']>[0]) => {
    const created = await adminApi.createDoctor({
      full_name: doctor.name,
      email: doctor.email,
      clinic_id: clinicId || '',
      license_number: doctor.licenseNumber,
      linkedin_url: doctor.linkedinUrl || undefined,
      facebook_url: doctor.facebookUrl || undefined,
      instagram_url: doctor.instagramUrl || undefined,
      address_label: doctor.address_label,
      latitude: doctor.latitude,
      longitude: doctor.longitude,
      google_place_id: doctor.google_place_id,
    });
    if (clinicId) {
      setDoctors(await adminApi.clinicDentists(clinicId));
    }
    return created;
  };

  const saveClinicLocation = async () => {
    const nextError = validateLocationValue(clinicLocation);
    setLocationError((current) => ({ ...current, clinic: nextError }));
    if (!clinicId || nextError || savingLocation) return;
    try {
      setSavingLocation('clinic');
      await adminApi.updateClinic(clinicId, toLocationPayload(clinicLocation));
    } catch (err) {
      setLocationError((current) => ({ ...current, clinic: err instanceof Error ? err.message : 'Failed to save clinic location.' }));
    } finally {
      setSavingLocation('');
    }
  };

  const saveDoctorLocation = async (doctorId: string) => {
    const location = doctorLocations[doctorId] || emptyLocationValue();
    const nextError = validateLocationValue(location);
    setLocationError((current) => ({ ...current, [doctorId]: nextError }));
    if (nextError || savingLocation) return;
    try {
      setSavingLocation(doctorId);
      await adminApi.updateDentist(doctorId, toLocationPayload(location));
    } catch (err) {
      setLocationError((current) => ({ ...current, [doctorId]: err instanceof Error ? err.message : 'Failed to save doctor location.' }));
    } finally {
      setSavingLocation('');
    }
  };

  if (!clinicInfo) {
    return <div className="p-12 text-white">{error || 'Loading clinic...'}</div>;
  }

  return (
    <div className="p-12">
      <button
        onClick={() => navigate('/admin/clinics')}
        className="flex items-center gap-2 mb-6 text-white hover:text-[rgba(255,255,255,0.7)] transition-colors"
      >
        <ArrowLeft size={20} />
        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
          Back to Clinics
        </span>
      </button>

      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px] mb-2">
        {clinicInfo.name}
      </h1>
      <div className="h-[1px] bg-white w-full mb-8" />

      {/* Clinic Info Card */}
      <div className="bg-[rgba(217,217,217,0.25)] border border-white rounded-[24px] p-8 mb-12">
        <div className="grid grid-cols-2 gap-8">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <MapPin size={20} color="white" className="mt-1" />
              <div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.6)] mb-1">
                  Clinic
                </div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
                  #{clinicInfo.id}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone size={20} color="white" className="mt-1" />
              <div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.6)] mb-1">
                  Phone
                </div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
                  {clinicInfo.phone}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail size={20} color="white" className="mt-1" />
              <div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.6)] mb-1">
                  Email
                </div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
                  {clinicInfo.email}
                </div>
              </div>
            </div>
            {(clinicInfo.linkedinUrl || clinicInfo.facebookUrl || clinicInfo.instagramUrl) && (
              <div className="flex items-start gap-3">
                <LinkIcon size={20} color="white" className="mt-1" />
                <div>
                  <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.6)] mb-1">
                    Social links
                  </div>
                  <div className="flex flex-wrap gap-3 font-['Inter:Medium',sans-serif] font-medium text-[16px] text-white">
                    {clinicInfo.linkedinUrl && <a className="underline" href={clinicInfo.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a>}
                    {clinicInfo.facebookUrl && <a className="underline" href={clinicInfo.facebookUrl} target="_blank" rel="noreferrer">Facebook</a>}
                    {clinicInfo.instagramUrl && <a className="underline" href={clinicInfo.instagramUrl} target="_blank" rel="noreferrer">Instagram</a>}
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-4 justify-end">
            <div className="flex gap-8">
              <div className="text-center bg-[rgba(255,255,255,0.1)] rounded-[16px] px-8 py-6 flex-1">
                <div className="font-['Inter:Bold',sans-serif] font-bold text-[48px] text-white mb-2">
                  {clinicInfo.totalDoctors}
                </div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[rgba(255,255,255,0.7)]">
                  Total Doctors
                </div>
              </div>
              <div className="text-center bg-[rgba(255,255,255,0.1)] rounded-[16px] px-8 py-6 flex-1">
                <div className="font-['Inter:Bold',sans-serif] font-bold text-[48px] text-white mb-2">
                  {clinicInfo.totalPatients}
                </div>
                <div className="font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[rgba(255,255,255,0.7)]">
                  Total Patients
                </div>
              </div>
            </div>
            <Link
              to={`/admin/clinics/${clinicId}/timeslots`}
              className="bg-white px-6 py-3 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[#1e1e1e] hover:bg-[rgba(255,255,255,0.9)] transition-colors flex items-center justify-center gap-2"
            >
              <Clock size={20} />
              Manage Timeslots
            </Link>
            <LocationFields
              value={clinicLocation}
              onChange={setClinicLocation}
              disabled={savingLocation === 'clinic'}
              error={locationError.clinic}
            />
            <button
              type="button"
              onClick={saveClinicLocation}
              disabled={savingLocation === 'clinic'}
              className="rounded-[12px] bg-white px-5 py-3 text-[15px] font-semibold text-[#1e1e1e] transition hover:bg-white/90 disabled:cursor-wait disabled:opacity-60"
            >
              {savingLocation === 'clinic' ? 'Saving clinic location...' : 'Save clinic location'}
            </button>
          </div>
        </div>
      </div>

      {/* Doctors Section */}
      <div className="mb-12">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[28px] text-white">
            Doctors
          </h2>
          <button
            onClick={() => setSearchParams({ action: 'add-doctor' })}
            className="bg-white px-6 py-3 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] hover:bg-[rgba(255,255,255,0.9)] transition-colors flex items-center gap-2"
          >
            <Plus size={20} />
            Add Doctor
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6">
          {doctors.map((doctor) => (
            <div
              key={doctor.id}
              className={`bg-[rgba(217,217,217,0.25)] border rounded-[20px] p-6 ${
                doctor.profileComplete
                  ? 'border-white'
                  : 'border-yellow-500 border-2'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex gap-4 flex-1">
                  <div className="bg-[rgba(255,255,255,0.15)] rounded-full p-4 h-fit">
                    <UserPlus size={32} color="white" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="font-['Inter:Bold',sans-serif] font-bold text-[24px] text-white">
                        {doctor.name}
                      </h3>
                      {!doctor.profileComplete && (
                        <span className="px-3 py-1 bg-yellow-500 rounded-[8px] font-['Inter:Medium',sans-serif] font-medium text-[12px] text-black">
                          PENDING SETUP
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {doctor.profileComplete ? (
                        <>
                          <div className="flex items-center gap-2 text-[rgba(255,255,255,0.9)]">
                            <Stethoscope size={16} />
                            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                              {doctor.specialty}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                            <Phone size={16} />
                            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                              {doctor.phone}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[rgba(255,255,255,0.6)] italic">
                          Waiting for doctor to complete profile setup
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                        <Mail size={16} />
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                          {doctor.email}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.7)]">
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[14px]">
                          License: {doctor.licenseNumber}
                        </span>
                      </div>
                      {(doctor.linkedinUrl || doctor.facebookUrl || doctor.instagramUrl) && (
                        <div className="flex items-center gap-3 text-[rgba(255,255,255,0.8)]">
                          <LinkIcon size={16} />
                          {doctor.linkedinUrl && <a className="underline" href={doctor.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a>}
                          {doctor.facebookUrl && <a className="underline" href={doctor.facebookUrl} target="_blank" rel="noreferrer">Facebook</a>}
                          {doctor.instagramUrl && <a className="underline" href={doctor.instagramUrl} target="_blank" rel="noreferrer">Instagram</a>}
                        </div>
                      )}
                      <div className="pt-3">
                        <LocationFields
                          value={doctorLocations[doctor.id] || emptyLocationValue()}
                          onChange={(value) => setDoctorLocations((current) => ({ ...current, [doctor.id]: value }))}
                          disabled={savingLocation === doctor.id}
                          error={locationError[doctor.id]}
                        />
                        <button
                          type="button"
                          onClick={() => saveDoctorLocation(doctor.id)}
                          disabled={savingLocation === doctor.id}
                          className="mt-3 rounded-[10px] bg-white px-4 py-2 text-[14px] font-semibold text-[#1e1e1e] disabled:cursor-wait disabled:opacity-60"
                        >
                          {savingLocation === doctor.id ? 'Saving...' : 'Save doctor location'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-2 justify-end mb-1">
                    <Users size={20} color="white" />
                    <div className="font-['Inter:Bold',sans-serif] font-bold text-[28px] text-white">
                      {doctor.patientCount}
                    </div>
                  </div>
                  <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.7)]">
                    Patients
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Patients Section */}
      <div>
        <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[28px] text-white mb-6">
          Patients
        </h2>

        <div className="grid grid-cols-1 gap-4">
          {patients.map((patient) => (
            <div
              key={patient.id}
              className="bg-[rgba(217,217,217,0.25)] border border-white rounded-[20px] p-6 hover:bg-[rgba(217,217,217,0.35)] transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex gap-4">
                  <div className="bg-[rgba(255,255,255,0.15)] rounded-full p-4">
                    <User size={28} color="white" />
                  </div>
                  <div>
                    <h3 className="font-['Inter:Bold',sans-serif] font-bold text-[22px] text-white mb-3">
                      {patient.name}
                    </h3>
                    <div className="grid grid-cols-2 gap-x-12 gap-y-2">
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                        <Phone size={16} />
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                          {patient.phone}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                        <Mail size={16} />
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                          {patient.email}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                        <Stethoscope size={16} />
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                  {patient.doctor || 'Unassigned'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                        <Calendar size={16} />
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                          {new Date(patient.registeredDate).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <AddDoctorModal
        isOpen={showAddModal}
        onClose={() => setSearchParams({})}
        onAdd={handleAddDoctor}
        clinicName={clinicInfo.name}
      />
    </div>
  );
}
