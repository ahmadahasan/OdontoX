import { FormEvent, useEffect, useState } from "react";
import { ApiError, apiRequest } from "../lib/api";

type SupportMessage = {
  role: "assistant" | "user";
  text: string;
};

type WelcomeResponse = {
  data: {
    text: string;
    suggested_topics: string[];
  };
};

type ChatResponse = {
  data: {
    text: string;
  };
};

export function PublicSupportWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || messages.length > 0) {
      return;
    }

    async function loadWelcome() {
      try {
        const response = await apiRequest<WelcomeResponse>("/support/public/welcome");
        setMessages([{ role: "assistant", text: response.data.text }]);
      } catch (_error) {
        setMessages([
          {
            role: "assistant",
            text: "Welcome to OdontoX. Ask me about the website, signup flow, or AI X-ray analysis.",
          },
        ]);
      }
    }

    void loadWelcome();
  }, [messages.length, open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim() || loading) {
      return;
    }

    const nextMessage = input.trim();
    setMessages((current) => [...current, { role: "user", text: nextMessage }]);
    setInput("");
    setLoading(true);

    try {
      const response = await apiRequest<ChatResponse>("/support/public/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: nextMessage }),
      });

      setMessages((current) => [...current, { role: "assistant", text: response.data.text }]);
    } catch (requestError) {
      const fallback =
        requestError instanceof ApiError
          ? requestError.message
          : "The website helper is unavailable right now.";
      setMessages((current) => [...current, { role: "assistant", text: fallback }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {open ? (
        <div className="w-[340px] rounded-[28px] border border-white/30 bg-[#6d6d6dcc] p-4 text-white shadow-2xl backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Customer Care</p>
              <p className="text-xs text-white/70">Website helper before login</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-lg leading-none text-white/85"
            >
              x
            </button>
          </div>

          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[90%] rounded-[20px] border px-4 py-3 text-sm leading-6 ${
                  message.role === "user"
                    ? "ml-auto border-white/35 bg-white/15"
                    : "border-white/30 bg-white/10"
                }`}
              >
                {message.text}
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about OdontoX..."
              className="flex-1 rounded-full border border-white/30 bg-white/10 px-4 py-3 text-sm outline-none placeholder:text-white/50"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-full border border-white/35 px-4 py-3 text-sm transition hover:bg-white/10 disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-white/35 bg-white/10 px-5 py-3 text-sm text-white shadow-lg backdrop-blur-md transition hover:bg-white/20"
        >
          Customer Care
        </button>
      )}
    </div>
  );
}
