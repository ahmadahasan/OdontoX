import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Calendar,
  ClipboardList,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquare,
  Paperclip,
  PlusSquare,
  Send,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";

type Chat = {
  id: number;
  title: string;
  is_empty?: boolean;
};

type Profile = {
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone?: string | null;
  profile_picture_url?: string | null;
};

type MessageContent =
  | { type: "text"; text: string; report_id?: number | null }
  | { type: "xray_upload"; xray_id: number; filename: string }
  | {
      type: "analysis_report";
      report_id: number;
      title: string;
      summary: string;
      findings: Array<{ condition_name: string; confidence: number }>;
      annotated_image_url: string;
      pdf_export_url: string;
      disclaimer: string;
    }
  | {
      type: "analysis_export";
      report_id: number;
      annotated_image_url: string;
      pdf_export_url: string;
      note: string;
    }
  | {
      type: "treatment_plan";
      ai_report: {
        detected_issue: string;
        procedures: string[];
        medications: string[];
      };
      daily_schedule: Array<{ date: string; tasks: string[] }>;
    }
  | {
      type: string;
      [key: string]: unknown;
    };

type ChatMessage = {
  id: number;
  sender_type: string;
  content: MessageContent;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type TreatmentPlanData = {
  status: string;
  ai_report: {
    detected_issue: string;
    procedures: string[];
    medications: string[];
  };
  daily_schedule: Array<{ date: string; tasks: string[] }>;
};

function LogoMark() {
  return (
    <Link to="/home" className="flex items-center gap-2 px-4 py-5 text-[22px] font-extrabold text-white">
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/45 bg-white/15 shadow-[0_0_10px_rgba(255,255,255,0.5)]">
        <span className="h-5 w-5 rounded-full border-4 border-white/45 bg-white/15" />
      </span>
      <span>dontoX</span>
    </Link>
  );
}

function SidebarLink({
  active = false,
  children,
  icon,
  to,
}: {
  active?: boolean;
  children: string;
  icon: ReactNode;
  to: string;
}) {
  return (
    <Link
      to={to}
      className={`relative flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] transition hover:bg-white/10 hover:text-white ${
        active ? "bg-white/6 text-white" : "text-white/82"
      }`}
    >
      {active ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" /> : null}
      <span className="text-white/75">{icon}</span>
      <span>{children}</span>
    </Link>
  );
}

function SidebarAction({
  children,
  icon,
  muted = false,
  onClick,
}: {
  children: string;
  icon: ReactNode;
  muted?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] transition hover:bg-white/10 hover:text-white ${
        muted ? "text-white/35" : "text-white/75"
      }`}
    >
      <span>{icon}</span>
      <span>{children}</span>
    </button>
  );
}

function MessageCard({
  message,
  onGeneratePlan,
  generatingPlan,
}: {
  message: ChatMessage;
  onGeneratePlan?: (aiRunId: number) => void;
  generatingPlan?: boolean;
}) {
  const isUser = message.sender_type === "user";
  const bubbleClass = isUser
    ? "ml-auto border-white/40 bg-white/15"
    : "mr-auto border-white/20 bg-white/10";

  if (message.content.type === "analysis_report") {
    return (
      <div className={`max-w-[820px] rounded-[28px] border p-5 ${bubbleClass}`}>
        <div className="space-y-4">
          <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
            <img
              src={toApiUrl(message.content.annotated_image_url)}
              alt="Annotated X-ray"
              className="h-[220px] w-full rounded-[24px] border border-white/15 bg-black/25 object-cover"
            />
            <div>
              <p className="text-[28px] font-bold text-white">{message.content.title}</p>
              <p className="mt-3 text-sm leading-6 text-white/75">{message.content.summary}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {message.content.findings.map((finding, index) => (
                  <span
                    key={`${finding.condition_name}-${index}`}
                    className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/85"
                  >
                    {finding.condition_name} ({Math.round(finding.confidence * 100)}%)
                  </span>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={toApiUrl(message.content.annotated_image_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-white/35 px-4 py-2 text-sm text-white transition hover:bg-white/10"
                >
                  View output
                </a>
                <a
                  href={toApiUrl(message.content.pdf_export_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-white/35 px-4 py-2 text-sm text-white transition hover:bg-white/10"
                >
                  Export PDF
                </a>
                {onGeneratePlan && "ai_run_id" in message.content && (
                  <button
                    type="button"
                    disabled={generatingPlan}
                    onClick={() => onGeneratePlan(message.content.ai_run_id as number)}
                    className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-300 transition hover:bg-emerald-400/20 disabled:opacity-50"
                  >
                    {generatingPlan ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Stethoscope size={14} strokeWidth={1.8} />
                    )}
                    {generatingPlan ? "Generating..." : "Treatment Plan"}
                  </button>
                )}
              </div>

              <p className="mt-4 text-xs leading-5 text-white/45">{message.content.disclaimer}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (message.content.type === "analysis_export") {
    return (
      <div className={`max-w-[420px] rounded-[24px] border p-4 ${bubbleClass}`}>
        <p className="text-sm leading-6 text-white/80">{message.content.note}</p>
        <div className="mt-4 flex gap-3">
          <a
            href={toApiUrl(message.content.annotated_image_url)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-white/35 px-4 py-2 text-sm text-white"
          >
            Image
          </a>
          <a
            href={toApiUrl(message.content.pdf_export_url)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-white/35 px-4 py-2 text-sm text-white"
          >
            PDF
          </a>
        </div>
      </div>
    );
  }

  if (message.content.type === "xray_upload") {
    return (
      <div className={`max-w-[320px] rounded-[24px] border p-4 ${bubbleClass}`}>
        <p className="text-xs uppercase tracking-[0.22em] text-white/45">Upload</p>
        <p className="mt-2 text-sm text-white">{message.content.filename}</p>
      </div>
    );
  }

  if (message.content.type === "treatment_plan") {
    const { ai_report, daily_schedule } = message.content;
    return (
      <div className={`max-w-[720px] rounded-[28px] border p-5 ${bubbleClass}`}>
        <div className="flex items-center gap-2">
          <Stethoscope size={16} strokeWidth={1.8} className="text-emerald-400" />
          <p className="text-[15px] font-bold text-white">AI Treatment Plan Suggestion</p>
        </div>

        <p className="mt-3 text-xs uppercase tracking-wider text-white/50">Detected Issue</p>
        <p className="mt-1 text-sm text-white/90">{ai_report.detected_issue}</p>

        {ai_report.procedures.length > 0 && (
          <>
            <p className="mt-4 text-xs uppercase tracking-wider text-white/50">Procedures</p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-white/85">
              {ai_report.procedures.map((proc, i) => (
                <li key={i}>{proc}</li>
              ))}
            </ul>
          </>
        )}

        {ai_report.medications.length > 0 && (
          <>
            <p className="mt-4 text-xs uppercase tracking-wider text-white/50">Medications</p>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-white/85">
              {ai_report.medications.map((med, i) => (
                <li key={i}>{med}</li>
              ))}
            </ul>
          </>
        )}

        {daily_schedule.length > 0 && (
          <>
            <p className="mt-4 text-xs uppercase tracking-wider text-white/50">Schedule</p>
            <div className="mt-2 space-y-2">
              {daily_schedule.map((day, i) => (
                <div key={i} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <p className="text-xs font-semibold text-white/70">{day.date}</p>
                  <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-white/75">
                    {day.tasks.map((task, j) => (
                      <li key={j}>{task}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}

        <p className="mt-4 text-[10px] leading-4 text-white/40">
          This is an AI-generated advisory suggestion, not a medical prescription. Always consult your dentist.
        </p>
      </div>
    );
  }

  return (
    <div className={`max-w-[640px] rounded-[24px] border px-5 py-4 ${bubbleClass}`}>
      <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">
        {"text" in message.content ? String(message.content.text ?? "") : ""}
      </p>
    </div>
  );
}

type ChatMode = "assistant" | "scheduling";

type SchedulingMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
};

export function ChatAssistantPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [archivingChatId, setArchivingChatId] = useState<number | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [chatMode, setChatMode] = useState<ChatMode>("assistant");
  const [schedulingMessages, setSchedulingMessages] = useState<SchedulingMessage[]>([]);
  const [schedulingInput, setSchedulingInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  async function refreshChats(nextActiveChatId?: number | null) {
    if (!token) {
      return;
    }

    const response = await apiRequest<ApiEnvelope<Chat[]>>("/chats", { token });
    setChats(response.data);

    if (typeof nextActiveChatId === "number") {
      const matchingChat = response.data.find((chat) => chat.id === nextActiveChatId);
      if (matchingChat) {
        setActiveChatId(matchingChat.id);
      }
    }
  }

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
    }
  }, [navigate, token]);

  useEffect(() => {
    if (!token) {
      return;
    }

    async function bootstrap() {
      try {
        const [profileResponse, chatsResponse] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
        ]);

        setProfile(profileResponse.data);
        if (chatsResponse.data.length > 0) {
          setChats(chatsResponse.data);
          setActiveChatId(chatsResponse.data[0].id);
          return;
        }

        const createdChat = await apiRequest<ApiEnvelope<Chat>>("/chats", {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "New chat" }),
        });

        setChats([createdChat.data]);
        setActiveChatId(createdChat.data.id);
      } catch (requestError) {
        if (requestError instanceof ApiError && requestError.status === 401) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : "Failed to load your workspace.",
        );
      }
    }

    void bootstrap();
  }, [navigate, token]);

  useEffect(() => {
    if (!token || !activeChatId) {
      return;
    }

    async function loadMessages() {
      try {
        const response = await apiRequest<ApiEnvelope<ChatMessage[]>>(
          `/chats/${activeChatId}/messages`,
          { token },
        );
        setMessages(response.data);
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Failed to load messages.",
        );
      }
    }

    void loadMessages();
  }, [activeChatId, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText]);

  async function createNewChat() {
    if (!token) {
      return null;
    }

    try {
      const response = await apiRequest<ApiEnvelope<Chat>>("/chats", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New chat" }),
      });

      await refreshChats(response.data.id);
      setActiveChatId(response.data.id);
      setMessages([]);
      setInput("");
      setSelectedFile(null);
      return response.data;
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to create a chat.",
      );
      return null;
    }
  }

  async function archiveChat(chatId: number) {
    if (!token || archivingChatId) {
      return;
    }

    setArchivingChatId(chatId);
    setError("");

    try {
      await apiRequest<ApiEnvelope<Chat>>(`/chats/${chatId}/archive`, {
        method: "PATCH",
        token,
      });

      const response = await apiRequest<ApiEnvelope<Chat[]>>("/chats", { token });
      setChats(response.data);

      if (activeChatId === chatId) {
        const nextChat = response.data[0];

        if (nextChat) {
          setActiveChatId(nextChat.id);
        } else {
          setActiveChatId(null);
          setMessages([]);
          await createNewChat();
        }
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to archive chat.",
      );
    } finally {
      setArchivingChatId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token || !activeChatId || sending || (!input.trim() && !selectedFile)) {
      return;
    }

    setSending(true);
    setError("");

    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append("image", selectedFile);

        const analyzeResponse = await apiRequest<
          ApiEnvelope<{
            upload_message: ChatMessage;
            report_message: ChatMessage;
            export_message: ChatMessage;
          }>
        >(`/chats/${activeChatId}/analyze-xray`, {
          method: "POST",
          token,
          body: formData,
        });

        setMessages((current) => [
          ...current,
          analyzeResponse.data.upload_message,
          analyzeResponse.data.report_message,
          analyzeResponse.data.export_message,
        ]);
      }

      if (input.trim()) {
        let streamed = false;
        try {
          const streamRes = await fetch(toApiUrl("/ai/chat-stream"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              question: input.trim(),
              chat_history: messages
                .filter((m) => m.sender_type === "user" || m.sender_type === "assistant")
                .slice(-16)
                .map((m) => ({
                  role: m.sender_type === "user" ? "user" : "assistant",
                  content: typeof m.content === "string" ? m.content : (m.content as { type: string; text?: string }).text || "",
                })),
            }),
          });

          if (streamRes.ok && streamRes.headers.get("content-type")?.includes("text/event-stream")) {
            streamed = true;
            setMessages((current) => [
              ...current,
              { id: Date.now(), sender_type: "user", content: { type: "text", text: input.trim() } },
            ]);
            setStreamingText("");

            const reader = streamRes.body!.getReader();
            const decoder = new TextDecoder();
            let fullText = "";
            let buffer = "";

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });

              const lines = buffer.split("\n");
              buffer = lines.pop() || "";

              for (const line of lines) {
                if (line.startsWith("data: ")) {
                  const data = line.slice(6);
                  if (data === "[DONE]") continue;
                  fullText += data.replace(/\\n/g, "\n");
                  setStreamingText(fullText);
                }
              }
            }

            setStreamingText("");
            setMessages((current) => [
              ...current,
              { id: Date.now() + 1, sender_type: "assistant", content: { type: "text", text: fullText } },
            ]);
          }
        } catch {
          // Streaming failed — fall through to non-streaming path
        }

        if (!streamed) {
          const assistantResponse = await apiRequest<
            ApiEnvelope<{
              user_message: ChatMessage;
              assistant_message: ChatMessage;
            }>
          >(`/chats/${activeChatId}/assistant-message`, {
            method: "POST",
            token,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: input.trim() }),
          });

          setMessages((current) => [
            ...current,
            assistantResponse.data.user_message,
            assistantResponse.data.assistant_message,
          ]);
        }
      }

      await refreshChats(activeChatId);

      setInput("");
      setSelectedFile(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to send message.",
      );
    } finally {
      setSending(false);
    }
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.target.files?.[0] || null);
  }

  async function handleGenerateTreatmentPlan(aiRunId: number) {
    if (!token || generatingPlan) {
      return;
    }

    setGeneratingPlan(true);
    setError("");

    try {
      const response = await apiRequest<ApiEnvelope<TreatmentPlanData>>(
        "/ai/treatment-plan",
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ai_run_id: aiRunId }),
        },
      );

      const planMessage: ChatMessage = {
        id: Date.now(),
        sender_type: "assistant",
        content: {
          type: "treatment_plan",
          ai_report: response.data.ai_report,
          daily_schedule: response.data.daily_schedule,
        },
      };

      setMessages((current) => [...current, planMessage]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to generate treatment plan.",
      );
    } finally {
      setGeneratingPlan(false);
    }
  }

  async function handleSchedulingSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token || sending || !schedulingInput.trim()) {
      return;
    }

    const userText = schedulingInput.trim();
    setSending(true);
    setError("");
    setSchedulingInput("");

    const userMsg: SchedulingMessage = { id: Date.now(), role: "user", text: userText };
    setSchedulingMessages((current) => [...current, userMsg]);

    try {
      const response = await apiRequest<ApiEnvelope<{ reply: string }>>(
        "/ai/scheduling-chat",
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: userText }),
        },
      );

      const assistantMsg: SchedulingMessage = {
        id: Date.now() + 1,
        role: "assistant",
        text: response.data.reply,
      };
      setSchedulingMessages((current) => [...current, assistantMsg]);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Failed to get scheduling response.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/45 bg-[#464646]">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[11px] text-white/78">
            {profile?.phone ? "Clinic connected" : "No clinic"}
          </div>

          <div className="mt-14 border-b border-white/12">
            <SidebarLink to="/home" icon={<Home size={14} strokeWidth={1.8} />}>
              Home page
            </SidebarLink>
            <SidebarLink to="/messages" icon={<MessageCircle size={15} strokeWidth={1.8} />}>
              Messages
            </SidebarLink>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <SidebarAction icon={<PlusSquare size={15} strokeWidth={1.7} />} onClick={createNewChat}>
              New chat
            </SidebarAction>
            <SidebarLink to="/treatment-plan" icon={<ClipboardList size={15} strokeWidth={1.7} />}>
              Treatment Plan
            </SidebarLink>
            <SidebarAction
              icon={<Calendar size={15} strokeWidth={1.7} />}
              onClick={() => setChatMode(chatMode === "scheduling" ? "assistant" : "scheduling")}
            >
              {chatMode === "scheduling" ? "Back to Chat" : "Scheduling"}
            </SidebarAction>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <p className="px-6 py-2 text-[11px] text-white/85">Your chats</p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4 pr-1">
              {chats.map((chat) => (
                <div
                  key={chat.id}
                  className={`group flex items-center gap-1 rounded-md transition ${
                    activeChatId === chat.id
                      ? "bg-white/15 text-white"
                      : "text-white/65 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveChatId(chat.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left text-[12px]"
                  >
                    <MessageSquare size={13} strokeWidth={1.8} />
                    <span className="truncate">{chat.title}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Archive ${chat.title}`}
                    title="Archive chat"
                    disabled={archivingChatId === chat.id}
                    onClick={() => archiveChat(chat.id)}
                    className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-white/45 opacity-0 transition hover:bg-white/12 hover:text-white group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
                  >
                    <Archive size={13} strokeWidth={1.8} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="mx-3 border-t border-white/18 px-2 py-4">
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="flex w-full items-center gap-2 rounded-md text-left transition hover:bg-white/10"
            >
              {profile?.profile_picture_url ? (
                <img
                  src={toApiUrl(profile.profile_picture_url)}
                  alt={profile.full_name || "User"}
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#b8afa2] text-sm font-bold text-[#423b33]">
                  {(profile?.first_name || "U").charAt(0).toUpperCase()}
                </div>
              )}
              <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
                {profile?.full_name || "User"}
              </p>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-white transition hover:text-white/80"
            >
              Logout
              <LogOut size={16} strokeWidth={2.2} />
            </button>
          </div>
        </aside>

        <main className="relative overflow-hidden">
          <div className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/45 bg-[#454545]">
            <div className="mx-auto w-[88%] border-b border-white/45 px-12 py-10">
              <h1 className="text-[22px] font-extrabold">
                {chatMode === "scheduling" ? "Scheduling Assistant" : "OdontoX AI-Assistant"}
              </h1>
            </div>

            {chatMode === "scheduling" ? (
              <>
                <div className="flex-1 overflow-y-auto px-10 py-8">
                  {schedulingMessages.length === 0 ? (
                    <div className="mx-auto flex min-h-full max-w-[960px] flex-col justify-center pb-12">
                      <h2 className="text-center text-[38px] font-extrabold text-white">
                        Schedule an Appointment
                      </h2>
                      <div className="mt-12 grid gap-10 text-left md:grid-cols-3">
                        <section className="flex gap-2">
                          <Calendar className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Find a Doctor</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Ask about available dentists, their specialties, and clinic locations.
                            </p>
                          </div>
                        </section>
                        <section className="flex gap-2">
                          <Calendar className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Check Availability</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Ask for available time slots for a specific doctor on a specific date.
                            </p>
                          </div>
                        </section>
                        <section className="flex gap-2">
                          <Calendar className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">View Appointments</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Check your existing booked appointments and their details.
                            </p>
                          </div>
                        </section>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto flex max-w-[920px] flex-col gap-4">
                      {schedulingMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`max-w-[640px] rounded-[24px] border px-5 py-4 ${
                            msg.role === "user"
                              ? "ml-auto border-white/40 bg-white/15"
                              : "mr-auto border-white/20 bg-white/10"
                          }`}
                        >
                          <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">{msg.text}</p>
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>

                <div className="px-10 pb-8">
                  <form
                    onSubmit={handleSchedulingSend}
                    className="mx-auto max-w-[720px] rounded-[22px] border border-white/70 bg-gradient-to-l from-[#727272] to-[#343434] px-6 py-5"
                  >
                    <div className="flex flex-col gap-4">
                      <textarea
                        value={schedulingInput}
                        onChange={(event) => setSchedulingInput(event.target.value)}
                        placeholder="Ask about doctors, availability, or your appointments..."
                        className="min-h-[64px] w-full resize-none bg-transparent text-[12px] text-white outline-none placeholder:text-white/45"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[9px] text-white/45">
                          <Calendar size={14} strokeWidth={1.7} className="inline mr-1" />
                          Scheduling mode (read-only)
                        </span>

                        <button
                          type="submit"
                          disabled={sending || !schedulingInput.trim()}
                          aria-label="Send"
                          title="Send"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-45"
                        >
                          {sending ? (
                            <Loader2 size={22} className="animate-spin" />
                          ) : (
                            <Send size={27} fill="currentColor" strokeWidth={1.8} />
                          )}
                        </button>
                      </div>

                      {error ? (
                        <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                          {error}
                        </div>
                      ) : null}
                    </div>
                  </form>

                  <p className="mt-5 text-center text-[10px] text-white/45">
                    Scheduling assistant helps you find doctors and check availability. Booking will be enabled soon.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-10 py-8">
                  {messages.length === 0 ? (
                    <div className="mx-auto flex min-h-full max-w-[960px] flex-col justify-center pb-12">
                      <h2 className="text-center text-[38px] font-extrabold text-white">
                        How can I Help you today?
                      </h2>

                      <div className="mt-12 grid gap-10 text-left md:grid-cols-3">
                        <section className="flex gap-2">
                          <Sparkles className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Use AI X-ray Analysis</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Upload a panoramic dental X-ray to receive AI-assisted visual analysis that highlights areas of interest and is designed to support professional dental review.
                            </p>
                          </div>
                        </section>

                        <section className="flex gap-2">
                          <Sparkles className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Ask a Dental Question</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Ask general questions about dental health, symptoms, oral care, or dental imaging such as discomfort, sensitivity, or brushing-related pain and receive AI-assisted informational responses.
                            </p>
                          </div>
                        </section>

                        <section className="flex gap-2">
                          <Sparkles className="mt-7 shrink-0 text-white/52" size={15} strokeWidth={1.7} />
                          <div>
                            <h3 className="text-[15px] font-extrabold text-white/55">Get Clear Explanations</h3>
                            <p className="mt-2 text-[12px] leading-4 text-white/45">
                              Receive clear, structured explanations of dental X-ray results, highlighted regions, confidence scores, and how AI-assisted analysis works within its intended scope.
                            </p>
                          </div>
                        </section>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto flex max-w-[920px] flex-col gap-4">
                      {messages.map((message) => (
                        <MessageCard
                          key={`${message.id}-${message.sender_type}`}
                          message={message}
                          onGeneratePlan={handleGenerateTreatmentPlan}
                          generatingPlan={generatingPlan}
                        />
                      ))}
                      {streamingText && (
                        <div className="mr-auto max-w-[640px] rounded-[24px] border border-white/20 bg-white/10 px-5 py-4">
                          <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">{streamingText}</p>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>

                <div className="px-10 pb-8">
                  <form
                    onSubmit={handleSubmit}
                    className="mx-auto max-w-[720px] rounded-[22px] border border-white/70 bg-gradient-to-l from-[#727272] to-[#343434] px-6 py-5"
                  >
                    <div className="flex flex-col gap-4">
                      <textarea
                        value={input}
                        onChange={(event) => setInput(event.target.value)}
                        placeholder="Ask about general Dental questions..."
                        className="min-h-[64px] w-full resize-none bg-transparent text-[12px] text-white outline-none placeholder:text-white/45"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <label className="flex cursor-pointer items-center gap-1 text-[9px] text-white/45">
                          <Paperclip size={17} strokeWidth={1.7} />
                          Attach X ray image
                          <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                          <span className="ml-2 max-w-[160px] truncate text-white/70">{selectedFile?.name || ""}</span>
                        </label>

                        <button
                          type="submit"
                          disabled={sending || (!input.trim() && !selectedFile)}
                          aria-label="Send"
                          title="Send"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-45"
                        >
                          <Send size={27} fill="currentColor" strokeWidth={1.8} />
                        </button>
                      </div>

                      {error ? (
                        <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                          {error}
                        </div>
                      ) : null}
                    </div>
                  </form>

                  <p className="mt-5 text-center text-[10px] text-white/45">
                    OdontoX AI assistant is still in its demo state so it still can make mistakes
                  </p>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
