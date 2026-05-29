import { useEffect, useState } from "react";
import { CustomerCareFeedbackItem, adminApi } from "../services/adminApi";

export function DevCustomerCareFeedbackPage() {
  const [items, setItems] = useState<CustomerCareFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const rows = await adminApi.customerCareFeedback();
        if (!cancelled) setItems(rows);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load customer care feedback");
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
        <h1 className="text-2xl font-bold text-slate-900">Users Feedback</h1>
        <p className="text-sm text-slate-500">
          Public customer-care chatbot feedback. Source is labeled separately from Doctor AI feedback.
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
          No customer-care feedback has been captured yet.
        </div>
      ) : null}

      <div className="space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
                  Source: Customer Care
                </span>
                <p className="mt-2 text-xs text-slate-500">
                  {item.createdAt ? new Date(item.createdAt).toLocaleString() : "n/a"}
                  {item.language ? ` · ${item.language.toUpperCase()}` : ""}
                  {item.pageContext ? ` · ${item.pageContext}` : ""}
                </p>
              </div>
              {item.feedbackReason ? (
                <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                  {item.feedbackReason}
                </span>
              ) : null}
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">User message</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{item.userMessage}</p>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bot reply</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{item.botReply}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
