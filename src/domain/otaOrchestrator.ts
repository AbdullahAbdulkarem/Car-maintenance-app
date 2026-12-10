import {
  buildReleaseDownloadUrls,
  extractSha256Hex,
  GithubReleaseApiResponseLike,
  isNewerBuildVersion,
  parseGithubReleaseManifest,
  parseUpdateSource,
  RemoteAppRelease,
} from './appUpdateLogic';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'downloading'
  | 'ready-to-apply'
  | 'apk-available'
  | 'error';

export interface StudioOtaManifestResponse {
  available?: boolean;
  version?: string;
  updatedAt?: string;
  checksum?: string;
  bundleZipUrl?: string;
  apkUrl?: string;
}

export interface GithubDirectManifestResponse {
  version?: string;
  versionCode?: number;
  checksum?: string;
  bundleUrl?: string;
  apkUrl?: string;
  builtAt?: string;
}

export interface NativeBundleInfoLike {
  id: string;
  version: string;
  status?: string;
  checksum?: string;
}

export interface NativeUpdaterBridge {
  current(): Promise<{ bundle?: NativeBundleInfoLike | null }>;
  list(): Promise<{ bundles?: NativeBundleInfoLike[] }>;
  download(options: {
    url: string;
    version: string;
    checksum: string;
  }): Promise<NativeBundleInfoLike>;
  set(options: { id: string }): Promise<void>;
  next(options: { id: string }): Promise<unknown>;
  reload(): Promise<void>;
  notifyAppReady(): Promise<unknown>;
  getFailedUpdate?(): Promise<{ bundle?: NativeBundleInfoLike | null } | null>;
}

export interface HttpJsonResponse {
  status: number;
  url: string;
  contentType: string;
  data: unknown;
}

export interface OtaRuntimeAdapter {
  isNativeApk: boolean;
  envBuildId: string;
  defaultGithubRepo: string;
  defaultStudioOtaOrigin: string;
  isOnline(): boolean;
  now(): number;
  httpGetJson(url: string, headers?: Record<string, string>): Promise<HttpJsonResponse>;
  updater: NativeUpdaterBridge;
}

export interface OtaCheckCallbacks {
  onVersionResolved?: (version: string) => void;
  onStatusChange?: (status: AppUpdateStatus) => void;
  onRemoteRelease?: (release: RemoteAppRelease | null) => void;
  onPendingBundleId?: (bundleId: string | null) => void;
  onErrorMessage?: (message: string | null) => void;
}

export interface OtaCheckOutcome {
  status: AppUpdateStatus;
  effectiveVersion: string;
  remoteRelease: RemoteAppRelease | null;
  pendingBundleId: string | null;
  appliedImmediately: boolean;
  reusedExistingBundle: boolean;
  transientNetworkError: boolean;
  errorMessage: string | null;
}

export function normalizeStoredUpdateSource(raw: string | null | undefined): string {
  const parsed = parseUpdateSource(raw);
  if (!parsed) return '';
  if (parsed.kind === 'server') {
    // Never trap native APKs on auth-gated AI Studio preview origins
    if (/^https:\/\/ais-(dev|pre)-/i.test(parsed.origin)) {
      return '';
    }
    return parsed.origin;
  }
  return parsed.repo;
}

export async function resolveEffectiveAppVersion(
  adapter: Pick<OtaRuntimeAdapter, 'isNativeApk' | 'envBuildId' | 'updater'>,
  fallbackVersion: string,
): Promise<string> {
  if (!adapter.isNativeApk) return fallbackVersion;
  try {
    const res = await adapter.updater.current();
    if (res?.bundle?.version && res.bundle.version !== 'builtin') {
      return res.bundle.version;
    }
  } catch {
    // Fall back to baked ENV_BUILD_ID
  }
  return adapter.envBuildId;
}

/**
 * Downloads (or reuses an already-verified downloaded bundle for) the target OTA version
 * and activates it immediately when `autoApply` is true.
 */
export async function downloadAndApplyNativeBundleCore(
  adapter: Pick<OtaRuntimeAdapter, 'updater'>,
  params: {
    bundleZipUrl: string;
    version: string;
    checksum: string | null | undefined;
    autoApply: boolean;
  },
  callbacks?: Pick<OtaCheckCallbacks, 'onStatusChange' | 'onPendingBundleId'>,
): Promise<{
  bundleId: string;
  appliedImmediately: boolean;
  reusedExistingBundle: boolean;
}> {
  const cleanChecksum = extractSha256Hex(params.checksum);
  if (!cleanChecksum) {
    throw new Error(
      'Release bundle is missing a SHA-256 checksum. Push the latest workflow or reinstall the newest APK once.',
    );
  }

  // Reuse an already-downloaded, verified bundle if a previous run finished downloading before reload
  let existingValidBundle: NativeBundleInfoLike | null = null;
  try {
    const listed = await adapter.updater.list();
    const bundles = Array.isArray(listed?.bundles) ? listed.bundles : [];
    existingValidBundle =
      bundles.find((b) => {
        if (!b || !b.id || b.id === 'builtin') return false;
        if (b.version !== params.version) return false;
        const st = (b.status || '').toLowerCase();
        if (st !== 'pending' && st !== 'success') return false;
        const existingSum = extractSha256Hex(b.checksum);
        return !existingSum || existingSum === cleanChecksum;
      }) || null;
  } catch {
    // Listing bundles is best-effort; proceed with fresh download
  }

  let targetBundle: NativeBundleInfoLike;
  let reusedExistingBundle = false;

  if (existingValidBundle) {
    targetBundle = existingValidBundle;
    reusedExistingBundle = true;
  } else {
    callbacks?.onStatusChange?.('downloading');
    const sep = params.bundleZipUrl.includes('?') ? '&' : '?';
    const cacheBustedUrl = `${params.bundleZipUrl}${sep}v=${encodeURIComponent(params.version)}`;
    targetBundle = await adapter.updater.download({
      url: cacheBustedUrl,
      version: params.version,
      checksum: cleanChecksum,
    });
  }

  callbacks?.onPendingBundleId?.(targetBundle.id);

  if (params.autoApply) {
    try {
      await adapter.updater.set({ id: targetBundle.id });
    } catch {
      await adapter.updater.next({ id: targetBundle.id });
      await adapter.updater.reload();
    }
    return {
      bundleId: targetBundle.id,
      appliedImmediately: true,
      reusedExistingBundle,
    };
  }

  callbacks?.onStatusChange?.('ready-to-apply');
  return {
    bundleId: targetBundle.id,
    appliedImmediately: false,
    reusedExistingBundle,
  };
}

async function fetchGithubReleaseViaDirectManifestCore(
  adapter: OtaRuntimeAdapter,
  repo: string,
): Promise<RemoteAppRelease | null> {
  if (!adapter.isNativeApk) return null;
  const manifestUrl = `https://github.com/${repo}/releases/download/latest-apk/update-manifest.json?t=${adapter.now()}`;
  try {
    const res = await adapter.httpGetJson(manifestUrl, {
      Accept: 'application/json',
      'Cache-Control': 'no-cache',
    });
    if (res.status < 200 || res.status >= 300 || !res.data || typeof res.data !== 'object') {
      return null;
    }
    const parsed = res.data as GithubDirectManifestResponse;
    const checksum = extractSha256Hex(parsed.checksum);
    // If an older update-manifest.json lacks SHA-256 checksum, fall through to GitHub Releases API
    // which natively provides asset.digest ("sha256:...") required by @capgo/capacitor-updater v8.
    if (!parsed.version || !parsed.bundleUrl || !checksum) return null;
    return {
      version: parsed.version,
      bundleZipUrl: parsed.bundleUrl,
      bundleChecksum: checksum,
      apkUrl: parsed.apkUrl || null,
      releasePageUrl: `https://github.com/${repo}/releases/tag/latest-apk`,
      publishedAt: parsed.builtAt || null,
    };
  } catch {
    return null;
  }
}

async function fetchServerOtaManifestCore(
  adapter: OtaRuntimeAdapter,
  serverOrigin: string,
  effectiveVersion: string,
  autoApply: boolean,
  callbacks?: OtaCheckCallbacks,
): Promise<
  | { kind: 'handled'; outcome: OtaCheckOutcome }
  | { kind: 'auth-blocked' }
  | { kind: 'unreachable' }
> {
  try {
    const cleanOrigin = serverOrigin.replace(/\/+$/, '');
    const res = await adapter.httpGetJson(`${cleanOrigin}/api/ota-manifest`, {
      Accept: 'application/json',
      'Cache-Control': 'no-cache',
    });
    const contentType = (res.contentType || '').toLowerCase();
    if (res.status < 200 || res.status >= 300 || !contentType.includes('application/json')) {
      if (
        res.url.includes('cookie_check') ||
        res.status === 401 ||
        res.status === 403 ||
        contentType.includes('text/html')
      ) {
        return { kind: 'auth-blocked' };
      }
      return { kind: 'unreachable' };
    }

    const manifest = res.data as StudioOtaManifestResponse | null;
    if (!manifest || !manifest.available || !manifest.version || !manifest.bundleZipUrl) {
      return { kind: 'unreachable' };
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
      bundleChecksum: extractSha256Hex(manifest.checksum),
      releasePageUrl: cleanOrigin,
    };
    callbacks?.onRemoteRelease?.(parsedStudio);

    if (!isNewerBuildVersion(effectiveVersion, manifest.version)) {
      callbacks?.onStatusChange?.('up-to-date');
      return {
        kind: 'handled',
        outcome: {
          status: 'up-to-date',
          effectiveVersion,
          remoteRelease: parsedStudio,
          pendingBundleId: null,
          appliedImmediately: false,
          reusedExistingBundle: false,
          transientNetworkError: false,
          errorMessage: null,
        },
      };
    }

    if (adapter.isNativeApk) {
      const applied = await downloadAndApplyNativeBundleCore(
        adapter,
        {
          bundleZipUrl: resolvedBundleUrl,
          version: manifest.version,
          checksum: parsedStudio.bundleChecksum,
          autoApply,
        },
        callbacks,
      );
      return {
        kind: 'handled',
        outcome: {
          status: applied.appliedImmediately ? 'downloading' : 'ready-to-apply',
          effectiveVersion,
          remoteRelease: parsedStudio,
          pendingBundleId: applied.bundleId,
          appliedImmediately: applied.appliedImmediately,
          reusedExistingBundle: applied.reusedExistingBundle,
          transientNetworkError: false,
          errorMessage: null,
        },
      };
    }

    callbacks?.onStatusChange?.('apk-available');
    return {
      kind: 'handled',
      outcome: {
        status: 'apk-available',
        effectiveVersion,
        remoteRelease: parsedStudio,
        pendingBundleId: null,
        appliedImmediately: false,
        reusedExistingBundle: false,
        transientNetworkError: false,
        errorMessage: null,
      },
    };
  } catch (err) {
    // Propagate checksum / download failures instead of silently treating them as unreachable
    if (err instanceof Error && /checksum|download|zip|https/i.test(err.message)) {
      throw err;
    }
    return { kind: 'unreachable' };
  }
}

function isLikelyTransientNetworkError(message: string): boolean {
  return /network|timeout|timed out|failed to fetch|econn|enotfound|unreachable|offline|rate limit|http 5\d\d/i.test(
    message,
  );
}

/**
 * Full production OTA update pipeline executed by `useAppUpdater` (and exercised directly by
 * our end-to-end Android OTA simulation suite).
 */
export async function runOtaUpdateCheck(
  adapter: OtaRuntimeAdapter,
  options: {
    sourceRaw: string;
    currentVersionFallback: string;
    autoApply: boolean;
  },
  callbacks?: OtaCheckCallbacks,
): Promise<OtaCheckOutcome> {
  if (!adapter.isOnline()) {
    const errorMessage = options.autoApply
      ? null
      : 'You appear to be offline. Connect to the internet to check for updates.';
    if (!options.autoApply) {
      callbacks?.onStatusChange?.('error');
      callbacks?.onErrorMessage?.(errorMessage);
    }
    return {
      status: options.autoApply ? 'idle' : 'error',
      effectiveVersion: options.currentVersionFallback,
      remoteRelease: null,
      pendingBundleId: null,
      appliedImmediately: false,
      reusedExistingBundle: false,
      transientNetworkError: true,
      errorMessage,
    };
  }

  callbacks?.onStatusChange?.('checking');
  callbacks?.onErrorMessage?.(null);

  const effectiveVersion = await resolveEffectiveAppVersion(adapter, options.currentVersionFallback);
  callbacks?.onVersionResolved?.(effectiveVersion);

  const parsedSource = parseUpdateSource(options.sourceRaw || adapter.defaultGithubRepo);

  // 1. User-configured Public Deployed Server URL (e.g. Cloud Run https://...run.app)
  if (parsedSource?.kind === 'server') {
    try {
      const result = await fetchServerOtaManifestCore(
        adapter,
        parsedSource.origin,
        effectiveVersion,
        options.autoApply,
        callbacks,
      );
      if (result.kind === 'handled') return result.outcome;
      const errorMessage =
        result.kind === 'auth-blocked'
          ? 'That URL requires Google login, so the Android APK cannot fetch updates from it. Use a publicly deployed Cloud Run URL or a public GitHub repo (owner/repo).'
          : `Could not reach ${parsedSource.origin}/api/ota-manifest. Verify the URL is live and publicly accessible.`;
      callbacks?.onErrorMessage?.(errorMessage);
      callbacks?.onStatusChange?.(options.autoApply ? 'idle' : 'error');
      return {
        status: options.autoApply ? 'idle' : 'error',
        effectiveVersion,
        remoteRelease: null,
        pendingBundleId: null,
        appliedImmediately: false,
        reusedExistingBundle: false,
        transientNetworkError: result.kind === 'unreachable',
        errorMessage,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Server OTA update failed.';
      callbacks?.onErrorMessage?.(msg);
      callbacks?.onStatusChange?.(options.autoApply ? 'idle' : 'error');
      return {
        status: options.autoApply ? 'idle' : 'error',
        effectiveVersion,
        remoteRelease: null,
        pendingBundleId: null,
        appliedImmediately: false,
        reusedExistingBundle: false,
        transientNetworkError: isLikelyTransientNetworkError(msg),
        errorMessage: msg,
      };
    }
  }

  // 2. GitHub Releases Channel (owner/repo) — default zero-config path for Android APK
  if (parsedSource?.kind === 'github') {
    const urls = buildReleaseDownloadUrls(parsedSource.repo);
    if (!urls) {
      return {
        status: 'idle',
        effectiveVersion,
        remoteRelease: null,
        pendingBundleId: null,
        appliedImmediately: false,
        reusedExistingBundle: false,
        transientNetworkError: false,
        errorMessage: null,
      };
    }

    try {
      // Fast path on native APK: direct update-manifest.json (zero GitHub API rate limit!)
      let parsed: RemoteAppRelease | null = await fetchGithubReleaseViaDirectManifestCore(
        adapter,
        parsedSource.repo,
      );

      // Fallback path (web browser, or if direct manifest is missing/older without checksum):
      // GitHub Releases API (natively includes asset.digest = "sha256:...")
      if (!parsed) {
        let res = await adapter.httpGetJson(urls.apiUrl, {
          Accept: 'application/vnd.github+json',
          'Cache-Control': 'no-cache',
        });

        if (res.status === 404) {
          const latestRes = await adapter.httpGetJson(
            `https://api.github.com/repos/${parsedSource.repo}/releases/latest`,
            {
              Accept: 'application/vnd.github+json',
              'Cache-Control': 'no-cache',
            },
          );
          if (latestRes.status >= 200 && latestRes.status < 300) {
            res = latestRes;
          }
        }

        if (res.status === 404) {
          const msg = `No public GitHub release found for ${parsedSource.repo}. Make sure the repo is Public and the "Build Auto-Updating Android APK" workflow in GitHub Actions succeeded.`;
          callbacks?.onRemoteRelease?.(null);
          callbacks?.onErrorMessage?.(msg);
          callbacks?.onStatusChange?.('error');
          return {
            status: 'error',
            effectiveVersion,
            remoteRelease: null,
            pendingBundleId: null,
            appliedImmediately: false,
            reusedExistingBundle: false,
            transientNetworkError: false,
            errorMessage: msg,
          };
        }
        if (res.status === 403) {
          throw new Error(
            'GitHub API rate limit reached on this network. Wait a minute and try again.',
          );
        }
        if (res.status < 200 || res.status >= 300) {
          throw new Error(`GitHub update check returned HTTP ${res.status}`);
        }

        parsed = parseGithubReleaseManifest(
          res.data as GithubReleaseApiResponseLike | null | undefined,
          parsedSource.repo,
        );
      }

      callbacks?.onRemoteRelease?.(parsed);

      if (!parsed) {
        callbacks?.onStatusChange?.('up-to-date');
        return {
          status: 'up-to-date',
          effectiveVersion,
          remoteRelease: null,
          pendingBundleId: null,
          appliedImmediately: false,
          reusedExistingBundle: false,
          transientNetworkError: false,
          errorMessage: null,
        };
      }

      const hasUpdate = isNewerBuildVersion(effectiveVersion, parsed.version);
      if (!hasUpdate) {
        callbacks?.onStatusChange?.('up-to-date');
        return {
          status: 'up-to-date',
          effectiveVersion,
          remoteRelease: parsed,
          pendingBundleId: null,
          appliedImmediately: false,
          reusedExistingBundle: false,
          transientNetworkError: false,
          errorMessage: null,
        };
      }

      if (adapter.isNativeApk && parsed.bundleZipUrl) {
        const applied = await downloadAndApplyNativeBundleCore(
          adapter,
          {
            bundleZipUrl: parsed.bundleZipUrl,
            version: parsed.version,
            checksum: parsed.bundleChecksum,
            autoApply: options.autoApply,
          },
          callbacks,
        );
        return {
          status: applied.appliedImmediately ? 'downloading' : 'ready-to-apply',
          effectiveVersion,
          remoteRelease: parsed,
          pendingBundleId: applied.bundleId,
          appliedImmediately: applied.appliedImmediately,
          reusedExistingBundle: applied.reusedExistingBundle,
          transientNetworkError: false,
          errorMessage: null,
        };
      }

      callbacks?.onStatusChange?.('apk-available');
      return {
        status: 'apk-available',
        effectiveVersion,
        remoteRelease: parsed,
        pendingBundleId: null,
        appliedImmediately: false,
        reusedExistingBundle: false,
        transientNetworkError: false,
        errorMessage: null,
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to check GitHub for updates right now.';
      callbacks?.onErrorMessage?.(msg);
      const nextStatus: AppUpdateStatus = options.autoApply ? 'idle' : 'error';
      callbacks?.onStatusChange?.(nextStatus);
      return {
        status: nextStatus,
        effectiveVersion,
        remoteRelease: null,
        pendingBundleId: null,
        appliedImmediately: false,
        reusedExistingBundle: false,
        transientNetworkError: isLikelyTransientNetworkError(msg),
        errorMessage: msg,
      };
    }
  }

  // 3. Fallback Studio Origin
  const studioOrigin = adapter.defaultStudioOtaOrigin.replace(/\/+$/, '');
  try {
    const defaultResult = await fetchServerOtaManifestCore(
      adapter,
      studioOrigin,
      effectiveVersion,
      options.autoApply,
      callbacks,
    );
    if (defaultResult.kind === 'handled') return defaultResult.outcome;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Update check failed.';
    callbacks?.onErrorMessage?.(msg);
    callbacks?.onStatusChange?.(options.autoApply ? 'idle' : 'error');
    return {
      status: options.autoApply ? 'idle' : 'error',
      effectiveVersion,
      remoteRelease: null,
      pendingBundleId: null,
      appliedImmediately: false,
      reusedExistingBundle: false,
      transientNetworkError: isLikelyTransientNetworkError(msg),
      errorMessage: msg,
    };
  }

  const fallbackError = options.autoApply
    ? null
    : adapter.isNativeApk
      ? 'Could not reach the update server. Check your internet connection or verify your GitHub repo in Settings.'
      : 'No live update server reachable. Paste your deployed public URL or GitHub repo (owner/repo) above.';
  callbacks?.onErrorMessage?.(fallbackError);
  callbacks?.onStatusChange?.(options.autoApply ? 'idle' : 'error');
  return {
    status: options.autoApply ? 'idle' : 'error',
    effectiveVersion,
    remoteRelease: null,
    pendingBundleId: null,
    appliedImmediately: false,
    reusedExistingBundle: false,
    transientNetworkError: true,
    errorMessage: fallbackError,
  };
}
