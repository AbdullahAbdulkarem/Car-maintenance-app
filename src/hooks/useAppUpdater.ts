import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildReleaseDownloadUrls,
  isNewerBuildVersion,
  parseGithubReleaseManifest,
  parseUpdateSource,
  RemoteAppRelease,
} from '../domain/appUpdateLogic';

const SOURCE_STORAGE_KEY = 'accent3d_github_repo_v1';
const ENV_BUILD_ID = (import.meta.env.VITE_APP_BUILD_ID as string | undefined) || 'local-dev';
const DEFAULT_GITHUB_REPO =
  (import.meta.env.VITE_GITHUB_REPO as string | undefined) ||
  'AbdullahAbdulkarem/Car-maintenance-app';
const DEFAULT_STUDIO_OTA_ORIGIN =
  (import.meta.env.VITE_OTA_SERVER_URL as string | undefined) ||
  'https://ais-dev-z7cu7jxcdh3gkvu3rme6e2-745315412563.europe-west2.run.app';

const AUTO_CHECK_COOLDOWN_MS = 45_000;

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'downloading'
  | 'ready-to-apply'
  | 'apk-available'
  | 'error';

interface StudioOtaManifestResponse {
  available?: boolean;
  version?: string;
  updatedAt?: string;
  bundleZipUrl?: string;
  apkUrl?: string;
}

interface GithubDirectManifestResponse {
  version?: string;
  versionCode?: number;
  bundleUrl?: string;
  apkUrl?: string;
  builtAt?: string;
}

function normalizeStoredSource(raw: string | null | undefined): string {
  const parsed = parseUpdateSource(raw);
  if (!parsed) return '';
  return parsed.kind === 'server' ? parsed.origin : parsed.repo;
}

export function useAppUpdater() {
  const isNativeApk = Capacitor.isNativePlatform();
  const [repoSlug, setRepoSlugState] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(SOURCE_STORAGE_KEY);
      const normalizedSaved = normalizeStoredSource(saved);
      if (normalizedSaved) return normalizedSaved;
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return normalizeStoredSource(DEFAULT_GITHUB_REPO);
  });

  const [currentVersion, setCurrentVersion] = useState<string>(ENV_BUILD_ID);
  const [status, setStatus] = useState<AppUpdateStatus>('idle');
  const [remoteRelease, setRemoteRelease] = useState<RemoteAppRelease | null>(null);
  const [pendingBundleId, setPendingBundleId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const lastAutoCheckMsRef = useRef(0);
  const repoSlugRef = useRef(repoSlug);
  repoSlugRef.current = repoSlug;

  const setRepoSlug = useCallback((raw: string) => {
    const next = normalizeStoredSource(raw) || normalizeStoredSource(DEFAULT_GITHUB_REPO);
    setRepoSlugState(next);
    setErrorMessage(null);
    try {
      window.localStorage.setItem(SOURCE_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return next;
  }, []);

  /**
   * Always resolves the true currently running version on native Android (OTA bundle version
   * if an OTA bundle is active, otherwise baked-in ENV_BUILD_ID) so update checks NEVER race
   * against stale React state or trigger reload loops.
   */
  const resolveEffectiveVersion = useCallback(async (): Promise<string> => {
    if (!isNativeApk) return currentVersion;
    try {
      const res = await CapacitorUpdater.current();
      if (res?.bundle?.version && res.bundle.version !== 'builtin') {
        setCurrentVersion(res.bundle.version);
        return res.bundle.version;
      }
    } catch {
      // Fall back to baked ENV_BUILD_ID
    }
    return ENV_BUILD_ID;
  }, [currentVersion, isNativeApk]);

  // Confirm native boot succeeded immediately so CapacitorUpdater never rolls back a healthy OTA bundle.
  useEffect(() => {
    if (!isNativeApk) return;
    CapacitorUpdater.notifyAppReady().catch(() => {});
    resolveEffectiveVersion().catch(() => {});
  }, [isNativeApk, resolveEffectiveVersion]);

  const downloadAndApplyNativeBundle = useCallback(
    async (bundleZipUrl: string, version: string, autoApply: boolean) => {
      setStatus('downloading');
      const downloaded = await CapacitorUpdater.download({
        url: bundleZipUrl,
        version,
      });
      setPendingBundleId(downloaded.id);
      if (autoApply) {
        // Immediately activate and reload the new bundle with zero user taps required
        await CapacitorUpdater.set({ id: downloaded.id });
        return;
      }
      setStatus('ready-to-apply');
    },
    [],
  );

  const fetchServerOtaManifest = useCallback(
    async (
      serverOrigin: string,
      effectiveVersion: string,
      autoApply: boolean,
    ): Promise<'handled' | 'auth-blocked' | 'unreachable'> => {
      try {
        const cleanOrigin = serverOrigin.replace(/\/+$/, '');
        const otaRes = await fetch(`${cleanOrigin}/api/ota-manifest`, {
          cache: 'no-store',
        });
        const contentType = (otaRes.headers.get('content-type') || '').toLowerCase();
        if (!otaRes.ok || !contentType.includes('application/json')) {
          if (
            otaRes.url.includes('cookie_check') ||
            otaRes.status === 401 ||
            otaRes.status === 403 ||
            contentType.includes('text/html')
          ) {
            return 'auth-blocked';
          }
          return 'unreachable';
        }

        const manifest = (await otaRes.json()) as StudioOtaManifestResponse;
        if (!manifest.available || !manifest.version || !manifest.bundleZipUrl) {
          return 'unreachable';
        }

        const resolvedBundleUrl = manifest.bundleZipUrl.startsWith('http')
          ? manifest.bundleZipUrl
          : `${cleanOrigin}${manifest.bundleZipUrl.startsWith('/') ? '' : '/'}${manifest.bundleZipUrl}`;
        const resolvedApkUrl = manifest.apkUrl
          ? manifest.apkUrl.startsWith('http')
            ? manifest.apkUrl
            : `${cleanOrigin}${manifest.apkUrl.startsWith('/') ? '' : '/'}${manifest.apkUrl}`
          : `${cleanOrigin}/Hyundai-Accent-3D-Studio.apk`;

        const parsedStudio: RemoteAppRelease = {
          version: manifest.version,
          publishedAt: manifest.updatedAt || '',
          apkUrl: resolvedApkUrl,
          bundleZipUrl: resolvedBundleUrl,
          releasePageUrl: cleanOrigin,
        };
        setRemoteRelease(parsedStudio);

        if (!isNewerBuildVersion(effectiveVersion, manifest.version)) {
          setStatus('up-to-date');
          return 'handled';
        }

        if (isNativeApk) {
          await downloadAndApplyNativeBundle(resolvedBundleUrl, manifest.version, autoApply);
          return 'handled';
        }

        setStatus('apk-available');
        return 'handled';
      } catch {
        return 'unreachable';
      }
    },
    [downloadAndApplyNativeBundle, isNativeApk],
  );

  /**
   * On native Android, fetch update-manifest.json directly via CapacitorHttp first.
   * This bypasses GitHub API's 60 req/hr unauthenticated rate limit AND browser CORS.
   */
  const fetchGithubReleaseViaDirectManifest = useCallback(
    async (repo: string): Promise<RemoteAppRelease | null> => {
      if (!isNativeApk) return null;
      const manifestUrl = `https://github.com/${repo}/releases/download/latest-apk/update-manifest.json?t=${Date.now()}`;
      try {
        const res = await CapacitorHttp.get({
          url: manifestUrl,
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
          },
          connectTimeout: 10000,
          readTimeout: 10000,
        });
        if (res.status < 200 || res.status >= 300 || !res.data) return null;
        const parsed =
          typeof res.data === 'string'
            ? (JSON.parse(res.data) as GithubDirectManifestResponse)
            : (res.data as GithubDirectManifestResponse);
        if (!parsed.version || !parsed.bundleUrl) return null;
        return {
          version: parsed.version,
          bundleZipUrl: parsed.bundleUrl,
          apkUrl: parsed.apkUrl || null,
          releasePageUrl: `https://github.com/${repo}/releases/tag/latest-apk`,
          publishedAt: parsed.builtAt || null,
        };
      } catch {
        return null;
      }
    },
    [isNativeApk],
  );

  const checkForUpdate = useCallback(
    async (overrideSource?: string, autoApply = false) => {
      if (inFlightRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!autoApply) {
          setStatus('error');
          setErrorMessage('You appear to be offline. Connect to the internet to check for updates.');
        }
        return;
      }

      inFlightRef.current = true;
      setStatus('checking');
      setErrorMessage(null);

      try {
        const effectiveVersion = await resolveEffectiveVersion();
        const sourceRaw = overrideSource ?? (repoSlugRef.current || DEFAULT_GITHUB_REPO);
        const parsedSource = parseUpdateSource(sourceRaw);

        // 1. User-configured Public Deployed Server URL (e.g. Cloud Run https://...run.app)
        if (parsedSource?.kind === 'server') {
          const result = await fetchServerOtaManifest(
            parsedSource.origin,
            effectiveVersion,
            autoApply,
          );
          if (result === 'handled') return;
          setStatus('error');
          setErrorMessage(
            result === 'auth-blocked'
              ? 'That URL requires Google login, so the Android APK cannot fetch updates from it. Use a publicly deployed Cloud Run URL or a public GitHub repo (owner/repo).'
              : `Could not reach ${parsedSource.origin}/api/ota-manifest. Verify the URL is live and publicly accessible.`,
          );
          return;
        }

        // 2. GitHub Releases Channel (owner/repo) — default zero-config path for Android APK
        if (parsedSource?.kind === 'github') {
          const urls = buildReleaseDownloadUrls(parsedSource.repo);
          if (!urls) return;

          try {
            // Fast path on native APK: direct update-manifest.json (zero GitHub API rate limit!)
            let parsed: RemoteAppRelease | null = await fetchGithubReleaseViaDirectManifest(
              parsedSource.repo,
            );

            // Fallback path (web browser or if direct manifest unavailable): GitHub Releases API
            if (!parsed) {
              let res = await fetch(urls.apiUrl, {
                headers: { Accept: 'application/vnd.github+json' },
                cache: 'no-store',
              });

              if (res.status === 404) {
                const latestRes = await fetch(
                  `https://api.github.com/repos/${parsedSource.repo}/releases/latest`,
                  {
                    headers: { Accept: 'application/vnd.github+json' },
                    cache: 'no-store',
                  },
                );
                if (latestRes.ok) {
                  res = latestRes;
                }
              }

              if (res.status === 404) {
                setRemoteRelease(null);
                setStatus('error');
                setErrorMessage(
                  `No public GitHub release found for ${parsedSource.repo}. Make sure the repo is Public and the "Build Auto-Updating Android APK" workflow in GitHub Actions succeeded.`,
                );
                return;
              }
              if (res.status === 403) {
                throw new Error(
                  'GitHub API rate limit reached on this network. Wait a minute and try again.',
                );
              }
              if (!res.ok) {
                throw new Error(`GitHub update check returned HTTP ${res.status}`);
              }

              const json = await res.json();
              parsed = parseGithubReleaseManifest(json, parsedSource.repo);
            }

            setRemoteRelease(parsed);

            if (!parsed) {
              setStatus('up-to-date');
              return;
            }

            const hasUpdate = isNewerBuildVersion(effectiveVersion, parsed.version);
            if (!hasUpdate) {
              setStatus('up-to-date');
              return;
            }

            if (isNativeApk && parsed.bundleZipUrl) {
              await downloadAndApplyNativeBundle(parsed.bundleZipUrl, parsed.version, autoApply);
              return;
            }

            setStatus('apk-available');
            return;
          } catch (err) {
            if (!autoApply) {
              setStatus('error');
              setErrorMessage(
                err instanceof Error ? err.message : 'Unable to check GitHub for updates right now.',
              );
            } else {
              setStatus('idle');
            }
            return;
          }
        }

        // 3. Fallback Studio Origin
        const studioOrigin = isNativeApk
          ? DEFAULT_STUDIO_OTA_ORIGIN.replace(/\/+$/, '')
          : typeof window !== 'undefined'
            ? window.location.origin
            : DEFAULT_STUDIO_OTA_ORIGIN.replace(/\/+$/, '');

        const defaultResult = await fetchServerOtaManifest(
          studioOrigin,
          effectiveVersion,
          autoApply,
        );
        if (defaultResult === 'handled') return;

        if (!autoApply) {
          setStatus('error');
          setErrorMessage(
            isNativeApk
              ? 'Could not reach the update server. Check your internet connection or verify your GitHub repo in Settings.'
              : 'No live update server reachable. Paste your deployed public URL or GitHub repo (owner/repo) above.',
          );
        } else {
          setStatus('idle');
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      downloadAndApplyNativeBundle,
      fetchGithubReleaseViaDirectManifest,
      fetchServerOtaManifest,
      isNativeApk,
      resolveEffectiveVersion,
    ],
  );

  // Zero-click silent auto-update on launch, app resume (foregrounding), and network reconnect!
  useEffect(() => {
    if (!isNativeApk) return;

    const triggerSilentUpdate = (force = false) => {
      const now = Date.now();
      if (!force && now - lastAutoCheckMsRef.current < AUTO_CHECK_COOLDOWN_MS) return;
      lastAutoCheckMsRef.current = now;
      checkForUpdate(undefined, true).catch(() => {});
    };

    const bootTimer = window.setTimeout(() => {
      triggerSilentUpdate(true);
    }, 800);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentUpdate(false);
      }
    };
    const onOnline = () => {
      triggerSilentUpdate(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearTimeout(bootTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
    };
  }, [isNativeApk, checkForUpdate]);

  const applyPendingUpdate = useCallback(async () => {
    if (!isNativeApk || !pendingBundleId) return;
    try {
      await CapacitorUpdater.set({ id: pendingBundleId });
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to apply downloaded update bundle.',
      );
    }
  }, [isNativeApk, pendingBundleId]);

  const parsedCurrentSource = parseUpdateSource(repoSlug);
  const releaseUrls =
    parsedCurrentSource?.kind === 'github'
      ? buildReleaseDownloadUrls(parsedCurrentSource.repo)
      : null;

  return {
    isNativeApk,
    currentVersion,
    repoSlug,
    setRepoSlug,
    status,
    remoteRelease,
    pendingBundleId,
    errorMessage,
    releaseUrls,
    checkForUpdate,
    applyPendingUpdate,
  };
}
