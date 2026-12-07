// Guides are one page per app, but most apps ship for Windows AND macOS. A guide written from one
// side only (the Codex guide offered a Windows .exe and `PowerShell` on macOS, the Stable Diffusion
// guide told macOS users to get Git from git-scm.com/download/win) is a silent dead end: the reader
// follows an instruction that cannot work on their machine.
//
// Rule enforced here: an app whose packages cover both platforms must name both platforms somewhere
// in each of its guides (en + zh-CN). The check is deliberately coarse — it guards the whole class of
// "written for one OS" regressions without pinning exact wording, which changes constantly.
//
// Companion rules already covered elsewhere:
//   - maintenance.uninstall.stepsByPlatform -> test/uninstall-steps-platform.test.mjs
//   - package-level dataPaths / configTarget / residualPaths -> package-*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

const appDirs = readdirSync(APPS).filter((d) => statSync(join(APPS, d)).isDirectory());
const apps = appDirs.map((dir) => ({
  id: dir,
  doc: JSON.parse(readFileSync(join(APPS, dir, 'app.json'), 'utf8')),
  guides: (() => {
    const g = join(APPS, dir, 'guides');
    try {
      return readdirSync(g).filter((f) => f.endsWith('.md')).map((f) => ({ file: f, text: readFileSync(join(g, f), 'utf8') }));
    } catch {
      return [];
    }
  })(),
}));

// Windows / macOS markers. Kept broad on purpose: any one of them means the guide speaks to that OS.
const WINDOWS = /Windows|%LOCALAPPDATA%|%APPDATA%|%USERPROFILE%|PowerShell|Start menu|Start Menu|\.exe\b/;
const MACOS = /macOS|Mac\b|\/Applications|~\/Library|\.dmg\b|Gatekeeper|Apple silicon|Apple Silicon|\bTrash\b/;

const platformsOf = (doc) => new Set(doc.packages.flatMap((p) => p.platforms || []));
const dualPlatform = apps.filter((a) => {
  const p = platformsOf(a.doc);
  return p.has('windows') && p.has('macos');
});

test('dual-platform apps: every guide names both Windows and macOS', () => {
  assert.ok(dualPlatform.length >= 30, 'expected the catalog to be overwhelmingly dual-platform');
  const bad = [];
  for (const app of dualPlatform) {
    for (const guide of app.guides) {
      const missing = [];
      if (!WINDOWS.test(guide.text)) missing.push('windows');
      if (!MACOS.test(guide.text)) missing.push('macos');
      if (missing.length) bad.push(`${app.id}/guides/${guide.file} never mentions ${missing.join(' + ')}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('codex: the macOS route is documented, not just the Windows .exe', () => {
  const codex = apps.find((a) => a.id === 'codex');
  assert.ok(platformsOf(codex.doc).has('macos'), 'codex ships macOS packages');
  for (const guide of codex.guides) {
    assert.match(guide.text, /\/Applications\/Codex/, `${guide.file}: macOS install location`);
    assert.match(guide.text, /macOS/, `${guide.file}: macOS is named`);
  }
});

test('guides never claim %APPDATA% has a Roaming subfolder', () => {
  // %APPDATA% *is* ...\AppData\Roaming — "%APPDATA%\Roaming\X" points at a folder that does not exist.
  const bad = [];
  for (const app of apps) {
    for (const guide of app.guides) {
      if (/%APPDATA%[\\/]Roaming/i.test(guide.text)) bad.push(`${app.id}/guides/${guide.file}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('apps with per-platform uninstall steps have guides that cover both systems', () => {
  const withVariants = apps.filter((a) => a.doc.maintenance?.uninstall?.stepsByPlatform);
  assert.ok(withVariants.length >= 6, 'mpt / 5ire / codex / dyad / goose / openhands declare variants');
  for (const app of withVariants) {
    const variants = app.doc.maintenance.uninstall.stepsByPlatform;
    if (!variants.macos) continue;
    // zh-CN guides say 「应用程序」 where en says /Applications, so accept either.
    const macRoute = /\/Applications|Applications|应用程序|macOS/;
    for (const guide of app.guides) {
      assert.match(guide.text, macRoute, `${app.id}/guides/${guide.file}: macOS uninstall is described`);
      assert.match(guide.text, /Windows|windows/, `${app.id}/guides/${guide.file}: Windows uninstall is described`);
    }
  }
});
