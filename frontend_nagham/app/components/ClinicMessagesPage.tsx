import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarCheck2,
  ClipboardList,
  Home,
  LogOut,
  MessageCircle,
  MessageSquare,
  PlusSquare,
  Send,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { OdontoXBrand } from "./OdontoXBrand";

type Profile = {
  first_name: string;
  full_name: string;
  phone?: string | null;
  profile_picture_url?: string | null;
};

type Chat = {
  id: number;
  title: string;
};

type ClinicConversation = {
  id: number;
  clinic_id: number | null;
  dentist_id: number | null;
  clinic_name: string;
  dentist_name: string;
  dentist_email?: string | null;
  dentist_phone?: string | null;
  last_message_at?: string | null;
  last_message?: string | null;
};

type ClinicChatOption = {
  clinic_id: number | null;
  clinic_name: string;
  dentist_id: number | null;
  dentist_name: string;
  dentist_email?: string | null;
  dentist_phone?: string | null;
  latest_slot_date?: string | null;
};

type ClinicMessage = {
  id: number;
  sender_id: number | null;
  created_at: string;
  content: { type?: string; text?: string };
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

function LogoMark() {
  return (
    <OdontoXBrand to="/home" className="px-4 py-5" logoClassName="size-9" textClassName="text-[22px]" />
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

function sortClinicOptions(options: ClinicChatOption[]) {
  return [...options].sort((a, b) => {
    const left = `${a.clinic_name}-${a.dentist_name}`.toLowerCase();
    const right = `${b.clinic_name}-${b.dentist_name}`.toLowerCase();
    return left.localeCompare(right);
  });
}

export function ClinicMessagesPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [clinicChatOptions, setClinicChatOptions] = useState<ClinicChatOption[]>([]);
  const [conversations, setConversations] = useState<ClinicConversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [selectedClinicId, setSelectedClinicId] = useState<string>("");
  const [selectedDentistId, setSelectedDentistId] = useState<string>("");
  const [messages, setMessages] = useState<ClinicMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [openingConversation, setOpeningConversation] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const filteredDentists = useMemo(() => {
    if (!selectedClinicId) {
      return [];
    }
    return sortClinicOptions(
      clinicChatOptions.filter((option) => String(option.clinic_id || "") === selectedClinicId),
    );
  }, [clinicChatOptions, selectedClinicId]);

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedConversationId) || null,
    [conversations, selectedConversationId],
  );

  const clinicChoices = useMemo(() => {
    const grouped = new Map<string, { clinic_id: number | null; clinic_name: string }>();
    for (const option of clinicChatOptions) {
      const key = String(option.clinic_id || "");
      if (!grouped.has(key)) {
        grouped.set(key, {
          clinic_id: option.clinic_id,
          clinic_name: option.clinic_name,
        });
      }
    }
    return [...grouped.values()].sort((a, b) => a.clinic_name.localeCompare(b.clinic_name));
  }, [clinicChatOptions]);

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadPage() {
      try {
        const [profileResponse, chatsResponse, optionsResponse, conversationsResponse] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
          apiRequest<ApiEnvelope<ClinicChatOption[]>>("/patients/me/clinic-chat-options", { token }),
          apiRequest<ApiEnvelope<ClinicConversation[]>>("/patients/me/clinic-conversations", { token }),
        ]);

        const sortedOptions = sortClinicOptions(optionsResponse.data || []);
        const loadedConversations = conversationsResponse.data || [];
        const firstConversationId = loadedConversations[0]?.id || null;

        setProfile(profileResponse.data);
        setChats(chatsResponse.data);
        setClinicChatOptions(sortedOptions);
        setConversations(loadedConversations);
        setSelectedConversationId(firstConversationId);

        if (sortedOptions.length > 0) {
          const firstOption = sortedOptions[0];
          setSelectedClinicId(String(firstOption.clinic_id || ""));
          setSelectedDentistId(String(firstOption.dentist_id || ""));
        }

        if (firstConversationId) {
          await loadMessages(firstConversationId, token);
        }
      } catch (requestError) {
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }
        setError(requestError instanceof Error ? requestError.message : "Failed to load clinic messages.");
      }
    }

    void loadPage();
  }, [navigate, token]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadMessages(sessionId: number, authToken: string) {
    setLoadingMessages(true);
    try {
      const response = await apiRequest<ApiEnvelope<ClinicMessage[]>>(
        `/patients/me/clinic-conversations/${sessionId}/messages`,
        { token: authToken },
      );
      setMessages(response.data || []);
    } finally {
      setLoadingMessages(false);
    }
  }

  async function refreshConversations(authToken: string) {
    const response = await apiRequest<ApiEnvelope<ClinicConversation[]>>("/patients/me/clinic-conversations", {
      token: authToken,
    });
    setConversations(response.data || []);
    return response.data || [];
  }

  async function createNewChat() {
    if (!token) {
      return;
    }

    const response = await apiRequest<ApiEnvelope<Chat>>("/chats", {
      method: "POST",
      token,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New chat" }),
    });

    navigate("/chat", { state: { chatId: response.data.id } });
  }

  async function openSelectedClinicConversation() {
    if (!token || !selectedClinicId || !selectedDentistId || openingConversation) {
      return;
    }

    setOpeningConversation(true);
    setError("");
    try {
      const response = await apiRequest<ApiEnvelope<ClinicConversation>>("/patients/me/clinic-conversations", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinic_id: Number(selectedClinicId),
          dentist_id: Number(selectedDentistId),
        }),
      });

      const conversation = response.data;
      const updatedConversations = await refreshConversations(token);
      const selectedId = conversation.id || updatedConversations[0]?.id || null;
      setSelectedConversationId(selectedId);
      if (selectedId) {
        await loadMessages(selectedId, token);
      } else {
        setMessages([]);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to open clinic conversation.");
    } finally {
      setOpeningConversation(false);
    }
  }

  async function selectConversation(sessionId: number) {
    if (!token) {
      return;
    }
    setSelectedConversationId(sessionId);
    setError("");
    setNotice("");
    try {
      await loadMessages(sessionId, token);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to load conversation.");
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !activeConversation || !input.trim() || sending) {
      return;
    }

    const body = input.trim();
    setInput("");
    setSending(true);
    setError("");
    setNotice("");

    try {
      const response = await apiRequest<ApiEnvelope<ClinicMessage>>(
        `/patients/me/clinic-conversations/${activeConversation.id}/messages`,
        {
          method: "POST",
          token,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        },
      );
      setMessages((current) => [...current, response.data]);
      await refreshConversations(token);
    } catch (requestError) {
      setInput(body);
      setError(requestError instanceof Error ? requestError.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  function clearMessagesFromView() {
    if (!activeConversation || messages.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      "Clear messages from this view only?\n\nThis will hide the current messages on your screen, but it will not delete them from the clinic records. They may reappear if you reload or reopen the conversation.",
    );

    if (!confirmed) {
      return;
    }

    setMessages([]);
    setInput("");
    setError("");
    setNotice("Messages were cleared from this view only and were not deleted.");
  }

  return (
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/30 bg-white/12 backdrop-blur-2xl">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[11px] text-white/78">
            {activeConversation?.clinic_name || (profile?.phone ? "Clinic connected" : "No clinic")}
          </div>

          <div className="mt-14 border-b border-white/12">
            <SidebarLink to="/home" icon={<Home size={14} strokeWidth={1.8} />}>
              Home page
            </SidebarLink>
            <SidebarLink active to="/messages" icon={<MessageCircle size={15} strokeWidth={1.8} />}>
              Messages
            </SidebarLink>
            <SidebarLink to="/appointments" icon={<CalendarCheck2 size={15} strokeWidth={1.8} />}>
              View Appointments
            </SidebarLink>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <button
              type="button"
              onClick={createNewChat}
              className="flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] font-bold text-white transition hover:bg-white/10"
            >
              <PlusSquare size={15} strokeWidth={1.8} />
              New chat
            </button>
            <SidebarLink to="/treatment-plan" icon={<ClipboardList size={15} strokeWidth={1.8} />}>
              Treatment Plan
            </SidebarLink>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <p className="px-6 py-2 text-[11px] text-white/85">Your chats</p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pr-1">
              {chats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => navigate("/chat", { state: { chatId: chat.id } })}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[12px] text-white/65 transition hover:bg-white/10 hover:text-white"
                >
                  <MessageSquare size={13} strokeWidth={1.8} />
                  <span className="truncate">{chat.title}</span>
                </button>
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
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-sm font-bold text-white">
                  {(profile?.first_name || "U").charAt(0).toUpperCase()}
                </div>
              )}
              <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
                {profile?.full_name || "User"}
              </p>
            </button>
            <LogoutConfirmDialog onConfirm={handleLogout}>
              <button
                type="button"
                className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-white transition hover:text-white/80"
              >
                Logout
                <LogOut size={16} strokeWidth={2.2} />
              </button>
            </LogoutConfirmDialog>
          </div>
        </aside>

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/30 bg-white/12 backdrop-blur-2xl">
          <div className="mx-auto w-[88%] border-b border-white/45 px-12 py-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-[22px] font-extrabold">Clinic messages</h1>
              <button
                type="button"
                onClick={clearMessagesFromView}
                disabled={!activeConversation || messages.length === 0}
                className="rounded-xl border border-white/35 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Clear messages
              </button>
            </div>
            <p className="mt-2 text-[12px] text-white/55">
              {activeConversation
                ? `${activeConversation.dentist_name} - ${activeConversation.clinic_name}`
                : "Choose your clinic and doctor from reserved appointments to start messaging."}
            </p>

            <div className="mt-5 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
              <select
                value={selectedClinicId}
                onChange={(event) => {
                  const nextClinicId = event.target.value;
                  setSelectedClinicId(nextClinicId);
                  const firstDoctor = sortClinicOptions(
                    clinicChatOptions.filter((option) => String(option.clinic_id || "") === nextClinicId),
                  )[0];
                  setSelectedDentistId(firstDoctor ? String(firstDoctor.dentist_id || "") : "");
                }}
                className="h-11 rounded-xl border border-white/30 bg-white/8 px-3 text-sm text-white outline-none"
              >
                <option value="">Select clinic</option>
                {clinicChoices.map((clinic) => (
                  <option key={`${clinic.clinic_id || "none"}-${clinic.clinic_name}`} value={String(clinic.clinic_id || "")}>
                    {clinic.clinic_name}
                  </option>
                ))}
              </select>

              <select
                value={selectedDentistId}
                onChange={(event) => setSelectedDentistId(event.target.value)}
                className="h-11 rounded-xl border border-white/30 bg-white/8 px-3 text-sm text-white outline-none disabled:opacity-60"
                disabled={!selectedClinicId}
              >
                <option value="">Select doctor</option>
                {filteredDentists.map((option) => (
                  <option
                    key={`${option.clinic_id || "none"}-${option.dentist_id || "none"}`}
                    value={String(option.dentist_id || "")}
                  >
                    {option.dentist_name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={openSelectedClinicConversation}
                disabled={!selectedClinicId || !selectedDentistId || openingConversation}
                className="h-11 rounded-xl border border-white/45 px-4 text-sm font-bold text-white transition hover:bg-white/10 disabled:opacity-60"
              >
                {openingConversation ? "Opening..." : "Open chat"}
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1">
            <div className="w-[300px] border-r border-white/15 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-white/65">Conversations</p>
              <div className="space-y-2 overflow-y-auto pr-1">
                {conversations.length === 0 ? (
                  <p className="text-xs text-white/55">No active clinic conversations yet.</p>
                ) : (
                  conversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => {
                        void selectConversation(conversation.id);
                      }}
                      className={`w-full rounded-xl border px-3 py-3 text-left transition ${
                        selectedConversationId === conversation.id
                          ? "border-white/65 bg-white/18"
                          : "border-white/15 bg-white/8 hover:bg-white/12"
                      }`}
                    >
                      <p className="truncate text-sm font-bold text-white">{conversation.dentist_name}</p>
                      <p className="truncate text-xs text-white/70">{conversation.clinic_name}</p>
                      <p className="mt-1 truncate text-xs text-white/55">{conversation.last_message || "No messages yet"}</p>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto px-8 py-6">
                {!activeConversation ? (
                  <div className="flex h-full items-center justify-center text-center text-[13px] text-white/55">
                    Pick clinic and doctor, then open chat.
                  </div>
                ) : loadingMessages ? (
                  <div className="flex h-full items-center justify-center text-center text-[13px] text-white/55">
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-center text-[13px] text-white/55">
                    Start the conversation with your doctor.
                  </div>
                ) : (
                  <div className="mx-auto flex max-w-[820px] flex-col gap-4">
                    {messages.map((message) => {
                      const mine = message.sender_id !== activeConversation.dentist_id;
                      return (
                        <div
                          key={message.id}
                          className={`max-w-[640px] rounded-[24px] border px-5 py-4 ${
                            mine ? "ml-auto border-white/40 bg-white/15" : "mr-auto border-white/20 bg-white/10"
                          }`}
                        >
                          <p className="mb-2 text-[11px] font-bold text-white/45">
                            {mine ? "You" : activeConversation.dentist_name}
                          </p>
                          <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">{message.content?.text || ""}</p>
                          <p className="mt-2 text-[10px] text-white/38">
                            {message.created_at ? new Date(message.created_at).toLocaleTimeString() : ""}
                          </p>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              <div className="px-8 pb-6">
                <form
                  onSubmit={sendMessage}
                  className="mx-auto max-w-[760px] rounded-[22px] border border-white/30 bg-white/12 px-6 py-5 backdrop-blur-2xl"
                >
                  <div className="flex items-center gap-4">
                    <textarea
                      value={input}
                      onChange={(event) => setInput(event.target.value)}
                      disabled={!activeConversation}
                      placeholder="Message your doctor..."
                      className="min-h-[64px] flex-1 resize-none bg-transparent text-[12px] text-white outline-none placeholder:text-white/45 disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!activeConversation || sending || !input.trim()}
                      aria-label="Send"
                      title="Send"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10 disabled:opacity-45"
                    >
                      <Send size={27} fill="currentColor" strokeWidth={1.8} />
                    </button>
                  </div>
                  {error ? (
                    <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                      {error}
                    </div>
                  ) : null}
                  {notice ? (
                    <div className="mt-4 rounded-2xl border border-emerald-300/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                      {notice}
                    </div>
                  ) : null}
                </form>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
