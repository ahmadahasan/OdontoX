import { useEffect, useState } from 'react';
import { FileText, Send } from 'lucide-react';
import { mockApi, XRay } from '../services/mockApi';

export function ReviewQueue() {
  const [xrays, setXrays] = useState<XRay[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedXray, setSelectedXray] = useState<XRay | null>(null);
  const [showReviewForm, setShowReviewForm] = useState(false);

  useEffect(() => {
    loadReviewQueue();
  }, []);

  const loadReviewQueue = async () => {
    const data = await mockApi.getReviewQueue();
    setXrays(data);
    setLoading(false);
  };

  const handleSubmitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedXray) return;

    const formData = new FormData(e.currentTarget);
    await mockApi.createXRayReview(selectedXray.id, {
      diagnosis: formData.get('diagnosis') as string,
      findings: formData.get('findings') as string,
      recommendations: formData.get('recommendations') as string,
    });

    setShowReviewForm(false);
    setSelectedXray(null);
    loadReviewQueue();
    e.currentTarget.reset();
  };

  const handleReferral = async (xray: XRay) => {
    const specialist = prompt('Enter specialist name:');
    const reason = prompt('Enter referral reason:');
    const notes = prompt('Additional notes (optional):');

    if (specialist && reason) {
      await mockApi.createReferral(xray.id, { specialist, reason, notes: notes || undefined });
      loadReviewQueue();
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
                  <img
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
                  <img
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
                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowReviewForm(true)}
                      className="flex-1 px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors"
                    >
                      Submit Review
                    </button>
                    <button
                      onClick={() => handleReferral(selectedXray)}
                      className="flex-1 px-4 py-2 bg-blue-500/20 text-blue-300 border border-blue-500/50 rounded-lg font-['Inter:Medium',sans-serif] hover:bg-blue-500/30 transition-colors"
                    >
                      Refer to Specialist
                    </button>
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
    </div>
  );
}
