// Per-platform manual uninstall steps (`maintenance.uninstall.stepsByPlatform`).
//
// Why: the manual uninstall guide is a live, user-visible surface even though automatic removal is
// paused. `maintenance.uninstall.steps` is a single list, so a dual-platform app written from one
// side walked macOS users through `%LOCALAPPDATA%\...` (and the reverse). `stepsByPlatform` lets the
// manifest say what each system actually does; the shared `steps` list stays the cross-platform
// fallback for older clients and for platforms with no entry.
//
// Rule (mirrored in the app: `aibox-app/src/state/plan.ts::resolveUninstallSteps` and the Rust
// policy in `crates/aibox-core/src/manage_policy.rs`): the host platform's entry WINS, otherwise
// the shared list applies. Keys are limited to the platforms AiBOX ships installers for, so a typo
// ("mac", "osx", "win32") can never silently fall back to the other system's text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import Ajv from 'ajv';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

const schema = JSON.parse(readFileSync(join(ROOT, 'schemas/app.schema.json'), 'utf8'));
const appDirs = readdirSync(APPS).filter((d) => statSync(join(APPS, d)).isDirectory());
const apps = appDirs.map((dir) => ({ id: dir, doc: JSON.parse(readFileSync(join(APPS, dir, 'app.json'), 'utf8')) }));

// A real manifest (schema-valid everywhere else) with only the uninstall block swapped, so a
// rejection can only come from the uninstall rules under test.
const template = JSON.parse(readFileSync(join(APPS, 'fooocus/app.json'), 'utf8'));
const base = (uninstall) => ({ ...structuredClone(template), id: 'fixture', maintenance: { ...template.maintenance, uninstall } });

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const accepts = (uninstall) => validate(base(uninstall));

test('shared steps alone stay valid (backwards compatible)', () => {
  assert.equal(accepts({ steps: ['delete ~/fixture'], residualPaths: [], notes: 'n' }), true);
});

test('stepsByPlatform alone is valid, and it may coexist with shared steps', () => {
  assert.equal(accepts({
    stepsByPlatform: { windows: ['delete %LOCALAPPDATA%\\Fixture'], macos: ['drag Fixture.app to the Trash'] },
    residualPaths: [], notes: 'n',
  }), true);
  assert.equal(accepts({
    steps: ['delete ~/fixture'],
    stepsByPlatform: { macos: ['drag Fixture.app to the Trash'] },
    residualPaths: [], notes: 'n',
  }), true);
});

test('declaring neither form is rejected (the guide would be empty on purpose)', () => {
  assert.equal(accepts({ residualPaths: [], notes: 'n' }), false);
});

test('stepsByPlatform rejects other platforms, empty lists and blank strings', () => {
  // Keys outside windows/macos would silently fall back to the other system's text.
  assert.equal(accepts({ stepsByPlatform: { linux: ['rm -rf ~/fixture'] }, residualPaths: [], notes: 'n' }), false);
  assert.equal(accepts({ stepsByPlatform: { mac: ['rm -rf ~/fixture'] }, residualPaths: [], notes: 'n' }), false);
  assert.equal(accepts({ stepsByPlatform: { macos: [] }, residualPaths: [], notes: 'n' }), false);
  assert.equal(accepts({ stepsByPlatform: { macos: [''] }, residualPaths: [], notes: 'n' }), false);
  assert.equal(accepts({ stepsByPlatform: {}, residualPaths: [], notes: 'n' }), false);
});

test('every shipped manifest passes the schema (whole-document gate)', () => {
  const bad = apps.filter(({ doc }) => !validate(doc)).map(({ id }) => id);
  assert.deepEqual(bad, []);
});

test('a stepsByPlatform entry exists only for a platform the app actually ships on', () => {
  const bad = [];
  for (const { id, doc } of apps) {
    const variants = doc.maintenance?.uninstall?.stepsByPlatform;
    if (!variants) continue;
    const shipped = new Set((doc.packages || []).filter((p) => p.kind === 'app').flatMap((p) => p.platforms || []));
    for (const platform of Object.keys(variants)) {
      if (!shipped.has(platform)) bad.push(`${id}: steps for ${platform}, no app package there`);
    }
  }
  assert.deepEqual(bad, []);
});

test('platform-specific steps only name that platform (no Windows path on macOS and vice versa)', () => {
  const windowsOnly = /%LOCALAPPDATA%|%APPDATA%|%USERPROFILE%|C:\\\\|Start [Mm]enu/i;
  const macOnly = /\/Applications|~\/Library|\.app\b|\bTrash\b/i;
  const bad = [];
  for (const { id, doc } of apps) {
    const variants = doc.maintenance?.uninstall?.stepsByPlatform;
    if (!variants) continue;
    for (const step of variants.macos || []) {
      if (windowsOnly.test(step)) bad.push(`${id}: macOS step names a Windows location — ${step}`);
    }
    for (const step of variants.windows || []) {
      if (macOnly.test(step)) bad.push(`${id}: Windows step names a macOS location — ${step}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('moneyprinterturbo: macOS guide no longer points at the Windows folder', () => {
  const app = apps.find((a) => a.id === 'moneyprinterturbo');
  const variants = app.doc.maintenance.uninstall.stepsByPlatform;
  assert.ok(variants, 'mpt declares per-platform steps');
  const mac = variants.macos.join('\n');
  assert.match(mac, /\/Applications\/MoneyPrinterTurbo\.app/);
  assert.match(mac, /Library\/Application Support\/MoneyPrinterTurbo/);
  assert.doesNotMatch(mac, /%LOCALAPPDATA%|AppData\\Local/);
  assert.match(variants.windows.join('\n'), /%LOCALAPPDATA%\\MoneyPrinterTurbo/);
  // The shared fallback must be true on both systems (older clients still render it).
  const shared = app.doc.maintenance.uninstall.steps.join('\n');
  assert.doesNotMatch(shared, /%LOCALAPPDATA%|AppData\\Local/);
});
