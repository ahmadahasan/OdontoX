import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, Building2, UserPlus, User } from 'lucide-react';
import { adminApi } from '../services/adminApi';

interface SearchResult {
  type: 'clinic' | 'doctor' | 'patient';
  id: string;
  name: string;
  details: string[];
  clinicId?: string;
}

export function SearchPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'clinic' | 'doctor' | 'patient'>('all');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([adminApi.clinics(), adminApi.dentists(), adminApi.patients()])
      .then(([clinics, dentists, patients]) => {
        const clinicResults: SearchResult[] = clinics.map((clinic) => ({
          type: 'clinic',
          id: clinic.id,
          name: clinic.name,
          details: [
            clinic.phone || 'No phone',
            `${clinic.doctorCount} Doctors, ${clinic.patientCount} Patients`,
          ],
          clinicId: clinic.id,
        }));

        const doctorResults: SearchResult[] = dentists.map((doctor) => ({
          type: 'doctor',
          id: doctor.id,
          name: doctor.name,
          details: [
            doctor.specialty || 'Pending setup',
            doctor.phone || 'No phone yet',
            doctor.email,
            `License: ${doctor.licenseNumber}`,
          ],
        }));

        const patientResults: SearchResult[] = patients.map((patient) => ({
          type: 'patient',
          id: patient.id,
          name: patient.name,
          details: [
            patient.clinic || 'No clinic',
            patient.phone || 'No phone',
            patient.email,
          ],
        }));

        setResults([...clinicResults, ...doctorResults, ...patientResults]);
      })
      .catch((err) => setError(err.message || 'Failed to load search data'))
      .finally(() => setLoading(false));
  }, []);

  const filteredResults = useMemo(
    () =>
      results.filter((result) => {
        const query = searchTerm.trim().toLowerCase();
        const matchesSearch =
          query === '' ||
          result.name.toLowerCase().includes(query) ||
          result.details.some((detail) => detail.toLowerCase().includes(query));

        const matchesFilter = activeFilter === 'all' || result.type === activeFilter;
        return matchesSearch && matchesFilter;
      }),
    [activeFilter, results, searchTerm],
  );

  const handleResultClick = (result: SearchResult) => {
    if (result.type === 'clinic') {
      navigate(`/admin/clinics/${result.id}`);
      return;
    }

    if (result.clinicId) {
      navigate(`/admin/clinics/${result.clinicId}`);
      return;
    }

    if (result.type === 'patient') {
      navigate('/admin/patients');
      return;
    }

    navigate('/admin/clinics');
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'clinic':
        return <Building2 size={28} color="white" />;
      case 'doctor':
        return <UserPlus size={28} color="white" />;
      case 'patient':
        return <User size={28} color="white" />;
      default:
        return <Search size={28} color="white" />;
    }
  };

  return (
    <div className="p-12">
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px] mb-2">
        Search
      </h1>
      <div className="h-[1px] bg-white w-full mb-8" />

      {error ? <div className="mb-6 rounded-lg border border-red-300/50 bg-red-500/20 p-4 text-white">{error}</div> : null}

      <div className="mb-6">
        <div className="relative mb-4">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2" size={20} color="white" opacity={0.5} />
          <input
            type="text"
            placeholder="Search live clinics, doctors, or patients..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[rgba(217,217,217,0.25)] border border-white rounded-[16px] px-12 py-4 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Medium',sans-serif] font-medium text-[16px] focus:outline-none focus:bg-[rgba(217,217,217,0.35)]"
          />
        </div>

        <div className="flex gap-3">
          {['all', 'clinic', 'doctor', 'patient'].map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter as typeof activeFilter)}
              className={`px-6 py-2 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[16px] transition-colors ${
                activeFilter === filter
                  ? 'bg-white text-[#1e1e1e]'
                  : 'bg-[rgba(217,217,217,0.25)] border border-white text-white hover:bg-[rgba(217,217,217,0.35)]'
              }`}
            >
              {filter.charAt(0).toUpperCase() + filter.slice(1)}
              {filter !== 'all' && 's'}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {filteredResults.map((result) => (
          <button
            key={`${result.type}-${result.id}`}
            onClick={() => handleResultClick(result)}
            className="block w-full text-left bg-[rgba(217,217,217,0.25)] border border-white rounded-[20px] p-6 hover:bg-[rgba(217,217,217,0.35)] transition-colors"
          >
            <div className="flex gap-4">
              <div className="bg-[rgba(255,255,255,0.15)] rounded-full p-4 h-fit">
                {getIcon(result.type)}
              </div>
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="font-['Inter:Bold',sans-serif] font-bold text-[22px] text-white">
                    {result.name}
                  </h3>
                  <span className="px-3 py-1 bg-[rgba(255,255,255,0.2)] rounded-[8px] font-['Inter:Medium',sans-serif] font-medium text-[12px] text-white uppercase">
                    {result.type}
                  </span>
                </div>
                <div className="space-y-1">
                  {result.details.map((detail) => (
                    <div
                      key={detail}
                      className="font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[rgba(255,255,255,0.8)]"
                    >
                      {detail}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>

      {!loading && filteredResults.length === 0 && (
        <div className="text-center py-12">
          <p className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.5)]">
            No results found in the database.
          </p>
        </div>
      )}
    </div>
  );
}
