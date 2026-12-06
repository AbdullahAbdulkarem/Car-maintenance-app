import { FormEvent, useEffect, useRef, useState } from 'react';
import { Loader2, Send, Trash2, Volume2, X } from 'lucide-react';
import {
  CHAT_MODEL_OPTIONS,
  ChatModelId,
  VehicleInteractiveState,
} from '../domain/accentSpecs';
import { formatVehicleSummary } from '../domain/studioLogic';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
}

interface SpecialistChatDrawerProps {
  open: boolean;
  onClose: () => void;
  vehicleState: VehicleInteractiveState;
}

const STARTER_PROMPTS = [
  'What changed on the 2020 Hyundai Accent SE engine compared to 2019?',
  'Compare the 6-speed manual vs Smartstream IVT fuel economy.',
  'What standard equipment distinguishes the SE trim from SEL and Limited?',
];

export function SpecialistChatDrawer({
  open,
  onClose,
  vehicleState,
}: SpecialistChatDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Hello — I am your Hyundai Product Specialist for the 2020 Accent Standard Edition (SE). Ask me about the 1.6L Smartstream powertrain, EPA fuel economy, dimensions, or standard SE equipment.',
    },
  ]);
  const [input, setInput] = useState('');
  const [model, setModel] = useState<ChatModelId>('gemini-4-hydrogen');
  const [loading, setLoading] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  if (!open) return null;

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    setError(null);
    if (!trimmed) {
      setError({ message: 'Please enter a question before sending.' });
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyForApi = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          model,
          history: historyForApi,
          vehicleSummary: formatVehicleSummary(vehicleState),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError({
          message: data.error || 'Could not reach the specialist.',
          hint: data.hint,
        });
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply,
          model: data.model,
        },
      ]);
    } catch {
      setError({
        message: 'Network error contacting the specialist service.',
        hint: 'Check your connection and try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleSpeakReply = async (msg: ChatMessage) => {
    setError(null);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setSpeakingId(msg.id);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.text,
          voiceName: 'Kore',
          style: 'Clear, friendly Hyundai product specialist',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError({
          message: data.error || 'Unable to read message aloud.',
          hint: data.hint,
        });
        return;
      }
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onpause = () => setSpeakingId(null);
      await audio.play();
    } catch {
      setError({ message: 'Failed to play synthesized speech.' });
    } finally {
      setSpeakingId((curr) => (curr === msg.id ? null : curr));
    }
  };

  const handleClear = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'model',
        text: 'Conversation reset. Ask anything about the 2020 Hyundai Accent Standard Edition (SE).',
      },
    ]);
    setError(null);
  };

  return (
    <aside
      aria-label="2020 Hyundai Accent Product Specialist Chat"
      className="fixed bottom-4 right-4 top-[72px] z-30 flex w-[min(440px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#121720]/96 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
            Product Specialist
          </h2>
          <p className="text-xs text-slate-400">2020 Hyundai Accent SE · Multi-turn Assistant</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear conversation history"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Product Specialist drawer"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Model Selector Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/8 bg-[#0e131b] px-5 py-2">
        <label htmlFor="chat-model-select" className="text-xs text-slate-400 whitespace-nowrap">
          Model
        </label>
        <select
          id="chat-model-select"
          value={model}
          onChange={(e) => setModel(e.target.value as ChatModelId)}
          className="rounded-lg border border-white/12 bg-[#151c27] px-2.5 py-1 text-xs font-medium text-slate-100 focus:border-blue-400 focus:outline-none"
        >
          {CHAT_MODEL_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label} — {opt.roleHint}
            </option>
          ))}
        </select>
      </div>

      {/* Scrollable Conversation Thread */}
      <div
        className="studio-scroll flex-1 space-y-3 overflow-y-auto px-5 py-4"
        role="log"
        aria-live="polite"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  isUser
                    ? 'bg-[#002C5F] text-white'
                    : 'border border-white/10 bg-[#18202c] text-slate-100'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>
                {!isUser && (
                  <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/8 pt-1.5 text-[11px] text-slate-400">
                    <span>{msg.model || 'Hyundai Specialist'}</span>
                    <button
                      type="button"
                      onClick={() => void handleSpeakReply(msg)}
                      disabled={speakingId === msg.id}
                      aria-label="Read this reply aloud"
                      className="inline-flex items-center gap-1 font-medium text-slate-300 hover:text-white disabled:opacity-50"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>{speakingId === msg.id ? 'Speaking...' : 'Read Aloud'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>Specialist is reviewing specs...</span>
          </div>
        )}

        {/* Starter suggestions when thread only has welcome message */}
        {messages.length === 1 && !loading && (
          <div className="space-y-1.5 pt-2">
            <span className="block text-xs text-slate-400">Suggested Questions</span>
            {STARTER_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="block w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs text-slate-200 transition-colors hover:border-white/25 hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Error alert if any */}
      {error && (
        <div
          role="alert"
          className="mx-5 mb-2 rounded-xl border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-200"
        >
          <p className="font-semibold text-red-100">{error.message}</p>
          {error.hint && <p className="mt-0.5 text-red-200/80">{error.hint}</p>}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-white/10 bg-[#0e131b] px-4 py-3"
      >
        <label htmlFor="specialist-chat-input" className="sr-only">
          Ask about the 2020 Hyundai Accent SE
        </label>
        <input
          id="specialist-chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about MPG, dimensions, or features..."
          className="flex-1 rounded-xl border border-white/12 bg-[#141a24] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          aria-label="Send message to specialist"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#002C5F] text-white transition-colors hover:bg-[#003b7e] disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
