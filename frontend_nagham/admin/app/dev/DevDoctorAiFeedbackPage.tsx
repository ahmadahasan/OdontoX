import { useEffect, useState } from "react";
import { toApiUrl } from "../../../app/lib/api";
import { getStoredToken } from "../lib/auth";
import { DoctorAiFeedbackItem, adminApi } from "../services/adminApi";

function AuthImage({ src, alt }: { src: string; alt: string }) {
  const [objectUrl, setObjectUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let currentUrl = "";

    (async () => {
      if (!src) return;
      setLoading(true);
      setError("");
      setObjectUrl("");
      try {
        const response = await fetch(toApiUrl(src), {
          headers: { Authorization: `Bearer ${getStoredToken()}` },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        currentUrl = URL.createObjectURL(blob);
        if (!cancelled) setObjectUrl(currentUrl);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Preview unavailable");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [src]);

  if (error) {
    return (
      <div className="flex h-36 items-center justify-center rounded border border-rose-200 bg-rose-50 px-3 text-center text-xs font-medium text-rose-700">
        Preview unavailable
      </div>
    );
  }

  if (loading || !objectUrl) {
    return (
      <div className="flex h-36 items-center justify-center rounded border border-slate-200 bg-slate-100 text-xs text-slate-500">
        Loading preview...
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className="h-36 w-full rounded border border-slate-200 object-contain bg-slate-50" />;
}

const formatConfidence = (value: number | string | null | undefined) => {
  const confidence = Number(value);
  if (!Number.isFinite(confidence)) return "n/a";
  return `${Math.round(confidence * 100)}%`;
};

export function DevDoctorAiFeedbackPage() {
  const [items, setItems] = useState<DoctorAiFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const rows = await adminApi.doctorAiFeedback();
        if (!cancelled) setItems(rows);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load doctor AI feedback");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Doctor AI Feedback</h1>
        <p className="text-sm text-slate-500">
          Doctor-submitted feedback with the related private analysis and image preview.
        </p>
      </div>

      {error ? (
        <div className="rounded border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      ) : null}

      {loading ? (
        <div className="rounded border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">Loading feedback...</div>
      ) : null}

      {!loading && items.length === 0 ? (
        <div className="rounded border border-slate-200 bg-white px-4 py-6 text-sm text-slate-500">
          No doctor AI feedback has been submitted yet.
        </div>
      ) : null}

      <div className="space-y-4">
        {items.map((item) => {
          const findings = item.analysis?.reportPayload.findings || [];
          const hiddenFindings = Math.max(0, findings.length - 6);
          return (
            <article key={item.id} className="rounded border border-slate-200 bg-white p-4 shadow-sm">
              <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
                <div className="space-y-2">
                  {item.analysis?.annotatedImageUrl ? (
                    <AuthImage src={item.analysis.annotatedImageUrl} alt="Annotated doctor AI analysis" />
                  ) : item.analysis?.imageUrl ? (
                    <AuthImage src={item.analysis.imageUrl} alt="Doctor AI uploaded X-ray" />
                  ) : (
                    <div className="flex h-36 items-center justify-center rounded border border-slate-200 bg-slate-100 px-3 text-center text-xs text-slate-500">
                      Analysis unavailable
                    </div>
                  )}
                  <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">Analysis #{item.analysisId || "n/a"}</p>
                    {item.aiRunId ? <p>AI run #{item.aiRunId}</p> : null}
                    <p className="truncate">File: {item.analysis?.originalFilename || "n/a"}</p>
                    <p>
                      Created:{" "}
                      {item.analysis?.createdAt ? new Date(item.analysis.createdAt).toLocaleString() : "n/a"}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {item.doctor?.fullName || "Doctor"}
                      </h2>
                      <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                        <p>{item.doctor?.email || "No email"}</p>
                        {item.doctor?.phone ? <p>{item.doctor.phone}</p> : null}
                        <p>
                          Submitted: {item.createdAt ? new Date(item.createdAt).toLocaleString() : "n/a"}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      Rating {item.rating || "n/a"}
                    </span>
                  </div>

                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Feedback</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{item.feedbackText}</p>
                  </div>

                  <div className="rounded border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">AI result</p>
                      <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                        {item.analysis ? `${findings.length} finding${findings.length === 1 ? "" : "s"}` : "analysis unavailable"}
                      </span>
                    </div>
                    {item.analysis ? (
                      <>
                        <p className="mt-2 text-sm leading-6 text-slate-800">
                          {item.analysis.reportPayload.summary || "No summary stored."}
                        </p>
                        {findings.length > 0 ? (
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {findings.slice(0, 6).map((finding, index) => (
                              <div key={`${finding.condition_name || "finding"}-${index}`} className="rounded bg-slate-50 px-2 py-1 text-xs text-slate-700">
                                {finding.condition_name || "Finding"} · {formatConfidence(finding.confidence)}
                              </div>
                            ))}
                            {hiddenFindings > 0 ? (
                              <div className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                                +{hiddenFindings} more
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">
                        Analysis unavailable for this feedback item.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
