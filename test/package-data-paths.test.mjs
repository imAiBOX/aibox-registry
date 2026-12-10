// Per-platform data directory invariant (`packages[].dataPaths`).
//
// Why: the app resolves the backup / restore / "where did it install" list per host
// platform (`packages[].dataPaths` → `maintenance.dataPaths`). The resolver is
// platform-only — it takes the first `kind=app` package that ships on the platform and
// declares a list — so two packages for the SAME platform must never disagree: the
// value a user gets must not depend on manifest ordering. The Rust side
// (`crates/aibox-core/src/manage_policy.rs::package_data_paths`) applies the same rule,
// and `manage_backup` rejects any mismatch against the UI list (MANAGE_POLICY_CHANGED),
// so a divergence here surfaces as a blocked backup, never as a silent wrong backup.
//
// Why it matters: an app-level list is one OS's paths. Backing up a Windows path on
// macOS copies nothing at all — the user believes their data is safe and it is not.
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

test('package-level dataPaths entries are user-home paths (V3)', () => {
  const bad = [];
  for (const { id, doc } of apps) {
    for (const pkg of doc.packages || []) {
      if (pkg.dataPaths === undefined) continue;
      if (!Array.isArray(pkg.dataPaths) || pkg.dataPaths.length === 0) bad.push(`${id}/${pkg.id}: empty list`);
      for (const p of pkg.dataPaths || []) {
        if (!isUserHomePath(p)) bad.push(`${id}/${pkg.id}: ${p}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('same-platform packages agree on dataPaths (resolver is platform-only)', () => {
  const bad = [];
  for (const app of apps) {
    const byPlatform = new Map();
    for (const pkg of appPackages(app)) {
      if (!Array.isArray(pkg.dataPaths) || pkg.dataPaths.length === 0) continue;
      const key = JSON.stringify([...pkg.dataPaths].sort());
      for (const platform of pkg.platforms || []) {
        const seen = byPlatform.get(platform);
        if (seen === undefined) byPlatform.set(platform, key);
        else if (seen !== key) bad.push(`${app.id}/${platform}: ${seen} vs ${key}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('moneyprinterturbo keeps user data per platform (not the Windows path on macOS)', () => {
  const app = apps.find((a) => a.id === 'moneyprinterturbo');
  const win = app.doc.packages.find((p) => p.id === 'mpt-win-portable');
  const mac = app.doc.packages.find((p) => p.id === 'mpt-mac-arm64');
  // Verified upstream: app/paths.py runtime_root() is %LOCALAPPDATA%\MoneyPrinterTurbo on
  // Windows and ~/Library/Application Support/MoneyPrinterTurbo on macOS; drafts, projects
  // and config.toml all live under it.
  //
  // 2026-12-10 mac 真机补充：1.3.12 的 macOS 包是 Electron 外壳 + python 后端，
  // 外壳启动即建自己那份 `~/Library/Application Support/io.github.harry0703.moneyprinterturbo`
  // （bundle id 目录，与后端 runtime_root() 的目录同时存在）→ 两条都要备份，否则只备一份。
  assert.deepEqual(win.dataPaths, ['~/AppData/Local/MoneyPrinterTurbo']);
  assert.deepEqual(mac.dataPaths, [
    '~/Library/Application Support/MoneyPrinterTurbo',
    '~/Library/Application Support/io.github.harry0703.moneyprinterturbo',
  ]);
  assert.deepEqual(app.doc.maintenance.dataPaths, win.dataPaths, 'app-level list stays the Windows one');
  // dataPaths must contain the config target directory, otherwise a backup would miss the config.
  for (const pkg of [win, mac]) {
    const dir = pkg.configTarget.replace(/\/config\.toml$/, '');
    assert.ok(pkg.dataPaths.includes(dir), `${pkg.id}: dataPaths must cover ${dir}`);
  }
});
