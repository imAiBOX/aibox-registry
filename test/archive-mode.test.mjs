// Archive mode: GitHub **source archives** (hashMode: content, or an /archive/
// channel URL) bumped automatically.
//
// Why a separate flow: release assets are byte-stable and carry a GitHub API
// digest; source archives are re-gzipped by GitHub at will and may be pinned to
// a raw commit, so a version bump has to (a) resolve the new tag to a commit,
// (b) download the archive and measure BOTH digests, (c) rewrite the commit
// literal inside the URLs/install script, (d) rewrite the content-addressed
// cache name. Everything below runs offline against a fixture archive.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import {
  archiveRefOf, isArchivePackage, resolveTagCommit, measureArchivePackage,
  measureAll, planBump, applyBump, ARCHIVE_MAX_BYTES,
} from '../scripts/auto-bump.mjs';
import { gzipContentDigest, MAX_GZIP_BYTES } from '../scripts/lib/package-digest.mjs';
import { expectedCacheName, badScriptRefs } from '../scripts/lib/cache-name.mjs';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const OLD_COMMIT = '1c595789ebf42b3d7726cf1e0756b52369eb6d00';
const NEW_COMMIT = '7888059b6e4f2dc1e9a059481b23ef73871b00ca';

// ---------------------------------------------------------------- fixture
// A real single-file POSIX tar, so the fixture has the same shape as a GitHub
// source archive (`<Repo>-<ref>/…`); the digest is over the decompressed bytes,
// so what matters is that the payload is fixed and known.
function tarEntry(name, content) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write('0000644\0', 100);            // mode
  header.write('0000000\0', 108);            // uid
  header.write('0000000\0', 116);            // gid
  header.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124);
  header.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136); // mtime
  header.write('        ', 148);             // checksum placeholder
  header.write('0', 156);                    // typeflag: regular file
  header.write('ustar\0' + '00', 257);       // magic + version
  let sum = 0;
  for (const b of header) sum += b;
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  const pad = Buffer.alloc((512 - (content.length % 512)) % 512);
  return Buffer.concat([header, content, pad]);
}

const VERSION_BODY = Buffer.from('VERSION\n0.5.121\n');
const tarPayload = Buffer.concat([
  tarEntry(`AiDog-${NEW_COMMIT}/VERSION`, VERSION_BODY),
  Buffer.alloc(1024), // two zero blocks terminate the archive
]);
const gzFast = gzipSync(tarPayload, { level: 1 });
const gzBest = gzipSync(tarPayload, { level: 9 });

// ---------------------------------------------------------------- URL parsing

test('archiveRefOf parses tag-, commit- and proxy-addressed archives', () => {
  assert.deepEqual(
    archiveRefOf(`https://github.com/AiDog-im/AiDog/archive/${OLD_COMMIT}.tar.gz`),
    { repo: 'AiDog-im/AiDog', ref: OLD_COMMIT, pinned: true, ext: '.tar.gz' });
  assert.deepEqual(
    archiveRefOf('https://github.com/Comfy-Org/ComfyUI/archive/refs/tags/v0.47.0.tar.gz'),
    { repo: 'Comfy-Org/ComfyUI', ref: 'v0.47.0', pinned: false, ext: '.tar.gz' });
  assert.deepEqual(
    archiveRefOf(`https://gh-proxy.com/https://github.com/AiDog-im/AiDog/archive/${OLD_COMMIT}.tar.gz?x=1`),
    { repo: 'AiDog-im/AiDog', ref: OLD_COMMIT, pinned: true, ext: '.tar.gz' });
  assert.equal(archiveRefOf('https://github.com/block/goose/releases/download/v1.62.0/Goose.zip'), null);
  assert.equal(archiveRefOf('https://registry.npmjs.org/openclaw/-/openclaw-1.0.0.tgz'), null);
  assert.equal(archiveRefOf('https://github.com/o/r/archive/refs/heads/main.tar.gz'), null);
});

test('isArchivePackage: content mode or an /archive/ channel URL', () => {
  assert.equal(isArchivePackage({ hashMode: 'content', channels: [] }), true);
  assert.equal(isArchivePackage({ channels: [{ url: 'https://github.com/o/r/archive/refs/tags/v1.tar.gz' }] }), true);
  assert.equal(isArchivePackage({ channels: [{ url: 'https://github.com/o/r/releases/download/v1/a.zip' }] }), false);
  assert.equal(isArchivePackage(null), false);
});

// ---------------------------------------------------------------- tag → commit

test('resolveTagCommit follows lightweight tags and dereferences annotated ones', async () => {
  const calls = [];
  const responds = (map) => async (url) => {
    calls.push(url);
    const body = map[url];
    return body ? { ok: true, status: 200, json: async () => body } : { ok: false, status: 404, json: async () => ({}) };
  };
  // lightweight tag: ref → commit directly
  assert.equal(
    await resolveTagCommit('AiDog-im/AiDog', 'v0.5.121', responds({
      'https://api.github.com/repos/AiDog-im/AiDog/git/ref/tags/v0.5.121':
        { object: { sha: NEW_COMMIT, type: 'commit' } },
    })), NEW_COMMIT);
  // annotated tag: ref → tag object → commit (second deref)
  const annotated = 'f'.repeat(40);
  assert.equal(
    await resolveTagCommit('o/r', 'v1.0.0', responds({
      'https://api.github.com/repos/o/r/git/ref/tags/v1.0.0': { object: { sha: annotated, type: 'tag' } },
      [`https://api.github.com/repos/o/r/git/tags/${annotated}`]: { object: { sha: NEW_COMMIT, type: 'commit' } },
    })), NEW_COMMIT);
  // a tag pointing at a tree/blob must be refused, not silently used
  await assert.rejects(
    resolveTagCommit('o/r', 'v1.0.0', responds({
      'https://api.github.com/repos/o/r/git/ref/tags/v1.0.0': { object: { sha: 'e'.repeat(40), type: 'tree' } },
    })), /resolves to tree, not a commit/);
});

// ---------------------------------------------------------------- digests

test('content digest = sha256(decompressed tar bytes), stable across gzip wrappers', () => {
  // Rust: crates/aibox-core/src/content_digest.rs :: gz_inner_sha256
  //   → aibox_net::digest::gzip_content_sha256 (sha256 of the inflated stream)
  // TS:   src/state/plan.ts (content mode verifies pkg.contentSha256)
  assert.notEqual(sha(gzFast), sha(gzBest), 'premise: different gzip wrappers, different byte sha');
  assert.equal(gzipContentDigest(gzFast), sha(tarPayload));
  assert.equal(gzipContentDigest(gzBest), sha(tarPayload));
  assert.equal(gzipContentDigest(gzFast), gzipContentDigest(gzBest));
});

test('measureArchivePackage: commit-pinned archive → new commit, both digests, ccache vars', async () => {
  const app = aidogApp();
  const plan = planBump(app, [aidogDrift()]);
  const ev = await measureArchivePackage(app, plan, 'aidog-win', {
    resolveCommit: async () => NEW_COMMIT,
    download: async (url) => {
      assert.equal(url, `https://github.com/AiDog-im/AiDog/archive/${NEW_COMMIT}.tar.gz`);
      return gzFast;
    },
  });
  assert.equal(ev.sha256, sha(gzFast));
  assert.equal(ev.contentSha256, sha(tarPayload));  // known fixture value
  assert.equal(ev.sizeBytes, gzFast.length);
  assert.equal(ev.commit, NEW_COMMIT);
  assert.deepEqual(ev.urlPairs, [[OLD_COMMIT, NEW_COMMIT]]);
  assert.equal(ev.url, `https://github.com/AiDog-im/AiDog/archive/${NEW_COMMIT}.tar.gz`);
  assert.equal(ev.old.contentSha256, 'f'.repeat(64));
  assert.match(ev.hashSource, /contentSha256 = sha256 of the decompressed tar bytes/);
});

test('measureArchivePackage: tag-addressed archive keeps the tag URL and only records the commit', async () => {
  const app = tagArchiveApp();
  const plan = planBump(app, [ghDrift({ app: 'fooocus', repo: 'lllyasviel/Fooocus', currentTag: 'v2.5.5', latestTag: 'v2.5.6' })]);
  const ev = await measureArchivePackage(app, plan, 'fooocus-src', {
    resolveCommit: async () => NEW_COMMIT,
    download: async (url) => {
      assert.equal(url, 'https://github.com/lllyasviel/Fooocus/archive/refs/tags/v2.5.6.tar.gz');
      return gzFast;
    },
  });
  assert.equal(ev.commit, NEW_COMMIT);
  assert.deepEqual(ev.urlPairs, []);
  assert.equal(ev.contentSha256, undefined, 'byte-mode archive carries no content digest');
  assert.match(ev.hashSource, /NOT byte-stable/);
});

test('measureArchivePackage: refuses a non-archive URL and an over-limit download', async () => {
  const app = aidogApp();
  const plan = planBump(app, [aidogDrift()]);
  const broken = JSON.parse(JSON.stringify(app));
  broken.packages[0].channels = [{ type: 'direct', url: 'https://example.com/x.tar.gz' }];
  await assert.rejects(measureArchivePackage(broken, plan, 'aidog-win'),
    /no GitHub source-archive channel/);
  // wrong repo (a channel pointing at a different archive) must not be measured
  assert.equal(ARCHIVE_MAX_BYTES, 200 * 1024 * 1024);
  await assert.rejects(
    measureArchivePackage(app, plan, 'aidog-win', {
      resolveCommit: async () => NEW_COMMIT,
      download: async () => { throw new Error('download input limit exceeded'); },
    }),
    /exceeds the 200MB auto-measurement limit — too large for auto/);
  // content digest cap is honest instead of fabricating a digest
  if (MAX_GZIP_BYTES > 0) {
    await assert.rejects(
      measureArchivePackage(app, { ...plan, affected: ['aidog-win'] }, 'aidog-win', {
        resolveCommit: async () => NEW_COMMIT,
        download: async () => Buffer.alloc(MAX_GZIP_BYTES + 1, 0),
      }),
      /above the 33554432-byte gzip content-digest limit|gzip/);
  }
});

// ---------------------------------------------------------------- apply

test('applyBump rewrites commit literals, both channels and the content-addressed cache name', async () => {
  const app = aidogApp();
  const original = structuredClone(app);
  const plan = planBump(app, [aidogDrift()]);
  const ev = await measureArchivePackage(app, plan, 'aidog-win', {
    resolveCommit: async () => NEW_COMMIT,
    download: async () => gzFast,
  });
  const out = applyBump(app, plan, { 'aidog-win': ev }, '2026-12-06T00:00:00Z');
  assert.deepEqual(app, original, 'applyBump stays pure');

  assert.equal(out.version, '0.5.121');
  assert.equal(out.upstream.github[0].tag, 'v0.5.121');
  const pkg = out.packages[0];
  const newContent = sha(tarPayload);
  assert.equal(pkg.version, '0.5.121');
  assert.equal(pkg.sha256, sha(gzFast));
  assert.equal(pkg.contentSha256, newContent);
  assert.equal(pkg.sizeBytes, gzFast.length);
  // 1) direct + proxy channels both move to the new commit, none keeps the old one
  assert.equal(pkg.channels[0].url, `https://github.com/AiDog-im/AiDog/archive/${NEW_COMMIT}.tar.gz`);
  assert.equal(pkg.channels[1].url,
    `https://gh-proxy.com/https://github.com/AiDog-im/AiDog/archive/${NEW_COMMIT}.tar.gz`);
  const urls = pkg.channels.map((c) => c.url).join(' ');
  assert.ok(!urls.includes(OLD_COMMIT), 'old commit must be gone from every channel');
  // 2) install script: cache name (contentMode → contentSha256) + tarball top dir
  const script = pkg.install.args.join(' ');
  assert.ok(script.includes(`cache/downloads/${newContent}.gz`), 'cache ref uses the new content digest');
  assert.ok(script.includes(`AiDog-${NEW_COMMIT}/`), 'tarball top dir follows the new commit');
  assert.ok(!script.includes('f'.repeat(64)) && !script.includes(OLD_COMMIT), 'no stale literals');
  // 3) the validate invariant (no placeholder substitution at exec time) holds
  assert.deepEqual(badScriptRefs(pkg), []);
  assert.equal(expectedCacheName(pkg), `${newContent}.gz`);
  // 4) an unmeasured sibling gets no fabricated digest (deferPlan keeps it
  //    out of the PR entirely; here it only proves no invented evidence)
  assert.equal(out.packages[1].sha256, app.packages[1].sha256);
});

test('applyBump: cache name is compared whole — extension-less assets (.6 → .7) follow the version', () => {
  // Regression for the real 2026-12-06 failure: mozilla-ai/llamafile publishes
  // `llamafile-0.10.7` (no extension), so the "extension" of the content-
  // addressed name is `.7`. Swapping only the sha256 left `<newsha>.6` in the
  // install script and validate.mjs rejected the PR.
  const oldSha = 'd579f61dcd3a306f518e6d90e599d77793ed5f09543023d09c96ad35fcfa63f0';
  const newSha = 'fc6c53ebb362257d3a87df0c20e424381b16bf0d790e4e25aa64e32adfe3e9a5';
  const app = {
    id: 'llamafile', name: 'Llamafile', version: '0.10.6', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'mozilla-ai/llamafile', tag: '0.10.6' }] },
    packages: [{
      id: 'llamafile-mac', kind: 'app', version: '0.10.6', sha256: oldSha, sizeBytes: 368094430,
      hashSource: 'old', hashMode: 'bytes',
      channels: [{ type: 'direct', url: 'https://github.com/mozilla-ai/llamafile/releases/download/0.10.6/llamafile-0.10.6' }],
      install: { type: 'script', args: ['sh', '-c', `cp "$HOME/.aibox/cache/downloads/${oldSha}.6" /usr/local/bin/llamafile`] },
    }],
  };
  const plan = planBump(app, [ghDrift({
    app: 'llamafile', repo: 'mozilla-ai/llamafile', currentTag: '0.10.6', latestTag: '0.10.7',
  })]);
  const out = applyBump(app, plan, {
    'llamafile-mac': {
      sha256: newSha, sizeBytes: 367091253, method: 'GitHub API release asset digest',
      url: 'https://github.com/mozilla-ai/llamafile/releases/download/0.10.7/llamafile-0.10.7',
      hashSource: 'measured', old: { sha256: oldSha, sizeBytes: 368094430 },
    },
  }, '2026-12-06T00:00:00Z');
  const pkg = out.packages[0];
  assert.ok(pkg.install.args.join(' ').includes(`${newSha}.7`), 'cache name must follow the new ext');
  assert.ok(!pkg.install.args.join(' ').includes(oldSha), 'old digest must be gone');
  assert.deepEqual(badScriptRefs(pkg), []);
});

// ---------------------------------------------------------------- dispatch

test('measureAll routes archive packages to the archive branch and the rest to measurePackage', async () => {
  const app = mixedApp();
  const plan = planBump(app, [ghDrift({
    app: 'mixed', repo: 'acme/mixed', currentTag: 'v1.0.0', latestTag: 'v1.0.1',
  })]);
  const seen = [];
  const { evidence } = await measureAll(
    app, plan,
    async (_a, _p, id) => { seen.push(`byte:${id}`); return { sha256: '9'.repeat(64), sizeBytes: 1, old: { sha256: 'a'.repeat(64), sizeBytes: 1 }, url: 'u', method: 'm', hashSource: 'h' }; },
    async (_a, _p, id) => { seen.push(`archive:${id}`); return { sha256: '8'.repeat(64), sizeBytes: 2, old: { sha256: 'b'.repeat(64), sizeBytes: 2 }, url: 'u2', method: 'm', hashSource: 'h', urlPairs: [] }; });
  assert.deepEqual(seen.sort(), ['archive:mixed-src', 'byte:mixed-bin']);
  assert.equal(evidence['mixed-src'].sha256, '8'.repeat(64));
  assert.equal(evidence['mixed-bin'].sha256, '9'.repeat(64));
});

// ---------------------------------------------------------------- fixtures

function aidogDrift() {
  return ghDrift({
    app: 'aidog', repo: 'AiDog-im/AiDog', currentTag: 'v0.5.117', latestTag: 'v0.5.121',
  });
}

function ghDrift(over = {}) {
  return {
    kind: 'version', driftClass: 'A', source: 'github', repo: 'acme/demo',
    currentTag: 'v1.0.0', latestTag: 'v1.0.1', publishedAt: '2026-12-06T00:00:00Z', ...over,
  };
}

/** Commit-pinned content-mode archive (aidog shape: direct + gh-proxy channels). */
function aidogApp() {
  const url = (prefix = '') => `${prefix}https://github.com/AiDog-im/AiDog/archive/${OLD_COMMIT}.tar.gz`;
  const script = (home) =>
    `set -e; tar -xzf "${home}/.aibox/cache/downloads/${'f'.repeat(64)}.gz" -C /tmp; cp -a /tmp/AiDog-${OLD_COMMIT}/. ~/aidog/`;
  return {
    id: 'aidog', name: 'AiDog', version: '0.5.117', updatedAt: '2026-12-03T00:00:00Z',
    upstream: { github: [{ repo: 'AiDog-im/AiDog', tag: 'v0.5.117' }] },
    packages: [
      {
        id: 'aidog-win', kind: 'app', version: '0.5.117',
        sha256: '6dd67ddee5e77ded3d0e1f6e6a2730c9304e169cfb13a787745bdb54ad9342d3',
        sizeBytes: 4330737, hashMode: 'content', contentSha256: 'f'.repeat(64),
        hashSource: 'pinned',
        channels: [
          { type: 'direct', url: url() },
          { type: 'proxy', url: url('https://gh-proxy.com/') },
        ],
        install: { type: 'script', args: ['wsl', 'bash', '-lc', script('/mnt/c/Users/u')] },
      },
      {
        id: 'aidog-mac', kind: 'app', version: '0.5.117',
        sha256: '6dd67ddee5e77ded3d0e1f6e6a2730c9304e169cfb13a787745bdb54ad9342d3',
        sizeBytes: 4330737, hashMode: 'content', contentSha256: 'f'.repeat(64),
        hashSource: 'pinned',
        channels: [
          { type: 'direct', url: url() },
          { type: 'proxy', url: url('https://gh-proxy.com/') },
        ],
        install: { type: 'script', args: ['sh', '-c', script('$HOME')] },
      },
    ],
  };
}

/** Tag-addressed byte-mode archive (fooocus shape: direct + ghfast + gh-proxy). */
function tagArchiveApp() {
  const u = 'https://github.com/lllyasviel/Fooocus/archive/refs/tags/v2.5.5.tar.gz';
  return {
    id: 'fooocus', name: 'Fooocus', version: '2.5.5', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'lllyasviel/Fooocus', tag: 'v2.5.5' }] },
    packages: [{
      id: 'fooocus-src', kind: 'app', version: '2.5.5',
      sha256: 'a'.repeat(64), sizeBytes: 10302076, hashMode: 'bytes', hashSource: 'old',
      channels: [
        { type: 'direct', url: u },
        { type: 'proxy', url: `https://gh-proxy.com/${u}` },
      ],
      install: { type: 'script', args: ['sh', '-c', `tar -xzf "$HOME/.aibox/cache/downloads/${'a'.repeat(64)}.gz"`] },
    }],
  };
}

/** One archive package + one release-asset package under the same repo. */
function mixedApp() {
  return {
    id: 'mixed', name: 'Mixed', version: '1.0.0', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'acme/mixed', tag: 'v1.0.0' }] },
    packages: [
      { id: 'mixed-bin', kind: 'app', version: '1.0.0', sha256: 'a'.repeat(64), sizeBytes: 10,
        channels: [{ type: 'direct', url: 'https://github.com/acme/mixed/releases/download/v1.0.0/Mixed-1.0.0.zip' }],
        install: { type: 'script', args: ['unzip', 'Mixed-1.0.0.zip'] } },
      { id: 'mixed-src', kind: 'app', version: '1.0.0', sha256: 'b'.repeat(64), sizeBytes: 20,
        hashMode: 'content', contentSha256: 'c'.repeat(64), hashSource: 'old',
        channels: [{ type: 'direct', url: 'https://github.com/acme/mixed/archive/refs/tags/v1.0.0.tar.gz' }],
        install: { type: 'script', args: ['tar', '-xzf', `${'b'.repeat(64)}.gz`] } },
    ],
  };
}
