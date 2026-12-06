import { FormEvent, useState } from 'react';
import { Download, Image as ImageIcon, Loader2, X } from 'lucide-react';
import {
  AspectRatioOption,
  ImageSizeOption,
  PHOTO_SCENE_PRESETS,
  VehicleInteractiveState,
} from '../domain/accentSpecs';
import {
  ALLOWED_ASPECT_RATIOS,
  ALLOWED_IMAGE_SIZES,
  buildStudioPhotoPrompt,
  getExteriorFinish,
} from '../domain/studioLogic';

interface GeneratedShot {
  id: string;
  imageDataUrl: string;
  imageSize: ImageSizeOption;
  aspectRatio: AspectRatioOption;
  scene: string;
  paintName: string;
}

interface PhotoStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  vehicleState: VehicleInteractiveState;
}

export function PhotoStudioDrawer({ open, onClose, vehicleState }: PhotoStudioDrawerProps) {
  const [sceneText, setSceneText] = useState(PHOTO_SCENE_PRESETS[0].scene);
  const [imageSize, setImageSize] = useState<ImageSizeOption>('1K');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [shots, setShots] = useState<GeneratedShot[]>([]);

  if (!open) return null;

  const activePaint = getExteriorFinish(vehicleState.paintId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!sceneText.trim()) {
      setError({ message: 'Please describe the environment or select a preset scene first.' });
      return;
    }

    const fullPrompt = buildStudioPhotoPrompt(sceneText, vehicleState);
    setLoading(true);
    try {
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: fullPrompt,
          imageSize,
          aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError({
          message: data.error || 'Unable to generate studio image.',
          hint: data.hint,
        });
        return;
      }

      setShots((prev) => [
        {
          id: `${Date.now()}`,
          imageDataUrl: data.imageDataUrl,
          imageSize,
          aspectRatio,
          scene: sceneText.trim(),
          paintName: activePaint.name,
        },
        ...prev,
      ]);
    } catch {
      setError({
        message: 'Network error while requesting studio render.',
        hint: 'Check that the server is running and try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="High-Resolution Studio Photo Generator"
      className="fixed bottom-4 right-4 top-[72px] z-30 flex w-[min(440px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#121720]/96 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
            Studio Photography
          </h2>
          <p className="text-xs text-slate-400">
            Synced to {activePaint.name} ({activePaint.code}) · 2020 Accent SE
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Studio Photography drawer"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="studio-scroll flex-1 space-y-5 overflow-y-auto p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Resolution Selector (1K / 2K / 4K) */}
          <div>
            <span className="block text-xs font-medium text-slate-300">
              Output Resolution (Gemini 3 Pro Image)
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Image resolution">
              {ALLOWED_IMAGE_SIZES.map((size) => {
                const selected = imageSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setImageSize(size)}
                    className={`rounded-lg border py-2 text-xs font-semibold font-[family-name:var(--font-mono)] transition-colors ${
                      selected
                        ? 'border-blue-400 bg-[#002C5F] text-white'
                        : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio Selector */}
          <div>
            <span className="block text-xs font-medium text-slate-300">Aspect Ratio</span>
            <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Aspect ratio">
              {ALLOWED_ASPECT_RATIOS.map((ratio) => {
                const selected = aspectRatio === ratio;
                return (
                  <button
                    key={ratio}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAspectRatio(ratio)}
                    className={`rounded-lg border py-1.5 text-xs font-medium font-[family-name:var(--font-mono)] transition-colors ${
                      selected
                        ? 'border-blue-400 bg-white/12 text-white'
                        : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Scene Presets */}
          <div>
            <span className="block text-xs font-medium text-slate-300">Location Presets</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PHOTO_SCENE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSceneText(preset.scene)}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scene Description Prompt */}
          <div>
            <label htmlFor="studio-photo-prompt" className="block text-xs font-medium text-slate-300">
              Backdrop & Lighting Description
            </label>
            <textarea
              id="studio-photo-prompt"
              rows={3}
              value={sceneText}
              onChange={(e) => setSceneText(e.target.value)}
              placeholder="Describe the setting, time of day, and camera angle..."
              className="mt-1.5 w-full rounded-xl border border-white/12 bg-[#0c1017] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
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

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#002C5F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#003b7e] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Rendering {imageSize} Studio Photograph...</span>
              </>
            ) : (
              <>
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                <span>Generate {imageSize} Studio Photo</span>
              </>
            )}
          </button>
        </form>

        {/* Generated Studio Renders */}
        <div className="space-y-3 border-t border-white/10 pt-4">
          <h3 className="text-xs font-semibold text-slate-300">Generated Renders</h3>
          {shots.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#0d1118] px-4 py-6 text-center text-xs text-slate-400">
              Select a resolution (1K, 2K, or 4K) and generate a photorealistic catalog shot of your
              configured 2020 Hyundai Accent SE.
            </div>
          ) : (
            <div className="space-y-4">
              {shots.map((shot) => (
                <figure
                  key={shot.id}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#0d1118]"
                >
                  <img
                    src={shot.imageDataUrl}
                    alt={`2020 Hyundai Accent SE in ${shot.paintName}: ${shot.scene}`}
                    referrerPolicy="no-referrer"
                    className="w-full object-cover"
                  />
                  <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-300">
                    <span className="truncate">
                      {shot.paintName} · {shot.imageSize} · {shot.aspectRatio}
                    </span>
                    <a
                      href={shot.imageDataUrl}
                      download={`hyundai-accent-2020-se-${shot.imageSize.toLowerCase()}.png`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-xs font-medium text-slate-100 hover:bg-white/10"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </a>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
