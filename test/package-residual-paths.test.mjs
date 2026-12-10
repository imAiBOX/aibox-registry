// Per-platform uninstall residual list (`packages[].residualPaths`).
//
// Why: the uninstall plan (risk card, manual guide, and the Rust remove preflight) reads the
// residual list per host platform — `packages[].residualPaths` → `maintenance.uninstall.residualPaths`.
// The app-level list is ONE platform's list, so a macOS host showing a `~/AppData/...` entry tells
// the user to clean a folder that cannot exist (and hides the one that does). Packages therefore
// declare their own platform's leftovers; an explicit empty list means "nothing is left behind".
//
// The resolver is platform-only (first `kind=app` package shipping on the platform whose
// `residualPaths` is declared wins, empty list included), so two packages for the SAME platform
// must never disagree — the value a user sees must not depend on manifest ordering.
// Rust mirror: `crates/aibox-core/src/manage_policy.rs::package_residual_paths`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

const isUserHomePath = (p) => typeof p === 'string' && /^~[/\\]/.test(p) && !p.includes('..') &&
  !/^~[/\\](etc|usr|bin|Windows|Program Files|ProgramData)/.test(p);

const appDirs = readdirSync(APPS).filter((d) => statSync(join(APPS, d)).isDirectory());
const apps = appDirs.map((dir) => ({ id: dir, doc: JSON.parse(readFileSync(join(APPS, dir, 'app.json'), 'utf8')) }));

const appPackages = (app) => (app.doc.packages || []).filter((p) => p.kind === 'app');

test('package-level residualPaths entries are user-home paths (V3)', () => {
  const bad = [];
  for (const { id, doc } of apps) {
    for (const pkg of doc.packages || []) {
      if (pkg.residualPaths === undefined) continue;
      if (!Array.isArray(pkg.residualPaths)) { bad.push(`${id}/${pkg.id}: not a list`); continue; }
      for (const p of pkg.residualPaths) {
        if (!isUserHomePath(p)) bad.push(`${id}/${pkg.id}: ${p}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('same-platform packages agree on residualPaths (resolver is platform-only)', () => {
  const bad = [];
  for (const app of apps) {
    const byPlatform = new Map();
    for (const pkg of appPackages(app)) {
      if (!Array.isArray(pkg.residualPaths)) continue;
      const key = JSON.stringify([...pkg.residualPaths].sort());
      for (const platform of pkg.platforms || []) {
        const seen = byPlatform.get(platform);
        if (seen === undefined) byPlatform.set(platform, key);
        else if (seen !== key) bad.push(`${app.id}/${platform}: ${seen} vs ${key}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('moneyprinterturbo never reports the Windows folder on macOS', () => {
  const app = apps.find((a) => a.id === 'moneyprinterturbo');
  const win = app.doc.packages.find((p) => p.id === 'mpt-win-portable');
  const mac = app.doc.packages.find((p) => p.id === 'mpt-mac-arm64');
  // Windows: portable folder, removal of the folder IS the uninstall (upstream guide).
  assert.deepEqual(win.residualPaths, ['~/AppData/Local/MoneyPrinterTurbo']);
  // macOS: the app itself is a signed .app in /Applications (outside the home dir, so not
  // declarable). Its two data dirs are user data (dataPaths). 2026-12-10 真机发现：Electron 外壳
  // 启动即建 bundle id 目录 `io.github.harry0703.moneyprinterturbo`，删掉 app 后它仍留在盘上
  // → 这就是「卸载残留」，必须声明出来（否则用户以为删干净了）。
  assert.deepEqual(mac.residualPaths, ['~/Library/Application Support/io.github.harry0703.moneyprinterturbo']);
  assert.deepEqual(app.doc.maintenance.uninstall.residualPaths, win.residualPaths,
    'app-level list stays the Windows one (it is the fallback, not a portable value)');
  for (const p of mac.residualPaths) {
    assert.ok(isUserHomePath(p), `macOS residual must be a home path: ${p}`);
  }
  // No Windows-only path may survive into the macOS list.
  const windowsOnly = (p) => /^~[/\\]appdata[/\\]/i.test(p);
  assert.deepEqual(mac.residualPaths.filter(windowsOnly), []);
});
