import { FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { AppUpdateStatus } from '../hooks/useAppUpdater';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { parseUpdateSource, RemoteAppRelease } from '../domain/appUpdateLogic';

interface AndroidAppModalProps {
  open: boolean;
  onClose: () => void;
  currentVersion: string;
  repoSlug: string;
  onSaveRepoSlug: (raw: string) => string;
  updateStatus: AppUpdateStatus;
  remoteRelease: RemoteAppRelease | null;
  pendingBundleId: string | null;
  errorMessage: string | null;
  releaseUrls: {
    apiUrl: string;
    apkDownloadUrl: string;
    releasePageUrl: string;
    actionsPageUrl: string;
  } | null;
  onCheckUpdate: (overrideRepo?: string) => Promise<void>;
  onApplyUpdate: () => Promise<void>;
}

export function AndroidAppModal({
  open,
  onClose,
  currentVersion,
  repoSlug,
  onSaveRepoSlug,
  updateStatus,
  remoteRelease,
  pendingBundleId,
  errorMessage,
  releaseUrls,
  onCheckUpdate,
  onApplyUpdate,
}: AndroidAppModalProps) {
  const { isInstallable, isInstalled, isIOS, isNativeApk, install } = usePWAInstall();
  const [repoInput, setRepoInput] = useState(repoSlug);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [localApkInfo, setLocalApkInfo] = useState<{
    available: boolean;
    sizeBytes: number;
    downloadUrl: string | null;
  } | null>(null);

  useEffect(() => {
    setRepoInput(repoSlug);
  }, [repoSlug]);

  useEffect(() => {
    setRepoInput(repoSlug);
  }, [repoSlug]);

  useEffect(() => {
    if (!open || isNativeApk) return;
    let active = true;
    fetch('/api/apk-status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.available === 'boolean') {
          setLocalApkInfo(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, isNativeApk]);

  if (!open) return null;

  const handleRepoSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = repoInput.trim();
    if (!trimmed) {
      onSaveRepoSlug('');
      setRepoError(null);
      return;
    }
    const parsed = parseUpdateSource(trimmed);
    if (!parsed) {
      setRepoError('Enter a public app URL (https://...) or GitHub repo (username/repo-name).');
      return;
    }
    const normalized = parsed.kind === 'server' ? parsed.origin : parsed.repo;
    setRepoError(null);
    setRepoInput(normalized);
    onSaveRepoSlug(normalized);
    onCheckUpdate(normalized).catch(() => {});
  };

  const apkDirectUrl =
    (localApkInfo?.available ? localApkInfo.downloadUrl : null) ||
    remoteRelease?.apkUrl ||
    releaseUrls?.apkDownloadUrl ||
    null;
  const apkSizeMb =
    localApkInfo?.available && localApkInfo.sizeBytes > 0
      ? `${(localApkInfo.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-app-modal-title"
      data-testid="android-app-modal"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#0b0f17] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/10 text-sky-300">
              <Smartphone className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="android-app-modal-title"
                className="font-[family-name:var(--font-display)] text-sm font-semibold text-white sm:text-base"
              >
                Android App & Auto-Updating APK
              </h2>
              <p className="text-xs text-slate-400">
                {isNativeApk
                  ? `Running Native Android APK • ${currentVersion}`
                  : isInstalled
                    ? `Installed Offline App • ${currentVersion}`
                    : `Offline-Packed Studio • ${currentVersion}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Android app modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          {/* Native OTA Update Ready Banner */}
          {pendingBundleId && updateStatus === 'ready-to-apply' && (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/12 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-200">
                    New Update Downloaded ({remoteRelease?.version})
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/80">
                    Unpacked locally onto your phone. Tap apply to reload instantly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onApplyUpdate()}
                  className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
                >
                  Apply Now
                </button>
              </div>
            </div>
          )}

          {/* Section 1: Instant Offline Install (Zero Wait PWA / Android WebAPK) */}
          {!isInstalled && (
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    1. Instant Android Install (Auto-Updates Silently)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Packs all 3D studio files directly into your phone&apos;s local storage so it
                    launches offline with zero network lag and automatically updates whenever you
                    make changes here.
                  </p>
                </div>
              </div>

              <div className="mt-3">
                {isInstallable ? (
                  <button
                    type="button"
                    data-testid="modal-pwa-install-btn"
                    onClick={() => {
                      install().catch(() => {});
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Install Offline App Now
                  </button>
                ) : isIOS ? (
                  <p className="rounded-lg border border-white/10 bg-[#080b10] p-2.5 text-xs text-slate-300">
                    In Safari: tap <strong>Share</strong>, then tap{' '}
                    <strong>Add to Home Screen</strong>.
                  </p>
                ) : (
                  <p className="rounded-lg border border-white/10 bg-[#080b10] p-2.5 text-xs text-slate-300">
                    In Android Chrome: tap the <strong>⋮ Menu</strong> (top-right) and choose{' '}
                    <strong>Install app</strong> (or <strong>Add to Home screen</strong>) to pack
                    all files locally.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Section 2: Native Signed .APK + Automatic Over-The-Air Sync */}
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-white">
                {isInstalled
                  ? 'Native APK & Live Studio Auto-Updates'
                  : '2. Native Android .APK (Auto-Updates Automatically)'}
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Install the signed{' '}
              <span className="font-mono text-slate-200">Hyundai-Accent-3D-Studio.apk</span> on your
              Android phone. For automatic background updates inside the APK, connect either a
              publicly deployed app URL (<span className="font-mono text-slate-200">https://...</span>)
              or a public GitHub repo (<span className="font-mono text-slate-200">owner/repo</span>)
              below (AI Studio preview links require Google login).
            </p>

            {/* Public Update Source Linker (Deployed URL or GitHub Repo) */}
            <form onSubmit={handleRepoSubmit} className="mt-3 flex gap-2">
              <label htmlFor="github-repo-input" className="sr-only">
                Public app URL or GitHub repository
              </label>
              <input
                id="github-repo-input"
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="https://your-deployed-app.run.app or owner/repo"
                className="min-w-0 flex-1 rounded-lg border border-white/12 bg-[#070a10] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-sky-400/60 hover:bg-sky-500/15"
              >
                Connect
              </button>
            </form>
            {repoError && <p className="mt-1.5 text-[11px] text-rose-400">{repoError}</p>}

            {/* Live Update Status + Download Buttons */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {apkDirectUrl && (
                <a
                  href={apkDirectUrl}
                  download={localApkInfo?.available ? 'Hyundai-Accent-3D-Studio.apk' : undefined}
                  target={localApkInfo?.available ? undefined : '_blank'}
                  rel={localApkInfo?.available ? undefined : 'noreferrer'}
                  data-testid="download-apk-link"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {apkSizeMb ? `Download APK (${apkSizeMb})` : 'Download Latest APK'}
                </a>
              )}

              <button
                type="button"
                disabled={updateStatus === 'checking' || updateStatus === 'downloading'}
                onClick={() => {
                  onCheckUpdate().catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    updateStatus === 'checking' || updateStatus === 'downloading'
                      ? 'animate-spin'
                      : ''
                  }`}
                  aria-hidden="true"
                />
                {updateStatus === 'checking'
                  ? 'Checking…'
                  : updateStatus === 'downloading'
                    ? 'Downloading Update…'
                    : 'Check for Updates'}
              </button>

              {releaseUrls && (
                <>
                  <a
                    href={releaseUrls.releasePageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs text-slate-400 transition-colors hover:text-sky-300"
                  >
                    Releases
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <a
                    href={releaseUrls.actionsPageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs text-slate-400 transition-colors hover:text-sky-300"
                  >
                    Actions
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </>
              )}
            </div>

            {updateStatus === 'up-to-date' && (
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Up to date with latest release ({remoteRelease?.version || currentVersion}).
              </p>
            )}
            {updateStatus === 'apk-available' && remoteRelease && (
              <p className="mt-2.5 text-[11px] text-sky-300">
                Latest APK build <strong>{remoteRelease.version}</strong> is ready to download.
              </p>
            )}
            {errorMessage && <p className="mt-2.5 text-[11px] text-amber-300">{errorMessage}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
