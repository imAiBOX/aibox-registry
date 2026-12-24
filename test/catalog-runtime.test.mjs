// V6: catalog tiers + managed runtime packages (schemas/app.schema.json +
// scripts/lib/catalog-rules.mjs). Covers each invariant with a focused fixture
// and pins the whole current registry as passing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { checkCatalogAndRuntime, versionSatisfies } from '../scripts/lib/catalog-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas/app.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validateSchema = ajv.compile(schema);

const runtimePkg = (over = {}) => ({
  id: 'runtime-python-win-x64',
  name: 'Managed Python 3.12.10 (Windows x64)',
  kind: 'runtime',
  version: '3.12.10',
  platforms: ['windows'],
  arch: 'x64',
  sha256: 'a'.repeat(64),
  sizeBytes: 45000000,
  channels: [{ type: 'direct', url: 'https://example.org/python-3.12.10-win-x64.zip', region: 'global' }],
  runtime: {
    id: 'python',
    version: '3.12.10',
    binDirs: ['', 'Scripts'],
    env: { AIBOX_PYTHON: 'python.exe' },
    satisfies: { python: '>=3.10,<3.13' },
  },
  install: {
    type: 'runtime-archive',
    args: [],
    probe: { cmd: 'python --version', expect: 'Python \\d+\\.\\d+\\.\\d+' },
  },
  ...over,
});

const appPkg = (over = {}) => ({
  id: 'demo-win-x64',
  name: 'Demo',
  kind: 'app',
  version: '1.0.0',
  platforms: ['windows'],
  arch: 'x64',
  sha256: 'b'.repeat(64),
  sizeBytes: 1000,
  requires: { python: '>=3.10' },
  channels: [{ type: 'direct', url: 'https://example.org/demo.whl', region: 'global' }],
  install: {
    type: 'script',
    args: ['powershell', '-NoProfile', '-Command', 'Write-Output ok'],
    probe: { cmd: 'demo --version', expect: '\\d+\\.\\d+\\.\\d+' },
  },
  ...over,
});

const baseApp = (over = {}) => ({
  id: 'demo',
  packages: [runtimePkg(), appPkg()],
  routePlans: { direct: { steps: ['runtime-python-win-x64', 'demo-win-x64'] } },
  routes: { global: ['direct'] },
  catalog: { kind: 'app', tier: 'green', requiresExternal: [], platforms: { windows: { tier: 'green', arch: ['x64'] } } },
  ...over,
});

const run = (app) => {
  const errors = [];
  checkCatalogAndRuntime(app, 'app.json', (m) => errors.push(m));
  return errors;
};

test('runtime spec + catalog are accepted by the JSON schema', () => {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/aider/app.json'), 'utf8'));
  const rt = runtimePkg({
    id: 'runtime-python-win-x64',
    version: '3.12.10',
    runtime: { id: 'python', version: '3.12.10', binDirs: ['', 'Scripts'], env: { AIBOX_PYTHON: 'python.exe' }, satisfies: { python: '>=3.10,<3.13' } },
  });
  app.packages.push(rt);
  for (const k of Object.keys(app.routePlans)) app.routePlans[k].steps.unshift(rt.id);
  app.catalog = {
    kind: 'app', tier: 'green', requiresExternal: [],
    firstRun: { networkRequired: true, downloadHint: 'pip deps ~30MB', credentials: 'required' },
    platforms: { windows: { tier: 'green', arch: ['x64'], blockers: [] } },
  };
  assert.equal(validateSchema(app), true, JSON.stringify(validateSchema.errors));
  assert.ok(!run(app).some((e) => e.includes('on windows')), JSON.stringify(run(app)));
});

test('legacy 48 recipes still pass V6 (backward compatible)', () => {
  const dirs = fs.readdirSync(path.join(ROOT, 'apps'));
  assert.equal(dirs.length, 48);
  for (const dir of dirs) {
    const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', dir, 'app.json'), 'utf8'));
    assert.deepEqual(run(app), [], `${dir} must pass V6`);
  }
});

test('runtime-archive requires kind=runtime and a runtime spec', () => {
  const noKind = baseApp({ packages: [runtimePkg({ kind: 'app' }), appPkg()] });
  assert.match(run(noKind)[0], /runtime-archive requires kind=runtime/);
  const noSpec = baseApp({ packages: [runtimePkg({ runtime: undefined }), appPkg()] });
  assert.ok(run(noSpec).some((e) => /missing the runtime spec/.test(e)));
});

test('runtime-archive only allows fixed https .zip/.tar.gz URLs and no args', () => {
  const exe = runtimePkg({ channels: [{ type: 'direct', url: 'https://example.org/python.exe', region: 'global' }] });
  assert.ok(run(baseApp({ packages: [exe, appPkg()] })).some((e) => /must be an https \.zip or \.tar\.gz/.test(e)));
  const tmpl = runtimePkg({ channels: [{ type: 'direct', url: 'https://example.org/{ver}.zip', region: 'global' }] });
  assert.ok(run(baseApp({ packages: [tmpl, appPkg()] })).some((e) => /must be fixed/.test(e)));
  const withArgs = runtimePkg({ install: { ...runtimePkg().install, args: ['sh', '-c', 'install.sh'] } });
  assert.ok(run(baseApp({ packages: [withArgs, appPkg()] })).some((e) => /install\.args must be empty/.test(e)));
});

test('runtime version must match package version and paths stay relative', () => {
  const mismatch = runtimePkg({ runtime: { ...runtimePkg().runtime, version: '3.13.0' } });
  assert.ok(run(baseApp({ packages: [mismatch, appPkg()] })).some((e) => /must equal package version/.test(e)));
  const traversal = runtimePkg({ runtime: { ...runtimePkg().runtime, binDirs: ['../bin'] } });
  assert.ok(run(baseApp({ packages: [traversal, appPkg()] })).some((e) => /not a safe relative path/.test(e)));
  const abs = runtimePkg({ runtime: { ...runtimePkg().runtime, env: { AIBOX_PYTHON: '/usr/bin/python3' } } });
  assert.ok(run(baseApp({ packages: [abs, appPkg()] })).some((e) => /runtime\.env\.AIBOX_PYTHON/.test(e)));
});

test('green tier cannot declare external blockers or route a WSL installer', () => {
  const blocked = baseApp();
  blocked.catalog.requiresExternal = ['admin'];
  assert.ok(run(blocked).some((e) => /cannot declare external blocker/.test(e)));

  const wsl = baseApp({ packages: [runtimePkg(), appPkg({ install: { ...appPkg().install, args: ['wsl', 'bash', '-lc', 'echo hi'] } })] });
  assert.ok(run(wsl).some((e) => /uses a WSL installer/.test(e)));
});

test('per-platform requiresExternal override allows a Windows-only blocker with a green macOS tier', () => {
  const app = baseApp();
  app.catalog = {
    kind: 'app',
    tier: 'guided',
    requiresExternal: [],
    platforms: {
      windows: { tier: 'guided', requiresExternal: ['admin'], blockers: ['Installer needs administrator'] },
      macos: { tier: 'green', arch: ['arm64'] },
    },
  };
  assert.deepEqual(run(app), []);
  app.catalog.platforms.macos.requiresExternal = ['admin'];
  assert.ok(run(app).some((e) => /platforms\.macos\.tier=green cannot declare external blocker/.test(e)));
});

test('ide-extension/plugin must declare vscode host', () => {
  const app = baseApp();
  app.catalog = { kind: 'ide-extension', tier: 'guided', requiresExternal: [], platforms: { windows: { tier: 'guided' } } };
  assert.ok(run(app).some((e) => /must include "vscode"/.test(e)));
  app.catalog.requiresExternal = ['vscode'];
  assert.deepEqual(run(app), []);
});

test('catalog apps with requires.python/node must route a satisfying runtime before the app', () => {
  const missingRuntime = baseApp({ packages: [appPkg()], routePlans: { direct: { steps: ['demo-win-x64'] } } });
  assert.ok(run(missingRuntime).some((e) => /no compatible managed runtime step before it/.test(e)));

  const afterApp = baseApp({
    packages: [appPkg(), runtimePkg()],
    routePlans: { direct: { steps: ['demo-win-x64', 'runtime-python-win-x64'] } },
  });
  assert.ok(run(afterApp).some((e) => /no compatible managed runtime step/.test(e)));

  const tooOld = runtimePkg({ version: '3.9.18', runtime: { ...runtimePkg().runtime, version: '3.9.18' } });
  const older = baseApp({
    packages: [tooOld, appPkg({ requires: { python: '>=3.10' } })],
    routePlans: { direct: { steps: ['runtime-python-win-x64', 'demo-win-x64'] } },
  });
  assert.ok(run(older).some((e) => /requires python ">=3\.10"/.test(e)));

  const node = runtimePkg({
    id: 'runtime-node-win-x64',
    version: '22.20.0',
    runtime: { id: 'node', version: '22.20.0', binDirs: [''], env: { AIBOX_NODE: 'node.exe' }, satisfies: { node: '>=18,<25' } },
  });
  const okNode = baseApp({
    packages: [node, appPkg({ requires: { node: '>=18,<25' } })],
    routePlans: { direct: { steps: ['runtime-node-win-x64', 'demo-win-x64'] } },
  });
  assert.deepEqual(run(okNode), []);
});

test('constraint comparison matches plan.ts semantics', () => {
  assert.equal(versionSatisfies('3.12.10', '>=3.10,<3.13'), true);
  assert.equal(versionSatisfies('3.13.0', '>=3.10,<3.13'), false);
  assert.equal(versionSatisfies('22.20.0', '>=18,<25'), true);
  assert.equal(versionSatisfies('v22.20.0', '>=18'), true);
});
