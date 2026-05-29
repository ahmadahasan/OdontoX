import { useEffect, useState } from 'react';
import { Download, FileText, Search, Send, X } from 'lucide-react';
import { mockApi, Specialist, XRay } from '../services/mockApi';
import { toApiUrl } from '../../../app/lib/api';
import { getStoredToken } from '../lib/auth';

function AuthenticatedXrayImage({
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

export function ReviewQueue() {
  const [xrays, setXrays] = useState<XRay[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedXray, setSelectedXray] = useState<XRay | null>(null);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [referralXray, setReferralXray] = useState<XRay | null>(null);
  const [specialists, setSpecialists] = useState<Specialist[]>([]);
  const [specialistSearch, setSpecialistSearch] = useState('');
  const [selectedSpecialistId, setSelectedSpecialistId] = useState('');
  const [referralReason, setReferralReason] = useState('');
  const [referralNotes, setReferralNotes] = useState('');
  const [loadingSpecialists, setLoadingSpecialists] = useState(false);
  const [submittingReferral, setSubmittingReferral] = useState(false);
  const [referralError, setReferralError] = useState('');

  useEffect(() => {
    loadReviewQueue();
  }, []);

  const loadReviewQueue = async () => {
    const data = await mockApi.getReviewQueue();
    setXrays(data);
    setLoading(false);
  };

  const handleDownloadReport = async (reportId: string) => {
    setDownloadingReportId(reportId);
    setError('');
    try {
      await mockApi.downloadReportPdf(reportId);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Failed to download AI report PDF.');
    } finally {
      setDownloadingReportId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedXray) return;

    const formData = new FormData(e.currentTarget);
    await mockApi.saveXRayReview(selectedXray.id, {
      diagnosis: formData.get('diagnosis') as string,
      findings: formData.get('findings') as string,
      recommendations: formData.get('recommendations') as string,
    }, selectedXray.reviewId);

    setShowReviewForm(false);
    setSelectedXray(null);
    loadReviewQueue();
    e.currentTarget.reset();
  };

  const openReferralModal = async (xray: XRay) => {
    setReferralXray(xray);
    setSpecialistSearch('');
    setSelectedSpecialistId('');
    setReferralReason('');
    setReferralNotes('');
    setReferralError('');
    setLoadingSpecialists(true);

    try {
      const data = await mockApi.getSpecialists();
      setSpecialists(data);
      if (data.length === 0) {
        setReferralError('No same-clinic dentists are available for referral.');
      }
    } catch (requestError) {
      setReferralError(requestError instanceof Error ? requestError.message : 'Failed to load same-clinic dentists.');
      setSpecialists([]);
    } finally {
      setLoadingSpecialists(false);
    }
  };

  const closeReferralModal = () => {
    if (submittingReferral) return;
    setReferralXray(null);
    setReferralError('');
  };

  const filteredSpecialists = specialists.filter((specialist) => {
    const query = specialistSearch.trim().toLowerCase();
    if (!query) return true;
    return [specialist.fullName, specialist.specialization || '', specialist.email || '']
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  const handleReferralSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!referralXray) return;

    const specialist = specialists.find((item) => item.dentistId === selectedSpecialistId);
    if (!specialist) {
      setReferralError('Choose a same-clinic dentist before submitting.');
      return;
    }

    setSubmittingReferral(true);
    setReferralError('');
    try {
      await mockApi.createReferral(referralXray.id, {
        specialist: specialist.email || specialist.fullName,
        specialistDentistId: specialist.dentistId,
        reason: referralReason,
        notes: referralNotes || undefined,
      });
      await mockApi.saveXRayReview(referralXray.id, {
        diagnosis: 'Referred to specialist',
        findings: referralReason,
        recommendations: [specialist.fullName, referralNotes].filter(Boolean).join('\n\n'),
      }, referralXray.reviewId);
      setReferralXray(null);
      setSelectedXray(null);
      await loadReviewQueue();
    } catch (requestError) {
      setReferralError(requestError instanceof Error ? requestError.message : 'Failed to submit referral.');
    } finally {
      setSubmittingReferral(false);
    }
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
      <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white mb-6">X-Ray Review Queue</h1>
      {error ? (
        <div className="mb-4 rounded-lg border border-red-400/40 bg-red-500/15 px-4 py-3 text-sm text-red-100">
          {error}
        </div>
      ) : null}

      {xrays.length === 0 ? (
        <div className="text-center text-white/70 py-12 bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px]">
          <FileText className="mx-auto mb-4" size={48} />
          <p>No X-rays pending review.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h2 className="font-['Inter:Bold',sans-serif] text-[20px] text-white">Pending Reviews ({xrays.length})</h2>
            {xrays.map((xray) => (
              <div
                key={xray.id}
                onClick={() => {
                  setSelectedXray(xray);
                  setShowReviewForm(false);
                }}
                className={`bg-[rgba(217,217,217,0.32)] border rounded-[18px] p-6 cursor-pointer transition-colors ${
                  selectedXray?.id === xray.id ? 'border-white' : 'border-white/50 hover:border-white'
                }`}
              >
                <div className="flex gap-4">
                  <AuthenticatedXrayImage
                    src={xray.imageUrl}
                    alt={xray.type}
                    className="w-24 h-24 object-cover rounded-lg"
                  />
                  <div className="flex-1">
                    <h3 className="font-['Inter:Bold',sans-serif] text-white text-[16px] mb-1">{xray.patientName}</h3>
                    <p className="text-white/70 text-[14px] mb-1">{xray.type}</p>
                    <p className="text-white/50 text-[12px]">Date: {xray.date}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div>
            {selectedXray ? (
              <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6 sticky top-8">
                <h2 className="font-['Inter:Bold',sans-serif] text-[20px] text-white mb-4">Review X-Ray</h2>

                <div className="mb-6">
                  <AuthenticatedXrayImage
                    src={selectedXray.imageUrl}
                    alt={selectedXray.type}
                    className="w-full h-64 object-cover rounded-lg mb-4"
                  />
                  <div className="space-y-2 text-white">
                    <p><span className="text-white/70">Patient:</span> {selectedXray.patientName}</p>
                    <p><span className="text-white/70">Type:</span> {selectedXray.type}</p>
                    <p><span className="text-white/70">Date:</span> {selectedXray.date}</p>
                  </div>
                </div>

                {!showReviewForm ? (
                  <div className="flex flex-col gap-3">
                    {selectedXray.reportId ? (
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(selectedXray.reportId as string)}
                        disabled={downloadingReportId === selectedXray.reportId}
                        className="w-full px-4 py-2 bg-emerald-500/20 text-emerald-200 border border-emerald-400/50 rounded-lg font-['Inter:Medium',sans-serif] hover:bg-emerald-500/30 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {downloadingReportId === selectedXray.reportId ? (
                          'Downloading...'
                        ) : (
                          <>
                            <Download size={16} />
                            Download AI Report PDF
                          </>
                        )}
                      </button>
                    ) : null}
                    <div className="flex gap-3">
                    <button
                      onClick={() => setShowReviewForm(true)}
                      className="flex-1 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors"
                    >
                      Submit Review
                    </button>
                    <button
                      onClick={() => openReferralModal(selectedXray)}
                      className="flex-1 px-4 py-2 bg-blue-500/20 text-blue-300 border border-blue-500/50 rounded-lg font-['Inter:Medium',sans-serif] hover:bg-blue-500/30 transition-colors"
                    >
                      Refer to Specialist
                    </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitReview} className="space-y-4">
                    <div>
                      <label className="block text-white mb-2 text-[14px]">Diagnosis</label>
                      <input
                        name="diagnosis"
                        required
                        placeholder="Enter diagnosis..."
                        className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                      />
                    </div>

                    <div>
                      <label className="block text-white mb-2 text-[14px]">Findings</label>
                      <textarea
                        name="findings"
                        required
                        rows={4}
                        placeholder="Describe your findings..."
                        className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                      />
                    </div>

                    <div>
                      <label className="block text-white mb-2 text-[14px]">Recommendations</label>
                      <textarea
                        name="recommendations"
                        required
                        rows={3}
                        placeholder="Treatment recommendations..."
                        className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                      />
                    </div>

                    <div className="flex gap-3">
                      <button
                        type="submit"
                        className="flex-1 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors flex items-center justify-center gap-2"
                      >
                        <Send size={16} />
                        Submit Review
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowReviewForm(false)}
                        className="px-4 py-2 bg-white/10 text-white rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/20 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-12 text-center text-white/70">
                <FileText className="mx-auto mb-4" size={48} />
                <p>Select an X-ray to review</p>
              </div>
            )}
          </div>
        </div>
      )}

      {referralXray ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-xl">
          <div className="w-full max-w-2xl rounded-lg border border-white/30 bg-[rgba(23,32,51,0.94)] p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-['Inter:Bold',sans-serif] text-[22px] text-white">Refer to Specialist</h2>
                <p className="mt-1 text-sm text-white/65">{referralXray.patientName} · {referralXray.type}</p>
              </div>
              <button
                type="button"
                onClick={closeReferralModal}
                disabled={submittingReferral}
                className="rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                aria-label="Close referral dialog"
              >
                <X size={18} />
              </button>
            </div>

            {referralError ? (
              <div className="mb-4 rounded-lg border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-sm text-amber-100">
                {referralError}
              </div>
            ) : null}

            <form onSubmit={handleReferralSubmit} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm text-white">Same-clinic dentist</label>
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-white/40 bg-white/10 px-3 py-2 text-white">
                  <Search size={16} className="text-white/55" />
                  <input
                    value={specialistSearch}
                    onChange={(event) => setSpecialistSearch(event.target.value)}
                    placeholder="Search by name or specialization..."
                    className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/45"
                  />
                </div>
                <div className="max-h-52 space-y-2 overflow-y-auto rounded-lg border border-white/20 bg-black/15 p-2">
                  {loadingSpecialists ? (
                    <div className="px-3 py-6 text-center text-sm text-white/60">Loading dentists...</div>
                  ) : filteredSpecialists.length === 0 ? (
                    <div className="px-3 py-6 text-center text-sm text-white/60">No matching same-clinic dentists.</div>
                  ) : (
                    filteredSpecialists.map((specialist) => (
                      <label
                        key={specialist.dentistId}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 transition-colors ${
                          selectedSpecialistId === specialist.dentistId
                            ? 'border-blue-300 bg-blue-500/20'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <input
                          type="radio"
                          name="specialist"
                          checked={selectedSpecialistId === specialist.dentistId}
                          onChange={() => setSelectedSpecialistId(specialist.dentistId)}
                          className="mt-1"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-white">{specialist.fullName}</span>
                          <span className="block text-xs text-white/60">
                            {[specialist.specialization, specialist.email].filter(Boolean).join(' · ') || 'Dentist'}
                          </span>
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm text-white">Reason</label>
                <textarea
                  value={referralReason}
                  onChange={(event) => setReferralReason(event.target.value)}
                  required
                  rows={3}
                  placeholder="Explain why this X-ray needs specialist review..."
                  className="w-full rounded-lg border border-white/50 bg-white/10 px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-white">Notes <span className="text-white/50">(optional)</span></label>
                <textarea
                  value={referralNotes}
                  onChange={(event) => setReferralNotes(event.target.value)}
                  rows={3}
                  placeholder="Add context for the specialist..."
                  className="w-full rounded-lg border border-white/50 bg-white/10 px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={submittingReferral || loadingSpecialists || !selectedSpecialistId}
                  className="flex-1 rounded-lg bg-blue-500/30 px-4 py-2 font-['Inter:Medium',sans-serif] text-blue-100 transition-colors hover:bg-blue-500/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submittingReferral ? 'Submitting...' : 'Submit Referral'}
                </button>
                <button
                  type="button"
                  onClick={closeReferralModal}
                  disabled={submittingReferral}
                  className="rounded-lg bg-white/10 px-4 py-2 font-['Inter:Medium',sans-serif] text-white transition-colors hover:bg-white/20 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
