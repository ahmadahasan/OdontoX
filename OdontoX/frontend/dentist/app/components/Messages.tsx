import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Send, Search } from 'lucide-react';
import { submitChatTextareaOnEnter } from '../../../app/lib/chatInput';
import { Conversation, ConversationMessage, mockApi } from '../services/mockApi';

export function Messages() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [input, setInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;

    async function loadConversations() {
      setLoading(true);
      setError('');

      try {
        const rows = await mockApi.getConversations(searchTerm.trim());
        if (!active) {
          return;
        }
        setConversations(rows);
        setSelectedConversation((current) => {
          if (current && rows.some((row) => row.id === current.id)) {
            return current;
          }
          return rows[0] || null;
        });
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load conversations.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    const timeoutId = window.setTimeout(loadConversations, 200);
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [searchTerm]);

  useEffect(() => {
    let active = true;

    async function loadMessages() {
      if (!selectedConversation) {
        setMessages([]);
        setNotice('');
        return;
      }

      setError('');
      setNotice('');
      try {
        const rows = await mockApi.getConversationMessages(selectedConversation.id);
        if (active) {
          setMessages(rows);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load messages.');
        }
      }
    }

    void loadMessages();
    return () => {
      active = false;
    };
  }, [selectedConversation?.id]);

  const conversationTitle = useMemo(
    () => selectedConversation?.patientName || 'Select a conversation',
    [selectedConversation],
  );

  async function handleSendMessage(event?: FormEvent) {
    event?.preventDefault();
    if (!input.trim() || !selectedConversation || sending) {
      return;
    }

    const body = input.trim();
    setInput('');
    setSending(true);
    setError('');
    setNotice('');

    try {
      const newMessage = await mockApi.sendConversationMessage(selectedConversation.id, body);
      setMessages((current) => [...current, newMessage]);
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === selectedConversation.id
            ? { ...conversation, lastMessage: body, lastMessageAt: new Date().toISOString() }
            : conversation,
        ),
      );
    } catch (requestError) {
      setInput(body);
      setError(requestError instanceof Error ? requestError.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  function clearMessagesFromView() {
    if (!selectedConversation || messages.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      'Clear messages from this view only?\n\nThis will hide the current messages on your screen, but it will not delete them from patient conversation records. They may reappear if you reload or reopen the conversation.',
    );

    if (!confirmed) {
      return;
    }

    setMessages([]);
    setInput('');
    setError('');
    setNotice('Messages were cleared from this view only and were not deleted.');
  }

  return (
    <div className="flex h-full gap-6 p-8">
      <div className="flex w-[350px] flex-col overflow-hidden rounded-[18px] border border-white bg-[rgba(217,217,217,0.32)]">
        <div className="border-b border-white/20 p-4">
          <h2 className="mb-4 font-['Inter:Bold',sans-serif] text-[20px] text-white">Messages</h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" size={18} />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full rounded-lg border border-white/50 bg-white/10 py-2 pl-10 pr-3 text-[14px] text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/50"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-4 text-sm text-white/70">Loading conversations...</div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-sm text-white/70">No patient conversations yet.</div>
          ) : (
            conversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setSelectedConversation(conversation)}
                className={`w-full border-b border-white/10 p-4 text-left transition-colors hover:bg-white/10 ${
                  selectedConversation?.id === conversation.id ? 'bg-white/10' : ''
                }`}
              >
                <div className="mb-1 flex items-start justify-between gap-3">
                  <p className="truncate font-['Inter:Bold',sans-serif] text-[14px] text-white">
                    {conversation.patientName}
                  </p>
                </div>
                <p className="mb-1 line-clamp-1 text-[12px] text-white/70">
                  {conversation.lastMessage || conversation.patientEmail}
                </p>
                <p className="text-[10px] text-white/50">
                  {conversation.lastMessageAt
                    ? new Date(conversation.lastMessageAt).toLocaleString()
                    : 'No messages yet'}
                </p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden rounded-[18px] border border-white bg-[rgba(217,217,217,0.32)]">
        {selectedConversation ? (
          <>
            <div className="border-b border-white/20 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-['Inter:Bold',sans-serif] text-[18px] text-white">{conversationTitle}</h3>
                  <p className="text-[12px] text-white/70">
                    {selectedConversation.patientEmail || `Patient ID: ${selectedConversation.patientId}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearMessagesFromView}
                  disabled={messages.length === 0}
                  className="rounded-lg border border-white/40 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Clear messages
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-white/65">
                  Start the conversation with this patient.
                </div>
              ) : (
                messages.map((message) => (
                  <div key={message.id} className={`flex ${message.isFromDentist ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[70%] rounded-lg p-4 ${
                        message.isFromDentist
                          ? 'bg-white text-black'
                          : 'border border-white/30 bg-white/10 text-white'
                      }`}
                    >
                      <p className="mb-1 font-['Inter:Semi_Bold',sans-serif] text-[13px]">
                        {message.isFromDentist ? 'You' : message.senderName}
                      </p>
                      <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{message.text}</p>
                      <p className="mt-2 text-[10px] opacity-70">
                        {message.createdAt ? new Date(message.createdAt).toLocaleTimeString() : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {error ? (
              <div className="mx-4 mb-3 rounded-lg border border-rose-300/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-100">
                {error}
              </div>
            ) : null}
            {notice ? (
              <div className="mx-4 mb-3 rounded-lg border border-emerald-300/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-100">
                {notice}
              </div>
            ) : null}

            <form onSubmit={handleSendMessage} className="border-t border-white/20 p-4">
              <div className="flex gap-3">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    submitChatTextareaOnEnter(event, Boolean(input.trim() && selectedConversation && !sending));
                  }}
                  placeholder="Type your message..."
                  className="min-h-[50px] flex-1 resize-none rounded-lg border border-white/50 bg-white/10 px-4 py-3 text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/50"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || sending}
                  className="flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-black transition-colors hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Send message"
                >
                  <Send size={18} />
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-white/70">
            <p>Select a conversation to start messaging</p>
          </div>
        )}
      </div>
    </div>
  );
}
