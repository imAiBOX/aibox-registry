// Offline tests for scripts/freshness.mjs (version freshness report).
// No network: upstream data is injected.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normVersion, countBehind, behindLabel, classifyApp, collectRows,
  staleRows, formatTable, formatMarkdown,
} from '../scripts/freshness.mjs';

const archiveApp = (dir = 'aidog') => ({
  dir,
  app: {
    id: dir, version: '0.5.117',
    upstream: { github: [{ repo: 'AiDog-im/AiDog', tag: 'v0.5.117' }] },
    packages: [{
      id: 'aidog-win', version: '0.5.117', hashMode: 'content', contentSha256: 'a'.repeat(64),
      channels: [{ type: 'direct', url: 'https://github.com/AiDog-im/AiDog/archive/1c595789ebf42b3d7726cf1e0756b52369eb6d00.tar.gz' }],
    }],
  },
});

const assetApp = (dir = 'goose') => ({
  dir,
  app: {
    id: dir, version: '1.61.1',
    upstream: { github: [{ repo: 'block/goose', tag: 'v1.61.1' }] },
    packages: [{
      id: 'goose-win-x64', version: '1.61.1', sha256: 'b'.repeat(64),
      channels: [{ type: 'direct', url: 'https://github.com/block/goose/releases/download/v1.61.1/Goose-win32-x64-setup.exe' }],
    }],
  },
});

const npmApp = (dir = 'openclaw') => ({
  dir,
  app: {
    id: dir, version: '2026.12.3', upstream: { npm: { name: 'openclaw', version: '2026.12.3' } },
    packages: [{
      id: 'openclaw-cli', version: '2026.12.3', sha256: 'c'.repeat(64),
      channels: [{ type: 'direct', url: 'https://registry.npmjs.org/openclaw/-/openclaw-2026.12.3.tgz' }],
    }],
  },
});

test('normVersion compares tags to versions', () => {
  assert.equal(normVersion('v0.5.121'), '0.5.121');
  assert.equal(normVersion('V1.2.3'), '1.2.3');
  assert.equal(normVersion(undefined), '');
});

test('countBehind: index in a newest-first release list, null when unknown', () => {
  const tags = ['v1.62.3', 'v1.62.2', 'v1.62.1', 'v1.62.0', 'v1.61.1'];
  assert.equal(countBehind(tags, 'v1.61.1'), 4);
  assert.equal(countBehind(tags, '1.62.2'), 1);   // v-prefix mismatch must not matter
  assert.equal(countBehind(tags, 'v9.9.9'), null); // yanked / not in the list
  assert.equal(countBehind(null, 'v1.0.0'), null);
});

test('behindLabel', () => {
  assert.equal(behindLabel(0), 'current');
  assert.equal(behindLabel(3), '+3');
  assert.equal(behindLabel(null), 'unknown');
});

test('classifyApp: archive / release-asset / npm / custom', () => {
  assert.equal(classifyApp(archiveApp().app), 'archive');
  assert.equal(classifyApp(assetApp().app), 'release-asset');
  assert.equal(classifyApp(npmApp().app), 'npm');
  assert.equal(classifyApp({ packages: [{ channels: [{ url: 'https://vendor.example/app.dmg' }] }] }), 'custom');
});

test('collectRows: behind app reports release count, kind and auto-fixability', async () => {
  const rows = await collectRows([archiveApp(), assetApp(), npmApp()], {
    ghLatest: async (repo) => ({
      'AiDog-im/AiDog': { tag: 'v0.5.121' },
      'block/goose': { tag: 'v1.62.0' },
    })[repo],
    ghTags: async (repo) => ({
      'AiDog-im/AiDog': ['v0.5.121', 'v0.5.120', 'v0.5.119', 'v0.5.117'],
      'block/goose': ['v1.62.0', 'v1.61.1'],
    })[repo],
    npmLatest: async () => '2026.12.3',
  });
  assert.equal(rows.length, 3);
  const byApp = Object.fromEntries(rows.map((r) => [r.app, r]));
  assert.equal(byApp.aidog.upstream, 'v0.5.121');
  assert.equal(byApp.aidog.behindLabel, '+3');
  assert.equal(byApp.aidog.kind, 'archive');
  assert.equal(byApp.aidog.auto, true);
  assert.equal(byApp.goose.behindLabel, '+1');
  assert.equal(byApp.goose.kind, 'release-asset');
  assert.equal(byApp.openclaw.current, true);
  assert.equal(byApp.openclaw.behindLabel, 'current');
  assert.deepEqual(staleRows(rows).map((r) => r.app), ['aidog', 'goose']);
});

test('collectRows: API failure is reported per app instead of throwing', async () => {
  const rows = await collectRows([assetApp()], {
    ghLatest: async () => { throw new Error('GET … → HTTP 403'); },
    ghTags: async () => null,
  });
  assert.equal(rows[0].error, 'GET … → HTTP 403');
  assert.equal(rows[0].current, false);
  assert.deepEqual(staleRows(rows), []); // errors are not "behind", they are "unknown"
});

test('collectRows: app with no upstream refs yields one current row', async () => {
  const rows = await collectRows([{ dir: 'local', app: { version: '1.0.0', packages: [] } }], {
    ghLatest: async () => null, ghTags: async () => null, npmLatest: async () => null,
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source, '(no upstream)');
});

test('formatTable / formatMarkdown render the report', async () => {
  const rows = await collectRows([archiveApp()], {
    ghLatest: async () => ({ tag: 'v0.5.121' }),
    ghTags: async () => ['v0.5.121', 'v0.5.120', 'v0.5.119', 'v0.5.117'],
    npmLatest: async () => null,
  });
  const table = formatTable(rows);
  assert.match(table, /^app\s+registry\s+upstream\s+behind\s+kind\s+auto\s+source/);
  assert.match(table, /aidog\s+0\.5\.117\s+v0\.5\.121\s+\+3\s+archive\s+yes\s+github AiDog-im\/AiDog/);

  const md = formatMarkdown(rows);
  assert.match(md, /### Version freshness \(1 apps \/ 1 upstream sources, 1 behind upstream\)/);
  assert.match(md, /\| aidog \| `0\.5\.117` \| `v0\.5\.121` \| \+3 \| archive \| yes \| github AiDog-im\/AiDog \|/);
});

test('formatMarkdown says so when everything is current', async () => {
  const rows = await collectRows([npmApp()], { ghLatest: async () => null, npmLatest: async () => '2026.12.3' });
  const md = formatMarkdown(rows);
  assert.match(md, /0 behind upstream/);
  assert.match(md, /Every app is on its upstream latest release/);
});
