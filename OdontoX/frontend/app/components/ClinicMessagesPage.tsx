import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import {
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
  dentist_id: number | null;
  clinic_name: string;
  dentist_name: string;
  dentist_email?: string | null;
  dentist_phone?: string | null;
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

export function ClinicMessagesPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [conversation, setConversation] = useState<ClinicConversation | null>(null);
  const [messages, setMessages] = useState<ClinicMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadPage() {
      try {
        const [profileResponse, chatsResponse, conversationResponse] = await Promise.all([
          apiRequest<ApiEnvelope<Profile>>("/profile", { token }),
          apiRequest<ApiEnvelope<Chat[]>>("/chats", { token }),
          apiRequest<ApiEnvelope<ClinicConversation | null>>("/patients/me/clinic-conversation", { token }),
        ]);

        setProfile(profileResponse.data);
        setChats(chatsResponse.data);
        setConversation(conversationResponse.data);

        if (conversationResponse.data) {
          const messagesResponse = await apiRequest<ApiEnvelope<ClinicMessage[]>>(
            "/patients/me/clinic-conversation/messages",
            { token },
          );
          setMessages(messagesResponse.data);
        }
      } catch (requestError) {
        if (requestError instanceof ApiError && requestError.status === 401) {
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

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !input.trim() || sending) {
      return;
    }

    const body = input.trim();
    setInput("");
    setSending(true);
    setError("");

    try {
      const response = await apiRequest<ApiEnvelope<ClinicMessage>>("/patients/me/clinic-conversation/messages", {
        method: "POST",
        token,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      setMessages((current) => [...current, response.data]);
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

  return (
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[180px_1fr] gap-4">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/45 bg-[#464646]">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[11px] text-white/78">
            {conversation?.clinic_name || (profile?.phone ? "Clinic connected" : "No clinic")}
          </div>

          <div className="mt-14 border-b border-white/12">
            <SidebarLink to="/home" icon={<Home size={14} strokeWidth={1.8} />}>
              Home page
            </SidebarLink>
            <SidebarLink active to="/messages" icon={<MessageCircle size={15} strokeWidth={1.8} />}>
              Messages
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

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/45 bg-[#454545]">
          <div className="mx-auto w-[88%] border-b border-white/45 px-12 py-10">
            <h1 className="text-[22px] font-extrabold">Clinic messages</h1>
            <p className="mt-2 text-[12px] text-white/55">
              {conversation
                ? `${conversation.dentist_name} - ${conversation.clinic_name}`
                : "Accept a clinic invitation to message your doctor."}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto px-10 py-8">
            {!conversation ? (
              <div className="flex h-full items-center justify-center text-center text-[13px] text-white/55">
                Your clinic message thread will appear here after you connect with a clinic.
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-[13px] text-white/55">
                Start the conversation with your clinic.
              </div>
            ) : (
              <div className="mx-auto flex max-w-[820px] flex-col gap-4">
                {messages.map((message) => {
                  const mine = message.sender_id !== conversation.dentist_id;
                  return (
                    <div
                      key={message.id}
                      className={`max-w-[640px] rounded-[24px] border px-5 py-4 ${
                        mine ? "ml-auto border-white/40 bg-white/15" : "mr-auto border-white/20 bg-white/10"
                      }`}
                    >
                      <p className="mb-2 text-[11px] font-bold text-white/45">
                        {mine ? "You" : conversation.dentist_name}
                      </p>
                      <p className="whitespace-pre-wrap text-sm leading-6 text-white/90">
                        {message.content?.text || ""}
                      </p>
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

          <div className="px-10 pb-8">
            <form
              onSubmit={sendMessage}
              className="mx-auto max-w-[720px] rounded-[22px] border border-white/70 bg-gradient-to-l from-[#727272] to-[#343434] px-6 py-5"
            >
              <div className="flex items-center gap-4">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  disabled={!conversation}
                  placeholder="Message your clinic..."
                  className="min-h-[64px] flex-1 resize-none bg-transparent text-[12px] text-white outline-none placeholder:text-white/45 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!conversation || sending || !input.trim()}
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
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
