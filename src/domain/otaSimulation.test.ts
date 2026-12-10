import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  HttpJsonResponse,
  NativeBundleInfoLike,
  NativeUpdaterBridge,
  normalizeStoredUpdateSource,
  OtaRuntimeAdapter,
  runOtaUpdateCheck,
} from './otaOrchestrator';

/**
 * Faithful Android Native `@capgo/capacitor-updater` v8.52.1 + `CapacitorHttp` Simulator.
 * Reproduces the exact native Java security & lifecycle gates we audited in:
 * - CapacitorUpdaterPlugin.java (mandatory SHA-256 checksum, set/next/reload, notifyAppReady rollback)
 * - CapgoUpdater.java (resolvePathInsideDirectory, unzip, flattenAssets, PENDING/SUCCESS/ERROR states)
 * - DownloadService.java (httpsOnly + HTTPS->HTTP downgrade block + 302 redirect following)
 * - CryptoCipher.java (exact lowercase 64-char SHA-256 verification)
 */
class AndroidCapacitorUpdaterEmulator implements NativeUpdaterBridge {
  public readonly documentsDir: string;
  public readonly bundlesDir: string;
  public readonly httpsOnly: boolean;
  public readonly allowLocalhostHttp: boolean;
  public activeBundleId: string = 'builtin';
  public nextBundleId: string | null = null;
  public failedBundle: NativeBundleInfoLike | null = null;
  public downloadCount = 0;
  public reloadCount = 0;
  public activeServerBasePath: string = 'public';
  public forceSetFailureOnce = false;
  public simulateMissingNotifyAppReadyOnNextReload = false;

  private readonly bundles = new Map<
    string,
    { info: NativeBundleInfoLike; dir: string }
  >();
  private readonly urlRewriter?: (url: string) => string;

  constructor(opts: {
    documentsDir: string;
    httpsOnly?: boolean;
    allowLocalhostHttp?: boolean;
    urlRewriter?: (url: string) => string;
  }) {
    this.documentsDir = opts.documentsDir;
    this.bundlesDir = path.join(this.documentsDir, 'versions');
    fs.mkdirSync(this.bundlesDir, { recursive: true });
    this.httpsOnly = opts.httpsOnly ?? true;
    this.allowLocalhostHttp = opts.allowLocalhostHttp ?? false;
    this.urlRewriter = opts.urlRewriter;
  }

  private assertHttpsAllowed(urlStr: string) {
    const parsed = new URL(urlStr);
    const isLocalTest =
      this.allowLocalhostHttp &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
    if (this.httpsOnly && parsed.protocol !== 'https:' && !isLocalTest) {
      throw new Error(`HTTPS only is enabled, refusing URL: ${urlStr}`);
    }
  }

  async current(): Promise<{ bundle: NativeBundleInfoLike }> {
    if (this.activeBundleId === 'builtin') {
      return { bundle: { id: 'builtin', version: 'builtin', status: 'success' } };
    }
    const found = this.bundles.get(this.activeBundleId);
    if (!found) {
      return { bundle: { id: 'builtin', version: 'builtin', status: 'success' } };
    }
    return { bundle: { ...found.info } };
  }

  async list(): Promise<{ bundles: NativeBundleInfoLike[] }> {
    return {
      bundles: Array.from(this.bundles.values()).map((b) => ({ ...b.info })),
    };
  }

  async getFailedUpdate(): Promise<{ bundle: NativeBundleInfoLike | null }> {
    return { bundle: this.failedBundle ? { ...this.failedBundle } : null };
  }

  /**
   * Mirrors CapacitorUpdaterPlugin.java:3087 + CapgoUpdater.java:1395 + DownloadService.java
   */
  async download(options: {
    url: string;
    version: string;
    checksum: string;
  }): Promise<NativeBundleInfoLike> {
    // 1. Mandatory checksum gate (CapacitorUpdaterPlugin.java:3087)
    if (!options.checksum || options.checksum.trim() === '') {
      throw new Error('Checksum required');
    }
    // 2. httpsOnly pre-download security gate (CapgoUpdater.java:742)
    this.assertHttpsAllowed(options.url);

    this.downloadCount++;
    const fetchUrl = this.urlRewriter ? this.urlRewriter(options.url) : options.url;
    const bytes = await this.fetchWithRedirects(fetchUrl, 0);

    // 3. CryptoCipher.calcChecksum exact lowercase SHA-256 verification (CapgoUpdater.java:1403)
    const calculatedSha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (options.checksum !== calculatedSha256) {
      throw new Error(`Checksum failed: expected ${options.checksum}, got ${calculatedSha256}`);
    }

    // 4. Write zip + unzip with resolvePathInsideDirectory traversal check (CapgoUpdater.java:755-852)
    const id = crypto.randomBytes(5).toString('hex');
    const tempZip = path.join(this.documentsDir, `${id}.zip`);
    const extractDir = path.join(this.documentsDir, `unzip_${id}`);
    const destDir = path.join(this.bundlesDir, id);
    fs.writeFileSync(tempZip, bytes);

    try {
      const entries = execFileSync('unzip', ['-Z1', tempZip], { encoding: 'utf8' })
        .split(/\r?\n/)
        .filter(Boolean);
      if (entries.length === 0) {
        throw new Error('Empty zip archive');
      }
      for (const entry of entries) {
        if (entry.includes('\\') || entry.includes('\0')) {
          throw new Error(`Invalid path separator: ${entry}`);
        }
        if (entry.startsWith('/') || entry.split('/').includes('..')) {
          throw new Error(`Path traversal segments are not allowed: ${entry}`);
        }
      }

      fs.mkdirSync(extractDir, { recursive: true });
      execFileSync('unzip', ['-qq', '-o', tempZip, '-d', extractDir]);

      // flattenAssets (CapgoUpdater.java:854-875)
      const topEntries = fs.readdirSync(extractDir).filter((n) => n !== '__MACOSX');
      if (topEntries.length === 0) {
        throw new Error('Source file was not a directory or was empty');
      }
      if (topEntries.length === 1 && topEntries[0] !== 'index.html') {
        fs.renameSync(path.join(extractDir, topEntries[0]), destDir);
      } else {
        fs.renameSync(extractDir, destDir);
      }

      // Verify index.html exists at bundle root
      assert.ok(
        fs.existsSync(path.join(destDir, 'index.html')),
        `Extracted bundle ${id} missing root index.html`,
      );

      const info: NativeBundleInfoLike = {
        id,
        version: options.version,
        status: 'pending',
        checksum: calculatedSha256,
      };
      this.bundles.set(id, { info, dir: destDir });
      return { ...info };
    } finally {
      if (fs.existsSync(tempZip)) fs.rmSync(tempZip, { force: true });
      if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
    }
  }

  private async fetchWithRedirects(urlStr: string, depth: number): Promise<Buffer> {
    if (depth > 5) throw new Error('Too many redirects');
    const res = await fetch(urlStr, { redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error('Redirect without Location header');
      const nextUrl = new URL(location, urlStr).toString();
      // Mirror DownloadService.java:177-186 (block HTTPS -> HTTP downgrade)
      if (urlStr.startsWith('https://') && nextUrl.startsWith('http://')) {
        throw new Error('Blocked HTTPS to HTTP redirect');
      }
      return this.fetchWithRedirects(nextUrl, depth + 1);
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading ${urlStr}`);
    }
    const ab = await res.arrayBuffer();
    return Buffer.from(ab);
  }

  async set(options: { id: string }): Promise<void> {
    if (this.forceSetFailureOnce) {
      this.forceSetFailureOnce = false;
      throw new Error('Simulated transient set() rejection');
    }
    const target = this.bundles.get(options.id);
    if (!target) throw new Error(`Bundle not found: ${options.id}`);
    this.nextBundleId = options.id;
    await this.reload();
  }

  async next(options: { id: string }): Promise<void> {
    const target = this.bundles.get(options.id);
    if (!target) throw new Error(`Bundle not found: ${options.id}`);
    this.nextBundleId = options.id;
  }

  async reload(): Promise<void> {
    this.reloadCount++;
    const previousId = this.activeBundleId;
    const previousPath = this.activeServerBasePath;

    if (this.nextBundleId && this.bundles.has(this.nextBundleId)) {
      const candidate = this.bundles.get(this.nextBundleId)!;
      this.activeBundleId = candidate.info.id;
      this.activeServerBasePath = candidate.dir;
      this.nextBundleId = null;

      // Mirror CapacitorUpdaterPlugin.java:_reload() + checkAppReady() rollback timer!
      if (this.simulateMissingNotifyAppReadyOnNextReload) {
        this.simulateMissingNotifyAppReadyOnNextReload = false;
        candidate.info.status = 'error';
        this.failedBundle = { ...candidate.info };
        // Roll back to previous healthy bundle!
        this.activeBundleId = previousId;
        this.activeServerBasePath = previousPath;
        return;
      }

      // Healthy new bundle calls notifyAppReady() immediately in main.tsx
      await this.notifyAppReady();
    }
  }

  async notifyAppReady(): Promise<void> {
    const active = this.bundles.get(this.activeBundleId);
    if (active) {
      active.info.status = 'success';
    }
  }

  /** Helper to create a pre-existing downloaded PENDING bundle for Scenario 6 */
  seedPendingBundle(version: string, checksum: string): string {
    const id = crypto.randomBytes(5).toString('hex');
    const dir = path.join(this.bundlesDir, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), `<html><body>${version}</body></html>`);
    this.bundles.set(id, {
      info: { id, version, status: 'pending', checksum },
      dir,
    });
    return id;
  }
}

/** Creates a genuine valid OTA zip bundle containing index.html & assets, returning bytes + SHA-256 */
function buildSyntheticOtaZip(
  workDir: string,
  version: string,
): { zipBytes: Buffer; sha256: string } {
  const srcDir = path.join(workDir, `src-${version}`);
  fs.mkdirSync(path.join(srcDir, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(srcDir, 'models'), { recursive: true });
  fs.writeFileSync(
    path.join(srcDir, 'index.html'),
    `<!doctype html><html><head><title>Accent 3D ${version}</title></head><body><div id="root" data-version="${version}"></div></body></html>`,
  );
  fs.writeFileSync(
    path.join(srcDir, 'assets', 'index.js'),
    `console.log("Accent 3D OTA ${version}");`,
  );
  fs.writeFileSync(path.join(srcDir, 'models', 'smartstream-engine.glb'), 'glTF-stub');
  const zipPath = path.join(workDir, `bundle-${version}.zip`);
  // Use python3/zip if available, otherwise Node zlib/zip helper? Check zip/python3!
  execFileSync('python3', [
    '-c',
    `
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src):
        for f in files:
            full = os.path.join(root, f)
            rel = os.path.relpath(full, src)
            zf.write(full, rel)
`,
    srcDir,
    zipPath,
  ]);
  const zipBytes = fs.readFileSync(zipPath);
  const sha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');
  return { zipBytes, sha256 };
}

/**
 * Local GitHub Releases + Azure Blob Redirect Simulator HTTP server.
 * Faithfully replicates:
 * - 302 redirect from github.com -> release-assets.githubusercontent.com
 * - application/octet-stream content-type on update-manifest.json & web-bundle.zip
 * - GitHub Releases API JSON with `asset.digest: "sha256:..."`
 * - Rate-limit 403 simulation & corrupt-zip simulation
 */
interface MockGithubState {
  version: string;
  zipBytes: Buffer;
  manifestChecksum: string | null;
  apiDigest: string | null;
  apiStatus: number;
  manifestStatus: number;
  corruptZipStream: boolean;
  manifestHitCount: number;
  apiHitCount: number;
  zipHitCount: number;
}

async function startMockGithubServer(state: MockGithubState) {
  let baseUrl = '';
  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://127.0.0.1');

    // Direct manifest hop 1 -> 302 redirect to Azure-like blob URL (just like github.com)
    if (u.pathname.endsWith('/releases/download/latest-apk/update-manifest.json')) {
      state.manifestHitCount++;
      if (state.manifestStatus !== 200) {
        res.writeHead(state.manifestStatus, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      res.writeHead(302, {
        Location: `${baseUrl}/azure-blob/update-manifest.json?sig=ok`,
        'Cache-Control': 'no-cache',
      });
      res.end();
      return;
    }

    // Direct manifest hop 2 -> returns application/octet-stream JSON (just like GitHub Releases!)
    if (u.pathname === '/azure-blob/update-manifest.json') {
      const payload: Record<string, unknown> = {
        version: state.version,
        versionCode: 207,
        bundleUrl: 'https://github.com/AbdullahAbdulkarem/Car-maintenance-app/releases/download/latest-apk/web-bundle.zip',
        apkUrl: 'https://github.com/AbdullahAbdulkarem/Car-maintenance-app/releases/download/latest-apk/Hyundai-Accent-3D-Studio.apk',
        builtAt: '2026-12-10T12:00:00Z',
      };
      if (state.manifestChecksum !== null) {
        payload.checksum = state.manifestChecksum;
      }
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
      });
      res.end(JSON.stringify(payload));
      return;
    }

    // Bundle zip hop 1 -> 302 redirect (preserving query param validation)
    if (u.pathname.endsWith('/releases/download/latest-apk/web-bundle.zip')) {
      state.zipHitCount++;
      res.writeHead(302, {
        Location: `${baseUrl}/azure-blob/web-bundle.zip?sig=ok`,
      });
      res.end();
      return;
    }

    // Bundle zip hop 2 -> binary zip bytes
    if (u.pathname === '/azure-blob/web-bundle.zip') {
      const outBytes = state.corruptZipStream
        ? Buffer.from('corrupted-not-matching-sha256-zip')
        : state.zipBytes;
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(outBytes.length),
      });
      res.end(outBytes);
      return;
    }

    // GitHub Releases API fallback
    if (u.pathname.includes('/repos/') && u.pathname.includes('/releases/')) {
      state.apiHitCount++;
      if (state.apiStatus !== 200) {
        res.writeHead(state.apiStatus, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Rate limit or error' }));
        return;
      }
      const bundleAsset: Record<string, unknown> = {
        name: 'web-bundle.zip',
        browser_download_url:
          'https://github.com/AbdullahAbdulkarem/Car-maintenance-app/releases/download/latest-apk/web-bundle.zip',
      };
      if (state.apiDigest) {
        bundleAsset.digest = state.apiDigest;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          tag_name: 'latest-apk',
          name: `Hyundai Accent 3D Studio (${state.version})`,
          published_at: '2026-12-10T12:00:00Z',
          html_url: 'https://github.com/AbdullahAbdulkarem/Car-maintenance-app/releases/tag/latest-apk',
          assets: [
            {
              name: 'Hyundai-Accent-3D-Studio.apk',
              browser_download_url:
                'https://github.com/AbdullahAbdulkarem/Car-maintenance-app/releases/download/latest-apk/Hyundai-Accent-3D-Studio.apk',
            },
            bundleAsset,
          ],
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end('Unknown path');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind mock server');
  baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Mirrors CapacitorHttp.get() text/JSON parsing over our local mock server */
function makeCapacitorHttpAdapter(
  baseUrl: string,
  updater: AndroidCapacitorUpdaterEmulator,
  envBuildId: string,
  onlineRef: { online: boolean },
): OtaRuntimeAdapter {
  const rewriteToMock = (urlStr: string) => {
    const parsed = new URL(urlStr);
    return `${baseUrl}${parsed.pathname}${parsed.search}`;
  };
  return {
    isNativeApk: true,
    envBuildId,
    defaultGithubRepo: 'AbdullahAbdulkarem/Car-maintenance-app',
    defaultStudioOtaOrigin: 'https://ais-dev-example.europe-west2.run.app',
    isOnline: () => onlineRef.online,
    now: () => Date.now(),
    httpGetJson: async (url: string, headers?: Record<string, string>): Promise<HttpJsonResponse> => {
      const target = rewriteToMock(url);
      const res = await fetch(target, { headers, redirect: 'follow' });
      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      let data: unknown = rawText;
      const trimmed = rawText.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          data = JSON.parse(trimmed);
        } catch {
          data = rawText;
        }
      }
      return {
        status: res.status,
        url: res.url || url,
        contentType,
        data,
      };
    },
    updater,
  };
}

test('Android OTA E2E Simulation: full suite across 11 failure modes + live GitHub release', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'accent3d-ota-sim-'));
  const b217 = buildSyntheticOtaZip(tmpRoot, '2.1.17-aaa1111');
  const b218 = buildSyntheticOtaZip(tmpRoot, '2.1.18-bbb2222');

  const serverState: MockGithubState = {
    version: '2.1.17-aaa1111',
    zipBytes: b217.zipBytes,
    manifestChecksum: b217.sha256,
    apiDigest: `sha256:${b217.sha256}`,
    apiStatus: 200,
    manifestStatus: 200,
    corruptZipStream: false,
    manifestHitCount: 0,
    apiHitCount: 0,
    zipHitCount: 0,
  };

  const mock = await startMockGithubServer(serverState);
  const rewriteUrl = (urlStr: string) => {
    const parsed = new URL(urlStr);
    return `${mock.baseUrl}${parsed.pathname}${parsed.search}`;
  };

  t.after(async () => {
    await mock.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  await t.test('1. Cold launch v2.1.16 -> direct manifest 302 + octet-stream -> auto-updates to v2.1.17 with ZERO API calls & ZERO reload loop', async () => {
    const docs = path.join(tmpRoot, 'sim1');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const onlineRef = { online: true };
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', onlineRef);

    serverState.apiHitCount = 0;
    serverState.manifestHitCount = 0;

    const first = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });

    assert.equal(first.appliedImmediately, true);
    assert.equal(first.errorMessage, null);
    assert.equal(serverState.manifestHitCount, 1);
    assert.equal(serverState.apiHitCount, 0, 'Direct manifest should bypass GitHub API rate limit completely');
    assert.equal(emu.reloadCount, 1);
    assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');
    assert.equal((await emu.current()).bundle.status, 'success');
    assert.ok(fs.readFileSync(path.join(emu.activeServerBasePath, 'index.html'), 'utf8').includes('2.1.17-aaa1111'));

    // Second launch after reload must see up-to-date and NEVER loop!
    const second = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763', // Even if baked ENV_BUILD_ID is still 2.1.16!
      autoApply: true,
    });
    assert.equal(second.status, 'up-to-date');
    assert.equal(second.effectiveVersion, '2.1.17-aaa1111');
    assert.equal(second.appliedImmediately, false);
    assert.equal(emu.reloadCount, 1);
  });

  await t.test('2. Legacy manifest missing checksum -> falls through to GitHub API asset.digest ("sha256:...") -> succeeds!', async () => {
    const docs = path.join(tmpRoot, 'sim2');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    serverState.manifestChecksum = null;
    serverState.apiHitCount = 0;
    try {
      const outcome = await runOtaUpdateCheck(adapter, {
        sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
        currentVersionFallback: '2.1.16-4e49763',
        autoApply: true,
      });
      assert.equal(outcome.appliedImmediately, true);
      assert.equal(outcome.errorMessage, null);
      assert.equal(serverState.apiHitCount, 1);
      assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');
    } finally {
      serverState.manifestChecksum = b217.sha256;
    }
  });

  await t.test('3. GitHub API returns 403 rate-limited -> direct update-manifest.json still auto-updates cleanly!', async () => {
    const docs = path.join(tmpRoot, 'sim3');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    serverState.apiStatus = 403;
    try {
      const outcome = await runOtaUpdateCheck(adapter, {
        sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
        currentVersionFallback: '2.1.16-4e49763',
        autoApply: true,
      });
      assert.equal(outcome.appliedImmediately, true);
      assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');
    } finally {
      serverState.apiStatus = 200;
    }
  });

  await t.test('4. Stale AI Studio preview URL saved in localStorage auto-migrates to public GitHub repo', () => {
    assert.equal(
      normalizeStoredUpdateSource('https://ais-dev-z7cu7jxcdh3gkvu3rme6e2-745315412563.europe-west2.run.app'),
      '',
    );
    assert.equal(
      normalizeStoredUpdateSource('https://ais-pre-z7cu7jxcdh3gkvu3rme6e2-745315412563.europe-west2.run.app'),
      '',
    );
    assert.equal(
      normalizeStoredUpdateSource('AbdullahAbdulkarem/Car-maintenance-app'),
      'AbdullahAbdulkarem/Car-maintenance-app',
    );
  });

  await t.test('5. Multi-hop consecutive OTA upgrades: 2.1.16 -> 2.1.17 -> 2.1.18', async () => {
    const docs = path.join(tmpRoot, 'sim5');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    // Hop 1: 2.1.16 -> 2.1.17
    const r1 = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });
    assert.equal(r1.appliedImmediately, true);
    assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');

    // Release 2.1.18 publishes
    serverState.version = '2.1.18-bbb2222';
    serverState.zipBytes = b218.zipBytes;
    serverState.manifestChecksum = b218.sha256;
    serverState.apiDigest = `sha256:${b218.sha256}`;

    try {
      // Hop 2: 2.1.17 -> 2.1.18
      const r2 = await runOtaUpdateCheck(adapter, {
        sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
        currentVersionFallback: '2.1.16-4e49763',
        autoApply: true,
      });
      assert.equal(r2.appliedImmediately, true);
      assert.equal((await emu.current()).bundle.version, '2.1.18-bbb2222');
      assert.ok(fs.readFileSync(path.join(emu.activeServerBasePath, 'index.html'), 'utf8').includes('2.1.18-bbb2222'));
    } finally {
      serverState.version = '2.1.17-aaa1111';
      serverState.zipBytes = b217.zipBytes;
      serverState.manifestChecksum = b217.sha256;
      serverState.apiDigest = `sha256:${b217.sha256}`;
    }
  });

  await t.test('6. Reuses already-downloaded PENDING bundle without redundant re-download', async () => {
    const docs = path.join(tmpRoot, 'sim6');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    const preSeededId = emu.seedPendingBundle('2.1.17-aaa1111', b217.sha256);
    const outcome = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });
    assert.equal(outcome.appliedImmediately, true);
    assert.equal(outcome.reusedExistingBundle, true);
    assert.equal(outcome.pendingBundleId, preSeededId);
    assert.equal(emu.downloadCount, 0, 'Should NOT re-download an already-verified PENDING bundle');
    assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');
  });

  await t.test('7. If set() rejects transiently, falls back cleanly to next() + reload()', async () => {
    const docs = path.join(tmpRoot, 'sim7');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    emu.forceSetFailureOnce = true;
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    const outcome = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });
    assert.equal(outcome.appliedImmediately, true);
    assert.equal(emu.reloadCount, 1);
    assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');
  });

  await t.test('8. Corrupt download / SHA-256 mismatch is rejected safely without clobbering running app', async () => {
    const docs = path.join(tmpRoot, 'sim8');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    serverState.corruptZipStream = true;
    try {
      const outcome = await runOtaUpdateCheck(adapter, {
        sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
        currentVersionFallback: '2.1.16-4e49763',
        autoApply: true,
      });
      assert.equal(outcome.appliedImmediately, false);
      assert.match(outcome.errorMessage || '', /Checksum failed/i);
      assert.equal((await emu.current()).bundle.id, 'builtin');
    } finally {
      serverState.corruptZipStream = false;
    }
  });

  await t.test('9. Broken bundle failing to call notifyAppReady() automatically rolls back to previous healthy bundle', async () => {
    const docs = path.join(tmpRoot, 'sim9');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    emu.simulateMissingNotifyAppReadyOnNextReload = true;
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', { online: true });

    await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });
    assert.equal((await emu.current()).bundle.id, 'builtin', 'Must roll back to builtin');
    const failed = await emu.getFailedUpdate();
    assert.equal(failed.bundle?.version, '2.1.17-aaa1111');
  });

  await t.test('10. Offline boot -> goes online -> triggers clean auto-update with zero errors', async () => {
    const docs = path.join(tmpRoot, 'sim10');
    const emu = new AndroidCapacitorUpdaterEmulator({ documentsDir: docs, urlRewriter: rewriteUrl });
    const onlineRef = { online: false };
    const adapter = makeCapacitorHttpAdapter(mock.baseUrl, emu, '2.1.16-4e49763', onlineRef);

    const offlineResult = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });
    assert.equal(offlineResult.status, 'idle');
    assert.equal(offlineResult.transientNetworkError, true);
    assert.equal(emu.downloadCount, 0);

    // Network comes back online
    onlineRef.online = true;
    const onlineResult = await runOtaUpdateCheck(adapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '2.1.16-4e49763',
      autoApply: true,
    });
    assert.equal(onlineResult.appliedImmediately, true);
    assert.equal((await emu.current()).bundle.version, '2.1.17-aaa1111');
  });

  await t.test('11. LIVE GITHUB RELEASE E2E: real AbdullahAbdulkarem/Car-maintenance-app OTA download + SHA-256 + unzip + boot verification', async () => {
    const docs = path.join(tmpRoot, 'sim11-live');
    const emu = new AndroidCapacitorUpdaterEmulator({
      documentsDir: docs,
      httpsOnly: true,
      allowLocalhostHttp: false, // STRICT real-world HTTPS-only enforcement!
    });

    const liveAdapter: OtaRuntimeAdapter = {
      isNativeApk: true,
      envBuildId: '1.0.0-old-apk', // Simulates an older installed APK upgrading to live latest-apk!
      defaultGithubRepo: 'AbdullahAbdulkarem/Car-maintenance-app',
      defaultStudioOtaOrigin: 'https://ais-dev-example.europe-west2.run.app',
      isOnline: () => true,
      now: () => Date.now(),
      httpGetJson: async (url, headers) => {
        const res = await fetch(url, { headers, redirect: 'follow' });
        const contentType = res.headers.get('content-type') || '';
        const text = await res.text();
        let data: unknown = text;
        if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
          data = JSON.parse(text);
        }
        return { status: res.status, url: res.url || url, contentType, data };
      },
      updater: emu,
    };

    const liveOutcome = await runOtaUpdateCheck(liveAdapter, {
      sourceRaw: 'AbdullahAbdulkarem/Car-maintenance-app',
      currentVersionFallback: '1.0.0-old-apk',
      autoApply: true,
    });

    assert.equal(liveOutcome.errorMessage, null, `Unexpected live error: ${liveOutcome.errorMessage}`);
    assert.equal(liveOutcome.appliedImmediately, true, 'Live GitHub release must auto-download & apply');
    assert.ok(liveOutcome.remoteRelease?.bundleChecksum?.match(/^[a-f0-9]{64}$/));
    const current = await emu.current();
    assert.equal(current.bundle.status, 'success');
    assert.equal(current.bundle.version, liveOutcome.remoteRelease?.version);
    assert.ok(fs.existsSync(path.join(emu.activeServerBasePath, 'index.html')));
    assert.ok(fs.existsSync(path.join(emu.activeServerBasePath, 'models', 'smartstream-engine.glb')));
  });
});
