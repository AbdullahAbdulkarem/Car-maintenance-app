import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildReleaseDownloadUrls,
  parseUpdateSource,
  RemoteAppRelease,
} from '../domain/appUpdateLogic';
import {
  AppUpdateStatus,
  HttpJsonResponse,
  normalizeStoredUpdateSource,
  OtaRuntimeAdapter,
  resolveEffectiveAppVersion,
  runOtaUpdateCheck,
} from '../domain/otaOrchestrator';

export type { AppUpdateStatus };

const SOURCE_STORAGE_KEY = 'accent3d_github_repo_v1';
const ENV_BUILD_ID = (import.meta.env.VITE_APP_BUILD_ID as string | undefined) || 'local-dev';
const DEFAULT_GITHUB_REPO =
  (import.meta.env.VITE_GITHUB_REPO as string | undefined) ||
  'AbdullahAbdulkarem/Car-maintenance-app';
const DEFAULT_STUDIO_OTA_ORIGIN =
  (import.meta.env.VITE_OTA_SERVER_URL as string | undefined) ||
  'https://ais-dev-z7cu7jxcdh3gkvu3rme6e2-745315412563.europe-west2.run.app';

const AUTO_CHECK_COOLDOWN_MS = 45_000;
const BOOT_RETRY_DELAY_MS = 8_000;

async function nativeAwareHttpGetJson(
  url: string,
  headers: Record<string, string> | undefined,
  isNativeApk: boolean,
): Promise<HttpJsonResponse> {
  if (isNativeApk) {
    const res = await CapacitorHttp.get({
      url,
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
        ...headers,
      },
      connectTimeout: 12000,
      readTimeout: 15000,
    });
    const rawHeaders = res.headers || {};
    const ctKey = Object.keys(rawHeaders).find((k) => k.toLowerCase() === 'content-type');
    const contentType = ctKey ? String(rawHeaders[ctKey]) : '';
    let parsedData: unknown = res.data;
    if (typeof res.data === 'string') {
      const trimmed = res.data.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          parsedData = JSON.parse(trimmed);
        } catch {
          parsedData = res.data;
        }
      }
    }
    return {
      status: res.status,
      url: res.url || url,
      contentType,
      data: parsedData,
    };
  }

  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      ...headers,
    },
    cache: 'no-store',
  });
  const contentType = res.headers.get('content-type') || '';
  let parsedData: unknown = null;
  if (res.ok || contentType.toLowerCase().includes('json')) {
    try {
      parsedData = await res.json();
    } catch {
      parsedData = null;
    }
  }
  return {
    status: res.status,
    url: res.url || url,
    contentType,
    data: parsedData,
  };
}

export function useAppUpdater() {
  const isNativeApk = Capacitor.isNativePlatform();
  const [repoSlug, setRepoSlugState] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(SOURCE_STORAGE_KEY);
      const normalizedSaved = normalizeStoredUpdateSource(saved);
      if (normalizedSaved) return normalizedSaved;
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return normalizeStoredUpdateSource(DEFAULT_GITHUB_REPO);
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
  const currentVersionRef = useRef(currentVersion);
  currentVersionRef.current = currentVersion;

  const adapter = useMemo<OtaRuntimeAdapter>(
    () => ({
      isNativeApk,
      envBuildId: ENV_BUILD_ID,
      defaultGithubRepo: DEFAULT_GITHUB_REPO,
      defaultStudioOtaOrigin: isNativeApk
        ? DEFAULT_STUDIO_OTA_ORIGIN
        : typeof window !== 'undefined'
          ? window.location.origin
          : DEFAULT_STUDIO_OTA_ORIGIN,
      isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
      now: () => Date.now(),
      httpGetJson: (url, headers) => nativeAwareHttpGetJson(url, headers, isNativeApk),
      updater: {
        current: () => CapacitorUpdater.current(),
        list: () => CapacitorUpdater.list(),
        download: (opts) => CapacitorUpdater.download(opts),
        set: (opts) => CapacitorUpdater.set(opts),
        next: (opts) => CapacitorUpdater.next(opts),
        reload: () => CapacitorUpdater.reload(),
        notifyAppReady: () => CapacitorUpdater.notifyAppReady(),
        getFailedUpdate: () =>
          typeof CapacitorUpdater.getFailedUpdate === 'function'
            ? CapacitorUpdater.getFailedUpdate()
            : Promise.resolve(null),
      },
    }),
    [isNativeApk],
  );

  const setRepoSlug = useCallback((raw: string) => {
    const next =
      normalizeStoredUpdateSource(raw) || normalizeStoredUpdateSource(DEFAULT_GITHUB_REPO);
    setRepoSlugState(next);
    setErrorMessage(null);
    try {
      window.localStorage.setItem(SOURCE_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in restricted contexts
    }
    return next;
  }, []);

  // Confirm native boot succeeded immediately so CapacitorUpdater never rolls back a healthy OTA bundle.
  useEffect(() => {
    if (!isNativeApk) return;
    CapacitorUpdater.notifyAppReady().catch(() => {});
    resolveEffectiveAppVersion(adapter, ENV_BUILD_ID)
      .then((ver) => setCurrentVersion(ver))
      .catch(() => {});
    // Surface diagnostic note if a previous OTA bundle rolled back natively
    adapter.updater
      .getFailedUpdate?.()
      .then((failed) => {
        const failedVer = failed?.bundle?.version;
        if (failedVer && failedVer !== 'builtin') {
          setErrorMessage(
            `Previous update (${failedVer}) rolled back safely after startup timeout. Will retry automatically.`,
          );
        }
      })
      .catch(() => {});
  }, [adapter, isNativeApk]);

  const checkForUpdate = useCallback(
    async (overrideSource?: string, autoApply = false) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const outcome = await runOtaUpdateCheck(
          adapter,
          {
            sourceRaw: overrideSource ?? (repoSlugRef.current || DEFAULT_GITHUB_REPO),
            currentVersionFallback: currentVersionRef.current,
            autoApply,
          },
          {
            onVersionResolved: setCurrentVersion,
            onStatusChange: setStatus,
            onRemoteRelease: setRemoteRelease,
            onPendingBundleId: setPendingBundleId,
            onErrorMessage: setErrorMessage,
          },
        );
        return outcome;
      } finally {
        inFlightRef.current = false;
      }
    },
    [adapter],
  );

  // Zero-click silent auto-update on launch, app resume (foreground/focus), and network reconnect!
  useEffect(() => {
    if (!isNativeApk) return;
    let bootRetryTimer: number | null = null;

    const triggerSilentUpdate = (force = false, allowTransientRetry = false) => {
      const now = Date.now();
      if (!force && now - lastAutoCheckMsRef.current < AUTO_CHECK_COOLDOWN_MS) return;
      lastAutoCheckMsRef.current = now;
      checkForUpdate(undefined, true)
        .then((outcome) => {
          if (allowTransientRetry && outcome?.transientNetworkError) {
            bootRetryTimer = window.setTimeout(() => {
              triggerSilentUpdate(true, false);
            }, BOOT_RETRY_DELAY_MS);
          }
        })
        .catch(() => {});
    };

    const bootTimer = window.setTimeout(() => {
      triggerSilentUpdate(true, true);
    }, 800);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentUpdate(false);
      }
    };
    const onFocus = () => {
      triggerSilentUpdate(false);
    };
    const onOnline = () => {
      triggerSilentUpdate(true, false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearTimeout(bootTimer);
      if (bootRetryTimer !== null) window.clearTimeout(bootRetryTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [isNativeApk, checkForUpdate]);

  const applyPendingUpdate = useCallback(async () => {
    if (!isNativeApk || !pendingBundleId) return;
    try {
      await CapacitorUpdater.set({ id: pendingBundleId });
    } catch {
      try {
        await CapacitorUpdater.next({ id: pendingBundleId });
        await CapacitorUpdater.reload();
      } catch (err) {
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to apply downloaded update bundle.',
        );
      }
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
    checkForUpdate: async (overrideSource?: string, autoApply = false) => {
      await checkForUpdate(overrideSource, autoApply);
    },
    applyPendingUpdate,
  };
}
