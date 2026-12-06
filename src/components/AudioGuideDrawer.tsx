import { FormEvent, useEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2, X } from 'lucide-react';
import {
  CameraPresetId,
  TOUR_CHAPTERS,
  TTS_VOICES,
  TtsVoiceName,
} from '../domain/accentSpecs';

interface AudioGuideDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  onFocusEngineBay: () => void;
}

export function AudioGuideDrawer({
  open,
  onClose,
  onSelectCamera,
  onFocusEngineBay,
}: AudioGuideDrawerProps) {
  const [selectedChapterId, setSelectedChapterId] = useState(TOUR_CHAPTERS[0].id);
  const [text, setText] = useState(TOUR_CHAPTERS[0].script);
  const [voiceName, setVoiceName] = useState<TtsVoiceName>('Kore');
  const [style, setStyle] = useState('Clear, refined automotive showroom narrator');
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  if (!open) return null;

  const handleSelectChapter = (chapterId: string) => {
    const ch = TOUR_CHAPTERS.find((c) => c.id === chapterId);
    if (!ch) return;
    setSelectedChapterId(ch.id);
    setText(ch.script);
    if (ch.id === 'powertrain') {
      onFocusEngineBay();
    } else {
      onSelectCamera(ch.cameraPreset);
    }
  };

  const handleSynthesize = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!text.trim()) {
      setError({ message: 'Enter narration text before generating speech.' });
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
    }

    setLoading(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.trim(),
          voiceName,
          style: style.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError({
          message: data.error || 'Could not synthesize narration audio.',
          hint: data.hint,
        });
        return;
      }

      const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      setAudioUrl(dataUrl);

      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      audio.onplay = () => setPlaying(true);
      audio.onended = () => setPlaying(false);
      audio.onpause = () => setPlaying(false);
      await audio.play().catch(() => {
        // Browser autoplay policy may require clicking the audio element directly
        setPlaying(false);
      });
    } catch {
      setError({
        message: 'Network error while generating speech audio.',
        hint: 'Ensure the server is running and retry.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
    }
  };

  return (
    <aside
      aria-label="Audio Tour Narration"
      className="fixed bottom-4 right-4 top-[72px] z-30 flex w-[min(430px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#121720]/96 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
            Audio Showroom Tour
          </h2>
          <p className="text-xs text-slate-400">Powered by Gemini 3.8 Flash TTS</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Audio Showroom Tour drawer"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="studio-scroll flex-1 space-y-5 overflow-y-auto p-5">
        {/* Guided Chapters that also move the 3D camera */}
        <div>
          <span className="block text-xs font-medium text-slate-300">Guided Tour Chapters</span>
          <div className="mt-2 space-y-1.5">
            {TOUR_CHAPTERS.map((chapter, idx) => {
              const selected = chapter.id === selectedChapterId;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => handleSelectChapter(chapter.id)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                    selected
                      ? 'border-blue-400 bg-[#002C5F]/75 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="font-medium">
                    0{idx + 1}. {chapter.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSynthesize} className="space-y-4">
          {/* Voice Persona Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-300">Narrator Voice</span>
            <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Narrator voice">
              {TTS_VOICES.map((v) => {
                const selected = v.id === voiceName;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setVoiceName(v.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-blue-400 bg-white/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Delivery Style */}
          <div>
            <label htmlFor="tts-style-input" className="block text-xs font-medium text-slate-300">
              Voice Direction
            </label>
            <input
              id="tts-style-input"
              type="text"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#0c1017] px-3 py-2 text-xs text-slate-100 focus:border-blue-400 focus:outline-none"
            />
          </div>

          {/* Script Textarea */}
          <div>
            <label htmlFor="tts-script-textarea" className="block text-xs font-medium text-slate-300">
              Narration Script
            </label>
            <textarea
              id="tts-script-textarea"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write any custom script about the 2020 Hyundai Accent SE to convert to speech..."
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#0c1017] px-3 py-2.5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-400/30 bg-red-950/40 px-3.5 py-3 text-xs text-red-200"
            >
              <p className="font-semibold text-red-100">{error.message}</p>
              {error.hint && <p className="mt-1 text-red-200/80">{error.hint}</p>}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#002C5F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#003b7e] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Synthesizing Speech...</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>Generate & Play Narration</span>
                </>
              )}
            </button>

            {playing && (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop narration playback"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:bg-white/10"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </form>

        {audioUrl && (
          <div className="rounded-xl border border-white/10 bg-[#0d1118] p-3">
            <span className="mb-2 block text-xs font-medium text-slate-300">
              Latest Synthesized Clip (WAV · 24 kHz)
            </span>
            <audio controls src={audioUrl} className="w-full" />
          </div>
        )}
      </div>
    </aside>
  );
}
