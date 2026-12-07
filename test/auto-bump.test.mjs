// Offline unit tests for scripts/auto-bump.mjs pure helpers (node --test).
// No network, no git, no PR creation — evidence maps are fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  stripV, semverTriple, tokenPairs, applyTokens, classifyDrift,
  selectAffectedPackages, planBump, applyBump, branchName, buildPrBody,
  applyTextPatch, measureAll, deferPlan, missingAssetReason, buildManualNote,
} from '../scripts/auto-bump.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- fixtures

function githubApp() {
  return {
    id: 'demo', name: 'Demo', version: '2.2.0', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'acme/demo', tag: 'v2.2.0' }] },
    packages: [{
      id: 'demo-win', kind: 'app', version: '2.2.0',
      sha256: 'a'.repeat(64), sizeBytes: 100,
      hashSource: 'old provenance',
      channels: [
        { type: 'direct', url: 'https://github.com/acme/demo/releases/download/v2.2.0/Demo-2.2.0-setup.exe' },
        { type: 'proxy', url: 'https://ghfast.top/https://github.com/acme/demo/releases/download/v2.2.0/Demo-2.2.0-setup.exe' },
      ],
      install: { type: 'nsis-silent', args: ['/S', 'Demo-2.2.0-setup.exe'] },
    }],
    routes: { windows: ['direct'] }, routePlans: { direct: { steps: ['demo-win'] } },
  };
}

function openclawLike() {
  return {
    id: 'openclaw', name: 'OpenClaw', version: '2026.11.3', updatedAt: '2026-11-01T00:00:00Z',
    upstream: {
      github: [
        { repo: 'openclaw/openclaw', tag: 'v2026.11.3' },
        { repo: 'openclaw/openclaw-windows-node', tag: 'v2026.11.1' },
      ],
      npm: { name: 'openclaw', version: '2026.11.3' },
    },
    packages: [
      { id: 'openclaw-mac-arm64', kind: 'app', version: 'v2026.11.3', sha256: 'b'.repeat(64), sizeBytes: 1,
        channels: [{ type: 'direct', url: 'https://github.com/openclaw/openclaw/releases/download/v2026.11.3/OpenClaw-2026.11.3-arm64.dmg' }],
        install: { type: 'script', args: ['hdiutil', 'OpenClaw-2026.11.3-arm64.dmg'] } },
      { id: 'openclaw-hub-win-x64', kind: 'app', version: 'v2026.11.1', sha256: 'c'.repeat(64), sizeBytes: 1,
        channels: [{ type: 'direct', url: 'https://github.com/openclaw/openclaw-windows-node/releases/download/v2026.11.1/OpenClawCompanion-Setup-x64.exe' }],
        install: { type: 'script', args: [] } },
      { id: 'openclaw-cli', kind: 'app', version: '2026.11.3', sha256: 'd'.repeat(64), sizeBytes: 1,
        channels: [{ type: 'direct', url: 'https://registry.npmjs.org/openclaw/-/openclaw-2026.11.3.tgz' }],
        install: { type: 'script', args: ['install', '-g', 'openclaw@2026.11.3'] } },
      { id: 'node-win-x64', kind: 'runtime', version: 'v26.13.0', sha256: 'e'.repeat(64), sizeBytes: 1,
        channels: [{ type: 'direct', url: 'https://nodejs.org/dist/v26.13.0/node-v26.13.0-x64.msi' }],
        install: { type: 'script', args: ['node-v26.13.0-x64.msi'] } },
    ],
  };
}

function cdnApp() {
  return {
    id: 'chatbox', name: 'Chatbox', version: '1.24.4', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'chatboxai/chatbox', tag: 'v1.24.4' }] },
    packages: [{
      id: 'chatbox-win-x64', kind: 'app', version: '1.24.3', sha256: 'f'.repeat(64), sizeBytes: 5,
      channels: [{ type: 'direct', url: 'https://download.chatboxai.app/releases/Chatbox-1.24.4-Setup.exe' }],
      install: { type: 'nsis-silent', args: ['/S'] },
    }],
  };
}

function hermesLike() {
  return {
    id: 'hermes-agent', name: 'Hermes', version: '0.23.1', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'NousResearch/hermes-agent', tag: 'v0.23.1' }] },
    packages: [
      { id: 'hermes-win', kind: 'app', version: '0.23.1', sha256: '1'.repeat(64), sizeBytes: 7,
        channels: [{ type: 'direct', url: 'https://hermes-agent.nousresearch.com/install.ps1' }],
        install: { type: 'script', args: ['irm', 'https://hermes-agent.nousresearch.com/install.ps1'] } },
      { id: 'hermes-mac', kind: 'app', version: '0.23.1', sha256: '2'.repeat(64), sizeBytes: 8,
        channels: [{ type: 'direct', url: 'https://hermes-agent.nousresearch.com/install.sh' }],
        install: { type: 'script', args: ['sh', '-c', 'curl install.sh'] } },
    ],
  };
}

function staleArgsApp() {
  return {
    id: 'aidog', name: 'AiDog', version: '0.5.88', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'AiDog-im/AiDog', tag: 'v0.5.88' }] },
    packages: [{
      id: 'aidog-win', kind: 'app', version: '0.5.87', sha256: '3'.repeat(64), sizeBytes: 9,
      channels: [
        { type: 'direct', url: 'https://github.com/AiDog-im/AiDog/archive/refs/tags/v0.5.88.tar.gz' },
        { type: 'proxy', url: 'https://gh-proxy.com/https://github.com/AiDog-im/AiDog/archive/refs/tags/v0.5.88.tar.gz' },
      ],
      install: { type: 'script', args: ['tar', 'v0.5.87.tar.gz', 'AiDog-0.5.87/'] },
    }],
  };
}

const ghDrift = (over = {}) => ({
  kind: 'version', driftClass: 'A', app: 'demo', source: 'github', repo: 'acme/demo',
  currentTag: 'v2.2.0', latestTag: 'v2.2.1', publishedAt: '2026-11-13T00:00:00Z', ...over,
});
const evidenceFor = (ids, over = {}) => Object.fromEntries(ids.map((id) => [id, {
  sha256: '9'.repeat(64), sizeBytes: 42, method: 'GitHub API release asset digest',
  url: 'https://example/new', hashSource: 'measured by test',
  old: { sha256: 'a'.repeat(64), sizeBytes: 100 }, ...over,
}]));

// ---------------------------------------------------------------- tests

test('stripV / semverTriple', () => {
  assert.equal(stripV('v2.2.1'), '2.2.1');
  assert.equal(stripV('2.2.1'), '2.2.1');
  assert.equal(semverTriple('v2.56.1.windows.1'), '2.56.1');
  assert.equal(semverTriple('2026.11.3'), '2026.11.3');
  assert.equal(semverTriple('nope'), null);
});

test('tokenPairs: github tag covers path tag, filename version and semver triple', () => {
  const pairs = tokenPairs({ currentTag: 'v2.56.1.windows.1', latestTag: 'v2.57.0.windows.1' });
  const map = Object.fromEntries(pairs);
  assert.equal(map['v2.56.1.windows.1'], 'v2.57.0.windows.1');
  assert.equal(map['2.56.1.windows.1'], '2.57.0.windows.1');
  assert.equal(map['2.56.1'], '2.57.0');
  // identical triple (same base version, suffix-only bump) must not add a triple pair
  const p2 = tokenPairs({ currentTag: 'v2.56.1.windows.1', latestTag: 'v2.56.1.windows.2' });
  assert.ok(!p2.some(([o]) => o === '2.56.1'));
});

test('applyTokens rewrites every version segment of a URL', () => {
  const pairs = tokenPairs({ currentTag: 'v2.2.0', latestTag: 'v2.2.1' });
  assert.equal(
    applyTokens('https://github.com/acme/demo/releases/download/v2.2.0/Demo-2.2.0-setup.exe', pairs),
    'https://github.com/acme/demo/releases/download/v2.2.1/Demo-2.2.1-setup.exe');
  assert.equal(
    applyTokens('https://ghfast.top/https://github.com/acme/demo/releases/download/v2.2.0/Demo-2.2.0-setup.exe', pairs),
    'https://ghfast.top/https://github.com/acme/demo/releases/download/v2.2.1/Demo-2.2.1-setup.exe');
});

test('classifyDrift: only explicit A-class is A; legacy/missing field is B', () => {
  assert.equal(classifyDrift({ driftClass: 'A' }), 'A');
  assert.equal(classifyDrift({ driftClass: 'B', kind: 'integrity' }), 'B');
  assert.equal(classifyDrift({ kind: 'version', title: 'x' }), 'B');
  assert.equal(classifyDrift(null), 'B');
});

test('selectAffectedPackages: github drift is repo-scoped (no cross-repo, no npm, no runtime)', () => {
  const app = openclawLike();
  const pairs = tokenPairs({ currentTag: 'v2026.11.3', latestTag: 'v2026.11.4' });
  const ids = selectAffectedPackages(app, ghDrift({ app: 'openclaw', repo: 'openclaw/openclaw' }), pairs);
  assert.deepEqual(ids, ['openclaw-mac-arm64']); // hub (other repo), cli (npm), node (runtime) excluded
});

test('selectAffectedPackages: npm drift only hits the npm tarball package', () => {
  const app = openclawLike();
  const pairs = tokenPairs({ currentTag: '2026.11.3', latestTag: '2026.11.4' });
  const ids = selectAffectedPackages(app, ghDrift({
    app: 'openclaw', source: 'npm', package: 'openclaw', currentTag: '2026.11.3', latestTag: '2026.11.4',
  }), pairs);
  assert.deepEqual(ids, ['openclaw-cli']);
});

test('selectAffectedPackages: vendor-CDN and custom-endpoint app packages are included', () => {
  const cdnPairs = tokenPairs({ currentTag: 'v1.24.4', latestTag: 'v1.24.5' });
  assert.deepEqual(
    selectAffectedPackages(cdnApp(), ghDrift({ app: 'chatbox', repo: 'chatboxai/chatbox', currentTag: 'v1.24.4', latestTag: 'v1.24.5' }), cdnPairs),
    ['chatbox-win-x64']);
  const hp = tokenPairs({ currentTag: 'v0.23.1', latestTag: 'v0.24.0' });
  assert.deepEqual(
    selectAffectedPackages(hermesLike(), ghDrift({ app: 'hermes-agent', repo: 'NousResearch/hermes-agent', currentTag: 'v0.23.1', latestTag: 'v0.24.0' }), hp),
    ['hermes-win', 'hermes-mac']);
});

test('planBump: stale drift (already current) yields stale plan', () => {
  const app = githubApp();
  assert.equal(planBump(app, [ghDrift({ currentTag: 'v2.2.0', latestTag: 'v2.2.0' })]).stale, true);
  assert.equal(planBump(app, [ghDrift({ latestTag: 'v9.9.9' })]).stale, false);
  // unknown upstream repo in the drift → skipped, not bumped
  assert.equal(planBump(app, [ghDrift({ repo: 'other/repo' })]).stale, true);
});

test('archive mode: content-mode source archives are planned and bumped, never left untouched', () => {
  const app = staleArgsApp();
  const drift = ghDrift({ app: 'aidog', repo: 'AiDog-im/AiDog', latestTag: 'v0.5.89' });
  Object.assign(app.packages[0], { hashMode: 'content', contentSha256: 'b'.repeat(64) });
  const original = structuredClone(app);
  const plan = planBump(app, [drift]);
  assert.deepEqual(plan.affected, ['aidog-win']);
  const ev = evidenceFor(plan.affected, { contentSha256: 'c'.repeat(64) });
  const out = applyBump(app, plan, ev, '2026-11-13T10:00:00Z');
  assert.equal(out.packages[0].contentSha256, 'c'.repeat(64));
  assert.deepEqual(app, original, 'applyBump must stay pure');
});

test('content mode without a GitHub source archive channel is refused (no digest source)', () => {
  const app = staleArgsApp();
  Object.assign(app.packages[0], {
    hashMode: 'content', contentSha256: 'b'.repeat(64),
    channels: [{ type: 'direct', url: 'https://example.com/AiDog-0.5.89.tar.gz' }],
  });
  assert.throws(
    () => planBump(app, [ghDrift({ app: 'aidog', repo: 'AiDog-im/AiDog', latestTag: 'v0.5.89' })]),
    /aidog-win: content-mode package without a GitHub source archive channel requires manual review/);
});

test('auto-bump permits byte-mode bumps when content-mode packages are unaffected', () => {
  const app = openclawLike();
  const unmodified = app.packages[2];
  Object.assign(unmodified, { hashMode: 'content', contentSha256: 'f'.repeat(64) });
  const plan = planBump(app, [ghDrift({ repo: 'openclaw/openclaw', latestTag: 'v2026.11.4' })]);
  assert.deepEqual(plan.affected, ['openclaw-mac-arm64']);
  const out = applyBump(app, plan, evidenceFor(plan.affected), '2026-11-13T10:00:00Z');
  assert.deepEqual(out.packages[2], unmodified);
});

test('applyBump updates only version-related fields', () => {
  const app = githubApp();
  const plan = planBump(app, [ghDrift()]);
  const ev = evidenceFor(plan.affected);
  const out = applyBump(app, plan, ev, '2026-11-13T10:00:00Z');

  assert.equal(out.version, '2.2.1');
  assert.equal(out.updatedAt, '2026-11-13T10:00:00Z');
  assert.equal(out.upstream.github[0].tag, 'v2.2.1');
  const pkg = out.packages[0];
  assert.equal(pkg.version, '2.2.1');
  assert.equal(pkg.sha256, '9'.repeat(64));
  assert.equal(pkg.sizeBytes, 42);
  for (const ch of pkg.channels) assert.ok(ch.url.includes('v2.2.1/Demo-2.2.1-setup.exe'), ch.url);
  assert.deepEqual(pkg.install.args, ['/S', 'Demo-2.2.1-setup.exe']);
  // untouched structures
  assert.deepEqual(out.routes, app.routes);
  assert.deepEqual(out.routePlans, app.routePlans);
  assert.equal(app.version, '2.2.0'); // input not mutated
  // changed-field whitelist
  const changed = [];
  const walk = (a, b, p) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.max(a.length, b.length); i++) walk(a[i], b[i], `${p}[${i}]`);
    } else if (a && b && typeof a === 'object' && typeof b === 'object') {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], `${p}.${k}`);
    } else changed.push(p);
  };
  walk(app, out, '');
  for (const c of changed) {
    assert.match(c, /^(\.version|\.updatedAt|\.upstream\.github\[0\]\.tag|\.packages\[0\]\.(version|sha256|sizeBytes|hashSource|channels\[\d\]\.url|install\.args\[\d\]))$/,
      `unexpected changed field: ${c}`);
  }
});

// 回归（2026-11-20）：bump 后 install script 里的**内容寻址缓存名**必须跟着换。
// 下载产物落盘用新 sha，但脚本里写死的旧 sha 不会被任何占位符替换 → 执行阶段找不到文件，
// validate 会报 “script references <旧sha> but the cache name is <新sha>”。
test('applyBump: content-addressed cache name inside install script is rewritten to the new sha', () => {
  const oldSha = 'a'.repeat(64);
  const newSha = '9'.repeat(64);
  const app = githubApp();
  // 模拟 mac script 型安装：args 里写死了内容寻址缓存名 `<sha256><ext>`
  app.packages[0].install = {
    type: 'script',
    args: ['bash', '-lc', `hdiutil attach "$HOME/.aibox/cache/downloads/${oldSha}.dmg"`],
  };
  const plan = planBump(app, [ghDrift()]);
  const ev = evidenceFor(plan.affected, { sha256: newSha, old: { sha256: oldSha, sizeBytes: 100 } });
  const out = applyBump(app, plan, ev, '2026-11-20T00:00:00Z');
  const args = out.packages[0].install.args.join(' ');
  assert.ok(args.includes(`${newSha}.dmg`), 'install script 应指向新 sha 的缓存名');
  assert.ok(!args.includes(oldSha), 'install script 不应残留旧 sha');
});

test('applyBump: stale package version and stale install args are rewritten to the new version', () => {  const app = staleArgsApp();
  const drift = ghDrift({ app: 'aidog', repo: 'AiDog-im/AiDog', currentTag: 'v0.5.88', latestTag: 'v0.5.89' });
  const plan = planBump(app, [drift]);
  const out = applyBump(app, plan, evidenceFor(plan.affected), '2026-11-13T10:00:00Z');
  const pkg = out.packages[0];
  assert.equal(pkg.version, '0.5.89');
  assert.equal(pkg.channels[0].url, 'https://github.com/AiDog-im/AiDog/archive/refs/tags/v0.5.89.tar.gz');
  assert.ok(pkg.channels[1].url.includes('v0.5.89.tar.gz'));
  assert.deepEqual(pkg.install.args, ['tar', 'v0.5.89.tar.gz', 'AiDog-0.5.89/']);
  assert.equal(out.version, '0.5.89');
});

test('applyBump: multi-source app — github drift leaves npm/runtime data alone', () => {
  const app = openclawLike();
  const plan = planBump(app, [ghDrift({ app: 'openclaw', repo: 'openclaw/openclaw', currentTag: 'v2026.11.3', latestTag: 'v2026.11.4' })]);
  const out = applyBump(app, plan, evidenceFor(plan.affected), '2026-11-13T10:00:00Z');
  assert.equal(out.version, '2026.11.4');
  assert.equal(out.upstream.github[0].tag, 'v2026.11.4');
  assert.equal(out.upstream.github[1].tag, 'v2026.11.1'); // other repo untouched
  assert.equal(out.upstream.npm.version, '2026.11.3'); // npm untouched
  const cli = out.packages.find((p) => p.id === 'openclaw-cli');
  assert.equal(cli.version, '2026.11.3');
  assert.ok(cli.channels[0].url.includes('openclaw-2026.11.3.tgz'));
  const node = out.packages.find((p) => p.id === 'node-win-x64');
  assert.equal(node.version, 'v26.13.0');
  const hub = out.packages.find((p) => p.id === 'openclaw-hub-win-x64');
  assert.equal(hub.version, 'v2026.11.1');
});

test('applyBump: npm drift bumps npm ref, tarball url and install args only', () => {
  const app = openclawLike();
  const plan = planBump(app, [ghDrift({
    app: 'openclaw', source: 'npm', package: 'openclaw',
    currentTag: '2026.11.3', latestTag: '2026.11.4',
  })]);
  const out = applyBump(app, plan, evidenceFor(plan.affected), '2026-11-13T10:00:00Z');
  assert.equal(out.upstream.npm.version, '2026.11.4');
  assert.equal(out.upstream.github[0].tag, 'v2026.11.3'); // github untouched
  assert.equal(out.version, '2026.11.4');
  const cli = out.packages.find((p) => p.id === 'openclaw-cli');
  assert.equal(cli.version, '2026.11.4');
  assert.ok(cli.channels[0].url.includes('openclaw-2026.11.4.tgz'));
  assert.deepEqual(cli.install.args, ['install', '-g', 'openclaw@2026.11.4']);
  assert.equal(out.packages.find((p) => p.id === 'node-win-x64').version, 'v26.13.0');
});

test('branchName sanitizes the version segment', () => {
  assert.equal(branchName('cherry-studio', '2.2.2'), 'chore/upstream-cherry-studio-2.2.2');
  assert.equal(branchName('openclaw', stripV('v2026.11.4')), 'chore/upstream-openclaw-2026.11.4');
  assert.equal(branchName('x', 'a/b c'), 'chore/upstream-x-a-b-c');
});

test('buildPrBody carries evidence table, sources, UTC stamp and 0-fail statement', () => {
  const app = githubApp();
  const plan = planBump(app, [ghDrift()]);
  const ev = evidenceFor(plan.affected, { method: 'GitHub API release asset digest' });
  const body = buildPrBody(app, plan, ev,
    { ok: 2, total: 2, newVersion: '2.2.1' }, '2026-11-13T10:00:00Z');
  assert.match(body, /`demo`.*2\.2\.0.*2\.2\.1/);
  assert.match(body, /\| demo-win \|/);
  assert.match(body, /GitHub API release asset digest/);
  assert.match(body, /https:\/\/example\/new/);
  assert.match(body, /2\/2 OK/);
  assert.match(body, /0 failures/);
  assert.match(body, /2026-11-13T10:00:00Z/);
  assert.match(body, /validate\.mjs.*passed/);
  // public-surface sanitization: no internal wording may leak into PR bodies
  assert.doesNotMatch(body, /批\s*次|方\s*案\s*书|C\s*总|PH\s*ASE|PRODUC\s*T[-]PL\s*AN|AD\s*R-0/i);
});

test('applyTextPatch: no-op returns the original bytes; scalar edits are minimal', () => {
  for (const rel of ['apps/cherry-studio/app.json', 'apps/hermes-agent/app.json']) {
    const p = path.join(root, rel);
    const orig = fs.readFileSync(p, 'utf8');
    assert.equal(applyTextPatch(orig, JSON.parse(orig), JSON.parse(orig)), orig);
  }
  // targeted edit keeps every other byte (compact one-liners stay compact)
  const p = path.join(root, 'apps/hermes-agent/app.json');
  const orig = fs.readFileSync(p, 'utf8');
  const before = JSON.parse(orig);
  const after = JSON.parse(JSON.stringify(before));
  after.version = '0.24.0';
  after.upstream.github[0].tag = 'v0.24.0';
  const patched = applyTextPatch(orig, before, after);
  assert.equal(JSON.parse(patched).version, '0.24.0');
  assert.ok(patched.includes('"tag": "v0.24.0"'));
  // prose fields that mention the old version are not touched (version-related fields only)
  assert.ok(patched.includes('releases/latest v0.23.6 has 0 assets'));
  assert.equal(patched.length, orig.length); // same-length value splice, no reflow
});

// ---------------------------------------------------------------- coverage-fix guards (2026-12-03)

test('semverTriple parses non-v-prefixed tags (codex rust-v0.170.0 left app.version stale)', () => {
  assert.equal(semverTriple('rust-v0.170.0'), '0.170.0');
  assert.equal(semverTriple('rust-v0.173.0'), '0.173.0');
  const pairs = Object.fromEntries(tokenPairs({ currentTag: 'rust-v0.170.0', latestTag: 'rust-v0.173.0' }));
  assert.equal(pairs['0.170.0'], '0.173.0'); // bare triple now rewritten → app.version bumps too
});

test('planBump plans commit-pinned archive channels (archive mode rewrites the commit)', () => {
  const app = {
    id: 'aidog', name: 'AiDog', version: '0.5.92', updatedAt: '2026-11-16T00:00:00Z',
    upstream: { github: [{ repo: 'AiDog-im/AiDog', tag: 'v0.5.92' }] },
    packages: [{
      id: 'aidog-win', kind: 'app', version: '0.5.92', sha256: 'a'.repeat(64), sizeBytes: 100,
      hashMode: 'content', contentSha256: 'b'.repeat(64),
      channels: [{ type: 'direct', url: 'https://github.com/AiDog-im/AiDog/archive/7f1864f4da5689484f8ea647e74b4b508ebe7984.tar.gz' }],
      install: { type: 'script', args: ['tar', 'xzf', '7f1864f4da5689484f8ea647e74b4b508ebe7984.tar.gz'] },
    }],
  };
  const drift = ghDrift({ app: 'aidog', repo: 'AiDog-im/AiDog', currentTag: 'v0.5.92', latestTag: 'v0.5.117' });
  // A commit-pinned URL carries no version token: the package is only bumpable
  // through archive mode, which resolves the tag to a commit and rewrites the
  // literal (measureArchivePackage → evidence.urlPairs).
  const plan = planBump(app, [drift]);
  assert.deepEqual(plan.affected, ['aidog-win']);
  assert.equal(plan.rawVersion, '0.5.117');
});

test('planBump still refuses release assets without a version token (renamed/opaque asset)', () => {
  const app = githubApp();
  app.packages[0].channels = [
    { type: 'direct', url: 'https://github.com/acme/demo/releases/download/nightly/Demo-setup.exe' },
  ];
  assert.throws(
    () => planBump(app, [ghDrift({ latestTag: 'v2.2.1' })]),
    /demo-win: channel references github\.com\/acme\/demo\/ but carries no version token/);
});

test('planBump plans content-mode tag archives (version tokens in the URL)', () => {
  const app = staleArgsApp();
  const drift = ghDrift({ app: 'aidog', repo: 'AiDog-im/AiDog', currentTag: 'v0.5.88', latestTag: 'v0.5.89' });
  Object.assign(app.packages[0], { hashMode: 'content', contentSha256: 'b'.repeat(64) });
  assert.deepEqual(planBump(app, [drift]).affected, ['aidog-win']);
});

// ---------------------------------------------------------------- per-package isolation (#279)

/** One entry, two packages — to show deferral granularity inside a source. */
function twoPkgApp() {
  return {
    id: 'demo', name: 'Demo', version: '2.2.0', updatedAt: '2026-11-01T00:00:00Z',
    upstream: { github: [{ repo: 'acme/demo', tag: 'v2.2.0' }] },
    packages: [
      { id: 'demo-win', kind: 'app', version: '2.2.0', sha256: 'a'.repeat(64), sizeBytes: 100,
        channels: [{ type: 'direct', url: 'https://github.com/acme/demo/releases/download/v2.2.0/Demo-2.2.0-setup.exe' }],
        install: { type: 'nsis-silent', args: ['/S'] } },
      { id: 'demo-mac', kind: 'app', version: '2.2.0', sha256: 'b'.repeat(64), sizeBytes: 200,
        channels: [{ type: 'direct', url: 'https://github.com/acme/demo/releases/download/v2.2.0/Demo-2.2.0.dmg' }],
        install: { type: 'script', args: ['hdiutil'] } },
    ],
  };
}

test('measureAll isolates per-package failures — one 404 does not block the rest', async () => {
  const app = openclawLike();
  const plan = planBump(app, [
    ghDrift({ app: 'openclaw', repo: 'openclaw/openclaw', latestTag: 'v2026.11.4' }),
    ghDrift({ app: 'openclaw', source: 'npm', package: 'openclaw', currentTag: '2026.11.3', latestTag: '2026.11.4' }),
  ]);
  assert.deepEqual(plan.affected, ['openclaw-mac-arm64', 'openclaw-cli']);
  const { evidence, failed } = await measureAll(app, plan, async (_a, _p, id) => {
    if (id === 'openclaw-cli') throw new Error('Expected complete GET 200, got 404');
    return evidenceFor([id])[id];
  });
  assert.deepEqual(Object.keys(evidence), ['openclaw-mac-arm64']); //其余包照常有证据
  assert.deepEqual(failed.map((f) => f.id), ['openclaw-cli']);
  assert.match(failed[0].reason, /404/);
});

test('measureAll throws only when NOTHING of the group could be measured', async () => {
  const app = githubApp();
  const plan = planBump(app, [ghDrift()]);
  await assert.rejects(
    () => measureAll(app, plan, async () => { throw new Error('HTTP 404'); }),
    /no package of this group could be measured/);
});

test('deferPlan: failing package skipped, its source tag deferred, rest of the group bumps', async () => {
  const app = openclawLike();
  const gh = ghDrift({ app: 'openclaw', repo: 'openclaw/openclaw', latestTag: 'v2026.11.4' });
  const npm = ghDrift({ app: 'openclaw', source: 'npm', package: 'openclaw', currentTag: '2026.11.3', latestTag: '2026.11.4' });
  const plan = planBump(app, [gh, npm]);
  const { evidence, failed } = await measureAll(app, plan, async (_a, _p, id) => {
    if (id === 'openclaw-cli') throw new Error('Expected complete GET 200, got 404');
    return evidenceFor([id])[id];
  });
  const { effPlan, deferred, keptDrifts } = deferPlan(plan, evidence, failed);
  // 被挡的源：tag 不写、包级粒度记录、原 drift 对象保留给下次探测重试
  assert.equal(effPlan.entries.length, 2); // 两个源都在（其中 npm 源标 deferred）
  assert.equal(effPlan.entries[1].deferred, true);
  assert.equal(effPlan.entries[0].deferred, undefined);
  assert.deepEqual(effPlan.affected, ['openclaw-mac-arm64']); // 无证据的失败包被排除
  assert.equal(deferred.length, 1);
  assert.match(deferred[0].source, /npm `openclaw`/);
  assert.deepEqual(deferred[0].packages.map((p) => p.id), ['openclaw-cli']);
  assert.match(deferred[0].packages[0].reason, /404/);
  assert.equal(keptDrifts[0], npm); // 同一对象 → main() 可保留进 drifts.json
  // 应用后：健康源 bump，被挡源 tag/包完全不动
  const out = applyBump(app, effPlan, evidence, '2026-12-04T00:00:00Z');
  assert.equal(out.upstream.github[0].tag, 'v2026.11.4');
  assert.equal(out.upstream.npm.version, '2026.11.3'); // 被挡源 tag 不动
  const cli = out.packages.find((p) => p.id === 'openclaw-cli');
  assert.equal(cli.version, '2026.11.3'); // 被挡包版本/渠道/Sha 全不动
  assert.ok(cli.channels[0].url.includes('openclaw-2026.11.3.tgz'));
  assert.equal(cli.sha256, 'd'.repeat(64));
  const mac = out.packages.find((p) => p.id === 'openclaw-mac-arm64');
  assert.equal(mac.version, 'v2026.11.4');
  assert.equal(mac.sha256, '9'.repeat(64));
});

test('one 404 does not block the sibling package of the same source from the PR', () => {
  // 核心回归（#279）：同源两包，一包 404 → 另一包照常 bump 进 PR，
  // 只有失败包与其源的 tag 被推迟（下次探测重试）。
  const app = twoPkgApp();
  const drift = ghDrift({ app: 'demo' });
  const plan = planBump(app, [drift]);
  assert.deepEqual(plan.affected, ['demo-win', 'demo-mac']);
  const failed = [{ id: 'demo-win', reason: 'Expected complete GET 200, got 404' }];
  const evidence = evidenceFor(['demo-mac']);
  const { effPlan, deferred, keptDrifts } = deferPlan(plan, evidence, failed);
  assert.deepEqual(effPlan.affected, ['demo-mac']); // 兄弟包仍在 PR 范围内
  assert.equal(effPlan.entries[0].deferred, true); // 但该源的 tag 推迟
  assert.deepEqual(deferred[0].packages.map((p) => p.id), ['demo-win']);
  assert.equal(keptDrifts[0], drift);
  const out = applyBump(app, effPlan, evidence, '2026-12-04T00:00:00Z');
  assert.equal(out.upstream.github[0].tag, 'v2.2.0'); // tag 不动 → 明天重试
  const win = out.packages.find((p) => p.id === 'demo-win');
  assert.equal(win.version, '2.2.0'); // 失败包完全不动
  assert.equal(win.sha256, 'a'.repeat(64));
  assert.ok(win.channels[0].url.includes('/v2.2.0/'));
  const mac = out.packages.find((p) => p.id === 'demo-mac');
  assert.equal(mac.version, '2.2.1'); // 兄弟包照常 bump
  assert.ok(mac.channels[0].url.includes('/v2.2.1/'));
  assert.equal(mac.sha256, '9'.repeat(64));
});

test('retry day: a package already rewritten to the new version does not trip the no-token guard', () => {
  // 推迟的源次日重试：昨天已 bump 的兄弟包 URL 只带新版本 token，
  // 不得被「references the repo but carries no version token」误杀；
  // 真正不可重写的（commit-pinned）仍然拒绝（见上方 aidog 用例）。
  const app = twoPkgApp();
  app.packages[1].version = '2.2.1';
  app.packages[1].channels[0].url = 'https://github.com/acme/demo/releases/download/v2.2.1/Demo-2.2.1.dmg';
  const plan = planBump(app, [ghDrift({ app: 'demo' })]);
  assert.deepEqual(plan.affected, ['demo-win']); // 已到新版的不再入选
  assert.equal(plan.entries[0].deferred, undefined);
  const out = applyBump(app, plan, evidenceFor(plan.affected), '2026-12-04T00:00:00Z');
  assert.equal(out.upstream.github[0].tag, 'v2.2.1'); // tag 终于可 bump
  assert.equal(out.packages[1].version, '2.2.1'); // 已新版的包保持不动
});

test('buildPrBody lists deferred sources with package-level reasons', () => {
  const app = githubApp();
  const plan = planBump(app, [ghDrift()]);
  const ev = evidenceFor(plan.affected);
  const body = buildPrBody(app, plan, ev, { ok: 1, total: 1, newVersion: '2.2.1' },
    '2026-12-04T00:00:00Z',
    [{ source: 'github `acme/demo`', packages: [{ id: 'demo-win', reason: 'Expected complete GET 200, got 404' }] }]);
  assert.match(body, /Deferred source\(s\)/);
  assert.match(body, /\| github `acme\/demo` \| `demo-win` \| Expected complete GET 200, got 404 \|/);
  assert.match(body, /tag is kept on the recorded value/);
  assert.match(body, /deferred source\(s\): 1/);
  assert.match(body, /excluded from this re-HEAD/);
  // 未传 deferred 时输出与旧版一致（默认参数不改既有形状）
  const plain = buildPrBody(app, plan, ev, { ok: 1, total: 1, newVersion: '2.2.1' }, '2026-12-04T00:00:00Z');
  assert.doesNotMatch(plain, /Deferred source/);
  // public-surface sanitization（同 buildPrBody 既有断言）
  assert.doesNotMatch(body, /批\s*次|方\s*案\s*书|C\s*总|PH\s*ASE|PRODUC\s*T[-]PL\s*AN|AD\s*R-0/i);
});

// ------------------------------------------- asset-missing = manual (issue-class)
// Upstream publishing a release that does not contain our artifact (renamed
// asset, dropped packaging, a release whose desktop build job failed and
// shipped only lean CLI/ACP assets) is a manual item: no digest measurable, so
// no PR — but it must NOT colour the run red (goose v1.62.0).

test('missingAssetReason: readable release without our asset is explained', () => {
  const rel = {
    tag_name: 'v1.62.0',
    assets: [
      { name: 'goose-acp-x86_64-pc-windows-msvc.zip' },
      { name: 'goose-acp-aarch64-apple-darwin.tar.gz' },
    ],
  };
  const reason = missingAssetReason(rel, {
    repo: 'block/goose', tag: 'v1.62.0', assetName: 'Goose-win32-x64-setup.exe', pkgId: 'goose-win-x64',
  });
  assert.match(reason, /block\/goose/);
  assert.match(reason, /v1\.62\.0/);
  assert.match(reason, /publishes 2 asset\(s\): goose-acp-x86_64-pc-windows-msvc\.zip/);
  assert.match(reason, /no `Goose-win32-x64-setup\.exe` for `goose-win-x64`/);
  // asset present → no verdict (normal measurement path)
  assert.equal(missingAssetReason(rel, {
    repo: 'block/goose', tag: 'v1.62.0', assetName: 'goose-acp-x86_64-pc-windows-msvc.zip', pkgId: 'x',
  }), null);
  // release unreadable (network/API/rate limit) → no verdict: a real failure
  assert.equal(missingAssetReason(null, {
    repo: 'block/goose', tag: 'v1.62.0', assetName: 'Goose-win32-x64-setup.exe', pkgId: 'x',
  }), null);
  // empty release still explains itself
  assert.match(missingAssetReason({ assets: [] }, {
    repo: 'acme/demo', tag: 'v9', assetName: 'demo.exe', pkgId: 'demo',
  }), /has 0 published assets/);
});

test('measureAll: every failure asset-missing → err.assetMissing (manual, not red)', async () => {
  const app = twoPkgApp();
  const plan = planBump(app, [ghDrift({ app: 'demo' })]);
  const missing = () => Object.assign(
    new Error('upstream `acme/demo` release `v2.2.1` publishes 0 asset(s) — no `x.exe` for `demo`'),
    { assetMissing: true });
  await assert.rejects(() => measureAll(app, plan, async () => { throw missing(); }),
    (e) => {
      assert.match(e.message, /no package of this group could be measured/);
      assert.equal(e.assetMissing, true); // → main() files an issue-class item, exit 0
      assert.deepEqual(e.failures.map((f) => f.id), ['demo-win', 'demo-mac']);
      assert.ok(e.failures.every((f) => f.assetMissing === true));
      return true;
    });
});

test('measureAll: network/API failure stays a real failure (not manual)', async () => {
  const app = twoPkgApp();
  const plan = planBump(app, [ghDrift({ app: 'demo' })]);
  await assert.rejects(
    () => measureAll(app, plan, async () => { throw new Error('TLS handshake timeout'); }),
    (e) => {
      assert.equal(e.assetMissing, false); // → exit 1, ops issue
      assert.ok(e.failures.every((f) => f.assetMissing === false));
      return true;
    });
});

test('measureAll: mixed asset-missing + network failure stays a real failure', async () => {
  const app = twoPkgApp();
  const plan = planBump(app, [ghDrift({ app: 'demo' })]);
  await assert.rejects(
    () => measureAll(app, plan, async (_a, _p, id) => {
      if (id === 'demo-win') throw Object.assign(new Error('no asset'), { assetMissing: true });
      throw new Error('TLS handshake timeout');
    }),
    (e) => {
      assert.equal(e.assetMissing, false); // 真实故障不能被「资产缺失」掩盖
      return true;
    });
});

test('buildManualNote: says what upstream published, what we expect, what to do next', () => {
  const note = buildManualNote('goose', [{
    id: 'goose-win-x64',
    reason: 'upstream `block/goose` release `v1.62.0` publishes 5 asset(s): goose-acp-aarch64-apple-darwin.tar.gz, … — no `Goose-win32-x64-setup.exe` for `goose-win-x64`',
    assetMissing: true,
  }], [{ latestTag: 'v1.62.0', currentTag: 'v1.61.1' }]);
  assert.match(note, /manual item, not a failure/);
  assert.match(note, /goose-win-x64/);
  assert.match(note, /goose-acp-aarch64-apple-darwin\.tar\.gz/); // 上游发布了什么
  assert.match(note, /apps\/goose\/app\.json/); // 下一步去改哪里
  assert.match(note, /keep the registry pinned on the last tag/);
  assert.match(note, /`v1\.62\.0`/);
  assert.match(note, /registry stays on `v1\.61\.1`/);
  // the workflow extracts this single marker line for the issue comment, so it
  // must name the sibling packages itself (an existing issue body is never
  // rewritten — only commented)
  assert.match(note, /^Auto-bump manual item: `goose-win-x64`: upstream `block\/goose`/m);
  const two = buildManualNote('goose', [
    { id: 'goose-win-x64', reason: 'no `Goose-win32-x64-setup.exe` for `goose-win-x64`' },
    { id: 'goose-mac-arm64', reason: 'no `Goose-darwin-arm64.zip`' },
    { id: 'goose-mac-x64', reason: 'no `Goose-darwin-x64.zip`' },
  ], [{ latestTag: 'v1.62.0', currentTag: 'v1.61.1' }]);
  const marker = two.split('\n').find((l) => l.startsWith('Auto-bump manual item: '));
  assert.match(marker, /goose-win-x64/);
  assert.match(marker, /also `goose-mac-arm64`, `goose-mac-x64`/);
  assert.doesNotMatch(marker, /above/);
  // public-surface sanitization
  assert.doesNotMatch(note, /批\s*次|方\s*案\s*书|C\s*总|PH\s*ASE|PRODUC\s*T[-]PL\s*AN|AD\s*R-0/i);
});
