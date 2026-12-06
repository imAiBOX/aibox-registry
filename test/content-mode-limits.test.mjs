// Content-mode conversion + size ceilings.
//
// Two independent scales live in scripts/lib and must stay honest together:
//   * content-mode gzip input (source archives, hashMode: "content")
//       - INSTALLER_MAX_GZIP_BYTES  = what a released client can verify (64 MiB since aibox-app v0.1.36)
//       - MAX_GZIP_BYTES            = what CI will stream to measure (64 MiB)
//   * non-archive assets (release assets / vendor CDN / npm tarballs)
//       - MAX_ASSET_BYTES           = 1.5 GiB; above it auto-bump opens no PR
//
// The registry-side rules under test: converting a tag archive to content mode
// must move the content-addressed cache name in the install script, a content
// archive above the installer ceiling is refused instead of published, and an
// over-ceiling release asset becomes a sized "Manual PR needed" deferral.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  measureArchivePackage, measureAll, planBump, applyBump,
  MAX_GZIP_BYTES, MAX_ASSET_BYTES, INSTALLER_MAX_GZIP_BYTES, ARCHIVE_MAX_BYTES,
} from '../scripts/auto-bump.mjs';
import {
  INSTALLER_MAX_GZIP_BYTES as INSTALLER_ALIAS,
  DEFAULT_CONTENT_MEASURE_MAX_BYTES, resolveContentMeasureMaxBytes, contentSizeProblem,
} from '../scripts/lib/package-digest.mjs';
import {
  DEFAULT_MAX_ASSET_BYTES, resolveMaxAssetBytes, assetSizeProblem, humanBytes,
} from '../scripts/lib/asset-limits.mjs';
import { gzipContentDigest } from '../scripts/lib/package-digest.mjs';
import { expectedCacheName, badScriptRefs } from '../scripts/lib/cache-name.mjs';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- fixtures

function tarEntry(name, content) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write('0000644\0', 100);
  header.write('0000000\0', 108);
  header.write('0000000\0', 116);
  header.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124);
  header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136);
  header.write('        ', 148);
  header.write('0', 156);
  header.write('ustar\0' + '00', 257);
  let sum = 0;
  for (const b of header) sum += b;
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  const pad = Buffer.alloc((512 - (content.length % 512)) % 512);
  return Buffer.concat([header, content, pad]);
}

const TAR = Buffer.concat([
  tarEntry('Fooocus-2.5.6/fooocus_version.py', Buffer.from("version = '2.5.6'\n")),
  Buffer.alloc(1024),
]);
const GZ = gzipSync(TAR, { level: 6 });
const CONTENT = sha(TAR);

function ghDrift(over = {}) {
  return {
    kind: 'version', driftClass: 'A', source: 'github', repo: 'acme/demo',
    currentTag: 'v1.0.0', latestTag: 'v1.0.1', publishedAt: '2026-12-06T00:00:00Z', ...over,
  };
}

/**
 * A tag-addressed archive package — `mode` decides whether it is still in the
 * legacy byte mode (what fooocus/sdwebui/comfyui-mac shipped) or already
 * converted to content mode (what this change makes them).
 */
function tagArchiveApp({ id = 'fooocus', mode = 'content', failId = null } = {}) {
  const url = 'https://github.com/lllyasviel/Fooocus/archive/refs/tags/v2.5.5.tar.gz';
  const oldSha = 'a'.repeat(64);
  const cacheRef = mode === 'content' ? 'a'.repeat(64) : oldSha;
  return {
    id, name: 'Fooocus', version: '2.5.5', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'lllyasviel/Fooocus', tag: 'v2.5.5' }] },
    packages: [{
      id: `${id}-src`, kind: 'app', version: '2.5.5', sha256: oldSha, sizeBytes: 10302076,
      hashSource: 'old',
      ...(mode === 'content' ? { hashMode: 'content', contentSha256: 'a'.repeat(64) } : {}),
      channels: [
        { type: 'direct', url },
        { type: 'proxy', url: `https://gh-proxy.com/${url}` },
      ],
      install: {
        type: 'script',
        args: ['sh', '-c',
          `tar -xzf "$HOME/.aibox/cache/downloads/${cacheRef}.gz" -C "$HOME/Fooocus" --strip-components=1`],
      },
    }].filter((p) => p.id !== failId),
  };
}

const drift = () => ghDrift({ app: 'fooocus', repo: 'lllyasviel/Fooocus', currentTag: 'v2.5.5', latestTag: 'v2.5.6' });

// ---------------------------------------------------------------- limits: content mode

test('content-mode caps: installer ceiling is pinned to aibox-net, measurement cap is configurable', () => {
  // Parity pin: aibox-app/crates/aibox-net/src/digest.rs :: MAX_GZIP_BYTES.
  // If the installer raises it, this assertion must be updated in the same
  // change — publishing a content package above it breaks installs.
  assert.equal(INSTALLER_MAX_GZIP_BYTES, 64 * 1024 * 1024);
  assert.equal(INSTALLER_ALIAS, INSTALLER_MAX_GZIP_BYTES); // one constant, two names
  assert.equal(DEFAULT_CONTENT_MEASURE_MAX_BYTES, 128 * 1024 * 1024);
  // measurement cap strictly above the installer cap, so an oversized archive
  // can still be *diagnosed* instead of failing with a raw download error
  assert.ok(DEFAULT_CONTENT_MEASURE_MAX_BYTES > INSTALLER_MAX_GZIP_BYTES);
  assert.equal(resolveContentMeasureMaxBytes('1048576'), 1024 * 1024);
  assert.equal(resolveContentMeasureMaxBytes('nope'), DEFAULT_CONTENT_MEASURE_MAX_BYTES);
  assert.equal(resolveContentMeasureMaxBytes('-5'), DEFAULT_CONTENT_MEASURE_MAX_BYTES);
  assert.equal(resolveContentMeasureMaxBytes(undefined), DEFAULT_CONTENT_MEASURE_MAX_BYTES);
});

test('contentSizeProblem: exact boundary passes, one byte over is refused with the installer limit named', () => {
  assert.equal(contentSizeProblem(INSTALLER_MAX_GZIP_BYTES), null, 'exactly at the ceiling is installable');
  assert.equal(contentSizeProblem(13 * 1024 * 1024), null);
  const msg = contentSizeProblem(INSTALLER_MAX_GZIP_BYTES + 1);
  assert.match(msg, /64 MiB installer content-digest limit/);
  assert.match(msg, /Manual PR needed/);
  assert.match(msg, /aibox-net::digest::MAX_GZIP_BYTES/);
});

test('measureArchivePackage refuses a content archive the installer could not verify', async () => {
  const app = tagArchiveApp();
  const plan = planBump(app, [drift()]);
  // 32 MiB + 1 of zeros: never reaches the gzip parser, the ceiling trips first
  const oversize = Buffer.alloc(INSTALLER_MAX_GZIP_BYTES + 1, 0);
  await assert.rejects(
    measureArchivePackage(app, plan, 'fooocus-src', {
      resolveCommit: async () => 'b'.repeat(40),
      download: async () => oversize,
    }),
    /installer content-digest limit[\s\S]*Manual PR needed/);
});

test('measureArchivePackage measure ceiling is the configurable one, not the installer one', async () => {
  const app = tagArchiveApp();
  const plan = planBump(app, [drift()]);
  assert.equal(MAX_GZIP_BYTES, INSTALLER_MAX_GZIP_BYTES * 2, 'default: 128 MiB = 2 × 64 MiB');
  await assert.rejects(
    measureArchivePackage(app, plan, 'fooocus-src', {
      resolveCommit: async () => 'b'.repeat(40),
      download: async () => Buffer.alloc(MAX_GZIP_BYTES + 1, 0),
    }),
    /gzip content-digest measurement limit/);
});

// ---------------------------------------------------------------- conversion path

test('converted tag archive: bump keeps contentSha256, cache name and channels in lockstep', async () => {
  const app = tagArchiveApp({ mode: 'content' });
  const original = structuredClone(app);
  const plan = planBump(app, [drift()]);
  const ev = await measureArchivePackage(app, plan, 'fooocus-src', {
    resolveCommit: async () => 'b'.repeat(40),
    download: async (url) => {
      assert.equal(url, 'https://github.com/lllyasviel/Fooocus/archive/refs/tags/v2.5.6.tar.gz');
      return GZ;
    },
  });
  assert.equal(ev.contentSha256, CONTENT);
  assert.equal(ev.sizeBytes, GZ.length);
  assert.deepEqual(ev.urlPairs, [], 'tag-addressed archives move by token replacement only');
  const out = applyBump(app, plan, { 'fooocus-src': ev }, '2026-12-06T00:00:00Z');
  assert.deepEqual(app, original, 'applyBump stays pure');
  const pkg = out.packages[0];
  assert.equal(pkg.hashMode, 'content', 'conversion survives the bump');
  assert.equal(pkg.contentSha256, CONTENT, 'content digest refreshed');
  assert.equal(pkg.sha256, sha(GZ), 'byte sha recorded as advisory metadata');
  assert.equal(pkg.version, '2.5.6');
  assert.equal(expectedCacheName(pkg), `${CONTENT}.gz`);
  assert.ok(pkg.install.args.join(' ').includes(`cache/downloads/${CONTENT}.gz`), 'script follows the content digest');
  assert.ok(!pkg.install.args.join(' ').includes('a'.repeat(64)), 'no stale digest literal');
  assert.ok(pkg.channels.every((c) => c.url.includes('v2.5.6')), 'every channel moved to the new tag');
  assert.deepEqual(badScriptRefs(pkg), []);
});

test('byte-mode archive is NOT silently promoted to content mode by a bump', () => {
  const app = tagArchiveApp({ mode: 'bytes' });
  const plan = planBump(app, [drift()]);
  const ev = {
    sha256: sha(GZ), sizeBytes: GZ.length, url: 'u', urlPairs: [], commit: 'b'.repeat(40),
    method: 'm', hashSource: 'h', old: { sha256: 'a'.repeat(64), sizeBytes: 10302076 },
  };
  const out = applyBump(app, plan, { 'fooocus-src': ev }, '2026-12-06T00:00:00Z');
  assert.equal(out.packages[0].hashMode, undefined);
  assert.equal(out.packages[0].contentSha256, undefined, 'schema: never add contentSha256 here');
  assert.deepEqual(badScriptRefs(out.packages[0]), []);
});

// ---------------------------------------------------------------- registry invariant

test('every archive package is content mode, except the documented installer-blocked one', () => {
  // Audited 2026-12-06. Archive bytes are re-gzipped by GitHub at will, so a
  // byte sha256 over them generates false "content mismatch" (B-class) issues.
  // Everything that CAN be content mode is; the exception is blocked by the
  // installer's 32 MiB gzip ceiling (sillytavern is a 38 MiB archive), which is
  // an aibox-app change, not a registry one. Delete an entry here only after
  // the package is converted (and aibox-net::digest::MAX_GZIP_BYTES raised).
  const blocked = new Map([
    ['sillytavern-mac', '38.1 MiB archive > 32 MiB installer content-digest ceiling'],
    ['sillytavern-win', '38.1 MiB archive > 32 MiB installer content-digest ceiling'],
  ]);
  const appsDir = path.join(root, 'apps');
  const offenders = [];
  for (const dir of fs.readdirSync(appsDir)) {
    const file = path.join(appsDir, dir, 'app.json');
    if (!fs.existsSync(file)) continue;
    const app = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const pkg of app.packages || []) {
      const archive = (pkg.channels || []).some((c) => String(c.url).includes('/archive/'));
      if (!archive) continue;
      if (pkg.hashMode === 'content') {
        assert.match(pkg.contentSha256 || '', /^[a-f0-9]{64}$/, `${pkg.id}: content mode needs contentSha256`);
        continue;
      }
      if (blocked.has(pkg.id)) continue;
      offenders.push(`${app.id}/${pkg.id}`);
    }
  }
  assert.deepEqual(offenders, [],
    `archive packages must use hashMode "content" (see ${[...blocked.keys()].join(', ')} for the exception): ` +
    offenders.join(', '));
});

// ---------------------------------------------------------------- asset ceiling

test('asset ceiling: 1.5 GiB default, env-overridable, exact boundary passes', () => {
  assert.equal(DEFAULT_MAX_ASSET_BYTES, 1536 * 1024 * 1024);
  assert.equal(MAX_ASSET_BYTES, DEFAULT_MAX_ASSET_BYTES);
  assert.equal(resolveMaxAssetBytes('2048'), 2048);
  assert.equal(resolveMaxAssetBytes(''), DEFAULT_MAX_ASSET_BYTES);
  assert.equal(assetSizeProblem('comfyui-win', MAX_ASSET_BYTES), null, '1.5 GiB exactly still auto-bumps');
  const msg = assetSizeProblem('comfyui-win', 2107960067);
  assert.match(msg, /^comfyui-win: asset is 2107960067 bytes \(1\.96 GiB\)/);
  assert.match(msg, /above the 1\.50 GiB auto-bump ceiling/);
  assert.match(msg, /Manual PR needed/);
  assert.equal(humanBytes(2107960067), '1.96 GiB');
  assert.equal(humanBytes(812), '812 B');
});

test('over-ceiling package is deferred with the size in the reason (issue semantics)', async () => {
  // Two packages of one source: the archive is measurable, the 2 GB release
  // asset is not. #279 isolation applies: the archive still ships, the huge
  // asset keeps its version and the reason carries size + "Manual PR needed".
  const archiveUrl = 'https://github.com/acme/mixed/archive/refs/tags/v1.0.0.tar.gz';
  const app = {
    id: 'mixed', name: 'Mixed', version: '1.0.0', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'acme/mixed', tag: 'v1.0.0' }] },
    packages: [
      { id: 'mixed-win', kind: 'app', version: '1.0.0', sha256: '9'.repeat(64), sizeBytes: 2107960067,
        channels: [{ type: 'direct', url: 'https://github.com/acme/mixed/releases/download/v1.0.0/Mixed.7z' }],
        install: { type: 'script', args: ['tar', '-xf', 'Mixed.7z'] } },
      { id: 'mixed-src', kind: 'app', version: '1.0.0', sha256: 'b'.repeat(64), sizeBytes: 20,
        hashMode: 'content', contentSha256: 'c'.repeat(64), hashSource: 'old',
        channels: [{ type: 'direct', url: archiveUrl }],
        install: { type: 'script', args: ['tar', '-xzf', `${'c'.repeat(64)}.gz`] } },
    ],
  };
  const plan = planBump(app, [ghDrift({ app: 'mixed', repo: 'acme/mixed', currentTag: 'v1.0.0', latestTag: 'v1.0.1' })]);
  const bigProblem = assetSizeProblem('mixed-win', 2107960067);
  const { evidence, failed } = await measureAll(
    app, plan,
    async () => { throw new Error(bigProblem); },
    async () => ({
      sha256: sha(GZ), sizeBytes: GZ.length, contentSha256: CONTENT, url: archiveUrl, urlPairs: [],
      commit: 'b'.repeat(40), method: 'm', hashSource: 'h',
      old: { sha256: 'b'.repeat(64), sizeBytes: 20, contentSha256: 'c'.repeat(64) },
    }));
  assert.deepEqual(Object.keys(evidence), ['mixed-src'], 'the archive is still measured');
  assert.equal(failed.length, 1);
  assert.match(failed[0].reason, /\(1\.96 GiB\)[\s\S]*Manual PR needed/);
  assert.match(failed[0].reason, /2107960067 bytes/);
});

test('whole group over the ceiling → nothing measured, error carries size and Manual PR needed', async () => {
  const app = tagArchiveApp({ id: 'onlyhuge', failId: 'onlyhuge-src' });
  // no packages left → planBump refuses before measuring; use a direct measureAll
  app.packages = [{
    id: 'onlyhuge-bin', kind: 'app', version: '1.0.0', sha256: '9'.repeat(64), sizeBytes: 3 * 1024 ** 3,
    channels: [{ type: 'direct', url: 'https://vendor.example.com/OnlyHuge.iso' }],
    install: { type: 'script', args: ['x', 'OnlyHuge.iso'] },
  }];
  app.upstream = { github: [{ repo: 'acme/onlyhuge', tag: 'v1.0.0' }] };
  const plan = planBump(app, [ghDrift({ app: 'onlyhuge', repo: 'acme/onlyhuge', currentTag: 'v1.0.0', latestTag: 'v1.0.1' })]);
  await assert.rejects(
    measureAll(app, plan, async () => { throw new Error(assetSizeProblem('onlyhuge-bin', 3 * 1024 ** 3)); },
      async () => null),
    /no package of this group could be measured[\s\S]*3\.00 GiB[\s\S]*Manual PR needed/);
});

test('archive download ceiling is unchanged and below the asset ceiling', () => {
  assert.equal(ARCHIVE_MAX_BYTES, 200 * 1024 * 1024);
  assert.ok(MAX_ASSET_BYTES > ARCHIVE_MAX_BYTES);
  // sanity: the configured measurement cap still allows the 38 MiB sillytavern
  // archive to be *diagnosed* even though it cannot be published as content
  assert.ok(MAX_GZIP_BYTES >= 38 * 1024 * 1024);
  assert.equal(gzipContentDigest(GZ), CONTENT);
});
