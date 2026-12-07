// Per-platform config target invariant (package-level `configTarget` override).
//
// Why (real incident): the app-level `modelProviders.*.configTarget` is a single
// string, but an app's builds keep config in different places per OS. A
// Windows-only target (`~/AppData/...`) is refused by the macOS writer (the
// capability classifier falls back to "configure it yourself"), so the macOS
// build silently loses one-click setup — and if the writer accepted it, the key
// would land in a file the app never reads. Packages may now declare their own
// `configTarget`, and this test is the gate that keeps the data honest:
//
//   1. every package-level override obeys the same user-home rule as V3;
//   2. each override points somewhere plausible for the platform it ships on
//      (no macOS package pointing at AppData, no Windows package at ~/Library);
//   3. an app that ships BOTH platforms and only has an OS-shaped app-level
//      target must override per platform — unless it is allowlisted below with
//      a reason (still-unverified upstream layouts are no-go for auto-writes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

const WIN_SHAPED = /^~[/\\]AppData[/\\]/i;
const MAC_SHAPED = /^~[/\\]Library[/\\]/i;

/**
 * Apps whose dual-platform builds still rely on ONE OS-shaped app-level target.
 * Key → reason. Only for apps where the other platform's real location is not
 * verified (writing to a guessed path is the bug this whole mechanism avoids).
 */
export const ALLOWLIST = {
  chatbox: 'macOS userData dir is ~/Library/Application Support/<packaged package.json name> (electron-builder productName=Chatbox, appId=xyz.chatboxapp.app, but the packed app name reads xyz.chatboxapp.ce) — needs a real-machine check',
  cowagent: 'desktop app moves its own data dir (~/.cow, app.setName) instead of using the app-level Electron userData path — the app-level target itself is unverified, not just the platform split',
};

const isUserHomePath = (p) => typeof p === 'string' && /^~[/\\]/.test(p) && !p.includes('..') &&
  !/^~[/\\](etc|usr|bin|Windows|Program Files|ProgramData)/.test(p);

const appDirs = readdirSync(APPS).filter((d) => statSync(join(APPS, d)).isDirectory());
const apps = appDirs.map((dir) => ({ id: dir, doc: JSON.parse(readFileSync(join(APPS, dir, 'app.json'), 'utf8')) }));

const platformsOf = (app) => new Set((app.doc.packages || []).flatMap((p) => p.platforms || []));
const packagesFor = (app, platform) => (app.doc.packages || []).filter((p) => (p.platforms || []).includes(platform));
const writableTargets = (app) => Object.entries(app.doc.modelProviders || {})
  .filter(([, p]) => p && p.configWritable === true && typeof p.configTarget === 'string')
  .map(([name, p]) => ({ name, target: p.configTarget }));

test('package-level configTarget overrides are user-home paths (V3)', () => {
  const bad = [];
  for (const { id, doc } of apps) {
    for (const pkg of doc.packages || []) {
      if (pkg.configTarget !== undefined && !isUserHomePath(pkg.configTarget)) {
        bad.push(`${id}/${pkg.id}: ${pkg.configTarget}`);
      }
      for (const p of pkg.dataPaths || []) {
        if (!isUserHomePath(p)) bad.push(`${id}/${pkg.id} dataPaths: ${p}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('package-level configTarget matches the platform the package ships on', () => {
  const bad = [];
  for (const { id, doc } of apps) {
    for (const pkg of doc.packages || []) {
      if (typeof pkg.configTarget !== 'string') continue;
      const plats = pkg.platforms || [];
      if (plats.includes('macos') && WIN_SHAPED.test(pkg.configTarget)) {
        bad.push(`${id}/${pkg.id}: macOS package points at a Windows path (${pkg.configTarget})`);
      }
      if (plats.includes('windows') && MAC_SHAPED.test(pkg.configTarget)) {
        bad.push(`${id}/${pkg.id}: Windows package points at a macOS path (${pkg.configTarget})`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('dual-platform apps do not apply one OS-shaped target to every platform', () => {
  const bad = [];
  for (const app of apps) {
    const platforms = platformsOf(app);
    if (!platforms.has('windows') || !platforms.has('macos')) continue;
    const targets = writableTargets(app);
    if (!targets.length) continue;
    const needsMac = targets.some((t) => WIN_SHAPED.test(t.target));
    const needsWin = targets.some((t) => MAC_SHAPED.test(t.target));
    const has = (platform) => packagesFor(app, platform).some((p) => typeof p.configTarget === 'string');
    const missing = [];
    if (needsMac && !has('macos')) missing.push('macos');
    if (needsWin && !has('windows')) missing.push('windows');
    if (!missing.length) continue;
    if (ALLOWLIST[app.id]) continue;
    bad.push(`${app.id}: app-level configTarget is ${missing.join('+')}-shaped but no ${missing.join('/')} package declares configTarget`);
  }
  assert.deepEqual(bad, []);
});

test('allowlist holds only apps that still need the override', () => {
  const stale = [];
  for (const id of Object.keys(ALLOWLIST)) {
    const app = apps.find((a) => a.id === id);
    assert.ok(app, `allowlisted app ${id} no longer exists`);
    const targets = writableTargets(app);
    const needsMac = targets.some((t) => WIN_SHAPED.test(t.target));
    const needsWin = targets.some((t) => MAC_SHAPED.test(t.target));
    const has = (platform) => packagesFor(app, platform).some((p) => typeof p.configTarget === 'string');
    const stillMissing = (needsMac && !has('macos')) || (needsWin && !has('windows'));
    if (!stillMissing) stale.push(id);
  }
  assert.deepEqual(stale, []);
});

test('moneyprinterturbo resolves config per platform (Windows AppData vs macOS Application Support)', () => {
  const app = apps.find((a) => a.id === 'moneyprinterturbo');
  const mac = app.doc.packages.find((p) => p.id === 'mpt-mac-arm64');
  const win = app.doc.packages.find((p) => p.id === 'mpt-win-portable');
  // Verified in the shipped bundle: app/paths.py runtime_root() →
  // Windows %LOCALAPPDATA%\MoneyPrinterTurbo, macOS ~/Library/Application Support/MoneyPrinterTurbo;
  // app/config/config.py → <runtime_root>/config.toml.
  assert.equal(mac.configTarget, '~/Library/Application Support/MoneyPrinterTurbo/config.toml');
  assert.equal(win.configTarget, '~/AppData/Local/MoneyPrinterTurbo/config.toml');
  // Auto-write is downgraded to manual until the merge into an existing config.toml is verified:
  // MPT only creates config.toml on its first run (copied from config.example.toml), so writing a
  // key-only file ourselves would drop the required defaults.
  for (const [name, provider] of Object.entries(app.doc.modelProviders)) {
    assert.notEqual(provider.configWritable, true, `${name} must stay manual`);
    assert.equal(provider.configTarget, win.configTarget, `${name}: app-level target is the Windows location`);
  }
  // The manual path must tell the user to start the app once first.
  assert.match(app.doc.modelProviders.anthropic.notes, /first run|first launch|start MoneyPrinterTurbo once/i);
});
