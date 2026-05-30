import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { MailPlus, Search, User } from 'lucide-react';
import { mockApi, Patient, PatientSearchResult } from '../services/mockApi';

type CardPatient = {
  id: string;
  name: string;
  email: string;
  phone: string;
  statusLabel: string;
  mutedLine: string;
  isClinicPatient: boolean;
  hasPendingInvite: boolean;
};

const fromClinicPatient = (patient: Patient): CardPatient => ({
  id: patient.id,
  name: patient.name,
  email: patient.email,
  phone: patient.phone,
  statusLabel: patient.status,
  mutedLine: patient.nextAppointment
    ? `Next: ${patient.nextAppointment}`
    : patient.lastVisit
      ? `Last visit: ${patient.lastVisit}`
      : 'Clinic patient',
  isClinicPatient: true,
  hasPendingInvite: false,
});

const fromSearchResult = (patient: PatientSearchResult): CardPatient => ({
  id: patient.userId,
  name: patient.name,
  email: patient.email,
  phone: patient.phone,
  statusLabel: patient.isInMyClinic
    ? 'active'
    : patient.hasPendingInvite
      ? 'pending'
      : 'invite',
  mutedLine: patient.isInMyClinic
    ? 'Already in your clinic'
    : patient.clinicName
      ? `Clinic: ${patient.clinicName}`
      : 'No clinic assigned',
  isClinicPatient: patient.isInMyClinic,
  hasPendingInvite: patient.hasPendingInvite,
});

export function Patients() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [searchResults, setSearchResults] = useState<PatientSearchResult[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [searchNotice, setSearchNotice] = useState('');

  useEffect(() => {
    let active = true;

    async function loadPatients() {
      setLoading(true);
      setError('');

      try {
        const data = await mockApi.getPatients();
        if (active) {
          setPatients(data);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load patients.');
          setPatients([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadPatients();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const value = query.trim();

    if (value.length < 2) {
      setSearchResults([]);
      setSearching(false);
      setSearchNotice('');
      return;
    }

    setSearching(true);
    setError('');
    setSearchNotice('');

    const timeoutId = window.setTimeout(async () => {
      try {
        const result = await mockApi.searchPatients(value);
        if (active) {
          setSearchResults(result.rows);
          setSearchNotice(
            result.unavailableReason === 'clinic_unassigned'
              ? result.message || 'Patient search is available after your dentist account is assigned to a clinic.'
              : '',
          );
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to search patients.');
        }
      } finally {
        if (active) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [query]);

  const cards = useMemo(() => {
    const value = query.trim().toLowerCase();
    const localMatches = patients
      .filter(
        (patient) =>
          patient.name.toLowerCase().includes(value) ||
          patient.email.toLowerCase().includes(value) ||
          patient.phone.toLowerCase().includes(value) ||
          patient.id.toLowerCase().includes(value),
      )
      .map(fromClinicPatient);

    if (value.length >= 2) {
      const localIds = new Set(localMatches.map((patient) => patient.id));
      const globalMatches = searchResults
        .map(fromSearchResult)
        .filter((patient) => !localIds.has(patient.id));
      return [...localMatches, ...globalMatches];
    }

    return localMatches;
  }, [patients, query, searchResults]);

  async function handleInvite(patient: CardPatient) {
    setInviteStatus((current) => ({ ...current, [patient.id]: 'Sending...' }));
    setError('');

    try {
      await mockApi.invitePatient(patient.id);
      setInviteStatus((current) => ({ ...current, [patient.id]: 'Invite sent' }));
      setSearchResults((current) =>
        current.map((row) =>
          row.userId === patient.id ? { ...row, hasPendingInvite: true } : row,
        ),
      );
    } catch (requestError) {
      setInviteStatus((current) => ({
        ...current,
        [patient.id]: requestError instanceof Error ? requestError.message : 'Unable to invite',
      }));
    }
  }

  const isSearchingAll = query.trim().length >= 2;

  return (
    <div className="min-h-full px-8 py-10 text-white">
      <div className="mx-auto max-w-[1120px]">
        <h1 className="mb-7 font-['Inter:Bold',sans-serif] text-[34px] font-bold tracking-[-0.02em]">
          Patients
        </h1>

        <div className="relative mb-6">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-white/55" size={21} />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search patients by name or email..."
            className="h-[52px] w-full rounded-[18px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] pl-14 pr-5 text-[17px] text-white outline-none placeholder:text-white/45 focus:ring-2 focus:ring-white/40"
          />
        </div>

        {error ? (
          <div className="mb-5 rounded-[14px] border border-rose-300/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-100">
            {error}
          </div>
        ) : null}

        {searchNotice ? (
          <div className="mb-5 rounded-[14px] border border-amber-300/35 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
            {searchNotice}
          </div>
        ) : null}

        {(loading || searching) && (
          <div className="py-16 text-center text-lg text-white/75">
            {searching ? 'Searching...' : 'Loading...'}
          </div>
        )}

        {!loading && !searching && cards.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] px-6 py-10 text-center text-white/70 backdrop-blur-[15px]">
            {searchNotice
              ? 'No search results are available right now.'
              : isSearchingAll
              ? 'No patients found for that search.'
              : 'No clinic patients yet. Search by name or email to send an invitation.'}
          </div>
        ) : null}

        {!loading && !searching && cards.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((patient) => {
              const inviteText = inviteStatus[patient.id];
              const canInvite = !patient.isClinicPatient && !patient.hasPendingInvite;
              const content = (
                <div className="flex items-start gap-4">
                  <div className="flex size-[49px] shrink-0 items-center justify-center rounded-full bg-white/18">
                    <User className="text-white" size={25} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-['Inter:Bold',sans-serif] text-[20px] font-bold text-white">
                      {patient.name}
                    </h2>
                    <p className="mt-1 truncate text-[14px] text-white/65">{patient.email || 'No email'}</p>
                    <p className="mt-1 truncate text-[14px] text-white/65">{patient.phone || 'No phone'}</p>

                    <div className="mt-3 flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-1 text-[12px] ${
                          patient.statusLabel === 'active'
                            ? 'bg-emerald-500/30 text-emerald-200'
                            : patient.statusLabel === 'pending'
                              ? 'bg-amber-500/25 text-amber-100'
                              : 'bg-sky-500/25 text-sky-100'
                        }`}
                      >
                        {patient.statusLabel}
                      </span>
                      {inviteText ? <span className="truncate text-[12px] text-white/55">{inviteText}</span> : null}
                    </div>

                    <p className="mt-3 text-[13px] text-white/48">{patient.mutedLine}</p>

                    {canInvite ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.preventDefault();
                          void handleInvite(patient);
                        }}
                        disabled={inviteText === 'Sending...'}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[13px] font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
                      >
                        <MailPlus size={15} />
                        Send invite
                      </button>
                    ) : null}
                  </div>
                </div>
              );

              return patient.isClinicPatient ? (
                <Link
                  key={patient.id}
                  to={`/dentist/patients/${patient.id}`}
                  className="min-h-[176px] rounded-[18px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 transition hover:bg-[var(--odontox-surface-strong)]"
                >
                  {content}
                </Link>
              ) : (
                <div
                  key={patient.id}
                  className="min-h-[176px] rounded-[18px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 backdrop-blur-[15px]"
                >
                  {content}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
