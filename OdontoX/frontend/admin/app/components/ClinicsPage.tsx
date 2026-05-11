import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Plus, Building2, MapPin, Phone, Users, Link as LinkIcon } from 'lucide-react';
import { AddClinicModal } from './AddClinicModal';
import { adminApi, Clinic } from '../services/adminApi';

export function ClinicsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const showAddModal = searchParams.get('action') === 'add';
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [clinics, setClinics] = useState<Clinic[]>([]);

  useEffect(() => {
    adminApi.clinics()
      .then(setClinics)
      .catch((err) => setError(err.message || 'Failed to load clinics'))
      .finally(() => setLoading(false));
  }, []);

  const handleAddClinic = async (clinic: { name: string; address: string; phone: string; linkedinUrl?: string; facebookUrl?: string; instagramUrl?: string }) => {
    await adminApi.createClinic(clinic);
    setClinics(await adminApi.clinics());
    setSearchParams({});
  };

  return (
    <div className="p-12">
      <div className="flex items-center justify-between mb-2">
        <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px]">
          Clinics Management
        </h1>
        <button
          onClick={() => setSearchParams({ action: 'add' })}
          className="bg-white px-6 py-3 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] hover:bg-[rgba(255,255,255,0.9)] transition-colors flex items-center gap-2"
        >
          <Plus size={20} />
          Add Clinic
        </button>
      </div>

      <div className="h-[1px] bg-white w-full mb-8" />
      {error ? <div className="mb-6 rounded-lg border border-red-300/50 bg-red-500/20 p-4 text-white">{error}</div> : null}
      {loading ? <div className="text-white">Loading clinics...</div> : null}

      <div className="grid grid-cols-1 gap-6">
        {clinics.map((clinic) => (
          <Link
            key={clinic.id}
            to={`/admin/clinics/${clinic.id}`}
            className="bg-[rgba(217,217,217,0.25)] border border-white rounded-[20px] p-6 hover:bg-[rgba(217,217,217,0.35)] transition-colors"
          >
            <div className="flex items-start justify-between">
              <div className="flex gap-4">
                <div className="bg-[rgba(255,255,255,0.15)] rounded-[16px] p-4">
                  <Building2 size={32} color="white" />
                </div>
                <div>
                  <h3 className="font-['Inter:Bold',sans-serif] font-bold text-[24px] text-white mb-3">
                    {clinic.name}
                  </h3>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                      <MapPin size={16} />
                      <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                        Clinic #{clinic.id}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                      <Phone size={16} />
                      <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                        {clinic.phone}
                      </span>
                    </div>
                    {(clinic.linkedinUrl || clinic.facebookUrl || clinic.instagramUrl) && (
                      <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                        <LinkIcon size={16} />
                        <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                          {[clinic.linkedinUrl && 'LinkedIn', clinic.facebookUrl && 'Facebook', clinic.instagramUrl && 'Instagram'].filter(Boolean).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex gap-8">
                <div className="text-right">
                  <div className="font-['Inter:Bold',sans-serif] font-bold text-[28px] text-white">
                    {clinic.doctorCount}
                  </div>
                  <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.7)]">
                    Doctors
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-['Inter:Bold',sans-serif] font-bold text-[28px] text-white">
                    {clinic.patientCount}
                  </div>
                  <div className="font-['Inter:Medium',sans-serif] font-medium text-[14px] text-[rgba(255,255,255,0.7)]">
                    Patients
                  </div>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      <AddClinicModal
        isOpen={showAddModal}
        onClose={() => setSearchParams({})}
        onAdd={handleAddClinic}
      />
    </div>
  );
}
