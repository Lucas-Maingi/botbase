'use client';

import { Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type Message = { role: 'user' | 'assistant'; content: string };

interface WidgetChatProps {
  chatbotId: string;
  name: string;
  welcomeMessage: string;
  primaryColor: string;
  avatarUrl: string | null;
  initialSessionId: string | null;
}

function makeSessionId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function WidgetChat({
  chatbotId,
  name,
  welcomeMessage,
  primaryColor,
  avatarUrl,
  initialSessionId,
}: WidgetChatProps) {
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Session ID: prefer the loader-provided one (survives page refreshes via
  // the host page's localStorage); fall back to our own.
  useEffect(() => {
    if (initialSessionId && /^[A-Za-z0-9_-]{8,64}$/.test(initialSessionId)) return;
    const key = `cw_session_${chatbotId}`;
    try {
      let stored = localStorage.getItem(key);
      if (!stored) {
        stored = makeSessionId();
        localStorage.setItem(key, stored);
      }
      setSessionId(stored);
    } catch {
      setSessionId(makeSessionId());
    }
  }, [chatbotId, initialSessionId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, isStreaming]);

  async function sendMessage() {
    const text = input.trim();
    if (!text || isStreaming || !sessionId) return;

    setInput('');
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setIsStreaming(true);

    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatbotId, sessionId, message: text }),
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? 'Something went wrong. Please try again.');
      }

      // Append an empty assistant message and fill it as deltas arrive.
      setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
          buffer = buffer.slice(newlineIndex + 1);
          if (!line.startsWith('data:')) continue;

          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;

          try {
            const event = JSON.parse(payload) as { text?: string; error?: string };
            if (event.error) throw new Error(event.error);
            if (event.text) {
              setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last?.role === 'assistant') {
                  next[next.length - 1] = { ...last, content: last.content + event.text };
                }
                return next;
              });
            }
          } catch (err) {
            if (err instanceof Error && err.message && !err.message.includes('JSON'))
              throw err;
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      // Drop a dangling empty assistant bubble if the stream died immediately.
      setMessages((prev) =>
        prev[prev.length - 1]?.role === 'assistant' && prev[prev.length - 1].content === ''
          ? prev.slice(0, -1)
          : prev
      );
    } finally {
      setIsStreaming(false);
      inputRef.current?.focus();
    }
  }

  function requestClose() {
    // Handled by widget.js on the host page; harmless when opened directly.
    window.parent?.postMessage({ type: 'cw:close' }, '*');
  }

  return (
    <div className="flex h-screen flex-col bg-white">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 py-3 text-white"
        style={{ backgroundColor: primaryColor }}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt=""
            className="h-9 w-9 rounded-full border border-white/40 object-cover"
          />
        ) : (
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
            {name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="text-xs text-white/80">Typically replies instantly</p>
        </div>
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close chat"
          className="rounded p-1 hover:bg-white/15"
        >
          <X size={18} />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        <Bubble role="assistant" primaryColor={primaryColor}>
          {welcomeMessage}
        </Bubble>
        {messages.map((m, i) => (
          <Bubble key={i} role={m.role} primaryColor={primaryColor}>
            {m.content || (
              <span className="inline-flex gap-1">
                <Dot delay="0ms" /> <Dot delay="150ms" /> <Dot delay="300ms" />
              </span>
            )}
          </Bubble>
        ))}
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-gray-100 p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Type your message…"
            className="flex-1 rounded-full border border-gray-200 px-4 py-2 text-sm outline-none focus:border-gray-400"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Send"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
            style={{ backgroundColor: primaryColor }}
          >
            <Send size={16} />
          </button>
        </form>
        <p className="mt-2 text-center text-[10px] text-gray-400">
          AI-generated answers — may occasionally be inaccurate.
        </p>
      </div>
    </div>
  );
}

function Bubble({
  role,
  primaryColor,
  children,
}: {
  role: 'user' | 'assistant';
  primaryColor: string;
  children: React.ReactNode;
}) {
  const isUser = role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
          isUser ? 'rounded-br-sm text-white' : 'rounded-bl-sm bg-gray-100 text-gray-800'
        }`}
        style={isUser ? { backgroundColor: primaryColor } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: string }) {
  return (
    <span
      className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400"
      style={{ animationDelay: delay }}
    />
  );
}
