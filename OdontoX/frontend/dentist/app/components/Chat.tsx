import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Edit3,
  FileText,
  Loader2,
  MessageCircle,
  Pin,
  PinOff,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { XrayViewerModal } from "../../../app/components/XrayViewerModal";
import { toApiUrl } from "../../../app/lib/api";
import { submitChatTextareaOnEnter } from "../../../app/lib/chatInput";
import { getStoredToken } from "../lib/auth";
import { DoctorAiAnalysis, DoctorAiChat, DoctorAiChatMessage, mockApi } from "../services/mockApi";

function AuthImage({ src, alt }: { src: string; alt: string }) {
  const [objectUrl, setObjectUrl] = useState("");

  useEffect(() => {
    let cancelled = false;
    let currentUrl = "";

    (async () => {
      const response = await fetch(toApiUrl(src), {
        headers: { Authorization: `Bearer ${getStoredToken()}` },
      });
      if (!response.ok) return;
      const blob = await response.blob();
      currentUrl = URL.createObjectURL(blob);
      if (!cancelled) {
        setObjectUrl(currentUrl);
      }
    })();

    return () => {
      cancelled = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [src]);

  if (!objectUrl) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg border border-white/20 bg-black/20 text-[13px] text-white/60">
        Loading image...
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className="h-48 w-full rounded-lg object-contain bg-black/30" />;
}

const formatConfidence = (value: number | string | null | undefined) => {
  const confidence = Number(value);
  if (!Number.isFinite(confidence)) return "n/a";
  return `${Math.round(confidence * 100)}%`;
};

export function Chat() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<DoctorAiAnalysis | null>(null);
  const [viewerAnalysis, setViewerAnalysis] = useState<DoctorAiAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [rating, setRating] = useState("");
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [clinicalChatMessages, setClinicalChatMessages] = useState<DoctorAiChatMessage[]>([]);
  const [clinicalChats, setClinicalChats] = useState<DoctorAiChat[]>([]);
  const [activeClinicalChatId, setActiveClinicalChatId] = useState<string | null>(null);
  const [clinicalChatsLoading, setClinicalChatsLoading] = useState(false);
  const [clinicalChatInput, setClinicalChatInput] = useState("");
  const [clinicalChatLoading, setClinicalChatLoading] = useState(false);
  const [clinicalChatError, setClinicalChatError] = useState("");
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const token = getStoredToken();

  const findings = analysis?.reportPayload.findings || [];

  const refreshClinicalChats = async () => {
    setClinicalChatsLoading(true);
    try {
      const chats = await mockApi.listDoctorAiChats();
      setClinicalChats(chats);
      setActiveClinicalChatId((current) => current || chats[0]?.id || null);
    } catch (error) {
      setClinicalChatError(error instanceof Error ? error.message : "Failed to load Doctor AI chats.");
    } finally {
      setClinicalChatsLoading(false);
    }
  };

  useEffect(() => {
    refreshClinicalChats();
  }, []);

  useEffect(() => {
    if (!activeClinicalChatId) {
      setClinicalChatMessages([]);
      return;
    }

    let cancelled = false;
    setClinicalChatsLoading(true);
    mockApi.getDoctorAiChatMessages(activeClinicalChatId)
      .then((messages) => {
        if (!cancelled) {
          setClinicalChatMessages(messages);
          setClinicalChatError("");
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setClinicalChatMessages([]);
          setClinicalChatError(error instanceof Error ? error.message : "Failed to load chat messages.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setClinicalChatsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeClinicalChatId]);

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setAnalysis(null);
    setViewerAnalysis(null);
    setStatus(null);

    const reader = new FileReader();
    reader.onloadend = () => setPreviewUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setAnalyzing(true);
    setStatus(null);

    try {
      const result = await mockApi.createDoctorAiAnalysis(selectedFile);
      setAnalysis(result);
      setViewerAnalysis(result);
      setClinicalChatError("");
      const defaultTitle = `${result.originalFilename || selectedFile.name || `Analysis #${result.id}`} clinical review`;
      const chat = await mockApi.createDoctorAiChat({
        title: defaultTitle,
        analysisId: result.id,
      });
      setClinicalChats((current) => [chat, ...current.filter((item) => item.id !== chat.id)]);
      setActiveClinicalChatId(chat.id);
      setClinicalChatMessages(await mockApi.getDoctorAiChatMessages(chat.id));
      setStatus({ type: "success", message: "X-ray analyzed and stored privately to your doctor account." });
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to analyze X-ray.",
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExportPDF = async () => {
    if (!analysis) return;
    setStatus(null);
    try {
      await mockApi.downloadDoctorAiAnalysisPdf(analysis.id);
      setStatus({ type: "success", message: "PDF export downloaded." });
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to export PDF.",
      });
    }
  };

  const handleSubmitFeedback = async () => {
    if (!analysis || !feedbackText.trim()) return;
    setStatus(null);

    try {
      await mockApi.submitDoctorAiFeedback(analysis.id, {
        feedbackText: feedbackText.trim(),
        rating: rating ? Number(rating) : null,
      });
      setFeedbackText("");
      setRating("");
      setStatus({ type: "success", message: "Feedback submitted to admins/developers." });
    } catch (error) {
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to submit feedback.",
      });
    }
  };

  const handleClinicalChatSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = clinicalChatInput.trim();
    if (!question || clinicalChatLoading) return;

    const pendingUserMessage: DoctorAiChatMessage = { role: "user", content: question };
    setClinicalChatMessages((current) => [...current, pendingUserMessage]);
    setClinicalChatInput("");
    setClinicalChatError("");
    setClinicalChatLoading(true);

    try {
      let chatId = activeClinicalChatId;
      if (!chatId) {
        const chat = await mockApi.createDoctorAiChat({
          analysisId: analysis?.id || null,
        });
        chatId = chat.id;
        setClinicalChats((current) => [chat, ...current.filter((item) => item.id !== chat.id)]);
        setActiveClinicalChatId(chat.id);
      }

      const response = await mockApi.sendDoctorAiPersistedChatMessage({
        chatId,
        question,
        analysisId: analysis?.id || null,
      });
      setClinicalChatMessages((current) => [
        ...current.filter((message) => message !== pendingUserMessage),
        ...(response.userMessage ? [response.userMessage] : [pendingUserMessage]),
        response.assistantMessage || { role: "assistant", content: response.reply },
      ]);
      if (response.chat) {
        setClinicalChats((current) => [
          response.chat as DoctorAiChat,
          ...current.filter((item) => item.id !== response.chat?.id),
        ]);
      } else {
        await refreshClinicalChats();
      }
    } catch (error) {
      setClinicalChatMessages((current) => current.filter((message) => message !== pendingUserMessage));
      setClinicalChatError(
        error instanceof Error
          ? error.message
          : "Analyze an X-ray first, then ask a clinical question about the result.",
      );
    } finally {
      setClinicalChatLoading(false);
    }
  };

  const handleClear = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setAnalysis(null);
    setViewerAnalysis(null);
    setFeedbackText("");
    setRating("");
    setStatus(null);
    setClinicalChatInput("");
    setClinicalChatError("");
    setRenamingChatId(null);
    setRenameTitle("");
  };

  const handleNewClinicalChat = async () => {
    setClinicalChatError("");
    setClinicalChatsLoading(true);
    try {
      const chat = await mockApi.createDoctorAiChat({ analysisId: analysis?.id || null });
      setClinicalChats((current) => [chat, ...current.filter((item) => item.id !== chat.id)]);
      setActiveClinicalChatId(chat.id);
      setClinicalChatMessages([]);
    } catch (error) {
      setClinicalChatError(error instanceof Error ? error.message : "Failed to create Doctor AI chat.");
    } finally {
      setClinicalChatsLoading(false);
    }
  };

  const handleArchiveClinicalChat = async () => {
    if (!activeClinicalChatId) return;
    setClinicalChatError("");
    setClinicalChatsLoading(true);
    try {
      await mockApi.archiveDoctorAiChat(activeClinicalChatId);
      const remaining = clinicalChats.filter((chat) => chat.id !== activeClinicalChatId);
      setClinicalChats(remaining);
      setActiveClinicalChatId(remaining[0]?.id || null);
      if (remaining.length === 0) {
        setClinicalChatMessages([]);
      }
    } catch (error) {
      setClinicalChatError(error instanceof Error ? error.message : "Failed to archive Doctor AI chat.");
    } finally {
      setClinicalChatsLoading(false);
    }
  };

  const upsertClinicalChat = (chat: DoctorAiChat) => {
    setClinicalChats((current) =>
      [chat, ...current.filter((item) => item.id !== chat.id)].sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      }),
    );
  };

  const handleStartRenameChat = (chat: DoctorAiChat) => {
    setRenamingChatId(chat.id);
    setRenameTitle(chat.title);
    setClinicalChatError("");
  };

  const handleSubmitRenameChat = async (chatId: string) => {
    const title = renameTitle.trim();
    if (!title) return;
    setClinicalChatsLoading(true);
    setClinicalChatError("");
    try {
      const chat = await mockApi.renameDoctorAiChat(chatId, title);
      upsertClinicalChat(chat);
      setRenamingChatId(null);
      setRenameTitle("");
    } catch (error) {
      setClinicalChatError(error instanceof Error ? error.message : "Failed to rename Doctor AI chat.");
    } finally {
      setClinicalChatsLoading(false);
    }
  };

  const handleTogglePinChat = async (chat: DoctorAiChat) => {
    setClinicalChatsLoading(true);
    setClinicalChatError("");
    try {
      upsertClinicalChat(await mockApi.setDoctorAiChatPinned(chat.id, !chat.isPinned));
    } catch (error) {
      setClinicalChatError(error instanceof Error ? error.message : "Failed to update chat pin state.");
    } finally {
      setClinicalChatsLoading(false);
    }
  };

  const handleDeleteClinicalChat = async (chatId: string) => {
    setClinicalChatsLoading(true);
    setClinicalChatError("");
    try {
      await mockApi.deleteDoctorAiChat(chatId);
      const remaining = clinicalChats.filter((chat) => chat.id !== chatId);
      setClinicalChats(remaining);
      if (activeClinicalChatId === chatId) {
        setActiveClinicalChatId(remaining[0]?.id || null);
        if (remaining.length === 0) setClinicalChatMessages([]);
      }
    } catch (error) {
      setClinicalChatError(error instanceof Error ? error.message : "Failed to delete Doctor AI chat.");
    } finally {
      setClinicalChatsLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col p-8">
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-['Inter:Bold',sans-serif] text-[32px] font-bold text-white">OdontoX Doctor AI</h1>
          <button
            type="button"
            onClick={handleClear}
            disabled={!selectedFile && !analysis && !previewUrl}
            className="rounded-lg border border-white/50 px-4 py-2 text-[13px] font-['Inter:Medium',sans-serif] text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Clear
          </button>
        </div>
        <p className="text-[14px] text-white/70">
          Upload a dental X-ray for private doctor-side AI analysis.
        </p>
      </div>

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)_400px] gap-6 overflow-hidden">
        <div className="overflow-y-auto rounded-[18px] border border-white bg-[rgba(217,217,217,0.32)] p-6">
          {!analysis ? (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center text-center">
              <FileText className="mb-4 text-white" size={42} />
              <h2 className="font-['Inter:Bold',sans-serif] text-[22px] text-white">Doctor-private X-ray analysis</h2>
              <p className="mt-2 max-w-[520px] text-[14px] leading-relaxed text-white/70">
                The uploaded image is analyzed with the same production AI pipeline used for patient X-rays, but the result is stored in a doctor-owned analysis record.
              </p>
              {analyzing ? (
                <p className="mt-5 rounded-lg border border-white/30 bg-white/10 px-4 py-3 text-[14px] text-white">
                  Analyzing X-ray image...
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[12px] uppercase tracking-wide text-white/60">Analysis #{analysis.id}</p>
                  <h2 className="font-['Inter:Bold',sans-serif] text-[24px] text-white">
                    {analysis.reportPayload.title || "Doctor AI X-ray Analysis"}
                  </h2>
                  <p className="mt-1 text-[13px] text-white/60">
                    {analysis.originalFilename || "Dental X-ray"} · {analysis.createdAt ? new Date(analysis.createdAt).toLocaleString() : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setViewerAnalysis(analysis)}
                    className="rounded-lg border border-white/50 px-4 py-2 text-[13px] font-['Inter:Medium',sans-serif] text-white hover:bg-white/10"
                  >
                    View Output
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[13px] font-['Inter:Medium',sans-serif] text-black hover:bg-white/90"
                  >
                    <Download size={16} />
                    Export PDF
                  </button>
                </div>
              </div>

              <div className="space-y-5">
                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="mb-2 text-[13px] font-semibold text-white">Uploaded image</p>
                    <AuthImage src={analysis.imageUrl} alt="Uploaded doctor AI X-ray" />
                  </div>
                  {analysis.annotatedImageUrl ? (
                    <div>
                      <p className="mb-2 text-[13px] font-semibold text-white">Annotated output</p>
                      <AuthImage src={analysis.annotatedImageUrl} alt="Annotated doctor AI X-ray" />
                    </div>
                  ) : null}
                </div>

                <section className="rounded-lg border border-white/25 bg-white/10 p-4">
                  <h3 className="font-['Inter:Bold',sans-serif] text-[16px] text-white">Summary</h3>
                  <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-white/80">
                    {analysis.reportPayload.summary || "No summary returned by the model."}
                  </p>
                </section>

                <section className="rounded-lg border border-white/25 bg-white/10 p-4">
                  <h3 className="font-['Inter:Bold',sans-serif] text-[16px] text-white">Findings</h3>
                  {findings.length === 0 ? (
                    <p className="mt-2 text-[14px] text-white/70">
                      No findings met the configured production confidence and segmentation threshold.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-hidden rounded-lg border border-white/20">
                      {findings.map((finding, index) => (
                        <button
                          type="button"
                          key={`${finding.condition_name || "finding"}-${index}`}
                          onClick={() => setViewerAnalysis(analysis)}
                          className="grid w-full grid-cols-[1fr_120px] gap-3 border-b border-white/10 px-3 py-2 text-left transition hover:bg-white/10 last:border-b-0"
                        >
                          <span className="text-[14px] text-white">{finding.condition_name || "Finding"}</span>
                          <span className="text-right text-[14px] text-white/70">
                            {formatConfidence(finding.confidence)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-4 overflow-y-auto">
          <div className="rounded-[18px] border border-white bg-[rgba(217,217,217,0.32)] p-6">
            <h3 className="mb-4 font-['Inter:Bold',sans-serif] text-[18px] text-white">Upload X-Ray</h3>
            <label className="block cursor-pointer">
              <div className="rounded-lg border-2 border-dashed border-white/50 p-6 text-center transition-colors hover:bg-white/5">
                {previewUrl ? (
                  <img src={previewUrl} alt="Selected X-ray" className="mb-3 h-48 w-full rounded-lg object-contain bg-black/30" />
                ) : (
                  <div className="py-8">
                    <Upload className="mx-auto mb-3 text-white" size={32} />
                    <p className="text-[14px] text-white/70">Click to upload a panoramic X-ray image</p>
                  </div>
                )}
              </div>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedFile || analyzing}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-black transition-colors hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              {analyzing ? "Analyzing..." : "Analyze X-Ray"}
            </button>
          </div>

          {analysis ? (
            <div className="rounded-[18px] border border-white bg-[rgba(217,217,217,0.32)] p-6">
              <h3 className="mb-4 font-['Inter:Bold',sans-serif] text-[18px] text-white">Model Feedback</h3>
              <textarea
                value={feedbackText}
                onChange={(event) => setFeedbackText(event.target.value)}
                placeholder="Describe whether the model output was clinically useful, incomplete, or incorrect."
                className="min-h-[110px] w-full resize-none rounded-lg border border-white/50 bg-white/10 px-3 py-2 text-[14px] text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-white/40"
              />
              <select
                value={rating}
                onChange={(event) => setRating(event.target.value)}
                className="mt-3 w-full rounded-lg border border-white/50 bg-black/20 px-3 py-2 text-[14px] text-white focus:outline-none focus:ring-2 focus:ring-white/40"
              >
                <option value="">Optional rating</option>
                <option value="5">5 - Excellent</option>
                <option value="4">4 - Good</option>
                <option value="3">3 - Fair</option>
                <option value="2">2 - Poor</option>
                <option value="1">1 - Incorrect</option>
              </select>
              <button
                type="button"
                onClick={handleSubmitFeedback}
                disabled={!feedbackText.trim()}
                className="mt-3 w-full rounded-lg border border-white/50 px-4 py-3 text-[14px] font-['Inter:Medium',sans-serif] text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Submit Feedback
              </button>
            </div>
          ) : null}

          <div className="rounded-[18px] border border-white bg-[rgba(217,217,217,0.32)] p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageCircle size={18} className="text-white" />
                <h3 className="font-['Inter:Bold',sans-serif] text-[18px] text-white">Clinical Chat</h3>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleNewClinicalChat}
                  disabled={clinicalChatsLoading}
                  title="New chat"
                  className="rounded-lg border border-white/40 p-2 text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleArchiveClinicalChat}
                  disabled={!activeClinicalChatId || clinicalChatsLoading}
                  title="Archive active chat"
                  className="rounded-lg border border-white/40 p-2 text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="mb-3 space-y-2">
              {clinicalChats.length > 0 ? (
                <div className="max-h-[190px] space-y-2 overflow-y-auto pr-1">
                  {clinicalChats.map((chat) => (
                    <div
                      key={chat.id}
                      className={`rounded-lg border px-2 py-2 transition ${
                        chat.id === activeClinicalChatId
                          ? "border-white bg-white text-black"
                          : "border-white/30 bg-white/10 text-white hover:bg-white/15"
                      }`}
                    >
                      {renamingChatId === chat.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            value={renameTitle}
                            onChange={(event) => setRenameTitle(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") handleSubmitRenameChat(chat.id);
                              if (event.key === "Escape") {
                                setRenamingChatId(null);
                                setRenameTitle("");
                              }
                            }}
                            className="min-w-0 flex-1 rounded border border-black/20 bg-white px-2 py-1 text-[12px] text-black outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSubmitRenameChat(chat.id)}
                            title="Save name"
                            className="rounded p-1 hover:bg-black/10"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingChatId(null);
                              setRenameTitle("");
                            }}
                            title="Cancel rename"
                            className="rounded p-1 hover:bg-black/10"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveClinicalChatId(chat.id)}
                            className="min-w-0 flex-1 truncate text-left text-[12px]"
                            title={chat.title}
                          >
                            {chat.isPinned ? "Pinned · " : ""}
                            {chat.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePinChat(chat)}
                            title={chat.isPinned ? "Unpin chat" : "Pin chat"}
                            className="rounded p-1 hover:bg-black/10 hover:text-black"
                          >
                            {chat.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartRenameChat(chat)}
                            title="Rename chat"
                            className="rounded p-1 hover:bg-black/10 hover:text-black"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClinicalChat(chat.id)}
                            title="Delete chat"
                            className="rounded p-1 hover:bg-black/10 hover:text-black"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : clinicalChatsLoading ? (
                <p className="rounded-lg border border-white/20 bg-black/15 px-3 py-2 text-[12px] text-white/60">
                  Loading clinical chats...
                </p>
              ) : (
                <p className="rounded-lg border border-white/20 bg-black/15 px-3 py-2 text-[12px] text-white/60">
                  No saved clinical chats yet.
                </p>
              )}
            </div>

            <div className="mb-3 rounded-lg border border-white/25 bg-black/15 px-3 py-2 text-[12px] leading-5 text-white/65">
              {analysis
                ? `Using analysis #${analysis.id}.`
                : activeClinicalChatId
                  ? "Using this chat's saved analysis context when available, otherwise your latest private analysis."
                  : "Ask after analyzing an X-ray. If you have a prior private analysis, the backend will use your latest one."}
            </div>

            <div className="flex max-h-[300px] min-h-[180px] flex-col gap-3 overflow-y-auto rounded-lg border border-white/20 bg-black/15 p-3">
              {clinicalChatsLoading && activeClinicalChatId ? (
                <div className="flex min-h-[150px] items-center justify-center gap-2 text-center text-[13px] leading-5 text-white/55">
                  <Loader2 size={14} className="animate-spin" />
                  Loading saved messages...
                </div>
              ) : clinicalChatMessages.length === 0 ? (
                <div className="flex min-h-[150px] items-center justify-center text-center text-[13px] leading-5 text-white/55">
                  Ask about findings, confidence, differential considerations, or treatment reasoning for the current analysis.
                </div>
              ) : (
                clinicalChatMessages.map((message, index) => (
                  <div
                    key={message.id || `${message.role}-${index}`}
                    className={`rounded-lg border px-3 py-2 text-[13px] leading-5 ${
                      message.type === "doctor_ai_analysis"
                        ? "border-white/20 bg-black/20 text-white/72"
                        : message.role === "user"
                        ? "ml-6 border-white/35 bg-white/15 text-white"
                        : "mr-6 border-white/20 bg-white/10 text-white/82"
                    }`}
                  >
                    <p className="mb-1 text-[10px] uppercase tracking-wide text-white/45">
                      {message.type === "doctor_ai_analysis"
                        ? "Analysis"
                        : message.role === "user"
                          ? "You"
                          : "Doctor AI"}
                    </p>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                ))
              )}
              {clinicalChatLoading ? (
                <div className="mr-6 flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-[13px] text-white/70">
                  <Loader2 size={14} className="animate-spin" />
                  Reviewing analysis context...
                </div>
              ) : null}
            </div>

            {clinicalChatError ? (
              <p className="mt-3 rounded-lg border border-red-400/45 bg-red-500/15 px-3 py-2 text-[12px] text-red-100">
                {clinicalChatError}
              </p>
            ) : null}

            <form onSubmit={handleClinicalChatSubmit} className="mt-3">
              <textarea
                value={clinicalChatInput}
                onChange={(event) => setClinicalChatInput(event.target.value)}
                onKeyDown={(event) => {
                  submitChatTextareaOnEnter(event, Boolean(clinicalChatInput.trim() && !clinicalChatLoading));
                }}
                placeholder="Ask a clinical question about the current analysis..."
                className="min-h-[82px] w-full resize-none rounded-lg border border-white/50 bg-white/10 px-3 py-2 text-[14px] text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-white/40"
              />
              <button
                type="submit"
                disabled={!clinicalChatInput.trim() || clinicalChatLoading}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/50 px-4 py-3 text-[14px] font-['Inter:Medium',sans-serif] text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {clinicalChatLoading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                Ask Doctor AI
              </button>
            </form>
          </div>

          {status ? (
            <p className={`rounded-lg border px-4 py-3 text-[13px] ${
              status.type === "success"
                ? "border-green-400/50 bg-green-500/15 text-green-200"
                : "border-red-400/50 bg-red-500/15 text-red-200"
            }`}>
              {status.message}
            </p>
          ) : null}
        </aside>
      </div>
      {viewerAnalysis && token ? (
        <XrayViewerModal
          open={true}
          onClose={() => setViewerAnalysis(null)}
          token={token}
          imageUrl={viewerAnalysis.imageUrl}
          detections={viewerAnalysis.reportPayload.findings || []}
          title={viewerAnalysis.reportPayload.title || "Doctor AI X-ray Analysis"}
          summary={viewerAnalysis.reportPayload.summary}
          reportId={viewerAnalysis.id}
        />
      ) : null}
    </div>
  );
}
