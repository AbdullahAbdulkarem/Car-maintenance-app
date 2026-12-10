export interface RemoteAppRelease {
  version: string;
  bundleZipUrl: string | null;
  bundleChecksum?: string | null;
  apkUrl: string | null;
  releasePageUrl: string;
  publishedAt: string | null;
}

export interface GithubReleaseAssetLike {
  name?: string;
  browser_download_url?: string;
  digest?: string;
}

/**
 * Extracts a normalized 64-character lowercase SHA-256 hex digest from either
 * a plain hex string or a GitHub Releases API digest ("sha256:...").
 */
export function extractSha256Hex(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^sha256:/i, '').toLowerCase();
  return /^[0-9a-f]{64}$/.test(cleaned) ? cleaned : null;
}

export interface GithubReleaseApiResponseLike {
  name?: string;
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  updated_at?: string;
  assets?: GithubReleaseAssetLike[];
}

/**
 * Normalizes a GitHub repository input such as "user/repo" or "https://github.com/user/repo.git"
 * into a clean "owner/repo" slug. Returns null when invalid.
 */
export function normalizeGithubRepo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withoutUrl = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = withoutUrl.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0];
  const repo = parts[1];
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return null;
  }

  return `${owner}/${repo}`;
}

export type ParsedUpdateSource =
  | { kind: 'server'; origin: string }
  | { kind: 'github'; repo: string };

/**
 * Parses either a public HTTPS OTA server URL (e.g. a deployed Cloud Run URL)
 * or a GitHub repository ("owner/repo" or "https://github.com/owner/repo").
 */
export function parseUpdateSource(raw: string | null | undefined): ParsedUpdateSource | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^https?:\/\/(www\.)?github\.com\//i.test(trimmed)) {
    const repo = normalizeGithubRepo(trimmed);
    return repo ? { kind: 'github', repo } : null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (!url.hostname || !url.hostname.includes('.')) return null;
      return { kind: 'server', origin: url.origin };
    } catch {
      return null;
    }
  }

  const repo = normalizeGithubRepo(trimmed);
  return repo ? { kind: 'github', repo } : null;
}

/**
 * Extracts a build version identifier (e.g. "1.0.14-a1b2c3d") from a GitHub release title or tag.
 */
export function extractVersionFromReleaseTitle(
  title: string | undefined,
  fallbackTag: string | undefined,
  updatedAt?: string,
): string {
  if (title) {
    const parenMatch = title.match(/\(([^)]+)\)\s*$/);
    if (parenMatch && parenMatch[1].trim()) {
      return parenMatch[1].trim();
    }
    const semverMatch = title.match(/\b(\d+\.\d+\.\d+(?:-[A-Za-z0-9._-]+)?)\b/);
    if (semverMatch) {
      return semverMatch[1];
    }
  }
  if (updatedAt) {
    return `${fallbackTag || 'latest-apk'}-${updatedAt}`;
  }
  return fallbackTag || 'latest-apk';
}

/**
 * Returns true when remoteVersion represents a different, installable newer build than currentVersion.
 * Numeric run numbers (e.g. 1.0.15-xxx > 1.0.14-yyy) are compared first; otherwise any non-empty
 * mismatch against a non-local build triggers an update.
 */
export function isNewerBuildVersion(
  currentVersion: string | null | undefined,
  remoteVersion: string | null | undefined,
): boolean {
  const remote = (remoteVersion ?? '').trim();
  if (!remote) return false;

  const current = (currentVersion ?? '').trim();
  if (!current || current === 'local-dev') {
    return true;
  }
  if (current === remote) {
    return false;
  }

  const parseSemver = (v: string): [number, number, number] | null => {
    const m = v.match(/^(\d+)\.(\d+)\.(\d+)/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };

  const curVer = parseSemver(current);
  const remVer = parseSemver(remote);
  if (curVer && remVer) {
    for (let i = 0; i < 3; i++) {
      if (remVer[i] !== curVer[i]) {
        return remVer[i] > curVer[i];
      }
    }
    // Same major.minor.patch but different commit SHA/suffix -> treat as newer
    return current !== remote;
  }

  return current !== remote;
}

/**
 * Parses a GitHub Releases API JSON payload (for tag `latest-apk`) into normalized download links.
 */
export function parseGithubReleaseManifest(
  payload: GithubReleaseApiResponseLike | null | undefined,
  repoSlug: string,
): RemoteAppRelease | null {
  if (!payload || typeof payload !== 'object') return null;

  const normalized = normalizeGithubRepo(repoSlug);
  const fallbackReleasePage = normalized
    ? `https://github.com/${normalized}/releases/tag/latest-apk`
    : '';

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const bundleAsset = assets.find(
    (a) => typeof a?.name === 'string' && a.name.toLowerCase() === 'web-bundle.zip',
  );
  const apkAsset = assets.find(
    (a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
  );

  const version = extractVersionFromReleaseTitle(
    payload.name,
    payload.tag_name,
    payload.updated_at || payload.published_at,
  );

  return {
    version,
    bundleZipUrl: bundleAsset?.browser_download_url ?? null,
    bundleChecksum: extractSha256Hex(bundleAsset?.digest),
    apkUrl: apkAsset?.browser_download_url ?? null,
    releasePageUrl: payload.html_url || fallbackReleasePage,
    publishedAt: payload.updated_at || payload.published_at || null,
  };
}

/**
 * Builds direct download URLs for a normalized "owner/repo" slug.
 */
export function buildReleaseDownloadUrls(repoSlug: string | null): {
  apiUrl: string;
  apkDownloadUrl: string;
  releasePageUrl: string;
  actionsPageUrl: string;
} | null {
  const normalized = normalizeGithubRepo(repoSlug);
  if (!normalized) return null;
  return {
    apiUrl: `https://api.github.com/repos/${normalized}/releases/tags/latest-apk`,
    apkDownloadUrl: `https://github.com/${normalized}/releases/download/latest-apk/Hyundai-Accent-3D-Studio.apk`,
    releasePageUrl: `https://github.com/${normalized}/releases/tag/latest-apk`,
    actionsPageUrl: `https://github.com/${normalized}/actions/workflows/build-android-apk.yml`,
  };
}
