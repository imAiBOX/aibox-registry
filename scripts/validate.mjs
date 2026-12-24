#!/usr/bin/env node
// aibox-registry schema + invariant validation (CI: validate job)
// - validates index.json and every apps/*/app.json against their JSON Schemas (draft-07)
// - extra invariants that JSON Schema cannot express cleanly:
//     * probe.expect / provider keyFormat must compile as JS RegExp
//     * routes[*] ids must exist in routePlans; routePlans steps must be real package ids
//     * referenced files (locales packs, guides) must exist in the repo
//     * app.json id must match its directory name
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { badScriptRefs } from './lib/cache-name.mjs';
import { checkCatalogAndRuntime } from './lib/catalog-rules.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const fail = (msg) => errors.push(msg);

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
// schemas carry a $id — compile each file once and reuse (multiple apps would
// otherwise re-register the same $id and throw)
const validators = new Map();

function load(p) {
  return JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
}

function validateAgainst(schemaFile, data, label) {
  let validate = validators.get(schemaFile);
  if (!validate) {
    const schema = load(schemaFile);
    validate = ajv.compile(schema);
    validators.set(schemaFile, validate);
  }
  if (!validate(data)) {
    for (const e of validate.errors) {
      fail(`${label}: schema ${e.instancePath || '<root>'} ${e.message}` +
        (e.params ? ` ${JSON.stringify(e.params)}` : ''));
    }
  }
}

function compileRegex(source, label) {
  try {
    // eslint-disable-next-line no-new
    new RegExp(source);
  } catch (e) {
    fail(`${label}: invalid regular expression ${JSON.stringify(source)}: ${e.message}`);
  }
}

// V3 user-home rule (one implementation for every configTarget / dataPaths level:
// app-level maintenance, provider-level configTarget, package-level overrides).
const isUserHomePath = (p) => typeof p === 'string' && /^~[/\\]/.test(p) && !p.includes('..') &&
  !/^~[/\\](etc|usr|bin|Windows|Program Files|ProgramData)/.test(p);

// Uninstall residual list: one implementation for the app level AND the package level
// (`packages[].residualPaths` overrides it per platform — same rule the app and Rust resolve).
const checkResidualPaths = (paths, where) => {
  for (const p of paths || []) {
    if (!isUserHomePath(p)) {
      fail(`${where} "${p}" is not a user-home path (V3)`);
    }
    // Compare path components, including Windows case and separator aliases.
    const normalized = p.toLowerCase().split(/[/\\]+/).filter(part => part && part !== '.').join('/');
    const overlaps = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
    const sharedRoots = [
      '~/.aibox/backup', '~/.aibox/prefix', '~/.pi', '~/.vscode/extensions',
      '~/.vscode-oss/extensions', '~/appdata/local/pip/cache', '~/.cache/pip', '~/library/caches/pip',
    ];
    if (sharedRoots.some(shared => overlaps(normalized, shared))) {
      fail(`${where} overlaps shared AiBOX data: "${p}"`);
    }
  }
};

// ---- index.json ----
const index = load('index.json');
validateAgainst('schemas/index.schema.json', index, 'index.json');

// Shared taxonomy, read from the schema so there is exactly one enum in this repo.
const CATEGORIES = load('schemas/index.schema.json').properties.apps.items.properties.category.enum;

// ---- categoriesOrder (optional, but must be usable when present) ----
// It is the display order of the category chips/groups on aibox.im and in the AiBOX client, and
// the admin console writes it. A list that misses a category silently hides that group's ordering
// intent; duplicates make the order ambiguous; 'other' anywhere but last contradicts both renderers
// (they always pin "uncategorised" to the end).
const categoriesOrder = index.categoriesOrder;
if (categoriesOrder !== undefined) {
  if (!Array.isArray(categoriesOrder) || categoriesOrder.length === 0) {
    fail('index.json: categoriesOrder must be a non-empty array when present');
  } else {
    const seen = new Set();
    for (const c of categoriesOrder) {
      if (!CATEGORIES.includes(c)) {
        fail(`index.json: categoriesOrder entry ${JSON.stringify(c)} is not in the taxonomy`);
      }
      if (seen.has(c)) fail(`index.json: categoriesOrder lists ${JSON.stringify(c)} more than once`);
      seen.add(c);
    }
    if (seen.has('other') && categoriesOrder[categoriesOrder.length - 1] !== 'other') {
      fail('index.json: categoriesOrder must end with "other" (it is always rendered last)');
    }
    const missing = [...new Set((index.apps || []).map((a) => a.category))]
      .filter((c) => c && !seen.has(c));
    if (missing.length) {
      fail(`index.json: categoriesOrder omits categor${missing.length === 1 ? 'y' : 'ies'} used by apps: ${missing.join(', ')}`);
    }
  }
}

// ---- apps/* ----
const appsDir = path.join(root, 'apps');
const appDirs = fs.existsSync(appsDir)
  ? fs.readdirSync(appsDir).filter((d) => fs.statSync(path.join(appsDir, d)).isDirectory())
  : [];
if (appDirs.length === 0) fail('apps/: at least one app directory is required');

for (const dir of appDirs) {
  const rel = `apps/${dir}/app.json`;
  const app = load(rel);
  const label = rel;

  validateAgainst('schemas/app.schema.json', app, label);

  if (app.id !== dir) fail(`${label}: id "${app.id}" must match directory "${dir}"`);

  // V5: category is required and must come from the shared taxonomy, otherwise the aibox.im
  // directory silently drops the app into "other". Index and profile must agree — two sources
  // saying different things is the same user-visible bug as no category at all.
  if (!CATEGORIES.includes(app.category)) {
    fail(`${label}: app "${app.id}" has ${app.category === undefined ? 'no category (required)' : `invalid category ${JSON.stringify(app.category)}`}; pick one of: ${CATEGORIES.join(', ')}`);
  }
  const indexEntry = (index.apps || []).find((a) => a.id === app.id);
  if (indexEntry && app.category && indexEntry.category !== app.category) {
    fail(`index.json: app "${app.id}" category "${indexEntry.category}" != apps/${dir}/app.json category "${app.category}"`);
  }

  // index entry must exist for this app
  const inIndex = (index.apps || []).some((a) => a.id === app.id);
  if (!inIndex) fail(`index.json: missing entry for app "${app.id}"`);

  // V2: every package probe must exist and its expect must compile
  for (const pkg of app.packages || []) {
    if (!pkg.install?.probe) {
      fail(`${label}: package "${pkg.id}" missing install.probe (V2)`);
    } else {
      compileRegex(pkg.install.probe.expect, `${label}: package "${pkg.id}" probe.expect`);
    }
    if ((pkg.channels || []).length > 0 && !/^[a-f0-9]{64}$/.test(pkg.sha256 || '')) {
      fail(`${label}: package "${pkg.id}" has channels but no valid sha256 (V1)`);
    }
    // install scripts get args verbatim — every cache/downloads reference must
    // already be the content-addressed name (raw names / <dmg> break at exec)
    for (const { ref, expected } of badScriptRefs(pkg)) {
      fail(`${label}: package "${pkg.id}" script references "${ref}" but the cache name is "${expected}" (no placeholder substitution at exec time)`);
    }
    // V3: package-level overrides follow the same user-home rule as the app level
    // (a package may point at its own platform's real config/data location).
    if (pkg.configTarget !== undefined && !isUserHomePath(pkg.configTarget)) {
      fail(`${label}: package "${pkg.id}".configTarget "${pkg.configTarget}" is not a user-home path (V3)`);
    }
    for (const p of pkg.dataPaths || []) {
      if (!isUserHomePath(p)) {
        fail(`${label}: package "${pkg.id}".dataPaths "${p}" is not a user-home path (V3)`);
      }
    }
    // residualPaths override the app-level uninstall list per platform (an explicit empty
    // list means "this platform leaves nothing behind" — still a user-home/vetting matter).
    checkResidualPaths(pkg.residualPaths, `${label}: package "${pkg.id}".residualPaths`);
  }

  // V6: catalog tiers + managed runtime packages / routing
  checkCatalogAndRuntime(app, label, fail);

  // routes ↔ routePlans ↔ packages cross-reference
  for (const order of Object.values(app.routes || {})) {
    for (const routeId of order) {
      const plan = app.routePlans?.[routeId];
      if (!plan) {
        fail(`${label}: routes references unknown routePlan "${routeId}"`);
        continue;
      }
      for (const step of plan.steps || []) {
        if (!(app.packages || []).some((p) => p.id === step)) {
          fail(`${label}: routePlan "${routeId}" step "${step}" is not a package id`);
        }
      }
    }
  }

  // V3: configTargets
  for (const [name, prov] of Object.entries(app.modelProviders || {})) {
    const t = prov.configTarget || '';
    if (!isUserHomePath(t)) {
      fail(`${label}: modelProviders.${name}.configTarget "${t}" is not a user-home path (V3)`);
    }
    if (prov.authType === 'api-key') {
      if (!prov.keyFormat) fail(`${label}: modelProviders.${name} (api-key) missing keyFormat`);
      else compileRegex(prov.keyFormat, `${label}: modelProviders.${name}.keyFormat`);
    }
  }

  // referenced files must exist
  const checkFile = (p, what, base = root) => {
    if (!fs.existsSync(path.join(base, p))) fail(`${label}: referenced ${what} not found: ${p}`);
  };
  for (const p of Object.values(app.locales?.packs || {})) checkFile(p, 'locale pack');
  for (const p of Object.values(app.guides || {})) checkFile(p, 'guide', path.join(root, 'apps', dir));
  for (const p of app.maintenance?.dataPaths || []) {
    if (!isUserHomePath(p)) {
      fail(`${label}: maintenance.dataPaths "${p}" is not a user-home path (V3)`);
    }
  }
  checkResidualPaths(app.maintenance?.uninstall?.residualPaths, `${label}: maintenance.uninstall.residualPaths`);

  // Manual uninstall guide: the shared list and the per-platform variants obey one rule — every
  // entry is a real sentence. A blank entry renders as an empty numbered item in the guide, and
  // a platform variant is only worth declaring if it can actually be shown.
  const uninstall = app.maintenance?.uninstall;
  const stepLists = [
    ['maintenance.uninstall.steps', uninstall?.steps],
    ...Object.entries(uninstall?.stepsByPlatform || {}).map(([platform, list]) => [
      `maintenance.uninstall.stepsByPlatform.${platform}`,
      list,
    ]),
  ];
  for (const [where, list] of stepLists) {
    for (const step of list || []) {
      if (typeof step !== 'string' || !step.trim()) fail(`${label}: ${where} contains a blank step`);
    }
  }
}

if (errors.length) {
  console.error(`✗ ${errors.length} validation error(s):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(`✓ schemas OK: index.json + ${appDirs.length} app profile(s) (V1/V2/V3 + cross-references)`);
