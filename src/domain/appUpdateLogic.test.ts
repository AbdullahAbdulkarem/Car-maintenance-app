import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReleaseDownloadUrls,
  extractSha256Hex,
  extractVersionFromReleaseTitle,
  isNewerBuildVersion,
  normalizeGithubRepo,
  parseGithubReleaseManifest,
  parseUpdateSource,
} from './appUpdateLogic';

test('normalizeGithubRepo parses slugs and full GitHub URLs cleanly', () => {
  assert.equal(normalizeGithubRepo('blaze/accent-3d'), 'blaze/accent-3d');
  assert.equal(
    normalizeGithubRepo('https://github.com/blaze/accent-3d.git'),
    'blaze/accent-3d',
  );
  assert.equal(
    normalizeGithubRepo('  https://www.github.com/blaze/accent-3d/releases  '),
    'blaze/accent-3d',
  );
  assert.equal(normalizeGithubRepo('not-a-repo'), null);
  assert.equal(normalizeGithubRepo(''), null);
});

test('isNewerBuildVersion compares monotonic run numbers and commit SHAs', () => {
  assert.equal(isNewerBuildVersion('local-dev', '1.0.1-abc1234'), true);
  assert.equal(isNewerBuildVersion('1.0.4-abc1234', '1.0.4-abc1234'), false);
  assert.equal(isNewerBuildVersion('1.0.4-abc1234', '1.0.5-def5678'), true);
  assert.equal(isNewerBuildVersion('1.0.4-ota-public', '2.0.1-abc1234'), true);
  assert.equal(isNewerBuildVersion('2.0.1-abc1234', '1.0.9-def5678'), false);
  assert.equal(isNewerBuildVersion('1.0.6-abc1234', '1.0.5-def5678'), false);
  assert.equal(isNewerBuildVersion('1.0.6-abc1234', '1.0.6-def5678'), true);
  assert.equal(isNewerBuildVersion('1.0.6-abc1234', ''), false);
});

test('extractVersionFromReleaseTitle reads parenthesized build IDs', () => {
  assert.equal(
    extractVersionFromReleaseTitle('Hyundai Accent 3D Studio (1.0.12-9f8e7d6)', 'latest-apk'),
    '1.0.12-9f8e7d6',
  );
  assert.equal(
    extractVersionFromReleaseTitle('Release 1.0.9', 'latest-apk'),
    '1.0.9',
  );
});

test('parseGithubReleaseManifest extracts web-bundle.zip and apk asset URLs', () => {
  const parsed = parseGithubReleaseManifest(
    {
      name: 'Hyundai Accent 3D Studio (1.0.8-a1b2c3d)',
      tag_name: 'latest-apk',
      html_url: 'https://github.com/blaze/accent-3d/releases/tag/latest-apk',
      updated_at: '2026-11-29T22:00:00Z',
      assets: [
        {
          name: 'Hyundai-Accent-3D-Studio.apk',
          browser_download_url:
            'https://github.com/blaze/accent-3d/releases/download/latest-apk/Hyundai-Accent-3D-Studio.apk',
        },
        {
          name: 'web-bundle.zip',
          browser_download_url:
            'https://github.com/blaze/accent-3d/releases/download/latest-apk/web-bundle.zip',
          digest:
            'sha256:86dd1b8345a20e0c1c3d8611cf773b3ea4fc25424780cc7612953cf1ae5b2d0d',
        },
      ],
    },
    'blaze/accent-3d',
  );

  assert.ok(parsed);
  assert.equal(parsed.version, '1.0.8-a1b2c3d');
  assert.equal(
    parsed.bundleZipUrl,
    'https://github.com/blaze/accent-3d/releases/download/latest-apk/web-bundle.zip',
  );
  assert.equal(
    parsed.bundleChecksum,
    '86dd1b8345a20e0c1c3d8611cf773b3ea4fc25424780cc7612953cf1ae5b2d0d',
  );
  assert.equal(
    parsed.apkUrl,
    'https://github.com/blaze/accent-3d/releases/download/latest-apk/Hyundai-Accent-3D-Studio.apk',
  );
  assert.equal(extractSha256Hex('not-a-hash'), null);
  assert.equal(
    extractSha256Hex('SHA256:86DD1B8345A20E0C1C3D8611CF773B3EA4FC25424780CC7612953CF1AE5B2D0D'),
    '86dd1b8345a20e0c1c3d8611cf773b3ea4fc25424780cc7612953cf1ae5b2d0d',
  );
});

test('buildReleaseDownloadUrls returns expected GitHub release endpoints', () => {
  const urls = buildReleaseDownloadUrls('https://github.com/blaze/accent-3d');
  assert.ok(urls);
  assert.equal(
    urls.apiUrl,
    'https://api.github.com/repos/blaze/accent-3d/releases/tags/latest-apk',
  );
  assert.equal(
    urls.apkDownloadUrl,
    'https://github.com/blaze/accent-3d/releases/download/latest-apk/Hyundai-Accent-3D-Studio.apk',
  );
  assert.equal(buildReleaseDownloadUrls('invalid'), null);
});

test('parseUpdateSource recognizes public HTTPS OTA servers and GitHub slugs', () => {
  assert.deepEqual(
    parseUpdateSource('https://my-accent-app.run.app/api/ota-manifest'),
    { kind: 'server', origin: 'https://my-accent-app.run.app' },
  );
  assert.deepEqual(
    parseUpdateSource('https://github.com/blaze/accent-3d'),
    { kind: 'github', repo: 'blaze/accent-3d' },
  );
  assert.deepEqual(
    parseUpdateSource('blaze/accent-3d'),
    { kind: 'github', repo: 'blaze/accent-3d' },
  );
  assert.equal(parseUpdateSource('not-valid'), null);
});
