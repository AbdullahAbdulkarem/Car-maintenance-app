import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { useCallback, useEffect, useState } from 'react';
import {
  buildReleaseDownloadUrls,
  isNewerBuildVersion,
  parseGithubReleaseManifest,
  parseUpdateSource,
  RemoteAppRelease,
} from '../domain/appUpdateLogic';

const SOURCE_STORAGE_KEY = 'accent3d_github_repo_v1';
const ENV_BUILD_ID = (import.meta.env.VITE_APP_BUILD_ID as string | undefined) || 'local-dev';
const ENV_GITHUB_REPO = (import.meta.env.VITE_GITHUB_REPO as string | undefined) || '';
const DEFAULT_STUDIO_OTA_ORIGIN =
  (import.meta.env.VITE_OTA_SERVER_URL as string | undefined) ||
  'https://ais-dev-z7cu7jxcdh3gkvu3rme6e2-745315412563.europe-west2.run.app';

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

function normalizeStoredSource(raw: string | null | undefined): string {
  const parsed = parseUpdateSource(raw);
  if (!parsed) return '';
  return parsed.kind === 'server' ? parsed.origin : parsed.repo;
}

export function useAppUpdater() {
  const isNativeApk = Capacitor.isNativePlatform();
  const [repoSlug, setRepoSlugState] = useState<string>(() => {
    const fromEnv = normalizeStoredSource(ENV_GITHUB_REPO);
    if (fromEnv) return fromEnv;
    try {
      const saved = window.localStorage.getItem(SOURCE_STORAGE_KEY);
      return normalizeStoredSource(saved);
    } catch {
      return '';
    }
  });

  const [currentVersion, setCurrentVersion] = useState<string>(ENV_BUILD_ID);
  const [status, setStatus] = useState<AppUpdateStatus>('idle');
  const [remoteRelease, setRemoteRelease] = useState<RemoteAppRelease | null>(null);
  const [pendingBundleId, setPendingBundleId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const setRepoSlug = useCallback((raw: string) => {
    const next = normalizeStoredSource(raw);
    setRepoSlugState(next);
    setErrorMessage(null);
    try {
      if (next) {
        window.localStorage.setItem(SOURCE_STORAGE_KEY, next);
      } else {
        window.localStorage.removeItem(SOURCE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return next;
  }, []);

  // Confirm native boot succeeded so CapacitorUpdater never rolls back a healthy OTA bundle.
  useEffect(() => {
    if (!isNativeApk) return;
    CapacitorUpdater.notifyAppReady().catch(() => {});
    CapacitorUpdater.current()
      .then((res) => {
        if (res?.bundle?.version && res.bundle.version !== 'builtin') {
          setCurrentVersion(res.bundle.version);
        }
      })
      .catch(() => {});
  }, [isNativeApk]);

  const downloadAndApplyNativeBundle = useCallback(
    async (bundleZipUrl: string, version: string, autoApply: boolean) => {
      setStatus('downloading');
      const downloaded = await CapacitorUpdater.download({
        url: bundleZipUrl,
        version,
      });
      setPendingBundleId(downloaded.id);
      if (autoApply) {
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
      autoApply: boolean,
    ): Promise<'handled' | 'auth-blocked' | 'unreachable'> => {
      try {
        const cleanOrigin = serverOrigin.replace(/\/+$/, '');
        const otaRes = await fetch(`${cleanOrigin}/api/ota-manifest`, {
          cache: 'no-store',
        });
        const contentType = (otaRes.headers.get('content-type') || '').toLowerCase();
        if (!otaRes.ok || !contentType.includes('application/json')) {
          // AI Studio preview URLs redirect unauthenticated native requests to /__cookie_check.html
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

        const hasUpdate = isNewerBuildVersion(currentVersion, manifest.version);
        if (!hasUpdate) {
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
    [currentVersion, downloadAndApplyNativeBundle, isNativeApk],
  );

  const checkForUpdate = useCallback(
    async (overrideSource?: string, autoApply = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('error');
        setErrorMessage('You appear to be offline. Connect to the internet to check for updates.');
        return;
      }

      setStatus('checking');
      setErrorMessage(null);

      const parsedSource = parseUpdateSource(overrideSource ?? repoSlug);

      // 1. User-configured Public Deployed Server URL (e.g. Cloud Run https://...run.app)
      if (parsedSource?.kind === 'server') {
        const result = await fetchServerOtaManifest(parsedSource.origin, autoApply);
        if (result === 'handled') return;
        setStatus('error');
        setErrorMessage(
          result === 'auth-blocked'
            ? 'That URL requires Google login, so the Android APK cannot fetch updates from it. Use a publicly deployed Cloud Run URL or a public GitHub repo (owner/repo).'
            : `Could not reach ${parsedSource.origin}/api/ota-manifest. Verify the URL is live and publicly accessible.`,
        );
        return;
      }

      // 2. User-configured GitHub Releases Channel (owner/repo)
      if (parsedSource?.kind === 'github') {
        const urls = buildReleaseDownloadUrls(parsedSource.repo);
        if (!urls) return;

        try {
          let res = await fetch(urls.apiUrl, {
            headers: { Accept: 'application/vnd.github+json' },
            cache: 'no-store',
          });

          // Fallback to /releases/latest if the latest-apk tag hasn't been created yet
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
              'GitHub API rate limit reached on this network. Wait a minute and tap Check for Updates again.',
            );
          }
          if (!res.ok) {
            throw new Error(`GitHub update check returned HTTP ${res.status}`);
          }

          const json = await res.json();
          const parsed = parseGithubReleaseManifest(json, parsedSource.repo);
          setRemoteRelease(parsed);

          if (!parsed) {
            setStatus('up-to-date');
            return;
          }

          const hasUpdate = isNewerBuildVersion(currentVersion, parsed.version);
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
          setStatus('error');
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to check GitHub for updates right now.',
          );
          return;
        }
      }

      // 3. Default Studio Origin (works in logged-in browser or public deployed host; detects AI Studio login wall on APK)
      const studioOrigin = isNativeApk
        ? DEFAULT_STUDIO_OTA_ORIGIN.replace(/\/+$/, '')
        : typeof window !== 'undefined'
          ? window.location.origin
          : DEFAULT_STUDIO_OTA_ORIGIN.replace(/\/+$/, '');

      const defaultResult = await fetchServerOtaManifest(studioOrigin, autoApply);
      if (defaultResult === 'handled') return;

      setStatus('error');
      setErrorMessage(
        isNativeApk
          ? 'AI Studio preview URLs require Google login, so native APKs cannot auto-fetch from them directly. Deploy this app publicly (Cloud Run) or save to GitHub, then paste your public URL or owner/repo above.'
          : 'No live update server reachable. Paste your deployed public URL or GitHub repo (owner/repo) above.',
      );
    },
    [currentVersion, downloadAndApplyNativeBundle, fetchServerOtaManifest, isNativeApk, repoSlug],
  );

  // Automatic silent check & hot-update whenever the native Android APK launches online!
  useEffect(() => {
    if (!isNativeApk) return;
    const timer = window.setTimeout(() => {
      checkForUpdate(undefined, true).catch(() => {});
    }, 2200);
    return () => window.clearTimeout(timer);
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
