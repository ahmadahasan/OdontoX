import { useEffect, useState } from 'react';
import { Search, User, Phone, Calendar, Building2 } from 'lucide-react';
import { adminApi, AdminPatient as Patient } from '../services/adminApi';

export function PatientsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.patients().then(setPatients).catch((err) => setError(err.message || 'Failed to load patients'));
  }, []);

  const filteredPatients = patients.filter(
    (patient) =>
      patient.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      patient.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      patient.clinic.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-12">
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px] mb-2">
        All Patients
      </h1>
      <div className="h-[1px] bg-white w-full mb-8" />
      {error ? <div className="mb-6 rounded-lg border border-red-300/50 bg-red-500/20 p-4 text-white">{error}</div> : null}

      <div className="mb-8">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2" size={20} color="white" opacity={0.5} />
          <input
            type="text"
            placeholder="Search patients by name, email, or clinic..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[rgba(217,217,217,0.25)] border border-white rounded-[16px] px-12 py-4 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Medium',sans-serif] font-medium text-[16px] focus:outline-none focus:bg-[rgba(217,217,217,0.35)]"
          />
        </div>
      </div>

      <div className="space-y-4">
        {filteredPatients.map((patient) => (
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
                      <Building2 size={16} />
                      <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                        {patient.clinic}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                      <User size={16} />
                      <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                        {patient.doctor}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[rgba(255,255,255,0.8)]">
                      <Calendar size={16} />
                      <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">
                        Registered: {new Date(patient.registeredDate).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredPatients.length === 0 && (
        <div className="text-center py-12">
          <p className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.5)]">
            No patients found matching your search.
          </p>
        </div>
      )}
    </div>
  );
}
